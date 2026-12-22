// What the tax engine needs from the network, fetched once per report: ECB
// reference rates for every currency of the ledger over its whole history
// (the rate of each transaction's date, the last fixing before a weekend)
// and, for a crypto-asset a trade is quoted in (BTC in ETHBTC), its daily close,
// the crypto portfolio's value at each taxable disposal (holdings replayed
// from the ledger, priced at that day's close on Binance), and today's
// prices for the harvest scan.
import { fetchJson } from "../core/net.js";
import type { Envelope } from "../core/profile.js";
import type { Transaction } from "../portfolio/ledger.js";
import { getHistory, getQuote, resolveSymbol } from "../providers/router.js";
import type { Instrument } from "../providers/types.js";
import { chronological, day, type Fx, gross, isCryptoTx, isFiat, isStablecoin, splitPair } from "./regime.js";

const FRANKFURTER = "https://api.frankfurter.dev/v1";

/** Rates for `currencies` into `base` from `from` to `to`, as a lookup (last fixing at or before the date). */
export async function historicalFx(base: string, currencies: readonly string[], from: string, to: string): Promise<{ fx: Fx; notes: string[] }> {
  const want = [...new Set(currencies.map((c) => (isStablecoin(c) ? (c.startsWith("EUR") ? "EUR" : "USD") : c.toUpperCase())))].filter(
    (c) => c !== base && isFiat(c),
  );
  const table = new Map<string, Array<[string, number]>>();
  const notes: string[] = [];
  if (want.length) {
    const start = new Date(Date.parse(`${from}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
    const res = await fetchJson<{ rates: Record<string, Record<string, number>> }>(`${FRANKFURTER}/${start}..${to}?base=${base}&symbols=${want.join(",")}`, {
      maxBytes: 16 * 1024 * 1024,
    });
    if (!res.ok || !res.data) throw new Error(`ECB rates via Frankfurter unavailable (${res.status}): the tax report needs them`);
    for (const d of Object.keys(res.data.rates).sort())
      for (const [c, v] of Object.entries(res.data.rates[d] ?? {})) {
        const list = table.get(c) ?? [];
        // Frankfurter gives units of c per one base; the engine wants base per one c.
        list.push([d, 1 / v]);
        table.set(c, list);
      }
    notes.push(`ECB reference rates (via Frankfurter) for ${want.join(", ")} → ${base}, ${start} to ${to}; a weekend or holiday takes the previous fixing`);
  }
  const fx: Fx = (currency, date) => {
    const c = currency.toUpperCase();
    if (c === base) return 1;
    const list = table.get(c);
    if (!list?.length) return undefined;
    let lo = 0;
    let hi = list.length - 1;
    if (list[0]![0] > date) return undefined;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (list[mid]![0] <= date) lo = mid;
      else hi = mid - 1;
    }
    return list[lo]![1];
  };
  return { fx, notes };
}

/** Daily closes of a crypto-asset's USDT pair by day, over `from`–`to` with a few days of margin before. */
export type DailyCloses = (asset: string, from: string, to: string) => Promise<Map<string, number>>;

const dailyCloses: DailyCloses = async (asset, from, to) => {
  const series = await getHistory(await resolveSymbol(`${asset}USDT`), {
    from: new Date(Date.parse(`${from}T00:00:00Z`) - 5 * 86_400_000),
    to: new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000),
  });
  return new Map(series.bars.map((b) => [b.date.slice(0, 10), b.close]));
};

/** The close on `date`, else the last one of the five days before (a missing bar). */
function closeAt(closes: ReadonlyMap<string, number>, date: string): number | undefined {
  for (let i = 0; i < 6; i++) {
    const px = closes.get(new Date(Date.parse(`${date}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10));
    if (px !== undefined) return px;
  }
  return undefined;
}

/**
 * `fx` extended to the crypto-assets among `currencies` (BTC in an ETHBTC trade): no central bank fixes them, so an
 * amount in one is converted at the asset's daily close (USDT pair) × the day's USD rate — as the crypto valuer does.
 * Fiat and stablecoins stay with `fx`. `closes` is the price source (injected by tests).
 */
export async function withCryptoQuotes(
  fx: Fx,
  currencies: readonly string[],
  from: string,
  to: string,
  closes: DailyCloses = dailyCloses,
): Promise<{ fx: Fx; notes: string[] }> {
  const assets = [...new Set(currencies.map((c) => c.toUpperCase()))].filter((c) => !isFiat(c) && !isStablecoin(c));
  const table = new Map<string, ReadonlyMap<string, number>>();
  const notes: string[] = [];
  for (const a of assets) {
    try {
      table.set(a, await closes(a, from, to));
    } catch (e) {
      notes.push(`${a}: no USDT price history (${(e as Error).message}) — amounts in ${a} cannot be converted`);
    }
  }
  if (table.size) notes.push(`amounts in ${[...table.keys()].join(", ")} converted at the asset's daily close (USDT pair) × the USD rate of the day`);
  const extended: Fx = (currency, date) => {
    const m = table.get(currency.toUpperCase());
    if (!m) return fx(currency, date);
    const px = closeAt(m, date);
    const usd = fx("USD", date);
    return px === undefined || usd === undefined ? undefined : px * usd;
  };
  return { fx: extended, notes };
}

/** What one ledger row does to the crypto holdings: the assets it moves, in the order they are booked. */
interface CryptoMove {
  t: Transaction;
  day: string;
  changes: Array<[asset: string, quantity: number]>;
}

// The French formula values the whole crypto portfolio at each disposal, so the
// holdings are replayed once per disposal. What does not change between two of
// them — the order of the ledger, which rows belong to a crypto account, the
// asset each one moves — is worked out once per ledger, instead of sorting it
// and matching every row's account and pair again for every sale.
const CRYPTO_MOVES = new WeakMap<readonly Transaction[], { envelopes: readonly Envelope[]; length: number; moves: CryptoMove[] }>();

function cryptoMoves(txs: readonly Transaction[], envelopes: readonly Envelope[]): CryptoMove[] {
  const held = CRYPTO_MOVES.get(txs);
  if (held && held.envelopes === envelopes && held.length === txs.length) return held.moves;
  const moves: CryptoMove[] = [];
  for (const t of chronological(txs)) {
    if (!isCryptoTx(t, envelopes)) continue;
    const changes: CryptoMove["changes"] = [];
    const q = t.quantity ?? 0;
    const cur = t.currency.toUpperCase();
    if (t.type === "buy" || t.type === "sell") {
      const { base } = splitPair(t.symbol ?? "", cur);
      const sign = t.type === "buy" ? 1 : -1;
      // The fiat base of a pair such as EURUSDT is money, not a crypto-asset held.
      if (!isFiat(base)) changes.push([base, sign * q]);
      if (!isFiat(cur)) changes.push([cur, -sign * gross(t) - (t.fee ?? 0)]);
    } else if (t.type === "transfer-in" || t.type === "transfer-out") {
      changes.push([splitPair(t.symbol ?? cur, cur).base, (t.type === "transfer-in" ? 1 : -1) * q]);
    } else if (!isFiat(cur) && typeof t.amount === "number") changes.push([cur, t.amount]);
    moves.push({ t, day: day(t.date), changes });
  }
  CRYPTO_MOVES.set(txs, { envelopes, length: txs.length, moves });
  return moves;
}

/** Crypto holdings by asset just before transaction `upTo` (chronological order). */
export function cryptoHoldings(txs: readonly Transaction[], envelopes: readonly Envelope[], upTo?: Transaction): Map<string, number> {
  const h = new Map<string, number>();
  const last = upTo ? day(upTo.date) : undefined;
  for (const m of cryptoMoves(txs, envelopes)) {
    if (m.t === upTo) break;
    if (last !== undefined && m.day > last) break;
    for (const [asset, quantity] of m.changes) h.set(asset, (h.get(asset) ?? 0) + quantity);
  }
  for (const [k, v] of h) if (Math.abs(v) < 1e-12) h.delete(k);
  return h;
}

/**
 * A valuer for the French global formula: the portfolio's value (in fx's currency) at each
 * taxable disposal. Each asset is priced at its daily close on the disposal day
 * (USDT pair, converted with the ECB USD rate); stablecoins at their peg.
 */
export async function cryptoValuer(
  txs: readonly Transaction[],
  envelopes: readonly Envelope[],
  dates: readonly string[],
  fx: Fx,
): Promise<{ value: (date: string, tx?: Transaction) => number | undefined; notes: string[] }> {
  const notes: string[] = [];
  if (!dates.length) return { value: () => undefined, notes };
  const assets = new Set<string>();
  for (const t of txs) {
    if (!isCryptoTx(t, envelopes)) continue;
    const base = t.symbol ? splitPair(t.symbol, t.currency).base : undefined;
    if (base && !isFiat(base)) assets.add(base);
    if (!isFiat(t.currency)) assets.add(t.currency.toUpperCase());
  }
  const first = [...dates].sort()[0]!;
  const last = [...dates].sort().at(-1)!;
  const closes = new Map<string, Map<string, number>>();
  for (const a of assets) {
    if (isStablecoin(a)) continue;
    try {
      closes.set(a, await dailyCloses(a, first, last));
    } catch (e) {
      notes.push(`${a}: no USDT price history (${(e as Error).message}) — the portfolio value omits it`);
    }
  }
  notes.push(
    "crypto portfolio valued at each asset's daily close (USDT pair, ECB USD rate) on the disposal day — the law asks for the value at the moment of the disposal: keep the platforms' statements",
  );
  const value = (date: string, tx?: Transaction) => {
    const h = cryptoHoldings(txs, envelopes, tx);
    const usd = fx("USD", date);
    if (usd === undefined) return undefined;
    let total = 0;
    for (const [a, q] of h) {
      if (q <= 0) continue;
      if (isStablecoin(a)) {
        total += q * (a.startsWith("EUR") ? (fx("EUR", date) ?? 1) : usd);
        continue;
      }
      const m = closes.get(a);
      if (!m) return undefined;
      const px = closeAt(m, date);
      if (px === undefined) return undefined;
      total += q * px * usd;
    }
    return total;
  };
  return { value, notes };
}

/** Today's price of each symbol in its own currency, with the listings read; failures are named. */
export async function currentPrices(
  symbols: readonly string[],
): Promise<{ prices: Record<string, number>; instruments: Map<string, Instrument>; notes: string[] }> {
  const prices: Record<string, number> = {};
  const instruments = new Map<string, Instrument>();
  const notes: string[] = [];
  for (const s of symbols) {
    try {
      const r = await resolveSymbol(s);
      prices[s.toUpperCase()] = (await getQuote(r)).price;
      instruments.set(s, r.instrument);
    } catch (e) {
      notes.push(`${s}: no price (${(e as Error).message})`);
    }
  }
  return { prices, instruments, notes };
}

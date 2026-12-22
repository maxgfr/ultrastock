// US stock and ETF option chains from the API behind nasdaq.com — keyless,
// unofficial, delayed — read when CBOE refuses its own:
//
//   /api/quote/<SYM>/option-chain?assetclass=stocks|etf&limit=…&fromdate=all&…
//
// One answer holds every listed strike with bid, ask, last, volume and open
// interest for the call and the put. It sends no implied volatility and no
// greeks. The volatility is inverted here from each two-sided mid, against the
// share price of the same moment: outside the regular session that is the last
// regular close, never the overnight price, which the options have not seen.
import { impliedVol } from "../../analytics/options.js";
import { localTimeToUtc, MARKETS, marketHours } from "../../core/calendar.js";
import { parseLooseNumber } from "../../core/csv.js";
import { clockNow, fetchJson } from "../../core/net.js";
import { treasuryCurve } from "../macro/treasury.js";
import { regularSessionPrice, resolveNasdaq, SOURCE } from "../nasdaq.js";
import { ProviderError } from "../types.js";
import { parseOccSymbol } from "./cboe.js";
import type { OptionChain, OptionContract } from "./chain.js";

const YEAR = 365 * 86_400_000;
/** Above any chain seen (NDX: 7,210 rows); a longer one is refused, not cut. */
const MAX_ROWS = 20_000;

interface Row {
  strike?: string | null;
  drillDownURL?: string | null;
  [column: string]: unknown;
}

interface Answer {
  data?: { totalRecord?: number; table?: { rows?: Row[] | null } | null } | null;
}

/** ".../nvda--261223c00070000" → the OCC call symbol "NVDA261223C00070000". */
const occCall = (url: string | null | undefined): string | undefined => {
  const m = /\/([a-z0-9.]+?)-+(\d{6})c(\d{8})$/i.exec(url ?? "");
  return m ? `${m[1]}${m[2]}C${m[3]}`.toUpperCase() : undefined;
};

/**
 * The rows as contracts, a call and a put each. "--" is no quote, no trade, or no open interest. A strike that names no
 * contract is refused: left out, its open interest would be missing from totals given as the whole chain's.
 */
export function parseNasdaqOptions(rows: readonly Row[]): OptionContract[] {
  const out: OptionContract[] = [];
  const strikes = rows.filter((r) => r.strike !== null && r.strike !== undefined && r.strike !== "");
  const unnamed = strikes.filter((r) => !parseOccSymbol(occCall(r.drillDownURL) ?? ""));
  if (unnamed.length)
    throw new ProviderError(
      SOURCE,
      `the option chain came incomplete: ${unnamed.length} of ${strikes.length} strikes name no contract (${unnamed
        .slice(0, 5)
        .map((r) => r.strike)
        .join(", ")}${unnamed.length > 5 ? "…" : ""})`,
    );
  for (const r of rows) {
    const call = occCall(r.drillDownURL);
    const occ = call ? parseOccSymbol(call) : undefined;
    if (!call || !occ) continue;
    for (const [side, right] of [
      ["c", "call"],
      ["p", "put"],
    ] as const) {
      const n = (column: string) => parseLooseNumber(r[`${side}_${column}`] as string | undefined);
      const [bid, ask, last] = [n("Bid"), n("Ask"), n("Last")];
      out.push({
        ...occ,
        right,
        contract: right === "call" ? call : call.replace(/C(\d{8})$/, "P$1"),
        ...(bid !== undefined ? { bid } : {}),
        ...(ask !== undefined ? { ask } : {}),
        ...(last !== undefined ? { last } : {}),
        openInterest: n("Openinterest") ?? 0,
        volume: n("Volume") ?? 0,
      });
    }
  }
  return out;
}

/** The whole chain of a US stock or ETF, its implied volatilities computed. `rate` is a fraction; without it, the Treasury's 3-month yield. */
export async function nasdaqChain(symbol: string, opts: { rate?: number; now?: Date } = {}): Promise<OptionChain> {
  const instrument = await resolveNasdaq(symbol);
  const sym = instrument.symbol;
  if (instrument.kind === "index") throw new ProviderError(SOURCE, `index options are not read from Nasdaq (${sym})`);
  const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(sym)}/option-chain?assetclass=${instrument.kind === "etf" ? "etf" : "stocks"}&limit=${MAX_ROWS}&fromdate=all&todate=undefined&excode=oprac&callput=callput&money=all&type=all`;
  const res = await fetchJson<Answer>(url, { headers: { referer: "https://www.nasdaq.com/" }, timeoutMs: 60_000 });
  const total = res.data?.data?.totalRecord;
  const rows = res.data?.data?.table?.rows ?? [];
  if (!res.ok || total === undefined)
    throw new ProviderError(
      SOURCE,
      `no option chain for ${sym} (${res.status}${res.error ? `, ${res.error}` : ""}) — whether it has any is unknown`,
      res.status,
    );
  if (total === 0) throw new ProviderError(SOURCE, `Nasdaq lists no options on ${sym}`, 404);
  if (rows.length < total) throw new ProviderError(SOURCE, `the option chain of ${sym} came cut short: ${rows.length} of ${total} rows`);
  const contracts = parseNasdaqOptions(rows);
  if (!contracts.length) throw new ProviderError(SOURCE, `the option chain of ${sym} holds no readable contract`);

  const spot = await regularSessionPrice(instrument);
  const notes = [
    `Nasdaq's delayed chain (unofficial), measured against ${spot.price} USD: ${spot.closed ? `the regular close of ${spot.at.slice(0, 10)}, when these options were last quoted` : "the last sale"}`,
    "premiums per share; one contract is usually 100 shares",
  ];
  let rate = opts.rate;
  let basis = "as given";
  if (rate === undefined)
    try {
      const p = (await treasuryCurve(opts.now ?? clockNow())).points.find((x) => x.key === "US.rates.ust.3M");
      if (typeof p?.value === "number") [rate, basis] = [p.value / 100, `the US Treasury 3-month yield of ${p.asOf}`];
    } catch {
      // Said below: no rate, no volatility.
    }
  const lacks = "Nasdaq sends no implied volatility and no greeks";
  if (rate === undefined) notes.push(`${lacks}, and none is computed: the risk-free rate could not be read`);
  else {
    let priced = 0;
    for (const c of contracts) {
      if (!c.bid || !c.ask || c.ask < c.bid) continue;
      const close = localTimeToUtc(c.expiry, marketHours("XNYS", Number(c.expiry.slice(0, 4))).close, MARKETS.XNYS.timeZone);
      const t = (close.getTime() - Date.parse(spot.at)) / YEAR;
      const vol = impliedVol(c.right, (c.bid + c.ask) / 2, { spot: spot.price, strike: c.strike, t, r: rate });
      if (vol === undefined) continue;
      c.iv = vol * 100;
      priced++;
    }
    notes.push(
      `${lacks}: the volatility of ${priced} of ${contracts.length} contracts is computed here (Black–Scholes on the bid/ask mid, r = ${Number((rate * 100).toFixed(3))} %, ${basis}; no dividend, no early exercise); the others have no two-sided quote or one no volatility explains, and count in no volatility or gamma figure`,
    );
  }
  const asOf = spot.at.slice(0, 10);
  return {
    underlying: sym,
    underlyingPrice: spot.price,
    strikeCurrency: "USD",
    premiumCurrency: "USD",
    asOf,
    contracts,
    provenance: { source: SOURCE, url: res.url, fetchedAt: res.fetchedAt, delay: "delayed", official: false, asOf },
    notes,
  };
}

// Portfolio, plans, tickets and paper trading.
import { parsePredictionSymbol, predictionQuote } from "../trading/prediction.js";
import { fixPenceCommand } from "./fix-pence.js";
import { importCommand } from "./import.js";
import { PORTFOLIO_ANALYTICS_ACTIONS, portfolioAnalyticsCommand } from "./portfolio-analytics.js";
import { PORTFOLIO_STORE_ACTIONS, portfolioStoreCommand } from "./portfolio-store.js";
import { resolve } from "node:path";
import { readCurrency, SUBUNITS, toMainUnit } from "../core/currency.js";
import { EvidenceStore } from "../core/evidence.js";
import { clockNow } from "../core/net.js";
import { type Limits, loadProfile } from "../core/profile.js";
import { argList, argValue, type CommandArgs, mapLimit, UsageError } from "../engine.js";
import { printResult as out } from "./emit.js";
import { appendTransactions, type Book, buildBook, readLedger, type Transaction, type TxType, type Valuation, valueBook, xirr } from "../portfolio/ledger.js";
import { checkSplits, UNBOOKED_SPLIT_VALUATION, wrongCounts } from "../portfolio/splits.js";
import { getQuote, resolveSymbol } from "../providers/router.js";
import type { Instrument } from "../providers/types.js";
import {
  breakerState,
  closedTradeResults,
  contributions,
  type EquityPoint,
  INCOMPLETE_VALUATION,
  readEquity,
  recordEquity,
  transfersAcross,
} from "../trading/breaker.js";
import { fxToBase, gateContextFor } from "../trading/context.js";
import { paperRecord, paperSubmit, paperSweep, readiness } from "../trading/paper.js";
import { planTrade, tradeContextMarkdown } from "../trading/plan.js";
import { historicalFx } from "../tax/inputs.js";
import { riskGate } from "../trading/riskgate.js";
import { createTicket, listTickets, loadTicket, recordCheck, transition } from "../trading/tickets.js";

const num = (v: string | undefined, flag: string) => {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new UsageError(`--${flag} takes a number, not "${v}"`);
  return n;
};
const bookOf = (args: CommandArgs) => {
  const b = argValue(args, "book") ?? "real";
  if (b !== "real" && b !== "paper") throw new UsageError("--book is real or paper");
  return b;
};

/** Mark a book to market (quotes and ECB rates) and record an equity snapshot (only when every position is priced). */
export async function markBook(book: string) {
  const profile = loadProfile();
  if (!profile) throw new Error("no profile: run `ultrastock profile init --jurisdiction <CC>` first");
  const now = clockNow();
  const txs = readLedger(book);
  const b = buildBook(txs);
  const held = b.positions.filter((p) => p.quantity > 0);
  const prices: Record<string, number> = {};
  const sources: Record<string, string> = {};
  const notes: string[] = [];
  const instruments = new Map<string, Instrument>();
  const quoteCurrency: Record<string, string> = {};
  await mapLimit([...new Set(held.map((p) => p.symbol))], 4, async (s) => {
    try {
      if (parsePredictionSymbol(s)) {
        const q = await predictionQuote(s);
        prices[s] = q.price;
        quoteCurrency[s] = q.instrument.currency;
        sources[s] = "prediction-market";
      } else {
        const r = await resolveSymbol(s);
        const q = await getQuote(r, now);
        instruments.set(s, r.instrument);
        prices[s] = q.price;
        // A crypto pair may be answered by another book (dollars for a dollar coin): its own currency, not the one asked for.
        quoteCurrency[s] = (q.instrument ?? r.instrument).currency;
        sources[s] = q.provenance.source;
      }
    } catch (e) {
      notes.push(`could not price ${s}: ${(e as Error).message}`);
    }
  });
  const fx = await fxToBase([...held.map((p) => p.currency), ...Object.values(quoteCurrency), ...b.cash.map((c) => c.currency)], profile.baseCurrency);
  const splits = await checkSplits(txs, instruments, book, now);
  const v = valueBook(b, prices, fx.rates, profile.baseCurrency, { quoteCurrency, wrongCount: wrongCounts(splits.unbooked) });
  for (const p of v.positions)
    if ((quoteCurrency[p.symbol] ?? p.currency) !== p.currency)
      notes.push(`${p.symbol} in ${p.account}: quoted in ${quoteCurrency[p.symbol]}, booked in ${p.currency} — its price is converted at today's rates`);
  for (const p of v.positions)
    if (readCurrency(p.currency).sub || (Object.values(SUBUNITS).some((s) => s.currency === p.currency) && p.price && p.averageCost / p.price > 50))
      notes.push(
        `${p.symbol} in ${p.account}: an average cost of ${p.averageCost.toFixed(2)} ${p.currency} looks booked in a hundredth of its currency — \`ultrastock portfolio fix-pence --book ${book}\` checks it`,
      );
  notes.push(...splits.notes);
  // A valuation that left a position (or a rate) out is not what the book was worth: the breaker would take it for a
  // loss, then measure the next day from it. No point is recorded then.
  if (splits.unbooked.length) notes.push(UNBOOKED_SPLIT_VALUATION);
  else if (v.missing.length) notes.push(INCOMPLETE_VALUATION);
  // Never on a fixture's clock: recordEquity writes on the wall clock only, and the notes say so.
  else if (
    v.totalBase > 0 &&
    !recordEquity(
      book,
      v.totalBase,
      now,
      contributions(txs, fx.rates, profile.baseCurrency, (m) => notes.push(m)),
    )
  )
    notes.push("replaying or recording a fixture: the equity curve is not written");
  return {
    profile,
    txs,
    book: b,
    valued: v,
    fxRates: fx.rates,
    unbooked: splits.unbooked,
    sources,
    notes: [...notes, ...fx.notes, ...v.missing.map((m) => `missing ${m}`)],
    now,
  };
}

/** How `bookPerformance` converts a deposit or a withdrawal: units of `base` per one unit of a currency on a date, and how the rates were read. */
export interface FlowRates {
  base: string;
  rate: (currency: string, date: string) => number | undefined;
  notes: string[];
}

const isFlow = (t: Transaction) => t.type === "deposit" || t.type === "withdrawal";

/**
 * The ECB rate of each deposit's and withdrawal's own date (the tax engine's
 * `historicalFx`), read once for `bookPerformance`. A book funded in its base
 * currency only sends no request. Never throws: a read that fails (offline, a
 * fixture without it) leaves the lookup empty and says why, and the XIRR is
 * then not computed — never computed on amounts taken as base currency.
 */
export async function flowRates(txs: readonly Transaction[], base: string, now: Date): Promise<FlowRates> {
  // Deposits, withdrawals, and transfers in with a price (one from outside counts at its value).
  const flows = txs.filter((t) => isFlow(t) || (t.type === "transfer-in" && t.price !== undefined));
  const foreign = [...new Set(flows.map((t) => t.currency.toUpperCase()))].filter((c) => c !== base);
  if (!foreign.length) return { base, rate: () => undefined, notes: [] };
  const from = flows.map((t) => t.date.slice(0, 10)).sort()[0]!;
  try {
    const { fx, notes } = await historicalFx(base, foreign, from, now.toISOString().slice(0, 10));
    return { base, rate: fx, notes };
  } catch (e) {
    return { base, rate: () => undefined, notes: [`ECB rates for ${foreign.join(", ")} unavailable (${(e as Error).message.split("\n")[0]})`] };
  }
}

/**
 * The `perf` figures of a book valued at `totalBase` now: the money-weighted
 * return (XIRR) on its deposits and withdrawals, each converted to the base
 * currency at the rate of its own date (`fx`), the realised P&L (average
 * cost) and the dividends — summed across currencies, as `perf` prints them,
 * and per currency — and the circuit breaker read on `curve`. Pure: the
 * caller reads the rates and decides which equity curve it reads, and nothing
 * is written here. A flow without a rate leaves the XIRR undefined, with a
 * note naming it: a return computed on a wrong amount is worse than none. So
 * does a book whose value is not known (`totalBase` undefined).
 */
export function bookPerformance(
  txs: readonly Transaction[],
  book: Book,
  totalBase: number | undefined,
  curve: readonly EquityPoint[],
  limits: Limits,
  now: Date,
  fx: FlowRates,
) {
  const xirrNotes = [...fx.notes];
  const flows: Array<{ date: string; amount: number }> = [];
  const missing = new Set<string>();
  for (const t of txs.filter(isFlow)) {
    const date = t.date.slice(0, 10);
    const currency = t.currency.toUpperCase();
    const rate = currency === fx.base ? 1 : fx.rate(currency, date);
    if (rate === undefined) missing.add(`${currency} on ${date}`);
    else flows.push({ date, amount: -(t.amount ?? 0) * rate });
  }
  // A transfer between two of the user's accounts moves nothing in or out of the book. One from outside with a price
  // brought that value in: a contribution, like a deposit of it.
  const across = transfersAcross(txs);
  let unpriced = false;
  for (const { t, units } of across.in) {
    if (t.price === undefined) {
      unpriced = true;
      continue;
    }
    const date = t.date.slice(0, 10);
    const currency = t.currency.toUpperCase();
    const rate = currency === fx.base ? 1 : fx.rate(currency, date);
    if (rate === undefined) missing.add(`${currency} on ${date}`);
    else flows.push({ date, amount: -units * t.price * rate });
  }
  if (missing.size)
    xirrNotes.push(`XIRR not computed: no ${fx.base} rate for ${[...missing].join(", ")} — taking those amounts as ${fx.base} would give a wrong return`);
  if (unpriced)
    xirrNotes.push(
      "transfers in from outside without a price are not counted as contributions: the value they brought reads as return, so the XIRR overstates it (give them a price to count them)",
    );
  if (across.out.length)
    xirrNotes.push("transfers out to outside are not counted as withdrawals: the value they took out reads as a loss, so the XIRR understates it");
  if (totalBase === undefined) xirrNotes.push("XIRR not computed: what the book is worth today is not known (see what is missing)");
  else flows.push({ date: now.toISOString().slice(0, 10), amount: totalBase });
  const byCurrency: Record<string, { realized: number; dividends: number }> = {};
  for (const p of book.positions) {
    const c = (byCurrency[p.currency] ??= { realized: 0, dividends: 0 });
    c.realized += p.realizedPmp;
    c.dividends += p.dividends;
  }
  return {
    xirr: missing.size || totalBase === undefined ? undefined : xirr(flows),
    xirrNotes,
    realized: book.positions.reduce((s, p) => s + p.realizedPmp, 0),
    dividends: book.positions.reduce((s, p) => s + p.dividends, 0),
    byCurrency,
    breaker: breakerState(curve, closedTradeResults(txs), limits, now),
  };
}

type Marked = Awaited<ReturnType<typeof markBook>>;

/** The totals of a valuation, only when they are whole: a sum with a line or a rate left out is not what the book is worth. */
function knownTotals(v: Valuation): { total?: number; cash?: number; missing: string[] } {
  return {
    ...(v.missing.length ? {} : { total: v.totalBase }),
    ...(v.missing.some((m) => m.endsWith("(cash)")) ? {} : { cash: v.cashBase }),
    missing: v.missing,
  };
}

const totalText = (total: number | undefined, missing: readonly string[], currency: string) =>
  total === undefined ? `total not known (missing ${missing.join(", ")})` : `total ${total.toFixed(2)} ${currency}`;

/** The run a marked book's figures are registered in, and the provenance they share. */
function ledgerEvidence(dir: string, book: string, m: Marked) {
  const fetchedAt = m.now.toISOString();
  return {
    store: EvidenceStore.open(resolve(dir), { subject: `portfolio:${book}` }),
    base: { source: "ultrastock-ledger", fetchedAt, asOf: fetchedAt.slice(0, 10), official: false },
  };
}

const addTotal = (store: EvidenceStore, base: ReturnType<typeof ledgerEvidence>["base"], book: string, total: number, unit: string) =>
  store.add({ ...base, key: `PORTFOLIO.${book}.total`, label: `portfolio total (${book} book)`, value: Number(total.toFixed(2)), unit });

export async function portfolioCommand(args: CommandArgs, asJson: boolean): Promise<void> {
  const [sub = "show", ...rest] = args.positional;
  const book = bookOf(args);
  if (sub === "import") return importCommand(args, asJson);
  if (sub === "fix-pence") return fixPenceCommand(args, asJson, book);
  if ((PORTFOLIO_STORE_ACTIONS as readonly string[]).includes(sub)) return portfolioStoreCommand(args, asJson, markBook);
  if ((PORTFOLIO_ANALYTICS_ACTIONS as readonly string[]).includes(sub)) return portfolioAnalyticsCommand(args, asJson);
  if (sub === "deposit" || sub === "withdraw") {
    const [account, amountRaw] = rest;
    const amount = num(amountRaw, "amount");
    if (!account || amount === undefined || amount <= 0)
      throw new UsageError(`usage: ultrastock portfolio ${sub} <account> <amount> [--currency EUR] [--date YYYY-MM-DD] [--book real|paper]`);
    const { currency, sub: subUnit } = readCurrency(argValue(args, "currency") ?? loadProfile()?.baseCurrency ?? "EUR");
    const moved = subUnit ? toMainUnit(amount, subUnit) : amount;
    const r = await appendTransactions(
      [
        {
          date: argValue(args, "date") ?? clockNow().toISOString().slice(0, 10),
          type: sub === "deposit" ? "deposit" : "withdrawal",
          account,
          amount: sub === "deposit" ? moved : -moved,
          currency,
          origin: "manual",
        },
      ],
      book,
    );
    return out(asJson, r, `${r.added.length ? "recorded" : "already recorded"}: ${sub} ${amount} on ${account} (${book} book)`);
  }
  if (sub === "add") {
    // portfolio add buy|sell|dividend|fee|interest|tax|split --account … --symbol … --quantity … --price … --amount … --fee … --currency … --date …
    const type = rest[0] as TxType | undefined;
    const types: TxType[] = ["buy", "sell", "dividend", "fee", "interest", "tax", "split", "transfer-in", "transfer-out"];
    if (!type || !types.includes(type))
      throw new UsageError(
        `usage: ultrastock portfolio add ${types.join("|")} --account <id> [--symbol] [--quantity] [--price] [--amount] [--fee] [--currency] [--date] [--book]`,
      );
    const account = argValue(args, "account");
    if (!account) throw new UsageError("--account is required");
    const { currency, sub: subUnit } = readCurrency(argValue(args, "currency") ?? loadProfile()?.baseCurrency ?? "EUR");
    const money = (k: string) => {
      const x = num(argValue(args, k), k);
      return x !== undefined && subUnit ? toMainUnit(x, subUnit) : x;
    };
    const r = await appendTransactions(
      [
        {
          date: argValue(args, "date") ?? clockNow().toISOString().slice(0, 10),
          type,
          account,
          symbol: argValue(args, "symbol")?.toUpperCase(),
          quantity: num(argValue(args, "quantity"), "quantity"),
          price: money("price"),
          amount: money("amount"),
          fee: money("fee"),
          currency,
          origin: "manual",
        },
      ],
      book,
    );
    return out(
      asJson,
      r,
      `${r.added.length ? "recorded" : "already recorded"}: ${type} on ${account} (${book} book)${subUnit ? `; amounts given in ${subUnit.name}, divided by ${subUnit.per} and booked in ${currency}` : ""}`,
    );
  }
  if (sub === "show") {
    const m = await markBook(book);
    const { total, cash, missing } = knownTotals(m.valued);
    const dir = argValue(args, "out");
    if (dir) {
      const { store, base } = ledgerEvidence(dir, book, m);
      if (total !== undefined) addTotal(store, base, book, total, m.profile.baseCurrency);
      if (cash !== undefined)
        store.add({
          ...base,
          key: `PORTFOLIO.${book}.cash`,
          label: `cash (${book} book)`,
          value: Number(cash.toFixed(2)),
          unit: m.profile.baseCurrency,
        });
      for (const p of m.valued.positions) {
        if (p.valueBase !== undefined)
          store.add({
            ...base,
            key: `PORTFOLIO.${book}.${p.account}.${p.symbol}.value`,
            label: `${p.symbol} position value (${p.account})`,
            value: Number(p.valueBase.toFixed(2)),
            unit: m.profile.baseCurrency,
          });
        if (p.weightPct !== undefined)
          store.add({
            ...base,
            key: `PORTFOLIO.${book}.${p.account}.${p.symbol}.weight`,
            label: `${p.symbol} weight (${p.account})`,
            value: Number(p.weightPct.toFixed(4)),
            unit: "%",
          });
        if (p.unrealizedPct !== undefined)
          store.add({
            ...base,
            key: `PORTFOLIO.${book}.${p.account}.${p.symbol}.unrealizedPct`,
            label: `${p.symbol} unrealised gain vs average cost (${p.account})`,
            value: Number(p.unrealizedPct.toFixed(4)),
            unit: "%",
          });
      }
      store.save();
    }
    const lines = [
      `${book} book — ${totalText(total, missing, m.profile.baseCurrency)}, cash ${cash?.toFixed(2) ?? "not known"}`,
      ...m.valued.positions.map(
        (p) =>
          `  ${p.account.padEnd(10)} ${p.symbol.padEnd(10)} ${String(p.quantity).padStart(12)} @ avg ${p.averageCost.toFixed(4)} ${p.currency}  last ${p.price ?? "?"}  ${p.unrealizedPct !== undefined ? `${p.unrealizedPct >= 0 ? "+" : ""}${p.unrealizedPct.toFixed(2)} %` : ""}  weight ${p.weightPct?.toFixed(2) ?? "?"} %`,
      ),
      ...m.book.cash.map((c) => `  ${c.account.padEnd(10)} cash ${c.currency} ${c.amount.toFixed(2)}`),
      ...m.notes.map((n) => `  note: ${n}`),
    ];
    return out(
      asJson,
      { book, total, cash, ...(missing.length ? { missing } : {}), positions: m.valued.positions, cashByAccount: m.book.cash, notes: m.notes },
      lines.join("\n"),
    );
  }
  if (sub === "perf") {
    const m = await markBook(book);
    const { total, missing } = knownTotals(m.valued);
    const rates = await flowRates(m.txs, m.profile.baseCurrency, m.now);
    const { xirr: irr, xirrNotes, byCurrency, breaker: br } = bookPerformance(m.txs, m.book, total, readEquity(book), m.profile.limits, m.now, rates);
    const dir = argValue(args, "out");
    if (dir) {
      const { store, base } = ledgerEvidence(dir, book, m);
      if (total !== undefined) addTotal(store, base, book, total, m.profile.baseCurrency);
      if (irr !== undefined)
        store.add({
          ...base,
          key: `PORTFOLIO.${book}.xirr`,
          label: `money-weighted return a year, XIRR (${book} book)`,
          value: Number((irr * 100).toFixed(4)),
          unit: "%",
        });
      store.save();
    }
    // A sale after a split the ledger misses is measured against the old cost: no result is given until it is booked.
    // Results in two currencies have no sum: each is given in its own.
    const currencies = m.unbooked.length ? [] : Object.entries(byCurrency);
    if (!m.unbooked.length && !currencies.length) currencies.push([m.profile.baseCurrency, { realized: 0, dividends: 0 }]);
    const results = {
      ...(currencies.length === 1 ? currencies[0]![1] : {}),
      ...(m.unbooked.length ? {} : { byCurrency }),
    };
    return out(
      asJson,
      { book, xirr: irr, xirrNotes, ...results, breaker: br, total, ...(missing.length ? { missing } : {}), notes: m.notes },
      [
        `${book} book — ${totalText(total, missing, m.profile.baseCurrency)}`,
        `  money-weighted return (XIRR) ${irr === undefined ? `n/a (${xirrNotes.length ? "see the notes" : "needs deposits and time"})` : `${(irr * 100).toFixed(2)} % a year`}`,
        ...xirrNotes.map((n) => `  note: ${n}`),
        ...currencies.map(([c, x]) => `  realised (average cost) ${x.realized.toFixed(2)} ${c}, dividends ${x.dividends.toFixed(2)} ${c}`),
        ...(m.unbooked.length ? ["  realised results not given: a split is missing from the ledger (see the notes)"] : []),
        `  circuit breaker: ${br.tripped ? `TRIPPED — ${br.reason} (until ${br.until})` : "not tripped"}; drawdown ${br.drawdownPct?.toFixed(2) ?? "?"} %, size multiplier ${br.sizeMultiplier}`,
        ...m.notes.map((n) => `  note: ${n}`),
      ].join("\n"),
    );
  }
  throw new UsageError("usage: ultrastock portfolio show|perf|deposit|withdraw|add|import|fix-pence|db|track|history|news [--book real|paper]");
}

export async function planCommand(args: CommandArgs, asJson: boolean): Promise<void> {
  const sym = args.positional[0];
  if (!sym)
    throw new UsageError("usage: ultrastock plan <symbol> --account <id> [--entry n] [--stop n] [--target a,b] [--venue paper] [--ticket] [--out <dir>]");
  const account = argValue(args, "account");
  if (!account) throw new UsageError("--account names the envelope the order would go to (a profile envelope id, e.g. pea or ibkr)");
  const targets = argList(args, "target").map((t) => num(t, "target")!);
  const p = await planTrade({
    symbol: sym,
    account,
    entry: num(argValue(args, "entry"), "entry"),
    stop: num(argValue(args, "stop"), "stop"),
    targets: targets.length ? targets : undefined,
    venue: argValue(args, "venue") ?? "paper",
  });
  const dir = argValue(args, "out");
  if (dir) {
    const store = EvidenceStore.open(resolve(dir), { subject: p.symbol });
    const base = { source: "ultrastock-plan", fetchedAt: clockNow().toISOString(), official: false, asOf: clockNow().toISOString().slice(0, 10) };
    const k = `${p.symbol}.plan`;
    store.add({ ...base, key: `${k}.entry`, label: `${p.symbol} planned entry (limit)`, value: p.entry, unit: p.currency });
    store.add({ ...base, key: `${k}.stop`, label: `${p.symbol} planned stop`, value: p.stop, unit: p.currency, formula: p.stopMethod });
    p.targets.forEach((t, i) =>
      store.add({ ...base, key: `${k}.target${i + 1}`, label: `${p.symbol} target ${i + 1} (${p.rewardRisk[i]!.toFixed(1)}R)`, value: t, unit: p.currency }),
    );
    store.add({ ...base, key: `${k}.quantity`, label: `${p.symbol} planned quantity`, value: p.quantity, unit: "units", formula: p.sizingReasons.join("; ") });
    // A share of a portfolio whose value is not known is no figure to cite.
    const known = !p.gate.checks.some((c) => c.code === "BOOK_UNVERIFIED");
    if (known && p.riskPct !== undefined)
      store.add({ ...base, key: `${k}.riskPct`, label: `${p.symbol} risk to the stop, % of the portfolio`, value: Number(p.riskPct.toFixed(4)), unit: "%" });
    if (known)
      store.add({
        ...base,
        key: `${k}.positionPct`,
        label: `${p.symbol} position size, % of the portfolio`,
        value: Number(p.positionPct.toFixed(4)),
        unit: "%",
      });
    store.add({ ...base, key: `${k}.verdict`, label: `${p.symbol} plan verdict`, value: p.verdict });
    store.save();
  }
  let ticketId: string | undefined;
  if (args.bools.has("ticket")) {
    if (p.quantity <= 0) throw new Error(`no ticket: ${p.verdict} — the size is zero (${p.sizingReasons.at(-1)})`);
    const t = createTicket(p.order, { run: dir ? resolve(dir) : undefined, note: `plan: stop ${p.stopMethod}; targets ${p.targets.join(", ")}` });
    await recordCheck(t.id, p.gate);
    ticketId = t.id;
  }
  out(
    asJson,
    { ...p, ticket: ticketId },
    `${tradeContextMarkdown(p)}${ticketId ? `ticket ${ticketId}: ${p.gate.verdict === "pass" ? "checked — `ultrastock paper submit` executes it on paper" : "blocked by the risk gate"}\n` : ""}`,
  );
}

export async function ticketCommand(args: CommandArgs, asJson: boolean): Promise<void> {
  const [sub = "list", id] = args.positional;
  if (sub === "list") {
    const status = argValue(args, "status");
    const ts = listTickets((t) => !status || t.status === status);
    return out(
      asJson,
      ts,
      ts
        .map(
          (t) =>
            `${t.id}  ${t.status.padEnd(9)} ${t.order.side} ${t.order.quantity} ${t.order.symbol} @ ${t.order.price} stop ${t.order.stop ?? "-"} (${t.order.venue}, ${t.order.account})`,
        )
        .join("\n") || "no tickets",
    );
  }
  if (!id) throw new UsageError(`usage: ultrastock ticket ${sub} <ticket-id>`);
  if (sub === "show") {
    const t = loadTicket(id);
    return out(asJson, t, JSON.stringify(t, null, 2));
  }
  if (sub === "check") {
    const t = loadTicket(id);
    const built = await gateContextFor(t.order, { ticketId: id });
    const gate = riskGate(t.order, built.ctx);
    const after = await recordCheck(id, gate);
    if (gate.verdict !== "pass") process.exitCode = 1;
    return out(
      asJson,
      { ticket: after, notes: built.notes },
      [
        `${id}: ${after.status}`,
        ...gate.checks.map((c) => `  ${c.status.toUpperCase()} ${c.code}: ${c.reason}`),
        ...built.notes.map((n) => `  note: ${n}`),
      ].join("\n"),
    );
  }
  if (sub === "cancel") {
    // A submitted order is cancelled at its venue (`broker cancel`); a closed ticket has nothing left to cancel.
    const after = await transition(
      id,
      "cancelled",
      "cancelled by the user",
      undefined,
      undefined,
      ["draft", "checked", "blocked", "working"],
      (status) => `ticket ${id} is ${status}: nothing to cancel`,
    );
    return out(asJson, after, `${id}: cancelled`);
  }
  throw new UsageError("usage: ultrastock ticket list|show|check|cancel [<ticket-id>]");
}

export async function paperCommand(args: CommandArgs, asJson: boolean): Promise<void> {
  const [sub = "book", id] = args.positional;
  if (sub === "submit") {
    if (!id) throw new UsageError("usage: ultrastock paper submit <ticket-id>");
    const r = await paperSubmit(id, clockNow());
    return out(
      asJson,
      r,
      r.outcome.kind === "fill"
        ? `${id}: filled ${r.outcome.fill.quantity} at ${r.outcome.fill.price} (fee ${r.outcome.fill.fee.toFixed(2)}) — ${r.outcome.fill.method}${r.outcome.note ? `\n  note: ${r.outcome.note}` : ""}`
        : `${id}: working — ${r.outcome.reason}`,
    );
  }
  if (sub === "sweep") {
    const r = await paperSweep(clockNow());
    return out(asJson, r, r.map((x) => `${x.id}: ${x.result}`).join("\n") || "no working paper orders");
  }
  if (sub === "readiness") {
    // What the live gate measures: paper tickets' fills only, on the wall clock (a fixture's clock is the recording's).
    const rec = paperRecord(readLedger("paper"), listTickets());
    const r = readiness(closedTradeResults(rec.txs), readEquity("paper"), rec.first, new Date());
    return out(
      asJson,
      { ...r, excluded: rec.excluded },
      [
        `ready for real money: ${r.ready ? "YES (a necessary condition, not a sufficient one)" : "not yet"}`,
        ...r.criteria.map((c) => `  ${c.pass ? "ok  " : "TODO"} ${c.reason}`),
        ...(rec.excluded.length
          ? ["measured on the fills of paper tickets only (`paper submit`, `paper sweep`):", ...rec.excluded.map((e) => `  - ${e}`)]
          : []),
      ].join("\n"),
    );
  }
  if (sub === "book") return portfolioCommand({ ...args, positional: ["show"], values: { ...args.values, book: "paper" } }, asJson);
  throw new UsageError("usage: ultrastock paper book|submit <ticket>|sweep|readiness");
}

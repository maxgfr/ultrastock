// The risk gate: a deterministic set of rules every order passes before it can
// become a ticket that executes, on paper or for real. It does not judge the
// idea — the analysis did that — it judges the ORDER against the investor's own
// limits (the profile), what they already hold (the book, pending orders
// included), the circuit breaker, the data's freshness and the jurisdiction.
//
// Every check runs and reports PASS, WARN or BLOCK with a reason and a code; one
// BLOCK blocks the order. Orders that only REDUCE risk (selling what is held)
// pass the breaker, the caps and the profile's exclusions (crypto, options,
// prediction markets, the exclusion list — what never to BUY): getting out
// must always be possible. The same holds for the jurisdiction: a rule that is
// unknown, stale or even blocked for what is held (a US-domiciled ETF, a
// prediction market's contracts) gives a WARNING on the sell, never a block;
// a buy stays fail-closed.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { contentHash } from "../engine.js";
import { ruleFact, ruleWhy } from "../core/jurisdiction.js";
import { homeDir } from "../core/paths.js";
import type { Profile } from "../core/profile.js";

export interface Order {
  account: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  /** Limit price (or the reference price of a market order). */
  price: number;
  orderType: "limit" | "market";
  currency: string;
  /** Protective stop (required for a buy). */
  stop?: number;
  assetKind: "equity" | "etf" | "index" | "crypto" | "fund" | "option" | "prediction";
  /** For ETFs: the fund's domicile country (a US-domiciled one passes only where the researched rule allows it). */
  domicile?: string;
  sector?: string;
  venue: string;
}

export interface GateContext {
  profile: Profile;
  /** Total portfolio value in the base currency: only what could be valued when `unverified` names something. */
  equityBase: number;
  /** What the portfolio's value rests on and could not be established (a price, a rate, a split not booked): no new risk is measured on it. */
  unverified?: string[];
  /** Held symbols whose splits since the purchase could not be read. */
  splitsUnread?: string[];
  /** Cash available in the base currency (all accounts). */
  cashBase: number;
  /** Order currency → base currency rate. */
  fxToBase: number;
  /** Current value in base of the position in this symbol (all accounts). */
  positionValueBase: number;
  /** Units held of this symbol in this account. */
  heldQuantity: number;
  /** The order's sector, when the order does not name one (looked up for the gate). */
  sector?: string;
  /** Value in base of the open positions and pending buys in the order's sector. */
  sectorValueBase?: number;
  /** Other held or pending symbols whose sector could not be looked up: left out of `sectorValueBase`. */
  sectorUnknown?: string[];
  cryptoValueBase: number;
  /** Symbols currently held, plus pending buys. */
  openSymbols: string[];
  /** Pending (approved, not yet filled) buys: value in base per symbol. */
  pendingBuysBase: Record<string, number>;
  ordersToday: number;
  /** Last trade price and when it was observed. */
  lastPrice: number;
  quoteAt: string;
  now: Date;
  /** Oldest acceptable quote for this market, ms (e.g. 15 minutes live, a session for end-of-day data). */
  maxQuoteAgeMs: number;
  /** For a paper order: how old a quote may be with a warning instead of a block (a delayed feed, a closed market). Absent: `maxQuoteAgeMs` blocks. */
  oldestQuoteMs?: number;
  breaker: { tripped: boolean; reason?: string; sizeMultiplier: number };
  /** Event risk inside the planned holding period (earnings, a central-bank decision). */
  events?: string[];
}

export type CheckStatus = "pass" | "warn" | "block";
export interface GateCheck {
  code: string;
  status: CheckStatus;
  reason: string;
}

export interface GateResult {
  verdict: "pass" | "block";
  checks: GateCheck[];
  /** Hash of the normalised order: a ticket stays valid only for exactly this order. */
  fingerprint: string;
  riskReducing: boolean;
  notionalBase: number;
}

export function killSwitchPath(): string {
  return join(homeDir(), "KILL");
}

/** The fingerprint of an order: any change to symbol, side, size, price, stop, account or venue makes a new one. */
export function orderFingerprint(o: Order): string {
  return contentHash(
    JSON.stringify([
      o.account,
      o.venue,
      o.symbol,
      o.side,
      Number(o.quantity.toPrecision(12)),
      Number(o.price.toPrecision(12)),
      o.orderType,
      o.stop ?? null,
      o.currency,
    ]),
  ).slice(0, 24);
}

const pct = (x: number) => `${x.toFixed(2)} %`;
const ageText = (ms: number) =>
  ms < 3 * 3_600_000 ? `${Math.round(ms / 60_000)} min` : ms < 48 * 3_600_000 ? `${Math.round(ms / 3_600_000)} h` : `${Math.round(ms / 86_400_000)} days`;

/** Run every rule. */
export function riskGate(o: Order, c: GateContext): GateResult {
  const checks: GateCheck[] = [];
  const add = (code: string, status: CheckStatus, reason: string) => checks.push({ code, status, reason });
  const L = c.profile.limits;
  const K = c.profile.constraints;
  const notionalBase = o.quantity * o.price * c.fxToBase;
  const riskReducing = o.side === "sell" && o.quantity <= c.heldQuantity + 1e-9;

  if (!(o.quantity > 0) || !(o.price > 0)) add("INVALID", "block", "quantity and price must be positive");

  // 1. Switches and the breaker.
  if (existsSync(killSwitchPath()))
    add("KILL_SWITCH", riskReducing ? "warn" : "block", `the kill switch is on (${killSwitchPath()}) — only risk-reducing orders pass`);
  if (c.breaker.tripped)
    add("BREAKER", riskReducing ? "warn" : "block", `circuit breaker tripped: ${c.breaker.reason ?? "loss limit"} — no new risk until it resets`);
  else if (c.breaker.sizeMultiplier < 1 && !riskReducing)
    add("DRAWDOWN_SIZING", "warn", `in drawdown: sizes are cut to ${(c.breaker.sizeMultiplier * 100).toFixed(0)} % of normal`);

  // 2. Data freshness.
  const age = c.now.getTime() - Date.parse(c.quoteAt);
  if (Number.isFinite(age) && age > c.maxQuoteAgeMs && age <= (c.oldestQuoteMs ?? 0))
    add(
      "DELAYED_QUOTE",
      "warn",
      `the last price is ${ageText(age)} old (a delayed feed, or a closed market): fine to plan on paper, read a live price before a real order`,
    );
  else if (!Number.isFinite(age) || age > c.maxQuoteAgeMs)
    add(
      "STALE_QUOTE",
      "block",
      `the last price is ${Number.isFinite(age) ? ageText(age) : "of unknown age,"} old (limit ${Math.round(c.maxQuoteAgeMs / 60_000)} min) — refresh before ordering`,
    );
  // An end-of-day close is stamped at the end of its day, so today's close is "ahead" of now.
  else add("FRESH_QUOTE", "pass", age < 0 ? "last price is today's close" : `last price ${ageText(age)} old`);
  const band = Math.abs(o.price / c.lastPrice - 1) * 100;
  if (o.orderType === "market") add("MARKET_ORDER", "warn", "a market order accepts any price: prefer a limit inside the spread");
  if (band > 10) add("PRICE_BAND", "block", `the order price is ${pct(band)} away from the last price ${c.lastPrice}: a typo?`);
  else if (band > 2) add("PRICE_BAND", "warn", `the order price is ${pct(band)} away from the last price ${c.lastPrice}`);

  // The facts every limit below is a share of. Not established, the limits are not checked: they block new risk.
  if (c.unverified?.length)
    add(
      "BOOK_UNVERIFIED",
      riskReducing ? "warn" : "block",
      `what the portfolio is worth is not known — missing: ${c.unverified.join("; ")}. ${riskReducing ? "Selling what is held passes" : "No limit measured on it holds: complete the ledger, or check again once it can be read"}`,
    );
  if (c.splitsUnread?.length)
    add(
      "SPLITS_UNREAD",
      riskReducing || o.venue === "paper" ? "warn" : "block",
      `the splits of ${c.splitsUnread.join(", ")} since the purchase could not be read: one the ledger misses would put the portfolio's value out by its ratio${riskReducing || o.venue === "paper" ? "" : " — check the ticket again before a live order"}`,
    );

  // 3. Jurisdiction and the investor's constraints.
  // The rules are the agent's researched conclusions (core/jurisdiction.ts): unresearched, stale or unknown fails closed.
  const j = c.profile.jurisdiction;
  if (o.assetKind === "etf" && o.domicile === "US") {
    const r = ruleFact(j, "us-domiciled-etf");
    if (r.status !== "allowed")
      add(
        "PRIIPS",
        riskReducing ? "warn" : "block",
        `a US-domiciled ETF for a resident of ${j}: retail access is ${r.status} — ${ruleWhy(r, j)}${riskReducing ? "; selling what is held passes" : "; use its UCITS equivalent"}`,
      );
  }
  if (o.assetKind === "prediction") {
    // The contract's own venue decides: blocked → never, not even on paper; otherwise paper only until "allowed" —
    // except Polymarket, which is not even read unless "allowed", so no paper ticket either.
    const venue = /^([A-Z]+):/i.exec(o.symbol)?.[1]?.toLowerCase() ?? o.venue;
    const r = ruleFact(j, venue);
    const why = ruleWhy(r, j);
    // Getting out: selling the contracts held passes whatever the rule now says (it was "allowed" when they were bought,
    // or the research has merely aged out) — said, never blocked.
    if (riskReducing && r.status !== "allowed")
      add("JURISDICTION", "warn", `${venue} is ${r.status} for residents of ${j}: selling what is held passes (getting out must always be possible) — ${why}`);
    else if (r.status === "blocked") add("JURISDICTION", "block", `${venue} is blocked for residents of ${j}: not traded, not even on paper — ${why}`);
    else if (r.status !== "allowed" && venue === "polymarket")
      add("JURISDICTION", "block", `${venue} is ${r.status} for residents of ${j}: not read, not paper-traded — ${why}`);
    else if (o.venue !== "paper" && r.status !== "allowed") add("JURISDICTION", "block", `${venue} is ${r.status} for residents of ${j}: paper only — ${why}`);
    else if (r.status !== "allowed") add("JURISDICTION", "warn", `${venue} is ${r.status} for residents of ${j}: paper only — ${why}`);
  }
  // The constraints say what never to BUY: selling what is held of it is getting out, which must stay possible
  // (a constraint set after the buy, a symbol excluded since) — said, not blocked.
  const exitOnly = (code: string, reason: string) =>
    add(code, riskReducing ? "warn" : "block", riskReducing ? `${reason} — selling what is held reduces it, so it passes` : reason);
  if (o.assetKind === "crypto" && !K.allowCrypto) exitOnly("NO_CRYPTO", "the profile excludes crypto-assets");
  if (o.assetKind === "option" && !K.allowOptions) exitOnly("NO_OPTIONS", "the profile does not allow options");
  if (o.assetKind === "prediction" && !K.allowPredictionMarkets) exitOnly("NO_PREDICTION", "the profile does not allow prediction markets");
  if (o.side === "sell" && !riskReducing && !K.allowShort)
    add("NO_SHORT", "block", `selling ${o.quantity} while holding ${c.heldQuantity}: short selling is not allowed`);
  const excl = K.exclusions.map((e) => e.toLowerCase());
  // The order's sector, else the one the gate looked up: an order rarely names it.
  const sectorOf = o.sector ?? c.sector;
  if (excl.some((e) => e === o.symbol.toLowerCase() || (sectorOf && e === sectorOf.toLowerCase())))
    exitOnly("EXCLUDED", `${o.symbol}${sectorOf ? ` (${sectorOf})` : ""} is on the profile's exclusion list`);

  if (!riskReducing && o.side === "buy") {
    // 4. Risk per trade: a buy needs a stop, and the loss to the stop is capped.
    // A binary contract's loss is bounded by its price: the whole stake is the risk.
    if (o.assetKind === "prediction") {
      const risk = o.quantity * o.price * c.fxToBase;
      const riskPct = (risk / c.equityBase) * 100;
      const allowed = L.riskPerTradePct * c.breaker.sizeMultiplier;
      add(
        "RISK_PER_TRADE",
        riskPct > allowed + 1e-9 ? "block" : "pass",
        `the whole stake ${risk.toFixed(2)} can be lost = ${pct(riskPct)} of the portfolio (limit ${pct(allowed)})`,
      );
    } else if (o.stop === undefined) add("NO_STOP", "block", "no protective stop: a position without a stop has no defined risk");
    else if (o.stop >= o.price) add("STOP_SIDE", "block", `the stop ${o.stop} is not below the entry ${o.price}`);
    else {
      const risk = o.quantity * (o.price - o.stop) * c.fxToBase;
      const riskPct = (risk / c.equityBase) * 100;
      const allowed = L.riskPerTradePct * c.breaker.sizeMultiplier;
      add(
        "RISK_PER_TRADE",
        riskPct > allowed + 1e-9 ? "block" : "pass",
        `loss to the stop ${risk.toFixed(2)} = ${pct(riskPct)} of the portfolio (limit ${pct(allowed)})`,
      );
    }
    // 5. Concentration, pending buys included.
    const pending = c.pendingBuysBase[o.symbol] ?? 0;
    const posPct = ((c.positionValueBase + pending + notionalBase) / c.equityBase) * 100;
    add(
      "POSITION_PCT",
      posPct > L.maxPositionPct + 1e-9 ? "block" : "pass",
      `position after the order ${pct(posPct)} of the portfolio (limit ${pct(L.maxPositionPct)})`,
    );
    const sector = o.sector ?? c.sector;
    if (c.sectorValueBase !== undefined && sector) {
      const secPct = ((c.sectorValueBase + notionalBase) / c.equityBase) * 100;
      const unknown = c.sectorUnknown ?? [];
      if (secPct > L.maxSectorPct + 1e-9) add("SECTOR_PCT", "block", `${sector} after the order ${pct(secPct)} (limit ${pct(L.maxSectorPct)})`);
      // What could not be looked up may be in the same sector: the limit was measured on part of the book only — the
      // same treatment as the order's own unknown sector.
      else if (unknown.length)
        add(
          "SECTOR_PCT",
          o.venue === "paper" ? "warn" : "block",
          `${sector} after the order ${pct(secPct)} at least (limit ${pct(L.maxSectorPct)}): the sector of ${unknown.join(", ")} could not be found, so the limit is not checked on the whole book${o.venue === "paper" ? "" : " — check the ticket again online before a live order"}`,
        );
      else add("SECTOR_PCT", "pass", `${sector} after the order ${pct(secPct)} (limit ${pct(L.maxSectorPct)})`);
    } else if (o.assetKind === "equity")
      // A sector that could not be looked up (offline, a lookup that failed) leaves the limit unchecked: the stored check
      // says so, and real money does not go on an unchecked limit.
      add(
        "SECTOR_PCT",
        o.venue === "paper" ? "warn" : "block",
        `the sector of ${o.symbol} could not be found: the ${pct(L.maxSectorPct)} sector limit is not checked${o.venue === "paper" ? "" : " — check the ticket again online before a live order"}`,
      );
    if (o.assetKind === "crypto") {
      const cPct = ((c.cryptoValueBase + notionalBase) / c.equityBase) * 100;
      add("CRYPTO_PCT", cPct > L.maxCryptoPct + 1e-9 ? "block" : "pass", `crypto after the order ${pct(cPct)} (limit ${pct(L.maxCryptoPct)})`);
    }
    const isNew = !c.openSymbols.includes(o.symbol);
    const count = c.openSymbols.length + (isNew ? 1 : 0);
    add("MAX_POSITIONS", count > L.maxOpenPositions ? "block" : "pass", `${count} open position(s) after the order (limit ${L.maxOpenPositions})`);
    // 6. Cash: no leverage unless allowed, and the buffer stays.
    const cashAfter = c.cashBase - notionalBase - Object.values(c.pendingBuysBase).reduce((a, b) => a + b, 0);
    if (cashAfter < 0 && !K.allowLeverage) add("NO_LEVERAGE", "block", `the order needs ${(-cashAfter).toFixed(2)} more cash than is available: no margin`);
    const buffer = (L.cashBufferPct / 100) * c.equityBase;
    if (cashAfter >= 0 && cashAfter < buffer)
      add("CASH_BUFFER", "block", `cash after the order ${cashAfter.toFixed(2)} would fall below the ${pct(L.cashBufferPct)} buffer (${buffer.toFixed(2)})`);
  }
  // 7. Frequency (risk-reducing orders still count, but are not blocked).
  if (c.ordersToday >= L.maxOrdersPerDay)
    add("FREQUENCY", riskReducing ? "warn" : "block", `${c.ordersToday} order(s) already today (limit ${L.maxOrdersPerDay}) — overtrading`);
  // 8. Events inside the holding period.
  for (const e of c.events ?? []) add("EVENT_RISK", "warn", e);

  return { verdict: checks.some((x) => x.status === "block") ? "block" : "pass", checks, fingerprint: orderFingerprint(o), riskReducing, notionalBase };
}

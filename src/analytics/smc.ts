// Smart Money Concepts (ICT) on bars: fair value gaps, liquidity pools and
// their sweeps ("prise de liquidité"), range deviations, Fibonacci premium /
// discount, double bottoms and tops with their neckline, the power of three
// (consolidation → manipulation → expansion), the volume profile, supply and
// demand zones, and reload zones (zones de rechargement) where several of
// these agree.
//
// Same discipline as patterns.ts and structure.ts: every detector answers "as
// of bar `at`" from bars 0 … at only, a swing pivot counts once confirmed, and
// each result says why in `reasons`.
import type { Bar } from "../providers/types.js";
import { ema, sma } from "./indicators.js";
import type { ChartPoint, VolumeProfile } from "./overlays.js";
import { type DarvasBox, darvasBoxes, type SwingPivot, supportResistance, swingPivots } from "./patterns.js";
import { resampleMonthly, resampleWeekly } from "./resample.js";
import { atrSeries, fmt, lastImpulse, lastIndex, marketStructure, type StructureOptions, trendLegs } from "./structure.js";

// ---- fair value gaps --------------------------------------------------------------------------

export interface FairValueGap {
  direction: "bull" | "bear";
  /** The third candle, at whose close the gap exists; the gap's middle candle is index − 1. */
  index: number;
  date: string;
  low: number;
  high: number;
  size: number;
  /** size / ATR at the third candle. */
  sizeAtr: number;
  /** As of `at`: unfilled = no later bar entered the gap, partial = entered it, filled = traded through it. */
  state: "unfilled" | "partial" | "filled";
  /** How deep later bars went into the gap, 0–100 %. */
  fillPct: number;
  filledIndex?: number;
  filledDate?: string;
  reasons: string[];
}

/**
 * Three-candle imbalances: bullish at bar i when low[i] > high[i − 2] (the gap
 * high[i − 2] … low[i]), bearish when high[i] < low[i − 2]. Gaps smaller than
 * minSizeAtr × ATR are skipped. A bullish gap fills from its top down (the
 * lowest low since), a bearish one from its bottom up.
 */
export function fairValueGaps(bars: readonly Bar[], opts: { at?: number; minSizeAtr?: number; atrPeriod?: number } = {}): FairValueGap[] {
  const { minSizeAtr = 0.1, atrPeriod = 14 } = opts;
  const at = lastIndex(bars, opts.at);
  const known = bars.slice(0, Math.max(0, at + 1));
  const scale = atrSeries(known, atrPeriod);
  const out: FairValueGap[] = [];
  for (let i = 2; i <= at; i++) {
    const first = known[i - 2]!;
    const third = known[i]!;
    const bull = third.low > first.high;
    const bear = third.high < first.low;
    if (!bull && !bear) continue;
    const low = bull ? first.high : third.high;
    const high = bull ? third.low : first.low;
    const size = high - low;
    const a = scale[i]!;
    const sizeAtr = a === 0 ? Number.POSITIVE_INFINITY : size / a;
    if (sizeAtr < minSizeAtr) continue;
    let deepest = bull ? high : low;
    let filledIndex: number | undefined;
    for (let j = i + 1; j <= at; j++) {
      const b = known[j]!;
      deepest = bull ? Math.min(deepest, b.low) : Math.max(deepest, b.high);
      if (filledIndex === undefined && (bull ? b.low <= low : b.high >= high)) filledIndex = j;
    }
    const fillPct = Math.min(100, Math.max(0, ((bull ? high - deepest : deepest - low) / size) * 100));
    const state = filledIndex !== undefined ? "filled" : fillPct > 0 ? "partial" : "unfilled";
    out.push({
      direction: bull ? "bull" : "bear",
      index: i,
      date: third.date,
      low,
      high,
      size,
      sizeAtr,
      state,
      fillPct,
      filledIndex,
      filledDate: filledIndex === undefined ? undefined : known[filledIndex]!.date,
      reasons: [
        `${bull ? "bullish" : "bearish"} FVG ${fmt(low)}–${fmt(high)} (${sizeAtr.toFixed(2)} ATR): ${bull ? `low ${fmt(third.low)} on ${third.date} above the high` : `high ${fmt(third.high)} on ${third.date} below the low`} of ${first.date}`,
        state === "filled"
          ? `filled on ${known[filledIndex!]!.date}`
          : state === "partial"
            ? `${fillPct.toFixed(0)} % filled as of ${known[at]!.date}`
            : `unfilled as of ${known[at]!.date}`,
      ],
    });
  }
  return out;
}

// ---- liquidity ----------------------------------------------------------------------------------

export interface LiquidityPool {
  /** buy = resting above swing highs (buy stops), sell = below swing lows. */
  side: "buy" | "sell";
  /** The outermost pivot of the cluster: the level a sweep has to take. */
  price: number;
  low: number;
  high: number;
  count: number;
  /** Two or more equal highs (lows) within the tolerance. */
  equal: boolean;
  pivots: { index: number; date: string; price: number }[];
  firstDate: string;
  lastDate: string;
}

export interface LiquiditySweep {
  side: "buy" | "sell";
  index: number;
  date: string;
  /** The outermost pool level the bar took. */
  level: number;
  /** The bar's high (buy side) or low. */
  extreme: number;
  close: number;
  pivotIndex: number;
  pivotDate: string;
  reasons: string[];
}

export interface PeriodLevel {
  kind: "PWH" | "PWL" | "PMH" | "PML";
  price: number;
  /** The first bar of that week / month. */
  date: string;
}

export interface Liquidity {
  asOf: string;
  atr: number;
  /** Untaken swing highs above, clustered, nearest first. */
  buySide: LiquidityPool[];
  /** Untaken swing lows below, clustered, nearest first. */
  sellSide: LiquidityPool[];
  sweeps: LiquiditySweep[];
  /** Previous week's and month's high and low (the week / month before the one containing bar `at`). */
  periodLevels: PeriodLevel[];
  reasons: string[];
}

export interface LiquidityOptions {
  left?: number;
  right?: number;
  /** Equal highs/lows: within tolerance × ATR. Default 0.1. */
  tolerance?: number;
  /** Pivots from the last `lookback` bars. Default 250. */
  lookback?: number;
  atrPeriod?: number;
  /** Add PWH/PWL/PMH/PML (daily or intraday input). Default true. */
  periodLevels?: boolean;
  at?: number;
}

/**
 * Liquidity pools and sweeps. Every confirmed swing high is buy-side
 * liquidity until a bar's high trades above it; if that bar closes back below
 * the level it is a sweep (a liquidity grab), otherwise a plain break. Mirror
 * for swing lows. Untaken pools within tolerance × ATR of each other are one
 * pool (equal highs / lows).
 */
export function liquidity(bars: readonly Bar[], opts: LiquidityOptions = {}): Liquidity | undefined {
  const { left = 3, right = 3, tolerance = 0.1, lookback = 250, atrPeriod = 14, periodLevels = true } = opts;
  const at = lastIndex(bars, opts.at);
  if (at < 0) return undefined;
  const known = bars.slice(0, at + 1);
  const a = atrSeries(known, atrPeriod)[at]!;
  const pivots = swingPivots(known, left, right).filter((p) => p.index >= at - lookback);
  const highs: SwingPivot[] = [];
  const lows: SwingPivot[] = [];
  const sweeps: LiquiditySweep[] = [];
  let r = 0;
  for (let j = 0; j <= at; j++) {
    const b = known[j]!;
    const takenHigh = highs.filter((p) => b.high > p.price);
    const takenLow = lows.filter((p) => b.low < p.price);
    const sweptHigh = takenHigh.filter((p) => b.close < p.price).sort((x, y) => y.price - x.price)[0];
    const sweptLow = takenLow.filter((p) => b.close > p.price).sort((x, y) => x.price - y.price)[0];
    for (const [side, p] of [
      ["buy", sweptHigh],
      ["sell", sweptLow],
    ] as const) {
      if (!p) continue;
      const extreme = side === "buy" ? b.high : b.low;
      sweeps.push({
        side,
        index: j,
        date: b.date,
        level: p.price,
        extreme,
        close: b.close,
        pivotIndex: p.index,
        pivotDate: p.date,
        reasons: [
          `${side}-side sweep on ${b.date}: ${side === "buy" ? "high" : "low"} ${fmt(extreme)} took the swing ${side === "buy" ? "high" : "low"} ${fmt(p.price)} (${p.date}), close ${fmt(b.close)} back ${side === "buy" ? "below" : "above"} it`,
        ],
      });
    }
    for (const p of takenHigh) highs.splice(highs.indexOf(p), 1);
    for (const p of takenLow) lows.splice(lows.indexOf(p), 1);
    while (r < pivots.length && pivots[r]!.confirmedIndex <= j) {
      const p = pivots[r++]!;
      (p.type === "high" ? highs : lows).push(p);
    }
  }
  const close = known[at]!.close;
  const cluster = (ps: SwingPivot[], side: "buy" | "sell"): LiquidityPool[] => {
    const sorted = [...ps].sort((x, y) => x.price - y.price || x.index - y.index);
    const groups: SwingPivot[][] = [];
    for (const p of sorted) {
      const g = groups[groups.length - 1];
      if (g && p.price - g[g.length - 1]!.price <= tolerance * a) g.push(p);
      else groups.push([p]);
    }
    return groups
      .map((g) => {
        const byDate = [...g].sort((x, y) => x.index - y.index);
        const lo = g[0]!.price;
        const hi = g[g.length - 1]!.price;
        return {
          side,
          price: side === "buy" ? hi : lo,
          low: lo,
          high: hi,
          count: g.length,
          equal: g.length >= 2,
          pivots: byDate.map((p) => ({ index: p.index, date: p.date, price: p.price })),
          firstDate: byDate[0]!.date,
          lastDate: byDate[byDate.length - 1]!.date,
        };
      })
      .sort((x, y) => Math.abs(x.price - close) - Math.abs(y.price - close));
  };
  const buySide = cluster(highs, "buy");
  const sellSide = cluster(lows, "sell");
  const levels: PeriodLevel[] = [];
  if (periodLevels) {
    const w = resampleWeekly(known).bars;
    const m = resampleMonthly(known).bars;
    const pw = w[w.length - 2];
    const pm = m[m.length - 2];
    if (pw) levels.push({ kind: "PWH", price: pw.high, date: pw.date }, { kind: "PWL", price: pw.low, date: pw.date });
    if (pm) levels.push({ kind: "PMH", price: pm.high, date: pm.date }, { kind: "PML", price: pm.low, date: pm.date });
  }
  const reasons = [
    `${buySide.length} buy-side pool(s) above untaken swing highs (${buySide.filter((p) => p.equal).length} of equal highs within ${tolerance} ATR)`,
    `${sellSide.length} sell-side pool(s) below untaken swing lows (${sellSide.filter((p) => p.equal).length} of equal lows)`,
    `${sweeps.length} sweep(s): a wick through a swing level that closed back inside`,
  ];
  for (const l of levels) reasons.push(`${l.kind} ${fmt(l.price)} (period from ${l.date})`);
  return { asOf: known[at]!.date, atr: a, buySide, sellSide, sweeps, periodLevels: levels, reasons };
}

// ---- consolidation range and deviations ---------------------------------------------------------

export interface TradingRange {
  top: number;
  bottom: number;
  fromIndex: number;
  fromDate: string;
  confirmedIndex: number;
  confirmedDate: string;
  /** (top − bottom) / ATR at confirmation. */
  widthAtr: number;
}

export interface RangeExcursion {
  side: "above" | "below";
  /** First bar trading outside the range. */
  startIndex: number;
  startDate: string;
  /** The bar whose close is back inside; absent = still outside. */
  reentryIndex?: number;
  reentryDate?: string;
  /** The furthest high (above) or low (below) reached outside. */
  extreme: number;
  /** A close outside the range happened before the re-entry (vs a wick only). */
  closedOutside: boolean;
}

export interface RangeDeviation {
  range: TradingRange;
  /**
   * inside: no trade outside since the range formed; deviation-above/below: the
   * last excursion re-entered (a déviation — a wick out, or a close out then back
   * in); breakout/breakdown: the close at `at` is outside the range.
   */
  status: "inside" | "deviation-above" | "deviation-below" | "breakout" | "breakdown";
  excursions: RangeExcursion[];
  /** For a breakout/breakdown: the first bar of the excursion still running. */
  exitDate?: string;
  reasons: string[];
}

export interface RangeOptions {
  /** Darvas confirmation bars. Default 3. */
  confirm?: number;
  /** Widest range kept, in ATR. Default 6. */
  maxWidthAtr?: number;
  /** Ignore ranges confirmed more than maxAge bars before `at`. Default 120. */
  maxAge?: number;
  atrPeriod?: number;
  at?: number;
}

/**
 * The latest consolidation: the last Darvas box (top held `confirm` bars, then
 * a bottom held `confirm` bars) at most maxWidthAtr ATR wide and confirmed
 * within maxAge bars. A smaller box formed inside the previous box after that
 * box's break is the old range re-entered, so the previous box is kept.
 */
function lastRange(known: readonly Bar[], at: number, opts: RangeOptions): TradingRange | undefined {
  const { confirm = 3, maxWidthAtr = 6, maxAge = 120, atrPeriod = 14 } = opts;
  const scale = atrSeries(known, atrPeriod);
  const boxes = darvasBoxes(known, { confirm, at });
  const ok = (b: DarvasBox) => at - b.confirmedIndex <= maxAge && (b.top - b.bottom) / scale[b.confirmedIndex]! <= maxWidthAtr;
  let k = boxes.length - 1;
  while (k >= 0 && !ok(boxes[k]!)) k--;
  if (k < 0) return undefined;
  while (k > 0) {
    const prev = boxes[k - 1]!;
    const cur = boxes[k]!;
    const nested = prev.endIndex !== undefined && cur.topIndex >= prev.endIndex && cur.top <= prev.top && cur.bottom >= prev.bottom;
    if (!nested || !ok(prev)) break;
    k--;
  }
  const b = boxes[k]!;
  return {
    top: b.top,
    bottom: b.bottom,
    fromIndex: b.topIndex,
    fromDate: b.topDate,
    confirmedIndex: b.confirmedIndex,
    confirmedDate: b.confirmedDate,
    widthAtr: (b.top - b.bottom) / scale[b.confirmedIndex]!,
  };
}

/** Excursions outside the range from its confirmation to `at`, one per trip outside. */
function excursions(known: readonly Bar[], range: TradingRange, at: number): RangeExcursion[] {
  const out: RangeExcursion[] = [];
  let cur: RangeExcursion | undefined;
  for (let j = range.confirmedIndex + 1; j <= at; j++) {
    const b = known[j]!;
    const above = b.high > range.top;
    const below = b.low < range.bottom;
    if (cur && ((cur.side === "above" && below && !above) || (cur.side === "below" && above && !below))) cur = undefined; // crossed the whole range
    if (!cur && (above || below)) {
      const side = above && below ? (b.close >= (range.top + range.bottom) / 2 ? "above" : "below") : above ? "above" : "below";
      cur = { side, startIndex: j, startDate: b.date, extreme: side === "above" ? b.high : b.low, closedOutside: false };
      out.push(cur);
    }
    if (!cur) continue;
    cur.extreme = cur.side === "above" ? Math.max(cur.extreme, b.high) : Math.min(cur.extreme, b.low);
    const outside = cur.side === "above" ? b.close > range.top : b.close < range.bottom;
    if (outside) cur.closedOutside = true;
    else {
      cur.reentryIndex = j;
      cur.reentryDate = b.date;
      cur = undefined;
    }
  }
  return out;
}

/**
 * Deviation vs breakout of the latest range: price that trades outside and
 * closes back inside deviated (the ICT déviation: a wick, or a close outside
 * that is re-entered); price whose close at `at` is still outside broke out.
 */
export function rangeDeviation(bars: readonly Bar[], opts: RangeOptions = {}): RangeDeviation | undefined {
  const at = lastIndex(bars, opts.at);
  if (at < 0) return undefined;
  const known = bars.slice(0, at + 1);
  const range = lastRange(known, at, opts);
  if (!range) return undefined;
  const ex = excursions(known, range, at);
  const last = ex[ex.length - 1];
  const close = known[at]!.close;
  let status: RangeDeviation["status"] = "inside";
  if (close > range.top) status = "breakout";
  else if (close < range.bottom) status = "breakdown";
  else if (last) status = last.side === "above" ? "deviation-above" : "deviation-below";
  const reasons = [
    `range ${fmt(range.bottom)}–${fmt(range.top)} (${range.widthAtr.toFixed(1)} ATR wide): Darvas box from ${range.fromDate}, confirmed ${range.confirmedDate}`,
  ];
  if (status === "inside") reasons.push("no trade outside the range since it formed");
  else if (status === "breakout" || status === "breakdown") {
    reasons.push(
      `${status}: close ${fmt(close)} ${status === "breakout" ? "above the top" : "below the bottom"}, outside since ${last?.startDate ?? known[at]!.date}`,
    );
  } else if (last) {
    reasons.push(
      `deviation ${last.side}: ${last.closedOutside ? "closed outside" : "wicked"} to ${fmt(last.extreme)} on ${last.startDate}, back inside on ${last.reentryDate} (no acceptance outside)`,
    );
  }
  return { range, status, excursions: ex, exitDate: status === "breakout" || status === "breakdown" ? last?.startDate : undefined, reasons };
}

// ---- Fibonacci, premium / discount -------------------------------------------------------------

export const FIB_RETRACEMENTS = [0.382, 0.5, 0.618, 0.705, 0.75, 0.786] as const;
export const FIB_EXTENSIONS = [1.272, 1.618, 2] as const;

export interface FibLevels {
  from: ChartPoint;
  to: ChartPoint;
  /** Retracement r: to − r × (to − from) — back from the impulse's end toward its start. */
  retracements: { ratio: number; price: number }[];
  /** Extension e: from + e × (to − from) — beyond the impulse's end. */
  extensions: { ratio: number; price: number }[];
  /** Both, retracements first (the FibOverlay levels). */
  levels: { ratio: number; price: number }[];
}

/** Fibonacci levels of the impulse from → to. */
export function fibLevels(from: ChartPoint, to: ChartPoint): FibLevels {
  const d = to.price - from.price;
  const retracements = FIB_RETRACEMENTS.map((ratio) => ({ ratio, price: to.price - ratio * d }));
  const extensions = FIB_EXTENSIONS.map((ratio) => ({ ratio, price: from.price + ratio * d }));
  return { from, to, retracements, extensions, levels: [...retracements, ...extensions] };
}

export interface PremiumDiscount {
  /** The 0.5 of the impulse. */
  equilibrium: number;
  /** 0 at the impulse's low, 1 at its high (outside [0, 1] beyond it). */
  position: number;
  /** "above" / "below": the price is beyond the impulse (position outside 0–1), neither premium nor discount. */
  zone: "premium" | "discount" | "equilibrium" | "above" | "below";
}

/**
 * Premium = above the 0.5 of the from → to range, discount = below, whatever the
 * impulse's direction; a price beyond the range is "above" / "below" the impulse.
 */
export function premiumDiscount(price: number, from: ChartPoint, to: ChartPoint): PremiumDiscount {
  const lo = Math.min(from.price, to.price);
  const hi = Math.max(from.price, to.price);
  const equilibrium = (lo + hi) / 2;
  const position = hi === lo ? 0.5 : (price - lo) / (hi - lo);
  const zone = position > 1 ? "above" : position < 0 ? "below" : price > equilibrium ? "premium" : price < equilibrium ? "discount" : "equilibrium";
  return { equilibrium, position, zone };
}

// ---- double bottom / top ------------------------------------------------------------------------

export interface DoublePattern {
  kind: "double-bottom" | "double-top";
  first: { index: number; date: string; price: number };
  second: { index: number; date: string; price: number };
  /** The highest high (lowest low) between the two extremes. */
  neckline: { index: number; date: string; price: number };
  /** forming: no close beyond the neckline yet; confirmed: a close beyond it; failed: a close beyond the pattern's extremes first. */
  status: "forming" | "confirmed" | "failed";
  confirmedIndex?: number;
  confirmedDate?: string;
  /** The second extreme is the running low (high) since the neckline, not yet a confirmed pivot. */
  provisional: boolean;
  reasons: string[];
}

export interface DoubleOptions extends StructureOptions {
  /** Extremes match within max(toleranceAtr × ATR, tolerancePct % of price). Defaults 0.5 and 3. */
  toleranceAtr?: number;
  tolerancePct?: number;
  /** The neckline must stand at least this many ATR from the extremes. Default 1. */
  minDepthAtr?: number;
}

function doubleExtreme(bars: readonly Bar[], kind: DoublePattern["kind"], opts: DoubleOptions): DoublePattern | undefined {
  const { toleranceAtr = 0.5, tolerancePct = 3, minDepthAtr = 1 } = opts;
  const ms = marketStructure(bars, opts);
  if (!ms) return undefined;
  const at = ms.index;
  const known = bars.slice(0, at + 1);
  const bottom = kind === "double-bottom";
  const ext = bottom ? "low" : "high";
  const ps = ms.pivots;
  const tail = ps[ps.length - 1];
  if (!tail) return undefined;
  let first: SwingPivot | undefined;
  let second: { index: number; date: string; price: number } | undefined;
  let provisional = false;
  if (tail.type === ext) {
    first = ps[ps.length - 3];
    second = tail;
  } else {
    first = ps[ps.length - 2];
    if (tail.index < at) {
      let k = tail.index + 1;
      for (let i = tail.index + 1; i <= at; i++) if (bottom ? known[i]!.low < known[k]!.low : known[i]!.high > known[k]!.high) k = i;
      second = { index: k, date: known[k]!.date, price: bottom ? known[k]!.low : known[k]!.high };
      provisional = true;
    }
  }
  if (!first || !second || first.type !== ext) return undefined;
  let n = first.index + 1;
  for (let i = first.index + 1; i < second.index; i++) if (bottom ? known[i]!.high > known[n]!.high : known[i]!.low < known[n]!.low) n = i;
  const neck = { index: n, date: known[n]!.date, price: bottom ? known[n]!.high : known[n]!.low };
  const tol = Math.max(toleranceAtr * ms.atr, (tolerancePct / 100) * first.price);
  const diff = Math.abs(second.price - first.price);
  const depth = bottom ? neck.price - Math.max(first.price, second.price) : Math.min(first.price, second.price) - neck.price;
  if (diff > tol || depth < minDepthAtr * ms.atr) return undefined;
  const extreme = bottom ? Math.min(first.price, second.price) : Math.max(first.price, second.price);
  let status: DoublePattern["status"] = "forming";
  let confirmedIndex: number | undefined;
  for (let j = second.index + 1; j <= at; j++) {
    const c = known[j]!.close;
    if (bottom ? c > neck.price : c < neck.price) {
      status = "confirmed";
      confirmedIndex = j;
      break;
    }
    if (bottom ? c < extreme : c > extreme) {
      status = "failed";
      break;
    }
  }
  const name = bottom ? "lows" : "highs";
  const reasons = [
    `two swing ${name} ${fmt(first.price)} (${first.date}) and ${fmt(second.price)} (${second.date}${provisional ? ", still forming" : ""}) within ${fmt(tol)} (max of ${toleranceAtr} ATR, ${tolerancePct} %)`,
    `neckline ${fmt(neck.price)} (${neck.date}), ${(depth / ms.atr).toFixed(1)} ATR from the ${name}`,
    status === "confirmed"
      ? `confirmed on ${known[confirmedIndex!]!.date}: close ${fmt(known[confirmedIndex!]!.close)} ${bottom ? "above" : "below"} the neckline`
      : status === "failed"
        ? `failed: a close ${bottom ? "below" : "above"} ${fmt(extreme)} before the neckline broke`
        : `forming: no close ${bottom ? "above" : "below"} the neckline ${fmt(neck.price)} yet`,
  ];
  return {
    kind,
    first: { index: first.index, date: first.date, price: first.price },
    second,
    neckline: neck,
    status,
    confirmedIndex,
    confirmedDate: confirmedIndex === undefined ? undefined : known[confirmedIndex]!.date,
    provisional,
    reasons,
  };
}

/** The last two swing lows as a double bottom (the "double creux"), confirmed by a close above the neckline between them. */
export function doubleBottom(bars: readonly Bar[], opts: DoubleOptions = {}): DoublePattern | undefined {
  return doubleExtreme(bars, "double-bottom", opts);
}

/** Mirror of doubleBottom. */
export function doubleTop(bars: readonly Bar[], opts: DoubleOptions = {}): DoublePattern | undefined {
  return doubleExtreme(bars, "double-top", opts);
}

// ---- power of three -----------------------------------------------------------------------------

export interface Po3 {
  phase: "none" | "consolidation" | "manipulation" | "expansion";
  /** bullish = manipulation below the range, expansion up; bearish = mirror. */
  direction?: "bullish" | "bearish";
  range?: TradingRange;
  manipulation?: RangeExcursion;
  expansion?: { index: number; date: string; close: number; by: "range-break" | "displacement" };
  reasons: string[];
}

/**
 * ICT's power of three on the latest range (see rangeDeviation): consolidation
 * (the range), manipulation (a trip outside one side that closes back inside:
 * the sweep), expansion (after it, a close beyond the opposite side, or a
 * displacement bar whose body is ≥ displacementAtr × ATR (default 1.5) away
 * from the swept side). Reports the furthest phase reached.
 */
export function po3(bars: readonly Bar[], opts: RangeOptions & { displacementAtr?: number } = {}): Po3 {
  const { displacementAtr = 1.5, atrPeriod = 14 } = opts;
  const at = lastIndex(bars, opts.at);
  if (at < 0) return { phase: "none", reasons: ["no bars"] };
  const known = bars.slice(0, at + 1);
  const range = lastRange(known, at, opts);
  if (!range) return { phase: "none", reasons: ["no consolidation range (Darvas box) recent and narrow enough"] };
  const scale = atrSeries(known, atrPeriod);
  const ex = excursions(known, range, at);
  const reasons = [`consolidation ${fmt(range.bottom)}–${fmt(range.top)} from ${range.fromDate} (confirmed ${range.confirmedDate})`];
  let manipulation: RangeExcursion | undefined;
  let expansion: Po3["expansion"];
  for (let j = range.confirmedIndex + 1; j <= at && !expansion; j++) {
    const b = known[j]!;
    if (manipulation && manipulation.reentryIndex !== undefined && j > manipulation.reentryIndex) {
      const up = manipulation.side === "below";
      if (up ? b.close > range.top : b.close < range.bottom) expansion = { index: j, date: b.date, close: b.close, by: "range-break" };
      else if ((up ? b.close - b.open : b.open - b.close) >= displacementAtr * scale[j]!)
        expansion = { index: j, date: b.date, close: b.close, by: "displacement" };
      if (expansion) break;
    }
    // the latest re-entered excursion up to this bar is the manipulation
    const done = ex.filter((e) => e.reentryIndex !== undefined && e.reentryIndex === j);
    if (done.length) manipulation = done[done.length - 1];
  }
  let phase: Po3["phase"] = "consolidation";
  if (manipulation) {
    phase = expansion ? "expansion" : "manipulation";
    reasons.push(
      `manipulation: ${manipulation.closedOutside ? "closed" : "wicked"} ${manipulation.side} the range to ${fmt(manipulation.extreme)} on ${manipulation.startDate}, back inside on ${manipulation.reentryDate}`,
    );
  }
  if (expansion) {
    reasons.push(
      expansion.by === "range-break"
        ? `expansion: close ${fmt(expansion.close)} beyond the opposite side on ${expansion.date}`
        : `expansion: displacement bar on ${expansion.date} (body ≥ ${displacementAtr} ATR)`,
    );
  }
  const open = ex[ex.length - 1];
  if (!manipulation && open && open.reentryIndex === undefined)
    reasons.push(`price left the range ${open.side} on ${open.startDate} without a prior manipulation`);
  const direction = manipulation ? (manipulation.side === "below" ? "bullish" : "bearish") : undefined;
  return { phase, direction, range, manipulation, expansion, reasons };
}

// ---- volume profile -----------------------------------------------------------------------------

/**
 * Volume by price over bars fromIdx … toIdx (inclusive): each bar's volume
 * spread evenly over its high − low across `bins` equal price bins. POC = the
 * heaviest bin's mid; the value area grows from the POC one bin at a time
 * toward the heavier neighbour (the upper one on a tie) until it holds
 * `valueArea` (70 %) of the volume. Low-volume nodes: runs of bins below
 * lvnRatio × the mean bin, between the first and last bins above it (the thin
 * tails at the edges are not gaps). Undefined when the bars carry no volume.
 */
export function volumeProfile(
  bars: readonly Bar[],
  fromIdx: number,
  toIdx: number,
  opts: { bins?: number; valueArea?: number; lvnRatio?: number } = {},
): VolumeProfile | undefined {
  const { bins = 24, valueArea = 0.7, lvnRatio = 0.35 } = opts;
  const from = Math.max(0, fromIdx);
  const to = Math.min(toIdx, bars.length - 1);
  if (to < from) return undefined;
  const w = bars.slice(from, to + 1);
  const total = w.reduce((s, b) => s + (b.volume ?? 0), 0);
  if (!(total > 0)) return undefined;
  const lo = Math.min(...w.map((b) => b.low));
  const hi = Math.max(...w.map((b) => b.high));
  const n = hi > lo ? bins : 1;
  const step = hi > lo ? (hi - lo) / n : 1;
  const vol = new Array<number>(n).fill(0);
  const binOf = (p: number) => Math.min(n - 1, Math.max(0, Math.floor((p - lo) / step)));
  for (const b of w) {
    const v = b.volume ?? 0;
    if (v <= 0) continue;
    if (b.high <= b.low) {
      vol[binOf(b.low)]! += v;
      continue;
    }
    for (let k = binOf(b.low); k <= binOf(b.high); k++) {
      const overlap = Math.min(b.high, lo + (k + 1) * step) - Math.max(b.low, lo + k * step);
      if (overlap > 0) vol[k]! += (v * overlap) / (b.high - b.low);
    }
  }
  let poc = 0;
  for (let k = 1; k < n; k++) if (vol[k]! > vol[poc]!) poc = k;
  let vaLo = poc;
  let vaHi = poc;
  let acc = vol[poc]!;
  while (acc < valueArea * total && (vaLo > 0 || vaHi < n - 1)) {
    const up = vaHi < n - 1 ? vol[vaHi + 1]! : -1;
    const down = vaLo > 0 ? vol[vaLo - 1]! : -1;
    if (up >= down) acc += vol[++vaHi]!;
    else acc += vol[--vaLo]!;
  }
  const threshold = lvnRatio * (total / n);
  let firstThick = vol.findIndex((v) => v >= threshold);
  let lastThick = n - 1 - [...vol].reverse().findIndex((v) => v >= threshold);
  if (firstThick < 0) {
    firstThick = 0;
    lastThick = -1;
  }
  const lowVolumeNodes: { low: number; high: number }[] = [];
  for (let k = firstThick + 1; k < lastThick; k++) {
    if (vol[k]! >= threshold) continue;
    let e = k;
    while (e + 1 < lastThick && vol[e + 1]! < threshold) e++;
    lowVolumeNodes.push({ low: lo + k * step, high: lo + (e + 1) * step });
    k = e;
  }
  return {
    from: bars[from]!.date,
    to: bars[to]!.date,
    bins: vol.map((volume, k) => ({ low: lo + k * step, high: lo + (k + 1) * step, volume })),
    poc: lo + (poc + 0.5) * step,
    vah: lo + (vaHi + 1) * step,
    val: lo + vaLo * step,
    lowVolumeNodes,
  };
}

// ---- supply and demand --------------------------------------------------------------------------

export interface SupplyDemandZone {
  side: "demand" | "supply";
  low: number;
  high: number;
  /** First and last base candle. */
  baseIndex: number;
  baseDate: string;
  baseEndIndex: number;
  /** The bar whose close broke structure. */
  breakIndex: number;
  breakDate: string;
  breakKind: "BOS" | "CHoCH";
  /** The impulse from the base's extreme, in ATR. */
  impulseAtr: number;
  /** fresh: not revisited since the break; tested: price came back into it; mitigated: a close through it. */
  state: "fresh" | "tested" | "mitigated";
  testedIndex?: number;
  mitigatedIndex?: number;
  reasons: string[];
}

export interface SupplyDemandOptions extends StructureOptions {
  /** Minimum impulse from the base to the break, in ATR. Default 2. */
  impulseAtr?: number;
  /** Most base candles. Default 3. */
  maxBase?: number;
}

/**
 * Demand: the last down-close candle(s) — the base — before an up impulse of
 * at least impulseAtr ATR whose close broke a swing high (a BOS or CHoCH up);
 * the zone is the base's low … high. Supply mirrors it with the last up-close
 * candles before a down impulse that broke a swing low.
 */
export function supplyDemandZones(bars: readonly Bar[], opts: SupplyDemandOptions = {}): SupplyDemandZone[] {
  const { impulseAtr = 2, maxBase = 3 } = opts;
  const ms = marketStructure(bars, opts);
  if (!ms) return [];
  const at = ms.index;
  const known = bars.slice(0, at + 1);
  const scale = atrSeries(known, opts.atrPeriod ?? 14);
  const out: SupplyDemandZone[] = [];
  const seen = new Set<string>();
  for (const brk of ms.breaks) {
    const up = brk.direction === "up";
    // the impulse starts at the extreme between the broken pivot and the break
    let s = brk.pivotIndex + 1;
    for (let i = s; i <= brk.index; i++) if (up ? known[i]!.low < known[s]!.low : known[i]!.high > known[s]!.high) s = i;
    let peak = up ? -Infinity : Infinity;
    for (let i = s; i <= brk.index; i++) peak = up ? Math.max(peak, known[i]!.high) : Math.min(peak, known[i]!.low);
    const move = up ? peak - known[s]!.low : known[s]!.high - peak;
    const moveAtr = move / scale[brk.index]!;
    if (moveAtr < impulseAtr) continue;
    const against = (i: number) => (up ? known[i]!.close < known[i]!.open : known[i]!.close > known[i]!.open);
    let end = s;
    while (end > brk.pivotIndex && end > s - 5 && !against(end)) end--;
    if (!against(end)) end = s;
    let start = end;
    while (start - 1 > brk.pivotIndex && end - start + 1 < maxBase && against(start - 1)) start--;
    const key = `${brk.direction}-${start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let low = Infinity;
    let high = -Infinity;
    for (let i = start; i <= end; i++) {
      low = Math.min(low, known[i]!.low);
      high = Math.max(high, known[i]!.high);
    }
    let state: SupplyDemandZone["state"] = "fresh";
    let testedIndex: number | undefined;
    let mitigatedIndex: number | undefined;
    for (let j = brk.index + 1; j <= at; j++) {
      const b = known[j]!;
      if (up ? b.close < low : b.close > high) {
        state = "mitigated";
        mitigatedIndex = j;
        break;
      }
      if (testedIndex === undefined && (up ? b.low <= high : b.high >= low)) {
        state = "tested";
        testedIndex = j;
      }
    }
    const side = up ? "demand" : "supply";
    out.push({
      side,
      low,
      high,
      baseIndex: start,
      baseDate: known[start]!.date,
      baseEndIndex: end,
      breakIndex: brk.index,
      breakDate: brk.date,
      breakKind: brk.kind,
      impulseAtr: moveAtr,
      state,
      testedIndex,
      mitigatedIndex,
      reasons: [
        `${side} ${fmt(low)}–${fmt(high)}: ${end - start + 1} ${up ? "down" : "up"}-close base candle(s) from ${known[start]!.date} before a ${moveAtr.toFixed(1)} ATR impulse`,
        `the impulse broke ${fmt(brk.level)} (${brk.pivotDate}) on ${brk.date} (${brk.kind} ${brk.direction})`,
        state === "fresh"
          ? "fresh: not revisited since"
          : state === "tested"
            ? `tested on ${known[testedIndex!]!.date}, not closed through`
            : `mitigated: closed through on ${known[mitigatedIndex!]!.date}`,
      ],
    });
  }
  return out.sort((x, y) => x.baseIndex - y.baseIndex || (x.side < y.side ? -1 : 1));
}

// ---- reload zones -------------------------------------------------------------------------------

export type ReloadConfluence = "swing" | "polarity-flip" | "fib" | "moving-averages" | "supply-demand" | "fvg";

export interface ReloadZone {
  side: "long" | "short";
  low: number;
  high: number;
  /** Number of distinct confluences overlapping the whole zone. */
  score: number;
  confluences: ReloadConfluence[];
  /** (close − mid) / ATR for a long (how far price has to come back), mirror for a short. */
  distanceAtr: number;
  reasons: string[];
}

export interface ReloadOptions extends StructureOptions {
  /** Default: long in an up structure, short in a down one, none in a range. */
  side?: "long" | "short";
  /**
   * Retracement band of the last impulse. Default [0.382, 0.786] on both
   * sides: the calibration analyst reloads shorts "at the 38.2 %", so the band
   * starts there rather than at the equilibrium.
   */
  fibBand?: [number, number];
  minScore?: number;
}

/**
 * Zones de rechargement. Long side: the candidate intervals are (a) the last
 * higher low ± 0.5 ATR, (b) a broken resistance now below price (a cluster
 * holding a swing high, or the last BOS level, ± 0.25 ATR), (c) the 0.382–0.786
 * retracement of the last up impulse (`fibBand`), (d) the EMA20 / SMA50
 * band (at least 0.5 ATR wide), (e) a fresh demand zone, (f) an unfilled or
 * partly filled bullish FVG in that discount. A zone is a price span covered
 * by ≥ minScore (2) distinct confluences — their intersection; the score is
 * how many. Zones must reach below the close. Best first (score, then
 * nearest). Short side: the mirror, in the premium of the last down impulse.
 */
export function reloadZones(bars: readonly Bar[], opts: ReloadOptions = {}): ReloadZone[] {
  const { fibBand = [0.382, 0.786], minScore = 2 } = opts;
  const ms = marketStructure(bars, opts);
  if (!ms) return [];
  const side = opts.side ?? (ms.trend === "up" ? "long" : ms.trend === "down" ? "short" : undefined);
  if (!side) return [];
  const long = side === "long";
  const at = ms.index;
  const known = bars.slice(0, at + 1);
  const { close, atr: a } = ms;
  const cands: { key: ReloadConfluence; low: number; high: number; reason: string }[] = [];
  const add = (key: ReloadConfluence, low: number, high: number, reason: string) => {
    if (high > low) cands.push({ key, low, high, reason: `${reason}: ${fmt(low)}–${fmt(high)}` });
  };
  const piv = long ? ms.lastSwingLow : ms.lastSwingHigh;
  if (piv) add("swing", piv.price - 0.5 * a, piv.price + 0.5 * a, `${long ? "last higher low" : "last lower high"} ${fmt(piv.price)} (${piv.date}) ± 0.5 ATR`);
  const sr = supportResistance(known, { left: opts.left ?? 3, right: opts.right ?? 3, atrPeriod: opts.atrPeriod });
  for (const l of sr?.levels ?? []) {
    const flipped = long ? l.price < close && l.pivotHighs > 0 : l.price > close && l.pivotLows > 0;
    if (flipped)
      add(
        "polarity-flip",
        l.low - 0.25 * a,
        l.high + 0.25 * a,
        `former ${long ? "resistance" : "support"} ${fmt(l.price)} now ${long ? "below" : "above"} price`,
      );
  }
  const lastBreak = [...ms.breaks].reverse().find((x) => x.direction === (long ? "up" : "down"));
  if (lastBreak && (long ? lastBreak.level < close : lastBreak.level > close)) {
    add(
      "polarity-flip",
      lastBreak.level - 0.25 * a,
      lastBreak.level + 0.25 * a,
      `level broken by the ${lastBreak.kind} of ${lastBreak.date} (${fmt(lastBreak.level)})`,
    );
  }
  const imp = lastImpulse(trendLegs(known, opts), long ? "up" : "down");
  let equilibrium: number | undefined;
  if (imp) {
    const d = imp.to.price - imp.from.price;
    const p1 = imp.to.price - fibBand[0] * d;
    const p2 = imp.to.price - fibBand[1] * d;
    equilibrium = imp.to.price - 0.5 * d;
    add(
      "fib",
      Math.min(p1, p2),
      Math.max(p1, p2),
      `${fibBand[0]}–${fibBand[1]} retracement of the ${imp.direction} impulse ${fmt(imp.from.price)} → ${fmt(imp.to.price)}`,
    );
  }
  const closes = known.map((b) => b.close);
  const e20 = ema(closes, 20)[at];
  const s50 = sma(closes, 50)[at];
  const mas = [e20, s50].filter((x): x is number => x !== undefined);
  if (mas.length) {
    let lo = Math.min(...mas);
    let hi = Math.max(...mas);
    if (hi - lo < 0.5 * a) {
      const mid = (lo + hi) / 2;
      lo = mid - 0.25 * a;
      hi = mid + 0.25 * a;
    }
    add("moving-averages", lo, hi, `EMA20 ${e20 === undefined ? "n/a" : fmt(e20)} / SMA50 ${s50 === undefined ? "n/a" : fmt(s50)} band`);
  }
  for (const z of supplyDemandZones(known, opts)) {
    if (z.side !== (long ? "demand" : "supply") || z.state !== "fresh") continue;
    add("supply-demand", z.low, z.high, `fresh ${z.side} zone from ${z.baseDate}`);
  }
  if (equilibrium !== undefined) {
    for (const g of fairValueGaps(known, { atrPeriod: opts.atrPeriod })) {
      if (g.direction !== (long ? "bull" : "bear") || g.state === "filled") continue;
      const mid = (g.low + g.high) / 2;
      if (long ? mid < equilibrium : mid > equilibrium)
        add("fvg", g.low, g.high, `${g.state} ${long ? "bullish" : "bearish"} FVG of ${g.date} in the ${long ? "discount" : "premium"}`);
    }
  }
  // Sweep the elementary price segments; a zone is a run of segments covered by the same set of ≥ minScore confluences.
  const xs = [...new Set(cands.flatMap((c) => [c.low, c.high]))].sort((x, y) => x - y);
  const segs: { low: number; high: number; keys: ReloadConfluence[] }[] = [];
  for (let k = 0; k + 1 < xs.length; k++) {
    const lo = xs[k]!;
    const hi = xs[k + 1]!;
    const keys = [...new Set(cands.filter((c) => c.low <= lo && c.high >= hi).map((c) => c.key))].sort();
    segs.push({ low: lo, high: hi, keys });
  }
  const zones: ReloadZone[] = [];
  let k = 0;
  while (k < segs.length) {
    if (segs[k]!.keys.length < minScore) {
      k++;
      continue;
    }
    // a cluster of adjacent qualifying segments; keep its best-scored run
    let e = k;
    while (e + 1 < segs.length && segs[e + 1]!.keys.length >= minScore) e++;
    let best = k;
    for (let i = k; i <= e; i++) if (segs[i]!.keys.length > segs[best]!.keys.length) best = i;
    const keys = segs[best]!.keys.join(",");
    let s = best;
    let f = best;
    while (s - 1 >= k && segs[s - 1]!.keys.join(",") === keys) s--;
    while (f + 1 <= e && segs[f + 1]!.keys.join(",") === keys) f++;
    const low = segs[s]!.low;
    const high = segs[f]!.high;
    const confluences = segs[best]!.keys;
    if (long ? low < close : high > close) {
      const mid = (low + high) / 2;
      zones.push({
        side,
        low,
        high,
        score: confluences.length,
        confluences,
        distanceAtr: a === 0 ? 0 : ((long ? 1 : -1) * (close - mid)) / a,
        reasons: [
          `${confluences.length} confluences overlap ${fmt(low)}–${fmt(high)}`,
          ...cands.filter((c) => confluences.includes(c.key) && c.low <= low && c.high >= high).map((c) => c.reason),
        ],
      });
    }
    k = e + 1;
  }
  return zones.sort((x, y) => y.score - x.score || Math.abs(x.distanceAtr) - Math.abs(y.distanceAtr));
}

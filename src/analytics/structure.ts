// Market structure, read the way a discretionary chartist reads it: swing
// pivots labelled HH/HL/LH/LL, the trend they make, the break of structure
// (BOS) that confirms it — "creux, creux, creux, nouveau sommet" — and the
// change of character (CHoCH) that ends it; the legs, the trendline through
// the higher lows, the structural stop under the last higher low and the
// targets above. `analyzeStructure` aggregates this module and the Smart Money
// Concepts detectors (smc.ts) into one read and one set of chart overlays.
//
// Conventions follow patterns.ts: every function answers "as of bar `at`"
// (the last bar by default) from bars 0 … at only, pivots count only once
// confirmed (confirmedIndex ≤ at), and results carry their `reasons`.
import type { Bar } from "../providers/types.js";
import { atr, sma } from "./indicators.js";
import { chandelierExit } from "./indicators/volatility.js";
import type { ChartPoint, FibOverlay, OverlayLine, OverlayMarker, OverlayZone, Overlays, Timeframe } from "./overlays.js";
import { emptyOverlays } from "./overlays.js";
import { type SwingPivot, supportResistance, swingPivots } from "./patterns.js";
import {
  doubleBottom,
  doubleTop,
  fairValueGaps,
  fibLevels,
  liquidity,
  po3,
  premiumDiscount,
  rangeDeviation,
  reloadZones,
  supplyDemandZones,
  volumeProfile,
} from "./smc.js";

export const fmt = (x: number) => (Math.abs(x) >= 100 ? x.toFixed(2) : Math.abs(x) >= 1 ? x.toFixed(3) : x.toPrecision(4));
export const lastIndex = (bars: readonly Bar[], at?: number) => Math.min(at ?? bars.length - 1, bars.length - 1);

/**
 * Wilder's ATR aligned with the bars, with the warm-up filled by the mean
 * high − low of the bars so far (at most `period` of them), so a short series
 * still has a scale. Value i uses bars 0 … i only.
 */
export function atrSeries(bars: readonly Bar[], period = 14): number[] {
  const a = atr(bars, period);
  return bars.map((_, i) => {
    const v = a[i];
    if (v !== undefined) return v;
    const from = Math.max(0, i - period + 1);
    let s = 0;
    for (let j = from; j <= i; j++) s += bars[j]!.high - bars[j]!.low;
    return s / (i - from + 1);
  });
}

// ---- market structure ------------------------------------------------------------------------

export interface StructureOptions {
  /** Fractal pivot width. Default 3/3. */
  left?: number;
  right?: number;
  /** Zigzag noise filter: swings smaller than this × ATR are ignored. Default 0.5. */
  minSwingAtr?: number;
  atrPeriod?: number;
  at?: number;
}

export type SwingLabel = "HH" | "HL" | "LH" | "LL";
export type Trend = "up" | "down" | "range";

export interface StructurePivot extends SwingPivot {
  /** Against the previous pivot of the same type; absent for the first high and the first low. */
  label?: SwingLabel;
}

export interface StructureBreak {
  /** BOS = a break in the trend's direction (or out of a range); CHoCH = a break against it. */
  kind: "BOS" | "CHoCH";
  direction: "up" | "down";
  /** The bar whose close broke the level. */
  index: number;
  date: string;
  close: number;
  /** The broken swing high (up) or swing low (down). */
  level: number;
  pivotIndex: number;
  pivotDate: string;
}

export interface MarketStructure {
  asOf: string;
  index: number;
  close: number;
  atr: number;
  /** The alternating confirmed swing pivots (zigzag), labelled. */
  pivots: StructurePivot[];
  trend: Trend;
  /** Consecutive HL labels ending at the last swing low: the "creux ascendants". */
  higherLowsInRow: number;
  higherHighsInRow: number;
  lowerHighsInRow: number;
  lowerLowsInRow: number;
  lastHigherLow?: StructurePivot;
  lastLowerHigh?: StructurePivot;
  lastSwingHigh?: StructurePivot;
  lastSwingLow?: StructurePivot;
  /** Every break, in bar order, as it was printed (a later pivot never rewrites an earlier break). */
  breaks: StructureBreak[];
  /** The last BOS. */
  bos?: StructureBreak;
  /** The last CHoCH. */
  choch?: StructureBreak;
  /** The close that would print a CHoCH: the last swing low in an uptrend (the last higher low), the last swing high in a downtrend. */
  invalidation?: number;
  reasons: string[];
}

/**
 * Pivots, labels, trend and breaks. The zigzag is built online, pivot by
 * pivot as each is confirmed, while the bars are scanned: at each bar the
 * reference levels are the last swing high and the last swing low known at
 * that bar. A close above the reference high is a break up — a BOS when the
 * trend was up or undecided, a CHoCH when it was down — and sets the trend up;
 * mirror for a close below the reference low. Each pivot breaks once. Before
 * any break the trend is "range". Labels: a high above the previous high is
 * HH (else LH), a low below the previous low is LL (else HL).
 */
export function marketStructure(bars: readonly Bar[], opts: StructureOptions = {}): MarketStructure | undefined {
  const { left = 3, right = 3, minSwingAtr = 0.5, atrPeriod = 14 } = opts;
  const at = lastIndex(bars, opts.at);
  if (at < 0) return undefined;
  const known = bars.slice(0, at + 1);
  const a = atr(known, atrPeriod);
  const scale = atrSeries(known, atrPeriod);
  const raw = swingPivots(known, left, right).sort((x, y) => x.confirmedIndex - y.confirmedIndex || x.index - y.index);
  // Same rule as zigzag() in patterns.ts, applied online in confirmation order.
  const alt: SwingPivot[] = [];
  const push = (p: SwingPivot) => {
    const last = alt[alt.length - 1];
    if (last && last.type === p.type) {
      if ((p.type === "high" && p.price > last.price) || (p.type === "low" && p.price < last.price)) alt[alt.length - 1] = p;
    } else if (!last || Math.abs(p.price - last.price) >= minSwingAtr * (a[p.index] ?? 0)) alt.push(p);
  };
  const lastOf = (type: "high" | "low") => {
    for (let k = alt.length - 1; k >= 0 && k >= alt.length - 2; k--) if (alt[k]!.type === type) return alt[k];
    return undefined;
  };
  let trend: Trend = "range";
  const breaks: StructureBreak[] = [];
  let brokenHigh = -1;
  let brokenLow = -1;
  let r = 0;
  for (let i = 0; i <= at; i++) {
    const b = known[i]!;
    const hi = lastOf("high");
    const lo = lastOf("low");
    if (hi && hi.index !== brokenHigh && b.close > hi.price) {
      breaks.push({
        kind: trend === "down" ? "CHoCH" : "BOS",
        direction: "up",
        index: i,
        date: b.date,
        close: b.close,
        level: hi.price,
        pivotIndex: hi.index,
        pivotDate: hi.date,
      });
      trend = "up";
      brokenHigh = hi.index;
    } else if (lo && lo.index !== brokenLow && b.close < lo.price) {
      breaks.push({
        kind: trend === "up" ? "CHoCH" : "BOS",
        direction: "down",
        index: i,
        date: b.date,
        close: b.close,
        level: lo.price,
        pivotIndex: lo.index,
        pivotDate: lo.date,
      });
      trend = "down";
      brokenLow = lo.index;
    }
    while (r < raw.length && raw[r]!.confirmedIndex <= i) push(raw[r++]!);
  }

  const pivots: StructurePivot[] = [];
  let prevHigh: SwingPivot | undefined;
  let prevLow: SwingPivot | undefined;
  for (const p of alt) {
    if (p.type === "high") {
      pivots.push(prevHigh ? { ...p, label: p.price > prevHigh.price ? "HH" : "LH" } : { ...p });
      prevHigh = p;
    } else {
      pivots.push(prevLow ? { ...p, label: p.price < prevLow.price ? "LL" : "HL" } : { ...p });
      prevLow = p;
    }
  }
  const run = (type: "high" | "low", label: SwingLabel) => {
    let n = 0;
    for (let k = pivots.length - 1; k >= 0; k--) {
      const p = pivots[k]!;
      if (p.type !== type) continue;
      if (p.label !== label) break;
      n++;
    }
    return n;
  };
  const lastWhere = (f: (p: StructurePivot) => boolean) => {
    for (let k = pivots.length - 1; k >= 0; k--) if (f(pivots[k]!)) return pivots[k];
    return undefined;
  };
  const higherLowsInRow = run("low", "HL");
  const higherHighsInRow = run("high", "HH");
  const lowerHighsInRow = run("high", "LH");
  const lowerLowsInRow = run("low", "LL");
  const lastSwingHigh = lastWhere((p) => p.type === "high");
  const lastSwingLow = lastWhere((p) => p.type === "low");
  const lastHigherLow = lastWhere((p) => p.label === "HL");
  const lastLowerHigh = lastWhere((p) => p.label === "LH");
  const bos = [...breaks].reverse().find((x) => x.kind === "BOS");
  const choch = [...breaks].reverse().find((x) => x.kind === "CHoCH");
  const invalidation = trend === "up" ? lastSwingLow?.price : trend === "down" ? lastSwingHigh?.price : undefined;

  const close = known[at]!.close;
  const reasons = [
    `${pivots.length} alternating swing pivots (${left}/${right} fractals, swings ≥ ${minSwingAtr} ATR), each counted from its confirmation bar`,
  ];
  const lastBreak = breaks[breaks.length - 1];
  if (!lastBreak) reasons.push("range: no close has broken a confirmed swing high or low yet");
  else {
    const verb = lastBreak.direction === "up" ? "above the swing high" : "below the swing low";
    reasons.push(
      `trend ${trend} since the ${lastBreak.kind} of ${lastBreak.date}: close ${fmt(lastBreak.close)} ${verb} ${fmt(lastBreak.level)} (${lastBreak.pivotDate})`,
    );
  }
  if (higherLowsInRow > 0) {
    const lows = pivots.filter((p) => p.type === "low").slice(-higherLowsInRow);
    reasons.push(`${higherLowsInRow} higher lows in a row (creux ascendants): ${lows.map((p) => `${fmt(p.price)} (${p.date})`).join(" → ")}`);
  }
  if (higherHighsInRow > 0) reasons.push(`${higherHighsInRow} higher highs in a row`);
  if (lowerHighsInRow > 0) reasons.push(`${lowerHighsInRow} lower highs in a row`);
  if (lowerLowsInRow > 0) reasons.push(`${lowerLowsInRow} lower lows in a row`);
  if (choch) reasons.push(`last CHoCH ${choch.direction} on ${choch.date}: close ${fmt(choch.close)} through ${fmt(choch.level)} (${choch.pivotDate})`);
  if (invalidation !== undefined) {
    const piv = trend === "up" ? lastSwingLow! : lastSwingHigh!;
    const name = trend === "up" ? (piv.label === "HL" ? "last higher low" : "last swing low") : piv.label === "LH" ? "last lower high" : "last swing high";
    reasons.push(`the ${trend} structure holds while price closes ${trend === "up" ? "above" : "below"} ${fmt(invalidation)} (${name}, ${piv.date})`);
  }
  return {
    asOf: known[at]!.date,
    index: at,
    close,
    atr: scale[at]!,
    pivots,
    trend,
    higherLowsInRow,
    higherHighsInRow,
    lowerHighsInRow,
    lowerLowsInRow,
    lastHigherLow,
    lastLowerHigh,
    lastSwingHigh,
    lastSwingLow,
    breaks,
    bos,
    choch,
    invalidation,
    reasons,
  };
}

// ---- legs ---------------------------------------------------------------------------------------

export interface LegPoint {
  index: number;
  date: string;
  price: number;
}

export interface TrendLeg {
  direction: "up" | "down";
  /** Impulse = the leg made a new extreme (ends at a HH or LL, or the first swing); pullback = it did not (HL, LH). */
  kind: "impulse" | "pullback";
  from: LegPoint;
  to: LegPoint;
  amplitude: number;
  /** |to − from| / from × 100. */
  amplitudePct: number;
  /** amplitude / ATR at `at`. */
  amplitudeAtr: number;
  bars: number;
  /** The leg still running from the last confirmed pivot to the extreme since; its end is not a pivot yet. */
  provisional: boolean;
}

/** The zigzag split into legs, plus the leg in progress since the last confirmed pivot. */
export function trendLegs(bars: readonly Bar[], opts: StructureOptions = {}): TrendLeg[] {
  const ms = marketStructure(bars, opts);
  if (!ms) return [];
  const known = bars.slice(0, ms.index + 1);
  const a = ms.atr;
  const pt = (p: { index: number; date: string; price: number }): LegPoint => ({ index: p.index, date: p.date, price: p.price });
  const mk = (from: LegPoint, to: LegPoint, kind: TrendLeg["kind"], provisional: boolean): TrendLeg => {
    const amplitude = Math.abs(to.price - from.price);
    return {
      direction: to.price >= from.price ? "up" : "down",
      kind,
      from,
      to,
      amplitude,
      amplitudePct: (amplitude / from.price) * 100,
      amplitudeAtr: a === 0 ? 0 : amplitude / a,
      bars: to.index - from.index,
      provisional,
    };
  };
  const legs: TrendLeg[] = [];
  const ps = ms.pivots;
  for (let k = 0; k + 1 < ps.length; k++) {
    const end = ps[k + 1]!;
    legs.push(mk(pt(ps[k]!), pt(end), end.label === "HL" || end.label === "LH" ? "pullback" : "impulse", false));
  }
  const tail = ps[ps.length - 1];
  if (tail && tail.index < ms.index) {
    let ext = tail.index + 1;
    for (let i = tail.index + 1; i <= ms.index; i++) {
      if (tail.type === "low" ? known[i]!.high > known[ext]!.high : known[i]!.low < known[ext]!.low) ext = i;
    }
    const price = tail.type === "low" ? known[ext]!.high : known[ext]!.low;
    // the running leg is an impulse once it has gone past the previous pivot of its end's type
    const prev = [...ps].reverse().find((p) => p.type !== tail.type);
    const impulse = !prev || (tail.type === "low" ? price > prev.price : price < prev.price);
    legs.push(mk(pt(tail), { index: ext, date: known[ext]!.date, price }, impulse ? "impulse" : "pullback", true));
  }
  return legs;
}

/** The last finished impulse leg, in `direction` when given. */
export function lastImpulse(legs: readonly TrendLeg[], direction?: "up" | "down"): TrendLeg | undefined {
  for (let k = legs.length - 1; k >= 0; k--) {
    const l = legs[k]!;
    if (!l.provisional && l.kind === "impulse" && (direction === undefined || l.direction === direction)) return l;
  }
  return undefined;
}

// ---- trendline ----------------------------------------------------------------------------------

export interface TrendlineOptions extends StructureOptions {
  /** "up" = through the last rising swing lows (default); "down" = through the last falling swing highs. */
  side?: "up" | "down";
  /** A bar touches the line when its low (high) is within touchAtr × ATR of it. Default 0.25. */
  touchAtr?: number;
  /** Broken by a close beyond the line by more than breakAtr × ATR after the last anchor. Default 0.25. */
  breakAtr?: number;
}

export interface Trendline {
  side: "up" | "down";
  /** 2 or 3 confirmed pivots, oldest first. */
  anchors: StructurePivot[];
  /** Price change per bar. */
  slope: number;
  /** Line value at bar index 0: value(i) = intercept + slope × i. */
  intercept: number;
  /** The line projected at `at`. */
  value: number;
  from: ChartPoint;
  to: ChartPoint;
  /** Bars (from the first anchor) whose low (high) came within touchAtr × ATR of the line. */
  touches: number[];
  broken: boolean;
  brokenIndex?: number;
  brokenDate?: string;
  reasons: string[];
}

/**
 * The trendline through the last 2–3 confirmed swing lows that rise one after
 * the other (the higher lows), by least squares when there are 3; mirror
 * through falling highs for side "down".
 */
export function trendline(bars: readonly Bar[], opts: TrendlineOptions = {}): Trendline | undefined {
  const { side = "up", touchAtr = 0.25, breakAtr = 0.25 } = opts;
  const ms = marketStructure(bars, opts);
  if (!ms) return undefined;
  const at = ms.index;
  const known = bars.slice(0, at + 1);
  const scale = atrSeries(known, opts.atrPeriod ?? 14);
  const type = side === "up" ? "low" : "high";
  const ps = ms.pivots.filter((p) => p.type === type);
  const anchors: StructurePivot[] = [];
  for (let k = ps.length - 1; k >= 0 && anchors.length < 3; k--) {
    const p = ps[k]!;
    const next = anchors[0];
    if (next && !(side === "up" ? p.price < next.price : p.price > next.price)) break;
    anchors.unshift(p);
  }
  if (anchors.length < 2) return undefined;
  const n = anchors.length;
  const mx = anchors.reduce((s, p) => s + p.index, 0) / n;
  const my = anchors.reduce((s, p) => s + p.price, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const p of anchors) {
    sxy += (p.index - mx) * (p.price - my);
    sxx += (p.index - mx) ** 2;
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const line = (i: number) => intercept + slope * i;
  const first = anchors[0]!;
  const last = anchors[n - 1]!;
  const touches: number[] = [];
  for (let i = first.index; i <= at; i++) {
    const b = known[i]!;
    if (Math.abs((side === "up" ? b.low : b.high) - line(i)) <= touchAtr * scale[i]!) touches.push(i);
  }
  let brokenIndex: number | undefined;
  for (let i = last.index + 1; i <= at; i++) {
    const d = side === "up" ? line(i) - known[i]!.close : known[i]!.close - line(i);
    if (d > breakAtr * scale[i]!) {
      brokenIndex = i;
      break;
    }
  }
  const value = line(at);
  const what = side === "up" ? "rising lows" : "falling highs";
  const reasons = [
    `${n} ${what}: ${anchors.map((p) => `${fmt(p.price)} (${p.date})`).join(", ")}${n === 3 ? " (least-squares fit)" : ""}`,
    `slope ${fmt(slope)} per bar; line at ${fmt(value)} on ${known[at]!.date}`,
    `${touches.length} bar(s) touched it (within ${touchAtr} ATR)`,
    brokenIndex === undefined
      ? `intact: no close more than ${breakAtr} ATR ${side === "up" ? "below" : "above"} it since ${last.date}`
      : `broken on ${known[brokenIndex]!.date}: close ${fmt(known[brokenIndex]!.close)} vs line ${fmt(line(brokenIndex))}`,
  ];
  return {
    side,
    anchors,
    slope,
    intercept,
    value,
    from: { date: first.date, price: line(first.index) },
    to: { date: known[at]!.date, price: value },
    touches,
    broken: brokenIndex !== undefined,
    brokenIndex,
    brokenDate: brokenIndex === undefined ? undefined : known[brokenIndex]!.date,
    reasons,
  };
}

// ---- stops --------------------------------------------------------------------------------------

export interface StopLevel {
  kind: "structural" | "chandelier" | "atr";
  price: number;
  /** Distance from the close, % of the close (positive = on the losing side, as a stop should be). */
  distancePct: number;
  reasons: string[];
}

export interface StructureStops {
  side: "long" | "short";
  close: number;
  atr: number;
  /** Beyond the last swing low (long) / high (short) by buffer × ATR; absent when that swing is on the wrong side of the close. */
  structural?: StopLevel;
  /** Chandelier exit (22, 3). */
  chandelier?: StopLevel;
  /** 2 ATR from the close. */
  atr2: StopLevel;
  reasons: string[];
}

/**
 * Stops for a position in the structure's direction (long unless the trend is
 * down): the structural stop under the last higher low (− buffer × ATR,
 * default 0.3), the chandelier exit and a plain 2-ATR stop, each with its
 * distance from the close.
 */
export function structureStops(bars: readonly Bar[], opts: StructureOptions & { buffer?: number; side?: "long" | "short" } = {}): StructureStops | undefined {
  const { buffer = 0.3 } = opts;
  const ms = marketStructure(bars, opts);
  if (!ms) return undefined;
  const side = opts.side ?? (ms.trend === "down" ? "short" : "long");
  const known = bars.slice(0, ms.index + 1);
  const { close, atr: a } = ms;
  const sign = side === "long" ? 1 : -1;
  const level = (kind: StopLevel["kind"], price: number, reasons: string[]): StopLevel => ({
    kind,
    price,
    distancePct: (sign * (close - price) * 100) / close,
    reasons,
  });
  let structural: StopLevel | undefined;
  const piv = side === "long" ? ms.lastSwingLow : ms.lastSwingHigh;
  if (piv) {
    const price = piv.price - sign * buffer * a;
    const name =
      side === "long"
        ? piv.label === "HL"
          ? "the last higher low"
          : "the last swing low"
        : piv.label === "LH"
          ? "the last lower high"
          : "the last swing high";
    if (sign * (close - price) > 0) {
      structural = level("structural", price, [`${buffer} ATR ${side === "long" ? "below" : "above"} ${name} ${fmt(piv.price)} (${piv.date}): ${fmt(price)}`]);
    }
  }
  const ch = chandelierExit(known, 22, 3)[ms.index];
  const chandelier = ch
    ? level("chandelier", side === "long" ? ch.exitLong : ch.exitShort, [
        `chandelier exit (22, 3 ATR) for a ${side}: ${fmt(side === "long" ? ch.exitLong : ch.exitShort)}`,
      ])
    : undefined;
  const atr2 = level("atr", close - sign * 2 * a, [`2 ATR (${fmt(a)}) from the close ${fmt(close)}`]);
  const reasons = [`${side} side (trend ${ms.trend})`];
  if (structural) reasons.push(`structural stop ${fmt(structural.price)}, ${structural.distancePct.toFixed(2)} % from the close`);
  else reasons.push("no structural stop: no swing on the protective side of the close");
  return { side, close, atr: a, structural, chandelier, atr2, reasons };
}

// ---- targets ------------------------------------------------------------------------------------

export interface Target {
  kind: "resistance" | "support" | "swing-high" | "swing-low" | "measured-move" | "fib-1.272" | "fib-1.618";
  price: number;
  /** Where the level comes from (a pivot, a cluster's first touch, the impulse's start). */
  date: string;
  distancePct: number;
  /** Reward / risk: distance to the target over the distance to the stop. */
  r: number;
  reasons: string[];
}

/**
 * Targets beyond the close in the trade's direction (long when the stop is
 * below the close): S/R levels, previous swing extremes, the measured move
 * (the last impulse's amplitude projected from the last swing low/high) and
 * the 1.272 / 1.618 extensions of the last impulse (start + ratio × amplitude).
 * Nearest first — ascending for a long. R = (target − close) / (close − stop).
 */
export function targets(bars: readonly Bar[], stop: number, opts: StructureOptions = {}): Target[] {
  const ms = marketStructure(bars, opts);
  if (!ms || stop === ms.close) return [];
  const long = stop < ms.close;
  const { close } = ms;
  const risk = Math.abs(close - stop);
  const beyond = (p: number) => (long ? p > close : p < close);
  const out: Target[] = [];
  const add = (kind: Target["kind"], price: number, date: string, reason: string) => {
    if (!beyond(price)) return;
    const r = Math.abs(price - close) / risk;
    out.push({
      kind,
      price,
      date,
      distancePct: (Math.abs(price - close) / close) * 100,
      r,
      reasons: [reason, `${r.toFixed(2)} R against the stop ${fmt(stop)}`],
    });
  };
  const sr = supportResistance(bars, { left: opts.left ?? 3, right: opts.right ?? 3, atrPeriod: opts.atrPeriod, at: ms.index });
  for (const l of sr?.levels ?? []) add(long ? "resistance" : "support", l.price, l.firstDate, `${long ? "resistance" : "support"}: ${l.reasons[0]}`);
  const seen = new Set<number>();
  for (const p of ms.pivots) {
    if (p.type !== (long ? "high" : "low") || seen.has(p.price)) continue;
    seen.add(p.price);
    add(
      long ? "swing-high" : "swing-low",
      p.price,
      p.date,
      `previous swing ${long ? "high" : "low"} ${fmt(p.price)}${p.label ? ` (${p.label})` : ""} on ${p.date}`,
    );
  }
  const imp = lastImpulse(trendLegs(bars, opts), long ? "up" : "down");
  if (imp) {
    const d = imp.to.price - imp.from.price;
    const base = long ? ms.lastSwingLow : ms.lastSwingHigh;
    if (base)
      add(
        "measured-move",
        base.price + d,
        base.date,
        `measured move: the last impulse (${fmt(d)}, ${imp.from.date} → ${imp.to.date}) projected from ${fmt(base.price)} (${base.date})`,
      );
    for (const [kind, e] of [
      ["fib-1.272", 1.272],
      ["fib-1.618", 1.618],
    ] as const) {
      add(kind, imp.from.price + e * d, imp.from.date, `${e} extension of the impulse ${fmt(imp.from.price)} → ${fmt(imp.to.price)}`);
    }
  }
  return out.sort((x, y) => (long ? x.price - y.price : y.price - x.price));
}

// ---- the aggregate read -------------------------------------------------------------------------

export interface StructureRead {
  symbol: string;
  timeframe: Timeframe;
  asOf: string;
  close: number;
  atr: number;
  trend: Trend;
  higherLowsInRow: number;
  higherHighsInRow: number;
  lowerHighsInRow: number;
  lowerLowsInRow: number;
  lastHigherLow?: ChartPoint;
  lastSwingHigh?: ChartPoint;
  lastSwingLow?: ChartPoint;
  bos?: { direction: "up" | "down"; date: string; level: number };
  choch?: { direction: "up" | "down"; date: string; level: number };
  /** Close beyond this prints a CHoCH (the last higher low in an uptrend). */
  invalidation?: number;
  structuralStop?: { side: "long" | "short"; price: number; distancePct: number };
  /** The best reload zone (zone de rechargement) on the trend's side. */
  reload?: { side: "long" | "short"; low: number; high: number; score: number; confluences: string[] };
  supplyAbove?: { low: number; high: number; state: string; date: string };
  demandBelow?: { low: number; high: number; state: string; date: string };
  /** The nearest targets (up to 3, none within 0.1 ATR of another) with their R multiple against the structural stop (2 ATR when there is none). */
  targets: { kind: string; price: number; r: number }[];
  sma200?: number;
  aboveSma200?: boolean;
  /** Fair value gaps formed in the chart window and not filled yet (untouched / partly filled). */
  fvg: { bullUnfilled: number; bullPartial: number; bearUnfilled: number; bearPartial: number };
  lastSweep?: { side: "buy" | "sell"; date: string; level: number };
  doubleBottom?: { status: string; neckline: number };
  doubleTop?: { status: string; neckline: number };
  range?: { top: number; bottom: number; status: string };
  po3: { phase: string; direction?: string };
  /** Where the close sits in the last impulse: premium (above its 0.5) or discount. */
  premiumDiscount?: { zone: string; position: number; impulse: "up" | "down" };
  reasons: string[];
}

export interface AnalyzeStructureOptions extends StructureOptions {
  symbol: string;
  timeframe: Timeframe;
  /** Bars the chart shows: bounds the SMA200 polyline, markers and the FVG/pool lists. Default 250. */
  window?: number;
}

const point = (p: { date: string; price: number }): ChartPoint => ({ date: p.date, price: p.price });

/** Everything above and smc.ts at bar `at`: the read a command cites, and the overlays a chart draws. */
export function analyzeStructure(bars: readonly Bar[], opts: AnalyzeStructureOptions): { read: StructureRead; overlays: Overlays } {
  const { symbol, timeframe, window = 250 } = opts;
  const at = lastIndex(bars, opts.at);
  const known = bars.slice(0, at + 1);
  const base: StructureOptions = { left: opts.left, right: opts.right, minSwingAtr: opts.minSwingAtr, atrPeriod: opts.atrPeriod };
  const ms = marketStructure(known, base);
  const asOf = known[at]?.date ?? "";
  const overlays = emptyOverlays("engine", symbol, timeframe, asOf);
  if (!ms) {
    const read: StructureRead = {
      symbol,
      timeframe,
      asOf,
      close: Number.NaN,
      atr: Number.NaN,
      trend: "range",
      higherLowsInRow: 0,
      higherHighsInRow: 0,
      lowerHighsInRow: 0,
      lowerLowsInRow: 0,
      targets: [],
      fvg: { bullUnfilled: 0, bullPartial: 0, bearUnfilled: 0, bearPartial: 0 },
      po3: { phase: "none" },
      reasons: ["no bars"],
    };
    return { read, overlays };
  }
  const { close, atr: a } = ms;
  const winStart = Math.max(0, at - window + 1);
  const inWindow = (i: number) => i >= winStart;
  const reasons: string[] = [...ms.reasons];

  const legs = trendLegs(known, base);
  const tl = trendline(known, { ...base, side: ms.trend === "down" ? "down" : "up" });
  const stops = structureStops(known, base)!;
  const stopPrice = stops.structural?.price ?? stops.atr2.price;
  const tgts = targets(known, stopPrice, base);
  const fvgs = fairValueGaps(known);
  const liq = liquidity(known, { left: base.left, right: base.right, periodLevels: timeframe !== "1w" && timeframe !== "1M" });
  const rd = rangeDeviation(known);
  const db = doubleBottom(known, base);
  const dt = doubleTop(known, base);
  const p3 = po3(known);
  const sdz = supplyDemandZones(known, base);
  const side = ms.trend === "down" ? "short" : ms.trend === "up" ? "long" : undefined;
  const reloads = side ? reloadZones(known, { ...base, side }) : [];
  const sma200s = sma(
    known.map((b) => b.close),
    200,
  );
  const sma200 = sma200s[at];
  const imp = lastImpulse(legs, ms.trend === "down" ? "down" : ms.trend === "up" ? "up" : undefined) ?? lastImpulse(legs);
  const fib = imp ? fibLevels(point(imp.from), point(imp.to)) : undefined;
  const pd = imp ? premiumDiscount(close, point(imp.from), point(imp.to)) : undefined;
  const vpFrom = rd && at - rd.range.fromIndex + 1 >= 10 ? rd.range.fromIndex : Math.max(0, at - 119);
  const vp = volumeProfile(known, vpFrom, at);

  // ---- read
  const live = sdz.filter((z) => z.state !== "mitigated");
  const demandBelow = live.filter((z) => z.side === "demand" && z.high < close).sort((x, y) => y.high - x.high)[0];
  const supplyAbove = live.filter((z) => z.side === "supply" && z.low > close).sort((x, y) => x.low - y.low)[0];
  const bestReload = reloads[0];
  const lastSweep = liq?.sweeps[liq.sweeps.length - 1];
  const count = (dir: "bull" | "bear", state: string) => fvgs.filter((g) => g.direction === dir && g.state === state && inWindow(g.index)).length;
  // the nearest targets, skipping one within 0.1 ATR of a target already kept (a resistance on a swing high)
  const topTargets: Target[] = [];
  for (const t of tgts) {
    if (topTargets.length === 3) break;
    if (!topTargets.some((k) => Math.abs(k.price - t.price) < 0.1 * a)) topTargets.push(t);
  }
  const brk = (x?: StructureBreak) => (x ? { direction: x.direction, date: x.date, level: x.level } : undefined);
  const zoneRead = (z?: (typeof sdz)[number]) => (z ? { low: z.low, high: z.high, state: z.state, date: z.baseDate } : undefined);
  const read: StructureRead = {
    symbol,
    timeframe,
    asOf,
    close,
    atr: a,
    trend: ms.trend,
    higherLowsInRow: ms.higherLowsInRow,
    higherHighsInRow: ms.higherHighsInRow,
    lowerHighsInRow: ms.lowerHighsInRow,
    lowerLowsInRow: ms.lowerLowsInRow,
    lastHigherLow: ms.lastHigherLow && point(ms.lastHigherLow),
    lastSwingHigh: ms.lastSwingHigh && point(ms.lastSwingHigh),
    lastSwingLow: ms.lastSwingLow && point(ms.lastSwingLow),
    bos: brk(ms.bos),
    choch: brk(ms.choch),
    invalidation: ms.invalidation,
    structuralStop: stops.structural && { side: stops.side, price: stops.structural.price, distancePct: stops.structural.distancePct },
    reload: bestReload && { side: bestReload.side, low: bestReload.low, high: bestReload.high, score: bestReload.score, confluences: bestReload.confluences },
    supplyAbove: zoneRead(supplyAbove),
    demandBelow: zoneRead(demandBelow),
    targets: topTargets.map((t) => ({ kind: t.kind, price: t.price, r: t.r })),
    sma200,
    aboveSma200: sma200 === undefined ? undefined : close > sma200,
    fvg: {
      bullUnfilled: count("bull", "unfilled"),
      bullPartial: count("bull", "partial"),
      bearUnfilled: count("bear", "unfilled"),
      bearPartial: count("bear", "partial"),
    },
    lastSweep: lastSweep && { side: lastSweep.side, date: lastSweep.date, level: lastSweep.level },
    doubleBottom: db && { status: db.status, neckline: db.neckline.price },
    doubleTop: dt && { status: dt.status, neckline: dt.neckline.price },
    range: rd && { top: rd.range.top, bottom: rd.range.bottom, status: rd.status },
    po3: { phase: p3.phase, direction: p3.direction },
    premiumDiscount: pd && imp && { zone: pd.zone, position: pd.position, impulse: imp.direction },
    reasons,
  };
  if (stops.structural) reasons.push(`structural stop: ${stops.structural.reasons[0]}`);
  if (topTargets.length) reasons.push(`targets: ${topTargets.map((t) => `${fmt(t.price)} (${t.kind}, ${t.r.toFixed(2)} R)`).join(", ")}`);
  if (bestReload)
    reasons.push(
      `best reload zone (${bestReload.side}) ${fmt(bestReload.low)}–${fmt(bestReload.high)}: ${bestReload.score} confluences (${bestReload.confluences.join(", ")})`,
    );
  if (sma200 !== undefined) reasons.push(`close ${fmt(close)} ${close > sma200 ? "above" : "below"} the 200-bar SMA ${fmt(sma200)}`);
  if (pd && imp) reasons.push(`close in the ${pd.zone} of the last ${imp.direction} impulse (${(pd.position * 100).toFixed(0)} % of its range)`);
  if (lastSweep) reasons.push(lastSweep.reasons[0]!);
  if (db) reasons.push(`double bottom: ${db.reasons[db.reasons.length - 1]}`);
  if (dt) reasons.push(`double top: ${dt.reasons[dt.reasons.length - 1]}`);
  if (rd) reasons.push(`range ${fmt(rd.range.bottom)}–${fmt(rd.range.top)}: ${rd.status}`);
  reasons.push(`PO3: ${p3.phase}${p3.direction ? ` (${p3.direction})` : ""}`);

  // ---- overlays: zones
  const zones: OverlayZone[] = overlays.zones;
  const nearest = <T>(xs: T[], mid: (x: T) => number) => [...xs].sort((x, y) => Math.abs(mid(x) - close) - Math.abs(mid(y) - close));
  const demands = nearest(
    live.filter((z) => z.side === "demand" && z.low < close),
    (z) => (z.low + z.high) / 2,
  ).slice(0, 2);
  const supplies = nearest(
    live.filter((z) => z.side === "supply" && z.high > close),
    (z) => (z.low + z.high) / 2,
  ).slice(0, 2);
  for (const z of [...demands, ...supplies]) {
    zones.push({
      id: `${z.side}-${z.baseIndex}`,
      kind: z.side,
      from: z.baseDate,
      low: z.low,
      high: z.high,
      label: `${z.side === "demand" ? "Demand" : "Supply"} (${z.state})`,
      state: z.state,
      reasons: z.reasons,
    });
  }
  reloads.slice(0, 2).forEach((z, k) => {
    zones.push({
      id: `reload-${z.side}-${k + 1}`,
      kind: z.side === "long" ? "reload-long" : "reload-short",
      from: imp?.to.date ?? ms.pivots[ms.pivots.length - 1]?.date ?? asOf,
      low: z.low,
      high: z.high,
      label: `Reload ${z.side} (${z.score})`,
      score: z.score,
      reasons: z.reasons,
    });
  });
  const openFvgs = nearest(
    fvgs.filter((g) => g.state !== "filled" && inWindow(g.index)),
    (g) => (g.low + g.high) / 2,
  ).slice(0, 6);
  for (const g of openFvgs) {
    zones.push({
      id: `fvg-${g.direction}-${g.index}`,
      kind: g.direction === "bull" ? "fvg-bull" : "fvg-bear",
      from: known[g.index - 1]!.date,
      low: g.low,
      high: g.high,
      label: `FVG ${g.direction === "bull" ? "bullish" : "bearish"}${g.state === "partial" ? ` (${g.fillPct.toFixed(0)} % filled)` : ""}`,
      state: g.state,
      reasons: g.reasons,
    });
  }
  const sr = supportResistance(known, { left: base.left ?? 3, right: base.right ?? 3, atrPeriod: base.atrPeriod });
  for (const kind of ["resistance", "support"] as const) {
    nearest(
      (sr?.levels ?? []).filter((l) => l.kind === kind),
      (l) => l.price,
    )
      .slice(0, 2)
      .forEach((l, k) => {
        const pad = l.high - l.low < 0.1 * a ? 0.05 * a : 0;
        zones.push({
          id: `${kind}-${k + 1}`,
          kind,
          from: l.firstDate,
          low: l.low - pad,
          high: l.high + pad,
          label: `${kind === "resistance" ? "Resistance" : "Support"} ${fmt(l.price)} (${l.touches} touches)`,
          score: l.touches,
          reasons: l.reasons,
        });
      });
  }
  if (rd) {
    const live = rd.status === "inside" || rd.status.startsWith("deviation");
    zones.push({
      id: "range-1",
      kind: "range",
      from: rd.range.fromDate,
      to: live ? undefined : rd.exitDate,
      low: rd.range.bottom,
      high: rd.range.top,
      label: `Range (${rd.status})`,
      reasons: rd.reasons,
    });
  }
  if (vp) zones.push({ id: "value-area-1", kind: "value-area", from: vp.from, to: vp.to, low: vp.val, high: vp.vah, label: "Value area (70 %)" });
  if (imp && pd) {
    const lo = Math.min(imp.from.price, imp.to.price);
    const hi = Math.max(imp.from.price, imp.to.price);
    zones.push({ id: "premium-1", kind: "premium", from: imp.from.date, low: pd.equilibrium, high: hi, label: "Premium" });
    zones.push({ id: "discount-1", kind: "discount", from: imp.from.date, low: lo, high: pd.equilibrium, label: "Discount" });
  }

  // ---- overlays: lines
  const lines: OverlayLine[] = overlays.lines;
  if (tl) {
    lines.push({
      id: "trendline-1",
      kind: "trendline",
      points: [tl.from, tl.to],
      label: tl.broken ? "Trendline (broken)" : "Trendline",
      style: tl.broken ? "dashed" : "solid",
      reasons: tl.reasons,
    });
  }
  if (stops.structural) {
    const piv = stops.side === "long" ? ms.lastSwingLow! : ms.lastSwingHigh!;
    lines.push({
      id: "stop-structural",
      kind: "stop",
      points: [{ date: piv.date, price: stops.structural.price }],
      label: `Stop ${fmt(stops.structural.price)}`,
      style: "dashed",
      reasons: stops.structural.reasons,
    });
  }
  topTargets.forEach((t, k) => {
    lines.push({
      id: `target-${k + 1}`,
      kind: "target",
      points: [{ date: t.date, price: t.price }],
      label: `T${k + 1} ${fmt(t.price)} (${t.r.toFixed(1)} R)`,
      style: "dotted",
      reasons: t.reasons,
    });
  });
  for (const x of [ms.bos, ms.choch]) {
    if (!x || !inWindow(x.index)) continue;
    const kind = x.kind === "BOS" ? "bos" : "choch";
    lines.push({
      id: `${kind}-${x.index}`,
      kind,
      points: [
        { date: x.pivotDate, price: x.level },
        { date: x.date, price: x.level },
      ],
      label: x.kind,
      style: "dashed",
    });
  }
  for (const d of [db, dt]) {
    if (!d || d.status === "failed") continue;
    lines.push({
      id: `neckline-${d.kind}`,
      kind: "neckline",
      points: [
        { date: d.first.date, price: d.neckline.price },
        { date: d.confirmedDate ?? asOf, price: d.neckline.price },
      ],
      label: `Neckline ${d.kind === "double-bottom" ? "double bottom" : "double top"} (${d.status})`,
      reasons: d.reasons,
    });
  }
  if (liq) {
    const buys = nearest(
      liq.buySide.filter((p) => p.price > close),
      (p) => p.price,
    ).slice(0, 3);
    const sells = nearest(
      liq.sellSide.filter((p) => p.price < close),
      (p) => p.price,
    ).slice(0, 3);
    for (const p of [...buys, ...sells]) {
      lines.push({
        id: `liquidity-${p.side}-${p.pivots[0]!.index}`,
        kind: p.side === "buy" ? "liquidity-buy" : "liquidity-sell",
        points: [{ date: p.firstDate, price: p.price }],
        label: `${p.side === "buy" ? "BSL" : "SSL"} ${fmt(p.price)}${p.equal ? ` (${p.count} equal ${p.side === "buy" ? "highs" : "lows"})` : ""}`,
        style: "dotted",
      });
    }
    for (const l of liq.periodLevels) {
      lines.push({
        id: `liquidity-${l.kind}`,
        kind: l.kind.endsWith("H") ? "liquidity-buy" : "liquidity-sell",
        points: [{ date: l.date, price: l.price }],
        label: `${l.kind} ${fmt(l.price)}`,
        style: "dotted",
      });
    }
  }
  const smaPts: ChartPoint[] = [];
  for (let i = winStart; i <= at; i++) {
    const v = sma200s[i];
    if (v !== undefined) smaPts.push({ date: known[i]!.date, price: v });
  }
  if (smaPts.length >= 2) lines.push({ id: "sma200", kind: "sma200", points: smaPts, label: "SMA 200" });
  if (vp) lines.push({ id: "poc-1", kind: "poc", points: [{ date: vp.from, price: vp.poc }], label: `POC ${fmt(vp.poc)}` });

  // ---- overlays: markers
  const markers: OverlayMarker[] = overlays.markers;
  // the last 30 pivots in the window: enough to read the structure without burying the candles
  for (const p of ms.pivots.filter((x) => inWindow(x.index)).slice(-30)) {
    const high = p.type === "high";
    markers.push({
      id: `pivot-${p.index}-${p.type}`,
      kind: p.label ?? (high ? "swing-high" : "swing-low"),
      date: p.date,
      price: p.price,
      text: p.label ?? (high ? "SH" : "SL"),
      position: high ? "above" : "below",
    });
  }
  for (const x of ms.breaks.filter((b) => inWindow(b.index)).slice(-6)) {
    markers.push({
      id: `${x.kind.toLowerCase()}-${x.index}`,
      kind: x.kind,
      date: x.date,
      price: x.level,
      text: x.kind,
      position: x.direction === "up" ? "above" : "below",
    });
  }
  for (const s of (liq?.sweeps ?? []).filter((x) => inWindow(x.index)).slice(-3)) {
    markers.push({
      id: `sweep-${s.side}-${s.index}`,
      kind: "sweep",
      date: s.date,
      price: s.extreme,
      text: s.side === "buy" ? "Sweep BSL" : "Sweep SSL",
      position: s.side === "buy" ? "above" : "below",
    });
  }
  if (vp) overlays.volumeProfile = vp;
  if (fib) {
    const f: FibOverlay = { from: fib.from, to: fib.to, levels: fib.levels };
    overlays.fib = f;
  }
  return { read, overlays };
}

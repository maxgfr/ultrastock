// Market structure, read the way a discretionary chartist reads it: swing
// pivots labelled HH/HL/LH/LL, the trend they make, the break of structure
// (BOS) that confirms it — "creux, creux, creux, nouveau sommet" — and the
// change of character (CHoCH) that ends it; the legs, the trendline through
// the higher lows, the structural stop under the last higher low and the
// targets above. `analyzeStructure` (chart-read.ts) aggregates this module and
// the Smart Money Concepts detectors (smc.ts) into one read and one set of
// chart overlays.
//
// Conventions follow patterns.ts: every function answers "as of bar `at`"
// (the last bar by default) from bars 0 … at only, pivots count only once
// confirmed (confirmedIndex ≤ at), and results carry their `reasons`.
import type { Bar } from "../providers/types.js";
import { atr } from "./indicators.js";
import { chandelierExit } from "./indicators/volatility.js";
import type { ChartPoint } from "./overlays.js";
import { type SwingPivot, supportResistance, swingPivots } from "./patterns.js";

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
  /** The other kinds of the targets merged into this one (spacedTargets), each once. */
  merged?: Target["kind"][];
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

/** Targets closer than this many ATR to a kept one are one target: T1–T3 a few cents apart tell a trader nothing. */
export const TARGET_MERGE_ATR = 0.5;

/**
 * The first `max` targets of a nearest-first list, spaced at least `minGapAtr`
 * ATR apart: a target within that distance of one already kept merges into it
 * (the nearer one stays, its reasons list what merged in). Targets past the
 * last kept one and farther than the gap are dropped.
 */
export function spacedTargets(sorted: readonly Target[], atr: number, opts: { max?: number; minGapAtr?: number } = {}): Target[] {
  const max = opts.max ?? 3;
  const gap = (opts.minGapAtr ?? TARGET_MERGE_ATR) * atr;
  const kept: Target[] = [];
  for (const t of sorted) {
    const into = kept.find((k) => Math.abs(k.price - t.price) < gap);
    if (into) {
      const merged = `merged within ${opts.minGapAtr ?? TARGET_MERGE_ATR} ATR: ${t.kind} ${fmt(t.price)}`;
      into.reasons = [...into.reasons, merged];
      if (t.kind !== into.kind && !into.merged?.includes(t.kind)) into.merged = [...(into.merged ?? []), t.kind];
    } else if (kept.length < max) kept.push({ ...t, reasons: [...t.reasons] });
    else break;
  }
  return kept;
}

// The structure read as evidence: the figures of a StructureRead (analytics/
// chart-read.ts) as dataset points, and the ids they were registered under put
// back on the overlays that draw them — so a chart shows which [E#] cites a
// zone, a stop or a target. Shared by `chart` (the whole read) and
// `technicals` (a few points of it).
import type { StructureRead } from "../analytics/chart-read.js";
import type { OverlayLine, OverlayZone, Overlays, Timeframe } from "../analytics/overlays.js";
import type { Point } from "../core/datasets.js";

const r6 = (x: number) => Number(x.toPrecision(10));

/** Every field `structurePoints` can register; `technicals` asks for a few of them. */
export type StructureField =
  | "close"
  | "atr"
  | "trend"
  | "higherLowsInRow"
  | "higherHighsInRow"
  | "lowerHighsInRow"
  | "lowerLowsInRow"
  | "lastHigherLow"
  | "lastSwingHigh"
  | "lastSwingLow"
  | "bos"
  | "choch"
  | "invalidation"
  | "stop"
  | "stopDistancePct"
  | "reload.low"
  | "reload.high"
  | "reload.score"
  | "supplyAbove.low"
  | "supplyAbove.high"
  | "demandBelow.low"
  | "demandBelow.high"
  | `target.${1 | 2 | 3}`
  | `target.${1 | 2 | 3}.r`
  | "sma200"
  | "aboveSma200"
  | "fvg.bullUnfilled"
  | "fvg.bullPartial"
  | "fvg.bearUnfilled"
  | "fvg.bearPartial"
  | "sweep"
  | "doubleBottom.neckline"
  | "doubleTop.neckline"
  | "range.top"
  | "range.bottom"
  | "po3"
  | "premiumDiscount"
  | "premiumDiscount.position";

/** The points `technicals` registers: the trend, the higher lows, the stop, the reload zone and the supply overhead. */
export const TECHNICALS_STRUCTURE_FIELDS: ReadonlySet<StructureField> = new Set<StructureField>([
  "trend",
  "higherLowsInRow",
  "lastHigherLow",
  "invalidation",
  "stop",
  "stopDistancePct",
  "reload.low",
  "reload.high",
  "reload.score",
  "supplyAbove.low",
  "supplyAbove.high",
]);

export interface StructurePointsOptions {
  /** Key prefix: `${sym}.chart` for the chart's own timeframe, `${sym}.chart.1w` for the weekly context. */
  prefix: string;
  /** The instrument's currency, for the price points. */
  currency: string;
  /** Registers only these fields; all by default. */
  fields?: ReadonlySet<StructureField>;
}

export interface StructurePoints {
  points: Point[];
  /** The field each point holds, aligned with `points`. */
  fields: string[];
}

const TF_WORDS: Record<Timeframe, string> = { "1d": "daily", "1w": "weekly", "1M": "monthly", "4h": "4-hour", "1h": "hourly", "15m": "15-minute" };
export const timeframeWords = (tf: Timeframe) => TF_WORDS[tf] ?? tf;

/** The read's figures as points, each with what it is, its unit and why. */
export function structurePoints(read: StructureRead, opts: StructurePointsOptions): StructurePoints {
  const { prefix, currency } = opts;
  const sym = read.symbol;
  const tf = timeframeWords(read.timeframe);
  const points: Point[] = [];
  const fields: string[] = [];
  const add = (field: StructureField, p: Omit<Point, "key">) => {
    if (opts.fields && !opts.fields.has(field)) return;
    if (typeof p.value === "number" && !Number.isFinite(p.value)) return;
    points.push({ key: `${prefix}.${field}`, ...p, value: typeof p.value === "number" ? r6(p.value) : p.value });
    fields.push(field);
  };
  if (!Number.isFinite(read.close)) return { points, fields };
  const why = (re: RegExp) => read.reasons.find((r) => re.test(r));
  add("close", { label: `${sym} last close (${tf} bars, ${read.asOf})`, value: read.close, unit: currency });
  add("atr", { label: `${sym} ATR(14) on ${tf} bars`, value: read.atr, unit: currency, formula: "Wilder's average true range, 14 bars" });
  add("trend", {
    label: `${sym} ${tf} market structure trend (up, down or range)`,
    value: read.trend,
    formula: why(/^trend /) ?? "the last break of structure sets the trend; none yet is a range",
  });
  add("higherLowsInRow", {
    label: `${sym} ${tf} higher lows in a row (consecutive HL swing lows)`,
    value: read.higherLowsInRow,
    unit: "count",
    formula: "zigzag swing lows (3/3 fractal pivots, swings under 0.5 ATR ignored), each above the one before",
  });
  add("higherHighsInRow", { label: `${sym} ${tf} higher highs in a row`, value: read.higherHighsInRow, unit: "count" });
  add("lowerHighsInRow", { label: `${sym} ${tf} lower highs in a row`, value: read.lowerHighsInRow, unit: "count" });
  add("lowerLowsInRow", { label: `${sym} ${tf} lower lows in a row`, value: read.lowerLowsInRow, unit: "count" });
  if (read.lastHigherLow)
    add("lastHigherLow", { label: `${sym} ${tf} last higher low (${read.lastHigherLow.date})`, value: read.lastHigherLow.price, unit: currency });
  if (read.lastSwingHigh)
    add("lastSwingHigh", { label: `${sym} ${tf} last swing high (${read.lastSwingHigh.date})`, value: read.lastSwingHigh.price, unit: currency });
  if (read.lastSwingLow)
    add("lastSwingLow", { label: `${sym} ${tf} last swing low (${read.lastSwingLow.date})`, value: read.lastSwingLow.price, unit: currency });
  if (read.bos)
    add("bos", {
      label: `${sym} ${tf} last break of structure (BOS), ${read.bos.direction}, closed through on ${read.bos.date}`,
      value: read.bos.level,
      unit: currency,
      formula: "a close beyond the last swing high (up) or swing low (down), in the trend's direction",
    });
  if (read.choch)
    add("choch", {
      label: `${sym} ${tf} last change of character (CHoCH), ${read.choch.direction}, closed through on ${read.choch.date}`,
      value: read.choch.level,
      unit: currency,
      formula: "a close beyond the last swing against the trend",
    });
  if (read.invalidation !== undefined)
    add("invalidation", {
      label: `${sym} ${tf} structure invalidation: a close ${read.trend === "down" ? "above" : "below"} this level prints a CHoCH`,
      value: read.invalidation,
      unit: currency,
      formula: read.trend === "down" ? "the last swing high (the last lower high)" : "the last swing low (the last higher low in an uptrend)",
    });
  if (read.structuralStop) {
    const s = read.structuralStop;
    add("stop", {
      label: `${sym} ${tf} structural stop for a ${s.side} (beyond the last swing ${s.side === "long" ? "low" : "high"})`,
      value: s.price,
      unit: currency,
      formula: why(/^structural stop/)?.replace(/^structural stop: /, "") ?? "0.3 ATR beyond the last swing",
    });
    add("stopDistancePct", { label: `${sym} ${tf} structural stop distance from the close`, value: s.distancePct, unit: "%" });
  }
  if (read.reload) {
    const z = read.reload;
    const f = `${z.score} confluences: ${z.confluences.join(", ")}`;
    add("reload.low", { label: `${sym} ${tf} best reload zone (${z.side}), low edge`, value: z.low, unit: currency, formula: f });
    add("reload.high", { label: `${sym} ${tf} best reload zone (${z.side}), high edge`, value: z.high, unit: currency, formula: f });
    add("reload.score", { label: `${sym} ${tf} best reload zone (${z.side}), confluence count`, value: z.score, unit: "count", formula: f });
  }
  if (read.supplyAbove) {
    const z = read.supplyAbove;
    const f = `${z.state} supply zone, base of ${z.date}`;
    add("supplyAbove.low", { label: `${sym} ${tf} nearest supply (sell) zone above the close, low edge`, value: z.low, unit: currency, formula: f });
    add("supplyAbove.high", { label: `${sym} ${tf} nearest supply (sell) zone above the close, high edge`, value: z.high, unit: currency, formula: f });
  }
  if (read.demandBelow) {
    const z = read.demandBelow;
    const f = `${z.state} demand zone, base of ${z.date}`;
    add("demandBelow.low", { label: `${sym} ${tf} nearest demand (buy) zone below the close, low edge`, value: z.low, unit: currency, formula: f });
    add("demandBelow.high", { label: `${sym} ${tf} nearest demand (buy) zone below the close, high edge`, value: z.high, unit: currency, formula: f });
  }
  read.targets.forEach((t, k) => {
    const n = (k + 1) as 1 | 2 | 3;
    add(`target.${n}`, { label: `${sym} ${tf} target ${n} (${t.kind})`, value: t.price, unit: currency });
    add(`target.${n}.r`, {
      label: `${sym} ${tf} target ${n} reward-to-risk against the structural stop`,
      value: t.r,
      unit: "R",
      formula: "(target − close) / (close − stop)",
    });
  });
  if (read.sma200 !== undefined) {
    add("sma200", { label: `${sym} 200-bar simple moving average (${tf})`, value: read.sma200, unit: currency });
    add("aboveSma200", { label: `${sym} ${tf} close above its 200-bar SMA`, value: read.aboveSma200 === true });
  }
  add("fvg.bullUnfilled", { label: `${sym} ${tf} bullish fair value gaps still unfilled (chart window)`, value: read.fvg.bullUnfilled, unit: "count" });
  add("fvg.bullPartial", { label: `${sym} ${tf} bullish fair value gaps partly filled (chart window)`, value: read.fvg.bullPartial, unit: "count" });
  add("fvg.bearUnfilled", { label: `${sym} ${tf} bearish fair value gaps still unfilled (chart window)`, value: read.fvg.bearUnfilled, unit: "count" });
  add("fvg.bearPartial", { label: `${sym} ${tf} bearish fair value gaps partly filled (chart window)`, value: read.fvg.bearPartial, unit: "count" });
  if (read.lastSweep)
    add("sweep", {
      label: `${sym} ${tf} last liquidity sweep (${read.lastSweep.side === "buy" ? "buy-side, above a high" : "sell-side, below a low"}) on ${read.lastSweep.date}`,
      value: read.lastSweep.level,
      unit: currency,
      formula: "a wick through the pool, then a close back inside",
    });
  if (read.doubleBottom)
    add("doubleBottom.neckline", {
      label: `${sym} ${tf} double bottom neckline (${read.doubleBottom.status})`,
      value: read.doubleBottom.neckline,
      unit: currency,
    });
  if (read.doubleTop)
    add("doubleTop.neckline", { label: `${sym} ${tf} double top neckline (${read.doubleTop.status})`, value: read.doubleTop.neckline, unit: currency });
  if (read.range) {
    add("range.top", { label: `${sym} ${tf} trading range top (${read.range.status})`, value: read.range.top, unit: currency });
    add("range.bottom", { label: `${sym} ${tf} trading range bottom (${read.range.status})`, value: read.range.bottom, unit: currency });
  }
  add("po3", {
    label: `${sym} ${tf} power of three phase (consolidation, manipulation, expansion)`,
    value: `${read.po3.phase}${read.po3.direction ? ` (${read.po3.direction})` : ""}`,
  });
  if (read.premiumDiscount) {
    const pd = read.premiumDiscount;
    add("premiumDiscount", {
      label: `${sym} ${tf} close in the premium or the discount of the last ${pd.impulse} impulse (or above / below it, beyond its range)`,
      value: pd.zone === "above" || pd.zone === "below" ? `${pd.zone} the impulse` : pd.zone,
    });
    add("premiumDiscount.position", {
      label: `${sym} ${tf} close position in the last ${pd.impulse} impulse (0 % its low, 100 % its high)`,
      value: pd.position * 100,
      unit: "%",
      formula: "above 50 % is premium, below is discount; above 100 % or below 0 % is beyond the impulse, neither",
    });
  }
  return { points, fields };
}

/** Registered ids by field, from points registered in order. */
export function idsByField(fields: readonly string[], ids: readonly string[]): Map<string, string> {
  const m = new Map<string, string>();
  fields.forEach((f, k) => {
    const id = ids[k];
    if (id) m.set(f, id);
  });
  return m;
}

const both = (a?: string, b?: string) => [a, b].filter(Boolean).join(", ") || undefined;

/**
 * Put each registered id on the overlay item that draws its figure: the stop
 * line, the reload zone, the nearest supply / demand zone, the targets, the
 * BOS / CHoCH, the necklines, the SMA 200, the range, premium / discount, the
 * last HL marker and the last sweep. Adds an invalidation line when the read
 * has one. Ids in `ids` are by field (idsByField).
 */
export function linkOverlayEvidence(overlays: Overlays, read: StructureRead, ids: ReadonlyMap<string, string>): void {
  const id = (f: string) => ids.get(f);
  for (const z of overlays.zones) {
    if (z.kind === "reload-long" || z.kind === "reload-short") {
      if (read.reload && z.low === read.reload.low && z.high === read.reload.high) z.evidence = both(id("reload.low"), id("reload.high"));
    } else if (z.kind === "supply" && read.supplyAbove && z.low === read.supplyAbove.low && z.high === read.supplyAbove.high)
      z.evidence = both(id("supplyAbove.low"), id("supplyAbove.high"));
    else if (z.kind === "demand" && read.demandBelow && z.low === read.demandBelow.low && z.high === read.demandBelow.high)
      z.evidence = both(id("demandBelow.low"), id("demandBelow.high"));
    else if (z.kind === "range") z.evidence = both(id("range.bottom"), id("range.top"));
    else if (z.kind === "premium" || z.kind === "discount") z.evidence = id("premiumDiscount.position");
  }
  for (const l of overlays.lines) {
    const p0 = l.points[0]?.price;
    if (l.id === "stop-structural") l.evidence = id("stop");
    else if (/^target-[123]$/.test(l.id)) l.evidence = id(`target.${l.id.slice(7)}`);
    else if (l.kind === "bos" && read.bos && p0 === read.bos.level) l.evidence = id("bos");
    else if (l.kind === "choch" && read.choch && p0 === read.choch.level) l.evidence = id("choch");
    else if (l.id === "neckline-double-bottom") l.evidence = id("doubleBottom.neckline");
    else if (l.id === "neckline-double-top") l.evidence = id("doubleTop.neckline");
    else if (l.id === "sma200") l.evidence = id("sma200");
  }
  for (const m of overlays.markers) {
    if (m.kind === "HL" && read.lastHigherLow && m.date === read.lastHigherLow.date) m.evidence = id("lastHigherLow");
    else if (m.kind === "sweep" && read.lastSweep && m.date === read.lastSweep.date) m.evidence = id("sweep");
    else if (m.kind === "BOS" && read.bos && m.date === read.bos.date) m.evidence = id("bos");
    else if (m.kind === "CHoCH" && read.choch && m.date === read.choch.date) m.evidence = id("choch");
  }
  if (read.invalidation !== undefined && !overlays.lines.some((l) => l.id === "invalidation")) {
    const from = (read.trend === "down" ? read.lastSwingHigh : read.lastSwingLow)?.date ?? read.asOf;
    const line: OverlayLine = {
      id: "invalidation",
      kind: "key-level",
      points: [{ date: from, price: read.invalidation }],
      label: `Invalidation (close ${read.trend === "down" ? "above" : "below"})`,
      style: "dashed",
      evidence: id("invalidation"),
      reasons: [`a close ${read.trend === "down" ? "above" : "below"} this level prints a change of character`],
      priority: 1,
    };
    overlays.lines.push(line);
  }
}

/** Open fair value gaps drawn on an overlay set, as points (low and high edges), nearest first. */
export function fvgZonePoints(
  overlays: Overlays,
  opts: { prefix: string; currency: string; symbol: string; limit: number },
): { points: Point[]; zones: OverlayZone[] } {
  const zones = overlays.zones.filter((z) => z.kind === "fvg-bull" || z.kind === "fvg-bear").slice(0, opts.limit);
  const tf = timeframeWords(overlays.timeframe);
  const points: Point[] = [];
  for (const z of zones) {
    const dir = z.kind === "fvg-bull" ? "bull" : "bear";
    const what = `${opts.symbol} ${tf} ${dir === "bull" ? "bullish" : "bearish"} fair value gap of ${z.from}${z.state ? ` (${z.state})` : ""}`;
    points.push(
      { key: `${opts.prefix}.fvg.${dir}.${z.from}.low`, label: `${what}, low edge`, value: r6(z.low), unit: opts.currency },
      { key: `${opts.prefix}.fvg.${dir}.${z.from}.high`, label: `${what}, high edge`, value: r6(z.high), unit: opts.currency },
    );
  }
  return { points, zones };
}

// The chart read: `analyzeStructure` aggregates the market structure
// (structure.ts) and the Smart Money Concepts detectors (smc.ts) into one
// `StructureRead` a command cites and one set of overlays a chart draws.
//
// It lives apart from both modules so neither imports the other through it:
// smc.ts builds on structure.ts, and this module builds on both.
import type { Bar } from "../providers/types.js";
import { sma } from "./indicators.js";
import type { ChartPoint, FibOverlay, OverlayLine, OverlayMarker, OverlayZone, Overlays, Timeframe } from "./overlays.js";
import { emptyOverlays } from "./overlays.js";
import { supportResistance } from "./patterns.js";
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
import {
  fmt,
  lastImpulse,
  lastIndex,
  marketStructure,
  type StructureBreak,
  type StructureOptions,
  spacedTargets,
  structureStops,
  type Target,
  type Trend,
  targets,
  trendLegs,
  trendline,
} from "./structure.js";

/**
 * Where the close sits against an impulse, in words: "in the premium of the last
 * down impulse", or "above the last down impulse" once it is beyond the impulse —
 * outside 0–100 % of the range a close is neither premium nor discount.
 */
function pdWhere(zone: string, impulse: "up" | "down"): string {
  return zone === "above" || zone === "below" ? `${zone} the last ${impulse} impulse` : `in the ${zone} of the last ${impulse} impulse`;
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
  /**
   * The nearest targets (up to 3, at least half an ATR apart: a closer one merges into the nearer, its kind in `merged`)
   * with their R multiple against the structural stop (2 ATR when there is none).
   */
  targets: { kind: string; price: number; r: number; merged?: string[] }[];
  sma200?: number;
  aboveSma200?: boolean;
  /** Fair value gaps formed in the chart window and not filled yet (untouched / partly filled). */
  fvg: { bullUnfilled: number; bullPartial: number; bearUnfilled: number; bearPartial: number };
  lastSweep?: { side: "buy" | "sell"; date: string; level: number };
  doubleBottom?: { status: string; neckline: number };
  doubleTop?: { status: string; neckline: number };
  range?: { top: number; bottom: number; status: string };
  po3: { phase: string; direction?: string };
  /** Where the close sits in the last impulse: premium (above its 0.5), discount, or above / below the impulse when beyond it. */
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
  // the nearest targets, one within half an ATR of a target already kept merged into it (a resistance on a swing high)
  const topTargets: Target[] = spacedTargets(tgts, a, { max: 3 });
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
    targets: topTargets.map((t) => ({ kind: t.kind, price: t.price, r: t.r, ...(t.merged?.length ? { merged: t.merged } : {}) })),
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
  if (pd && imp) reasons.push(`close ${pdWhere(pd.zone, imp.direction)} (${(pd.position * 100).toFixed(0)} % of its range)`);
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
  // the zones the read cites are always drawn, even when a straddling zone is nearer the close
  if (demandBelow && !demands.includes(demandBelow)) demands.push(demandBelow);
  if (supplyAbove && !supplies.includes(supplyAbove)) supplies.push(supplyAbove);
  for (const z of [...demands, ...supplies]) {
    zones.push({
      id: `${z.side}-${z.baseIndex}`,
      kind: z.side,
      from: z.baseDate,
      low: z.low,
      high: z.high,
      // the renderers add the state, the score and the timeframe to a zone's label
      label: z.side === "demand" ? "Demand" : "Supply",
      state: z.state,
      reasons: z.reasons,
      // the nearest demand below and supply above are the ones a chartist keeps on the chart
      priority: z === demandBelow || z === supplyAbove ? 1 : 2,
    });
  }
  reloads.slice(0, 2).forEach((z, k) => {
    zones.push({
      id: `reload-${z.side}-${k + 1}`,
      kind: z.side === "long" ? "reload-long" : "reload-short",
      from: imp?.to.date ?? ms.pivots[ms.pivots.length - 1]?.date ?? asOf,
      low: z.low,
      high: z.high,
      label: `Reload ${z.side}`,
      score: z.score,
      reasons: z.reasons,
      priority: k === 0 ? 1 : 2,
    });
  });
  const openFvgs = nearest(
    fvgs.filter((g) => g.state !== "filled" && inWindow(g.index)),
    (g) => (g.low + g.high) / 2,
  ).slice(0, 6);
  openFvgs.forEach((g, k) => {
    zones.push({
      id: `fvg-${g.direction}-${g.index}`,
      kind: g.direction === "bull" ? "fvg-bull" : "fvg-bear",
      from: known[g.index - 1]!.date,
      low: g.low,
      high: g.high,
      label: `FVG ${g.direction === "bull" ? "bullish" : "bearish"}${g.state === "partial" ? `, ${g.fillPct.toFixed(0)} % filled` : ""}`,
      state: g.state,
      reasons: g.reasons,
      // the two nearest the close: older gaps are context
      priority: k < 2 ? 1 : 2,
    });
  });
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
          label: `${kind === "resistance" ? "Resistance" : "Support"} ${fmt(l.price)}`,
          score: l.touches,
          reasons: l.reasons,
          priority: 2,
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
      label: `Range, ${rd.status}`,
      reasons: rd.reasons,
      priority: 2,
    });
  }
  if (vp) zones.push({ id: "value-area-1", kind: "value-area", from: vp.from, to: vp.to, low: vp.val, high: vp.vah, label: "Value area (70 %)", priority: 2 });
  if (imp && pd) {
    const lo = Math.min(imp.from.price, imp.to.price);
    const hi = Math.max(imp.from.price, imp.to.price);
    zones.push({ id: "premium-1", kind: "premium", from: imp.from.date, low: pd.equilibrium, high: hi, label: "Premium", priority: 2 });
    zones.push({ id: "discount-1", kind: "discount", from: imp.from.date, low: lo, high: pd.equilibrium, label: "Discount", priority: 2 });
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
      priority: 2,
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
      priority: 1,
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
      priority: 1,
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
      priority: 1,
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
      priority: 2,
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
        priority: 2,
      });
    }
    for (const l of liq.periodLevels) {
      lines.push({
        id: `liquidity-${l.kind}`,
        kind: l.kind.endsWith("H") ? "liquidity-buy" : "liquidity-sell",
        points: [{ date: l.date, price: l.price }],
        label: `${l.kind} ${fmt(l.price)}`,
        style: "dotted",
        priority: 2,
      });
    }
  }
  const smaPts: ChartPoint[] = [];
  for (let i = winStart; i <= at; i++) {
    const v = sma200s[i];
    if (v !== undefined) smaPts.push({ date: known[i]!.date, price: v });
  }
  if (smaPts.length >= 2) lines.push({ id: "sma200", kind: "sma200", points: smaPts, label: "SMA 200", priority: 2 });
  if (vp) lines.push({ id: "poc-1", kind: "poc", points: [{ date: vp.from, price: vp.poc }], label: `POC ${fmt(vp.poc)}`, priority: 2 });

  // ---- overlays: markers
  const markers: OverlayMarker[] = overlays.markers;
  // the last 30 pivots in the window: enough to read the structure without burying the candles;
  // the focus view keeps the last 12
  const pivots = ms.pivots.filter((x) => inWindow(x.index)).slice(-30);
  pivots.forEach((p, k) => {
    const high = p.type === "high";
    markers.push({
      id: `pivot-${p.index}-${p.type}`,
      kind: p.label ?? (high ? "swing-high" : "swing-low"),
      date: p.date,
      price: p.price,
      text: p.label ?? (high ? "SH" : "SL"),
      position: high ? "above" : "below",
      priority: k >= pivots.length - 12 ? 1 : 2,
    });
  });
  const breaks = ms.breaks.filter((b) => inWindow(b.index)).slice(-6);
  for (const x of breaks) {
    // The last BOS and the last CHoCH are essential, but a break already drawn as a line carries its label there.
    const last = breaks.filter((b) => b.kind === x.kind).pop() === x;
    const drawn = lines.some((l) => l.id === `${x.kind.toLowerCase()}-${x.index}`);
    markers.push({
      id: `${x.kind.toLowerCase()}-${x.index}`,
      kind: x.kind,
      date: x.date,
      price: x.level,
      text: x.kind,
      position: x.direction === "up" ? "above" : "below",
      priority: last && !drawn ? 1 : 2,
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
      priority: 2,
    });
  }
  if (vp) overlays.volumeProfile = vp;
  if (fib) {
    const f: FibOverlay = { from: fib.from, to: fib.to, levels: fib.levels };
    overlays.fib = f;
  }
  return { read, overlays };
}

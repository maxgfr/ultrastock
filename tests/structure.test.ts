import { describe, expect, it } from "vitest";
import { atr } from "../src/analytics/indicators.js";
import { analyzeStructure } from "../src/analytics/chart-read.js";
import { marketStructure, spacedTargets, structureStops, TARGET_MERGE_ATR, type Target, targets, trendLegs, trendline } from "../src/analytics/structure.js";
import { day, fromCloses, randomWalk } from "./helpers/series.js";

/** Piecewise-linear closes through the given (index, price) knots. */
function path(knots: Array<[number, number]>): number[] {
  const out: number[] = [];
  for (let k = 0; k + 1 < knots.length; k++) {
    const [i0, p0] = knots[k]!;
    const [i1, p1] = knots[k + 1]!;
    for (let i = i0; i < i1; i++) out.push(p0 + ((p1 - p0) * (i - i0)) / (i1 - i0));
  }
  out.push(knots[knots.length - 1]![1]);
  return out;
}

// "creux, creux, creux, nouveau sommet": lows 9.5 (bar 4) → 12.5 (14) → 15.5 (24) → 18.5 (34), each a
// higher low; highs 18.5 (10) → 21.5 (20) → 24.5 (30) → 28.5 (42); then a drop through the last
// higher low. With pad 0.5 a pivot's high/low is its close ± 0.5, and 3/3 fractals confirm 3 bars later.
const closes = path([
  [0, 14],
  [4, 10],
  [10, 18],
  [14, 13],
  [20, 21],
  [24, 16],
  [30, 24],
  [34, 19],
  [42, 28],
  [50, 17],
]);
const bars = fromCloses(closes, 0.5);

describe("market structure", () => {
  it("three higher lows then a close above the last swing high: uptrend, BOS at that bar", () => {
    const ms = marketStructure(bars, { at: 42 })!;
    expect(ms.trend).toBe("up");
    expect(ms.higherLowsInRow).toBe(3);
    expect(ms.higherHighsInRow).toBe(2);
    expect(ms.pivots.map((p) => [p.index, p.label ?? p.type])).toEqual([
      [4, "low"],
      [10, "high"],
      [14, "HL"],
      [20, "HH"],
      [24, "HL"],
      [30, "HH"],
      [34, "HL"],
    ]);
    // bar 39 closes at 24.625, the first close above the 24.5 high of bar 30
    expect(ms.bos).toMatchObject({ kind: "BOS", direction: "up", index: 39, date: day(39), level: 24.5, pivotIndex: 30 });
    expect(ms.breaks.map((b) => [b.kind, b.index, b.level])).toEqual([
      ["BOS", 19, 18.5],
      ["BOS", 29, 21.5],
      ["BOS", 39, 24.5],
    ]);
    expect(ms.choch).toBeUndefined();
    expect(ms.lastHigherLow).toMatchObject({ index: 34, price: 18.5 });
    expect(ms.lastSwingHigh).toMatchObject({ index: 30, price: 24.5 });
    expect(ms.invalidation).toBe(18.5);
    expect(ms.reasons.join("\n")).toMatch(/3 higher lows in a row/);
  });

  it("a close below the last higher low is a change of character", () => {
    const ms = marketStructure(bars)!;
    // bar 49 closes at 18.375 < 18.5
    expect(ms.choch).toMatchObject({ kind: "CHoCH", direction: "down", index: 49, level: 18.5, pivotIndex: 34 });
    expect(ms.trend).toBe("down");
    expect(ms.bos!.index).toBe(39);
    expect(ms.reasons.join("\n")).toMatch(/CHoCH/);
  });

  it("before any break the structure is a range", () => {
    expect(marketStructure(bars, { at: 15 })!.trend).toBe("range");
    expect(marketStructure([])).toBeUndefined();
  });

  it("splits the zigzag into impulse and pullback legs, sized in % and ATR", () => {
    const legs = trendLegs(bars, { at: 37 });
    expect(legs.map((l) => [l.direction, l.kind, l.from.index, l.to.index, l.provisional])).toEqual([
      ["up", "impulse", 4, 10, false],
      ["down", "pullback", 10, 14, false],
      ["up", "impulse", 14, 20, false],
      ["down", "pullback", 20, 24, false],
      ["up", "impulse", 24, 30, false],
      ["down", "pullback", 30, 34, false],
      ["up", "pullback", 34, 37, true],
    ]);
    const l = legs[4]!;
    expect(l.amplitudePct).toBeCloseTo((24.5 / 15.5 - 1) * 100, 10);
    expect(l.amplitudeAtr).toBeCloseTo(9 / atr(bars.slice(0, 38))[37]!, 10);
  });
});

describe("trendline through the higher lows", () => {
  it("fits the last three rising lows, projects to `at`, counts touches", () => {
    const t = trendline(bars, { at: 42 })!;
    expect(t.anchors.map((a) => a.index)).toEqual([14, 24, 34]);
    expect(t.slope).toBeCloseTo(0.3, 10);
    expect(t.value).toBeCloseTo(18.5 + 0.3 * 8, 10);
    expect(t.touches).toEqual(expect.arrayContaining([14, 24, 34]));
    expect(t.broken).toBe(false);
    expect(t.to).toEqual({ date: day(42), price: t.value });
  });

  it("uses only lows confirmed by `at`", () => {
    // the low of bar 34 is confirmed at 37
    expect(trendline(bars, { at: 36 })!.anchors.map((a) => a.index)).toEqual([4, 14, 24]);
  });

  it("is broken by a close more than 0.25 ATR below the line after the last anchor", () => {
    const t = trendline(bars)!;
    expect(t.broken).toBe(true);
    // bar 46 closes 22.5 above the line (22.1); bar 47 closes 21.125, 1.275 below 22.4
    expect(t.brokenIndex).toBe(47);
    expect(t.reasons.join("\n")).toMatch(/broken/);
  });
});

describe("stops and targets", () => {
  it("structural stop = last higher low − 0.3 ATR; chandelier and 2 ATR alongside", () => {
    const a = atr(bars.slice(0, 43))[42]!;
    const s = structureStops(bars, { at: 42 })!;
    expect(s.side).toBe("long");
    expect(s.structural!.price).toBeCloseTo(18.5 - 0.3 * a, 10);
    expect(s.structural!.distancePct).toBeCloseTo(((28 - (18.5 - 0.3 * a)) / 28) * 100, 10);
    expect(s.atr2.price).toBeCloseTo(28 - 2 * a, 10);
    expect(s.chandelier).toBeDefined();
    expect(s.structural!.reasons.join(" ")).toMatch(/higher low/);
  });

  it("targets above the close, sorted ascending, each with its R multiple against the structural stop", () => {
    const stop = structureStops(bars, { at: 37 })!.structural!.price;
    const close = closes[37]!; // 22.375
    const t = targets(bars, stop, { at: 37 });
    const prices = t.map((x) => x.price);
    expect(prices).toEqual([...prices].sort((x, y) => x - y));
    expect(t.every((x) => x.price > close)).toBe(true);
    const find = (kind: string) => t.find((x) => x.kind === kind)!;
    expect(find("swing-high").price).toBe(24.5);
    expect(find("swing-high").r).toBeCloseTo((24.5 - close) / (close - stop), 10);
    // last impulse 15.5 → 24.5 (9 points), projected from the last higher low 18.5
    expect(find("measured-move").price).toBeCloseTo(27.5, 10);
    expect(find("fib-1.272").price).toBeCloseTo(15.5 + 1.272 * 9, 10);
    expect(find("fib-1.618").price).toBeCloseTo(15.5 + 1.618 * 9, 10);
    expect(t.every((x) => x.r > 0)).toBe(true);
  });

  it("spaces targets at least half an ATR apart: a closer one merges into the nearer, its kind in the reasons", () => {
    const t = (kind: Target["kind"], price: number): Target => ({ kind, price, date: day(1), distancePct: 0, r: price - 100, reasons: [kind] });
    // CAC 40, live: T1 8257.88, T2 8271.48, T3 8286.47 with an ATR near 100 — three targets 0.14 ATR apart
    const sorted = [
      t("swing-high", 8257.88),
      t("resistance", 8271.48),
      t("fib-1.272", 8286.47),
      t("measured-move", 8400),
      t("fib-1.618", 8420),
      t("swing-high", 8600),
      t("resistance", 8800),
    ];
    const kept = spacedTargets(sorted, 100);
    expect(kept.map((x) => x.price)).toEqual([8257.88, 8400, 8600]);
    expect(kept[0]!.merged).toEqual(["resistance", "fib-1.272"]);
    expect(kept[0]!.reasons.join(" ")).toMatch(/merged within 0\.5 ATR: resistance 8271\.48/);
    expect(kept[1]!.merged).toEqual(["fib-1.618"]);
    expect(kept[2]!.merged).toBeUndefined();
    for (let k = 1; k < kept.length; k++) expect(Math.abs(kept[k]!.price - kept[k - 1]!.price)).toBeGreaterThanOrEqual(0.5 * 100);
    // the input is left as it was
    expect(sorted[0]!.reasons).toEqual(["swing-high"]);
    expect(spacedTargets(sorted, 100, { minGapAtr: 0.1 }).map((x) => x.price)).toEqual([8257.88, 8271.48, 8286.47]);
    expect(TARGET_MERGE_ATR).toBe(0.5);
  });
});

describe("analyzeStructure", () => {
  it("reads the chart like the analyst: trend, creux count, BOS, invalidation, stop, targets", () => {
    const { read, overlays } = analyzeStructure(bars, { symbol: "TEST", timeframe: "1d", at: 42 });
    expect(read.trend).toBe("up");
    expect(read.higherLowsInRow).toBe(3);
    expect(read.bos).toMatchObject({ direction: "up", date: day(39), level: 24.5 });
    expect(read.invalidation).toBe(18.5);
    expect(read.structuralStop!.price).toBeLessThan(18.5);
    expect(overlays.asOf).toBe(day(42));
    expect(overlays.markers.filter((m) => m.kind === "HL")).toHaveLength(3);
    expect(overlays.markers.some((m) => m.kind === "BOS" && m.date === day(39))).toBe(true);
    expect(overlays.lines.some((l) => l.kind === "trendline")).toBe(true);
    expect(overlays.lines.some((l) => l.kind === "stop")).toBe(true);
    expect(read.reasons.length).toBeGreaterThan(0);
  });

  it("keeps the overlays readable on a long noisy series", () => {
    const rw = randomWalk(500, 11);
    const { overlays } = analyzeStructure(rw, { symbol: "RW", timeframe: "1d" });
    expect(overlays.zones.filter((z) => z.kind === "fvg-bull" || z.kind === "fvg-bear").length).toBeLessThanOrEqual(6);
    expect(overlays.zones.filter((z) => z.kind === "resistance").length).toBeLessThanOrEqual(2);
    expect(overlays.zones.filter((z) => z.kind === "support").length).toBeLessThanOrEqual(2);
    expect(new Set(overlays.zones.map((z) => z.id)).size).toBe(overlays.zones.length);
    expect(new Set(overlays.lines.map((z) => z.id)).size).toBe(overlays.lines.length);
    expect(overlays.volumeProfile).toBeDefined();
    const sma = overlays.lines.find((l) => l.kind === "sma200")!;
    expect(sma.points.length).toBeGreaterThan(2);
  });

  it("gives targets half an ATR apart at least, on every bar of a noisy series", () => {
    const rw = randomWalk(400, 5);
    let seen = 0;
    for (let k = 60; k < rw.length; k += 7) {
      const { read } = analyzeStructure(rw, { symbol: "RW", timeframe: "1d", at: k });
      for (let j = 1; j < read.targets.length; j++)
        expect(Math.abs(read.targets[j]!.price - read.targets[j - 1]!.price), `bar ${k}`).toBeGreaterThanOrEqual(0.5 * read.atr - 1e-9);
      seen += read.targets.length;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it("ranks every drawing: the focus view keeps the last 12 swings, the last break, stop, targets and the nearest zones", () => {
    const rw = randomWalk(500, 11);
    const { read, overlays } = analyzeStructure(rw, { symbol: "RW", timeframe: "1d" });
    const all = [...overlays.zones, ...overlays.lines, ...overlays.markers];
    for (const x of all) expect([1, 2, 3], x.id).toContain(x.priority);
    const essential = (xs: { priority?: number }[]) => xs.filter((x) => x.priority === 1);
    const pivots = overlays.markers.filter((m) => ["HH", "HL", "LH", "LL", "swing-high", "swing-low"].includes(m.kind));
    expect(pivots.length).toBeGreaterThan(12);
    expect(essential(pivots)).toEqual(pivots.slice(-12));
    for (const kind of ["stop", "target"] as const) for (const l of overlays.lines.filter((x) => x.kind === kind)) expect(l.priority).toBe(1);
    for (const kind of ["sma200", "poc", "liquidity-buy", "liquidity-sell"] as const)
      for (const l of overlays.lines.filter((x) => x.kind === kind)) expect(l.priority, l.id).toBe(2);
    for (const kind of ["support", "resistance", "range", "value-area", "premium", "discount"] as const)
      for (const z of overlays.zones.filter((x) => x.kind === kind)) expect(z.priority, z.id).toBe(2);
    expect(essential(overlays.zones.filter((z) => z.kind === "fvg-bull" || z.kind === "fvg-bear")).length).toBeLessThanOrEqual(2);
    expect(essential(overlays.zones.filter((z) => z.kind === "reload-long" || z.kind === "reload-short")).length).toBeLessThanOrEqual(1);
    if (read.demandBelow) expect(overlays.zones.find((z) => z.kind === "demand" && z.low === read.demandBelow!.low)?.priority).toBe(1);
    if (read.supplyAbove) expect(overlays.zones.find((z) => z.kind === "supply" && z.low === read.supplyAbove!.low)?.priority).toBe(1);
    expect(essential(overlays.markers.filter((m) => m.kind === "sweep"))).toEqual([]);
  });
});

describe("never looks ahead", () => {
  const rw = randomWalk(400, 7);
  for (const k of [40, 120, 250, 399]) {
    it(`at = ${k} equals running on bars 0…${k}`, () => {
      const pre = rw.slice(0, k + 1);
      const full = analyzeStructure(rw, { symbol: "RW", timeframe: "1d", at: k });
      const prefix = analyzeStructure(pre, { symbol: "RW", timeframe: "1d" });
      expect(full.read).toEqual(prefix.read);
      expect(full.overlays).toEqual(prefix.overlays);
      expect(marketStructure(rw, { at: k })).toEqual(marketStructure(pre));
      expect(trendLegs(rw, { at: k })).toEqual(trendLegs(pre));
      expect(trendline(rw, { at: k })).toEqual(trendline(pre));
      expect(structureStops(rw, { at: k })).toEqual(structureStops(pre));
    });
  }

  it("a break, once printed, stays in the history: breaks known at k are the full series' breaks up to k", () => {
    const all = marketStructure(rw)!.breaks;
    for (const k of [60, 200, 350]) expect(marketStructure(rw.slice(0, k + 1))!.breaks).toEqual(all.filter((b) => b.index <= k));
  });
});

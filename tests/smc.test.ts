import { describe, expect, it } from "vitest";
import { atr } from "../src/analytics/indicators.js";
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
} from "../src/analytics/smc.js";
import type { Bar } from "../src/providers/types.js";
import { bar, day, fromCloses, randomWalk } from "./helpers/series.js";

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

describe("fair value gaps", () => {
  // bar 0 high 10, bar 2 low 11: a bullish gap 10–11; bar 3 dips to 10.6 (40 % filled), bar 4 to 9.9 (filled)
  const bars: Bar[] = [
    bar(day(0), 9.5, 10, 9, 9.8),
    bar(day(1), 9.8, 13, 9.5, 12.8),
    bar(day(2), 12.6, 12.9, 11, 12.2),
    bar(day(3), 12.2, 12.4, 10.6, 11.5),
    bar(day(4), 11.5, 11.8, 9.9, 10.2),
  ];

  it("finds a bullish three-candle gap and tracks its fill as of `at`", () => {
    expect(fairValueGaps(bars, { at: 2 })).toMatchObject([{ direction: "bull", index: 2, low: 10, high: 11, state: "unfilled", fillPct: 0 }]);
    const partial = fairValueGaps(bars, { at: 3 })[0]!;
    expect(partial.state).toBe("partial");
    expect(partial.fillPct).toBeCloseTo(40, 10);
    const filled = fairValueGaps(bars)[0]!;
    expect([filled.state, filled.filledIndex, filled.fillPct]).toEqual(["filled", 4, 100]);
    expect(filled.reasons.join(" ")).toMatch(/filled on/);
  });

  it("mirrors for a bearish gap and skips gaps below the size floor", () => {
    const down: Bar[] = [bar(day(0), 20.5, 21, 20, 20.2), bar(day(1), 20.2, 20.4, 17, 17.2), bar(day(2), 17.2, 19, 16.5, 17)];
    expect(fairValueGaps(down)).toMatchObject([{ direction: "bear", low: 19, high: 20, state: "unfilled" }]);
    expect(fairValueGaps(down, { minSizeAtr: 5 })).toEqual([]);
  });
});

describe("liquidity", () => {
  // swing high 15.5 at bar 5 (confirmed at 8), pullback to 11, back up to 14
  const closes = path([
    [0, 10],
    [5, 15],
    [10, 11],
    [15, 14],
  ]);

  it("lists the untaken swing high as buy-side liquidity, then the sweep that takes it", () => {
    const bars = fromCloses(closes, 0.5);
    const before = liquidity(bars, { periodLevels: false })!;
    expect(before.buySide.map((p) => p.price)).toContain(15.5);
    expect(before.sweeps).toEqual([]);
    // a wick to 16 that closes back at 14.5, below the 15.5 high: a liquidity grab
    const swept = [...bars, bar(day(16), 14, 16, 13.8, 14.5)];
    const after = liquidity(swept, { periodLevels: false })!;
    expect(after.sweeps).toMatchObject([{ side: "buy", index: 16, level: 15.5, extreme: 16, pivotIndex: 5 }]);
    expect(after.buySide.map((p) => p.price)).not.toContain(15.5);
    expect(after.sweeps[0]!.reasons[0]).toMatch(/buy-side sweep/);
    // a close above the level is a break, not a sweep
    const broken = liquidity([...bars, bar(day(16), 14, 16, 13.8, 15.8)], { periodLevels: false })!;
    expect(broken.sweeps).toEqual([]);
  });

  it("clusters equal highs into one pool", () => {
    const eq = path([
      [0, 10],
      [5, 15],
      [10, 11],
      [15, 15],
      [20, 11],
    ]);
    const l = liquidity(fromCloses(eq, 0.5), { periodLevels: false })!;
    const pool = l.buySide.find((p) => p.price === 15.5)!;
    expect(pool.count).toBe(2);
    expect(pool.equal).toBe(true);
    expect(pool.pivots.map((p) => p.index)).toEqual([5, 15]);
  });

  it("adds the previous week's and month's high and low", () => {
    const l = liquidity(randomWalk(80, 3))!; // day(79) = 2020-03-20
    const kinds = l.periodLevels.map((x) => x.kind);
    expect(kinds).toEqual(["PWH", "PWL", "PMH", "PML"]);
    expect(l.periodLevels.find((x) => x.kind === "PMH")!.date).toBe("2020-02-01");
    expect(l.periodLevels.find((x) => x.kind === "PWH")!.date).toBe("2020-03-09");
  });
});

describe("double bottom", () => {
  // lows 9.5 (bar 8) and 9.7 (bar 20), neckline the 15.5 high of bar 14, then a rally through it
  const closes = path([
    [0, 18],
    [8, 10],
    [14, 15],
    [20, 10.2],
    [30, 18],
  ]);
  const bars = fromCloses(closes, 0.5);

  it("is forming until a close above the neckline confirms it", () => {
    const forming = doubleBottom(bars, { at: 24 })!;
    expect(forming.status).toBe("forming");
    expect(forming.first).toMatchObject({ index: 8, price: 9.5 });
    expect(forming.second.price).toBeCloseTo(9.7, 10);
    expect(forming.neckline).toMatchObject({ index: 14, price: 15.5 });
    const done = doubleBottom(bars)!;
    expect(done.status).toBe("confirmed");
    // closes climb 0.78 a bar from 10.2 at bar 20: 15.66 at bar 27 is the first above 15.5
    expect(done.confirmedIndex).toBe(27);
    expect(done.reasons.join(" ")).toMatch(/confirmed/);
  });

  it("sees the second low while it is still forming, before its pivot is confirmed", () => {
    const early = doubleBottom(bars, { at: 21 })!;
    expect(early.provisional).toBe(true);
    expect(early.second.index).toBe(20);
  });

  it("rejects lows too far apart and finds the mirror top", () => {
    const deeper = path([
      [0, 18],
      [8, 10],
      [14, 15],
      [20, 6],
      [26, 12],
    ]);
    expect(doubleBottom(fromCloses(deeper, 0.5))).toBeUndefined();
    const top = fromCloses(
      closes.map((c) => 30 - c),
      0.5,
    );
    const dt = doubleTop(top)!;
    expect(dt.status).toBe("confirmed");
    expect(dt.neckline.price).toBe(14.5);
  });
});

describe("Fibonacci and premium / discount", () => {
  it("retracements back from the impulse's end, extensions beyond it", () => {
    const f = fibLevels({ date: day(0), price: 100 }, { date: day(10), price: 200 });
    expect(f.retracements.map((x) => [x.ratio, Number(x.price.toFixed(6))])).toEqual([
      [0.382, 161.8],
      [0.5, 150],
      [0.618, 138.2],
      [0.705, 129.5],
      [0.75, 125],
      [0.786, 121.4],
    ]);
    expect(f.extensions.map((x) => [x.ratio, Number(x.price.toFixed(6))])).toEqual([
      [1.272, 227.2],
      [1.618, 261.8],
      [2, 300],
    ]);
    const down = fibLevels({ date: day(0), price: 200 }, { date: day(10), price: 100 });
    expect(down.retracements[0]!.price).toBeCloseTo(138.2, 10); // the short reload at the 38.2 %
    expect(down.extensions[2]!.price).toBeCloseTo(0, 10);
  });

  it("premium above the 0.5, discount below", () => {
    const from = { date: day(0), price: 100 };
    const to = { date: day(10), price: 200 };
    expect(premiumDiscount(170, from, to)).toEqual({ equilibrium: 150, position: 0.7, zone: "premium" });
    expect(premiumDiscount(120, to, from)).toMatchObject({ zone: "discount", position: 0.2 });
    expect(premiumDiscount(150, from, to).zone).toBe("equilibrium");
    expect(premiumDiscount(200, from, to).zone).toBe("premium");
    expect(premiumDiscount(100, to, from).zone).toBe("discount");
  });

  it("beyond the impulse (outside 0–100 % of its range) is neither premium nor discount", () => {
    const from = { date: day(0), price: 200 };
    const to = { date: day(10), price: 100 };
    const above = premiumDiscount(216.89, from, to);
    expect(above.zone).toBe("above");
    expect(above.position).toBeCloseTo(1.1689, 10);
    expect(premiumDiscount(90, from, to)).toMatchObject({ zone: "below", position: -0.1 });
  });
});

describe("volume profile", () => {
  // price 0–10, 10 bins of 1: 10 a bin from 0–3 and 4–10, a hole at 3–4, extra volume at 4–7
  const bars: Bar[] = [
    bar(day(0), 1, 3, 0, 2, 30),
    bar(day(1), 5, 10, 4, 6, 60),
    bar(day(2), 5, 6, 5, 5.5, 50),
    bar(day(3), 4.5, 5, 4, 4.5, 30),
    bar(day(4), 6.5, 7, 6, 6.5, 20),
  ];

  it("puts the POC on the heaviest bin and grows the 70 % value area toward the heavier side", () => {
    const vp = volumeProfile(bars, 0, 4, { bins: 10 })!;
    expect(vp.bins.map((b) => Math.round(b.volume * 1e6) / 1e6)).toEqual([10, 10, 10, 0, 40, 60, 30, 10, 10, 10]);
    expect(vp.poc).toBeCloseTo(5.5, 10);
    // 60 → +40 (bin 4) → +30 (bin 6) → bin 3 (0) vs bin 7 (10): +10 = 140 ≥ 133
    expect(vp.val).toBeCloseTo(4, 10);
    expect(vp.vah).toBeCloseTo(8, 10);
    expect(vp.lowVolumeNodes).toHaveLength(1);
    expect(vp.lowVolumeNodes[0]!.low).toBeCloseTo(3, 10);
    expect(vp.lowVolumeNodes[0]!.high).toBeCloseTo(4, 10);
    expect([vp.from, vp.to]).toEqual([day(0), day(4)]);
  });

  it("is undefined without volume", () => {
    expect(
      volumeProfile(
        bars.map(({ volume: _v, ...b }) => b),
        0,
        4,
      ),
    ).toBeUndefined();
  });
});

describe("range deviation and PO3", () => {
  // a Darvas box 100–104 (top bar 2, bottom bar 5, confirmed bar 8), a sweep below at bar 10, expansion at 12
  const bars: Bar[] = [
    bar(day(0), 99, 100, 98, 99.5),
    bar(day(1), 99.5, 101, 99, 100.5),
    bar(day(2), 100.5, 104, 100, 103),
    bar(day(3), 103, 103.5, 101, 102),
    bar(day(4), 102, 103, 100.5, 101),
    bar(day(5), 101, 102, 100, 100.5),
    bar(day(6), 100.5, 102.5, 100.2, 102),
    bar(day(7), 102, 103.5, 101, 103),
    bar(day(8), 103, 103.8, 101.5, 102),
    bar(day(9), 102, 102.5, 100.5, 101),
    bar(day(10), 101, 101.5, 98, 100.8),
    bar(day(11), 100.8, 103, 100.5, 102.8),
    bar(day(12), 102.8, 106, 102.5, 105.5),
    bar(day(13), 105.5, 107, 105, 106.5),
  ];

  it("walks consolidation → manipulation → expansion", () => {
    expect(po3(bars, { at: 9 })).toMatchObject({ phase: "consolidation", range: { top: 104, bottom: 100 } });
    const m = po3(bars, { at: 10 });
    expect(m.phase).toBe("manipulation");
    expect(m.direction).toBe("bullish");
    expect(m.manipulation).toMatchObject({ side: "below", extreme: 98, startIndex: 10, reentryIndex: 10 });
    const e = po3(bars, { at: 12 });
    expect(e.phase).toBe("expansion");
    expect(e.expansion).toMatchObject({ index: 12, by: "range-break" });
    expect(po3(bars.slice(0, 5)).phase).toBe("none");
  });

  it("tells a deviation (back inside) from a breakout (held outside)", () => {
    expect(rangeDeviation(bars, { at: 9 })!.status).toBe("inside");
    const dev = rangeDeviation(bars, { at: 11 })!;
    expect(dev.status).toBe("deviation-below");
    expect(dev.reasons.join(" ")).toMatch(/deviation below/);
    const out = rangeDeviation(bars, { at: 13 })!;
    expect(out.status).toBe("breakout");
    expect(out.exitDate).toBe(day(12));
  });
});

describe("supply / demand and reload zones", () => {
  // the "creux, creux, creux" uptrend of structure.test.ts, read at bar 37 in the pullback after HL 18.5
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

  it("demand = the down-close base before an impulse that broke structure", () => {
    const z = supplyDemandZones(bars, { at: 37 }).filter((x) => x.side === "demand");
    expect(z.length).toBeGreaterThan(0);
    const last = z[z.length - 1]!;
    // the BOS at bar 29 (through 21.5) came from the base at the low of bar 24
    expect(last.breakIndex).toBe(29);
    expect(last.baseIndex).toBeLessThanOrEqual(24);
    expect(last.low).toBe(15.5);
    expect(last.reasons.join(" ")).toMatch(/down-close base/);
    // later the drop below 15.5 (bar 50 closes 17, so not yet) leaves it tested or fresh, never mitigated
    expect(supplyDemandZones(bars).find((x) => x.baseIndex === last.baseIndex)!.state).not.toBe("mitigated");
  });

  it("finds a long reload zone where the higher low and the fib discount overlap", () => {
    const r = reloadZones(bars, { at: 37 });
    expect(r.length).toBeGreaterThan(0);
    const best = r[0]!;
    expect(best.side).toBe("long");
    expect(best.score).toBeGreaterThanOrEqual(2);
    const hl = r.find((z) => z.confluences.includes("swing") && z.confluences.includes("fib"))!;
    // inside the last higher low 18.5 ± 0.5 ATR …
    const a = atr(bars.slice(0, 38))[37]!;
    expect(hl.low).toBeGreaterThanOrEqual(18.5 - 0.5 * a - 1e-9);
    expect(hl.high).toBeLessThanOrEqual(18.5 + 0.5 * a + 1e-9);
    // … and inside the default fib band 0.382–0.786 of 15.5 → 24.5, 17.426–21.062
    expect(hl.low).toBeGreaterThanOrEqual(17.426 - 1e-9);
    expect(hl.high).toBeLessThanOrEqual(21.062 + 1e-9);
    // here the unfilled FVG of bar 27 (17.833–18.167) and the flipped 18.5 level overlap too: 4 confluences
    expect(best.confluences).toEqual(["fib", "fvg", "polarity-flip", "swing"]);
    expect(hl.reasons.some((x) => /last higher low/.test(x))).toBe(true);
    expect(hl.reasons.some((x) => /^0\.382–0\.786 retracement/.test(x))).toBe(true);
    expect(r.every((z) => z.low < closes[37]!)).toBe(true);
  });

  it("gives no reload zone in a range unless a side is asked for", () => {
    expect(reloadZones(bars, { at: 15 })).toEqual([]);
  });
});

describe("never looks ahead", () => {
  const rw = randomWalk(300, 23);
  for (const k of [60, 180, 299]) {
    it(`at = ${k} equals running on bars 0…${k}`, () => {
      const pre = rw.slice(0, k + 1);
      expect(fairValueGaps(rw, { at: k })).toEqual(fairValueGaps(pre));
      expect(liquidity(rw, { at: k })).toEqual(liquidity(pre));
      expect(rangeDeviation(rw, { at: k })).toEqual(rangeDeviation(pre));
      expect(doubleBottom(rw, { at: k })).toEqual(doubleBottom(pre));
      expect(doubleTop(rw, { at: k })).toEqual(doubleTop(pre));
      expect(po3(rw, { at: k })).toEqual(po3(pre));
      expect(supplyDemandZones(rw, { at: k })).toEqual(supplyDemandZones(pre));
      expect(reloadZones(rw, { at: k, side: "long" })).toEqual(reloadZones(pre, { side: "long" }));
    });
  }
});

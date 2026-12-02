import { describe, expect, it } from "vitest";
import { resampleMonthly, resampleWeekly } from "../src/analytics/resample.js";
import type { Bar } from "../src/providers/types.js";
import { bar, day, fromCloses } from "./helpers/series.js";

/** Weekday-only daily bars (Mon–Fri) from a start date, closes 1, 2, 3… */
function weekdays(start: string, n: number): Bar[] {
  const out: Bar[] = [];
  let t = Date.parse(`${start}T00:00:00Z`);
  while (out.length < n) {
    const d = new Date(t);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) {
      const c = out.length + 1;
      out.push(bar(d.toISOString().slice(0, 10), c - 0.5, c + 1, c - 1, c, 100));
    }
    t += 86_400_000;
  }
  return out;
}

describe("weekly resample", () => {
  it("groups by ISO week (Monday start): open first, high max, low min, close last, volume summed, dated by the first bar", () => {
    // day(0) = Wed 2020-01-01: bars 0–4 (Wed–Sun) are one ISO week, 5–11 (Mon 6 – Sun 12) the next
    const bars = fromCloses([10, 12, 9, 11, 13, 14, 15, 16, 8, 17, 18, 19], 0.5, 100);
    const { bars: w, partialLast } = resampleWeekly(bars);
    expect(w.map((b) => b.date)).toEqual([day(0), day(5)]);
    expect(w[0]).toEqual({ date: day(0), open: 10, high: 13.5, low: 8.5, close: 13, volume: 500 });
    expect(w[1]).toEqual({ date: day(5), open: 13, high: 19.5, low: 7.5, close: 19, volume: 700 });
    // a 7-day market whose last bar is a Sunday: the week is complete
    expect(partialLast).toBe(false);
  });

  it("flags a partial last week", () => {
    const bars = fromCloses([10, 12, 9, 11, 13, 14, 15, 16], 0.5, 100); // ends Wed 2020-01-08
    const r = resampleWeekly(bars);
    expect(r.bars).toHaveLength(2);
    expect(r.bars[1]!.close).toBe(16);
    expect(r.partialLast).toBe(true);
  });

  it("a weekday market's week ending on Friday is complete, ending mid-week is partial", () => {
    const full = weekdays("2024-01-01", 10); // Mon 1 … Fri 12
    const r = resampleWeekly(full);
    expect(r.bars.map((b) => b.date)).toEqual(["2024-01-01", "2024-01-08"]);
    expect(r.bars[1]).toEqual({ date: "2024-01-08", open: 5.5, high: 11, low: 5, close: 10, volume: 500 });
    expect(r.partialLast).toBe(false);
    expect(resampleWeekly(full.slice(0, 8)).partialLast).toBe(true);
  });

  it("a year boundary inside an ISO week stays in one week", () => {
    const bars = weekdays("2024-12-30", 5); // Mon 30 Dec – Fri 3 Jan
    expect(resampleWeekly(bars).bars).toHaveLength(1);
  });

  it("volume stays undefined when no bar has volume, and an empty series gives no bars", () => {
    const bars = weekdays("2024-01-01", 5).map(({ volume: _v, ...b }) => b);
    expect(resampleWeekly(bars).bars[0]!.volume).toBeUndefined();
    expect(resampleWeekly([])).toEqual({ bars: [], partialLast: false });
  });
});

describe("monthly resample", () => {
  it("groups by calendar month, dated by the first bar, flags a partial last month", () => {
    // day(0) … day(40) = 2020-01-01 … 2020-02-10
    const closes = Array.from({ length: 41 }, (_, i) => 100 + i);
    const r = resampleMonthly(fromCloses(closes, 1, 10));
    expect(r.bars.map((b) => b.date)).toEqual(["2020-01-01", "2020-02-01"]);
    expect(r.bars[0]).toEqual({ date: "2020-01-01", open: 100, high: 131, low: 99, close: 130, volume: 310 });
    expect(r.bars[1]!.open).toBe(130);
    expect(r.bars[1]!.close).toBe(140);
    expect(r.partialLast).toBe(true);
  });

  it("a weekday market's month ending on its last weekday is complete", () => {
    const bars = weekdays("2024-05-01", 23); // May 2024 has 23 weekdays, the last Fri 31
    expect(bars.at(-1)!.date).toBe("2024-05-31");
    expect(resampleMonthly(bars).partialLast).toBe(false);
    expect(resampleMonthly(bars.slice(0, 22)).partialLast).toBe(true);
  });
});

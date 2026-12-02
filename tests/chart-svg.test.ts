import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type ChartData, emptyOverlays, type OverlayLine, type Overlays } from "../src/analytics/overlays.js";
import { EvidenceStore } from "../src/core/evidence.js";
import { chartSvg } from "../src/report/chart-svg.js";
import { renderReport } from "../src/report/html.js";
import { MALICIOUS, sampleChart } from "./helpers/chart.js";
import { constantBars } from "./helpers/series.js";

const count = (s: string, re: RegExp) => s.match(new RegExp(re.source, "g"))?.length ?? 0;
const tagOf = (svg: string, attr: string, id: string) => new RegExp(`<[a-z]+ [^>]*${attr}="${id}"[^>]*>`).exec(svg)?.[0] ?? "";

describe("chartSvg", () => {
  const data = sampleChart();
  // every drawing over every bar: the focus view is tested below
  const svg = chartSvg(data, { detail: "full", bars: 0 });

  it("is inline markup only: no script, no event handler, no external reference", () => {
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).not.toMatch(/<script/i);
    expect(svg).not.toMatch(/<[^>]*\son[a-z]+=/i);
    expect(svg).not.toMatch(/<[^>]*\s(href|src)=/i);
    expect(svg).not.toMatch(/ id="/);
  });

  it("draws one rect per visible zone, and none for a zone far outside the price range", () => {
    const drawn = data.layers.flatMap((l) => l.zones).filter((z) => z.id !== "far-1");
    expect(count(svg, /data-zone="/)).toBe(drawn.length);
    for (const z of drawn) {
      const tag = tagOf(svg, "data-zone", z.id);
      expect(tag).toMatch(/^<rect /);
      expect(tag).toContain(`data-kind="${z.kind}"`);
    }
    expect(svg).not.toContain('data-zone="far-1"');
  });

  it("does not let a far level distort the scale: the price ticks stay within the candles' neighbourhood", () => {
    const hi = Math.max(...data.bars.map((b) => b.high));
    // the zones only (far-1 among them): no level tag hides a tick
    const zonesOnly = chartSvg(data, { detail: "full", bars: 0, groups: ["zones"] });
    expect(zonesOnly).not.toContain('data-zone="far-1"');
    const ticks = [...zonesOnly.matchAll(/<text class="uc-t uc-m" x="\d+(?:\.\d)?" y="[\d.]+">([\d.]+)<\/text>/g)].map((m) => Number(m[1]));
    expect(ticks.length).toBeGreaterThan(3);
    expect(Math.max(...ticks)).toBeLessThan(hi * 1.3);
  });

  it("draws every line kind, the stop labelled with its price tag on the axis", () => {
    for (const l of data.layers[0]!.lines) expect(svg).toContain(`data-line="${l.id}"`);
    expect(svg).toContain(">Stop</text>");
    const stop = data.layers[0]!.lines.find((l) => l.kind === "stop")!;
    expect(svg).toContain(`>${stop.points[0]!.price.toFixed(2)}</text>`);
    expect(tagOf(svg, "data-line", "stop-1")).toContain('stroke="#f23645"');
    expect(svg).toContain("[E7]");
  });

  it("draws the markers: ▲ under swing lows, ▼ over swing highs, the structure tags", () => {
    for (const m of data.layers[0]!.markers) expect(svg).toContain(`data-marker="${m.id}"`);
    expect(tagOf(svg, "data-marker", "swing-low-1")).toMatch(/^<path [^>]*fill="#2962ff"/);
    expect(tagOf(svg, "data-marker", "swing-high-1")).toMatch(/^<path [^>]*fill="#f23645"/);
    expect(svg).toMatch(/>HH<\/text>/);
    expect(svg).toMatch(/>CHoCH<\/text>/);
  });

  it("escapes every label: an analyst's text cannot become markup", () => {
    expect(svg).not.toContain("<img");
    expect(svg).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(MALICIOUS).toContain("<img");
    expect(svg).toContain("Test &amp; Co");
  });

  it("draws an analyst layer dashed and labelled with its channel", () => {
    expect(tagOf(svg, "data-zone", "a-rlz-1")).toContain('stroke-dasharray="5 3"');
    expect(tagOf(svg, "data-line", "a-key-1")).toContain('stroke-dasharray="6 4"');
    expect(svg).toContain("CryptoTrone · 2026 low");
    expect(svg).toContain("CryptoTrone (analyst)");
    expect(tagOf(svg, "data-zone", "demand-1")).not.toContain("stroke-dasharray");
  });

  it("draws the fib levels, the volume profile, the reload zone's confluence count and the 1W / 1M inset", () => {
    expect(count(svg, /data-fib="/)).toBe(5);
    expect(svg).toContain("0.618 (");
    expect(svg).toContain('class="uc-profile"');
    expect(svg).toContain("RLZ ×3");
    expect(svg).toContain('data-timeframe="1w"');
    expect(svg).toContain('data-timeframe="1M"');
    expect(svg).toMatch(/>1W<\/text>/);
    expect(svg).toMatch(/>1M<\/text>/);
    expect(svg).toContain("Buy zone");
    expect(svg).toContain("FVG");
  });

  it("is deterministic", () => {
    expect(chartSvg(structuredClone(data), { detail: "full", bars: 0 })).toBe(svg);
    expect(chartSvg(structuredClone(data))).toBe(chartSvg(data));
  });

  it("filters layers and groups", () => {
    const engineOnly = chartSvg(data, { layers: ["engine"] });
    expect(engineOnly).not.toContain("a-rlz-1");
    expect(engineOnly).not.toContain("CryptoTrone");
    const noFvg = chartSvg(data, { groups: ["structure", "zones"], detail: "full" });
    expect(noFvg).not.toContain('data-kind="fvg-bull"');
    expect(noFvg).toContain('data-kind="demand"');
    expect(noFvg).not.toContain('data-line="stop-1"');
  });

  it("handles no overlays, one bar, flat prices, no volume and no bar at all", () => {
    const base = sampleChart(40);
    const empty = chartSvg({ ...base, htf: {}, layers: [emptyOverlays("engine", "TEST", "1d", base.bars[39]!.date)] });
    expect(empty).toContain("<svg");
    expect(empty).not.toContain("data-zone");
    expect(empty).not.toContain("uc-htf");

    const one = chartSvg({ ...base, bars: base.bars.slice(0, 1) });
    expect(one).toContain('class="uc-candles"');
    expect(one).not.toMatch(/NaN|Infinity/);

    const flat = chartSvg({ ...base, bars: constantBars(30, 50), layers: [] });
    expect(flat).not.toMatch(/NaN|Infinity/);
    expect(flat).toMatch(/>50\.0*<\/text>/);

    const noVol = chartSvg({ ...base, bars: base.bars.map(({ volume: _v, ...b }) => b) });
    expect(noVol).not.toContain('class="uc-volume"');
    expect(noVol).not.toMatch(/NaN|Infinity/);

    expect(chartSvg({ ...base, bars: [] })).toContain("no price data");
  });

  it("extends a live zone (no `to`) to the right edge of the plot", () => {
    const demand = tagOf(svg, "data-zone", "demand-1");
    const supply = tagOf(svg, "data-zone", "supply-1");
    const right = (tag: string) => Number(/ x="([\d.]+)"/.exec(tag)![1]) + Number(/ width="([\d.]+)"/.exec(tag)![1]);
    // demand-1 has no `to`; supply-1 ends at a bar.
    expect(right(demand)).toBeGreaterThan(right(supply));
  });
});

/** A chart with levels sharing a price, higher-timeframe context, secondary items and an analyst's long labels. */
function levelsChart(): ChartData {
  const base = sampleChart(200);
  const shown = base.bars.slice(-130);
  const lo = Math.min(...shown.map((b) => b.low));
  const hi = Math.max(...shown.map((b) => b.high));
  const at = (f: number) => lo + (hi - lo) * f;
  const d = base.bars[150]!.date;
  const asOf = base.bars[199]!.date;
  const level = (id: string, kind: OverlayLine["kind"], price: number, label: string, extra: Partial<OverlayLine> = {}): OverlayLine => ({
    id,
    kind,
    points: [{ date: d, price }],
    label,
    ...extra,
  });
  const engine: Overlays = {
    ...emptyOverlays("engine", "TEST", "1d", asOf),
    zones: [
      { id: "w-fvg-1", kind: "fvg-bull", from: d, low: at(0.3), high: at(0.35), label: "FVG bullish", timeframe: "1w", priority: 3 },
      { id: "support-1", kind: "support", from: d, low: at(0.2), high: at(0.22), label: "Support", priority: 2 },
      { id: "reload-short-1", kind: "reload-short", from: d, low: at(0.55), high: at(0.6), label: "Reload short", score: 4, priority: 1 },
    ],
    lines: [
      level("liquidity-PMH", "liquidity-buy", at(0.8), "PMH 1"),
      level("liquidity-buy-1", "liquidity-buy", at(0.8), "BSL 1"),
      level("stop-structural", "stop", at(0.8) + (hi - lo) * 0.001, "Stop"),
      level("target-1", "target", at(0.4), "T1 (0.5 R)"),
      level("invalidation", "key-level", at(0.7), "Invalidation (close above)"),
      level("w-stop-structural", "stop", at(0.9), "Stop", { timeframe: "1w" }),
    ],
  };
  const analyst: Overlays = {
    ...emptyOverlays("analyst:Crypto Le Trone", "TEST", "1d", asOf),
    zones: [
      {
        id: "a-rlz",
        kind: "reload-short",
        from: d,
        low: at(0.62),
        high: at(0.66),
        label: "RLZ: short reload zone at the 0.382 of the last down leg (frame, unverified)",
      },
    ],
    lines: [level("a-bsl", "liquidity-buy", at(0.75), "October 2026 high (blue line), buy-side liquidity above (frame, unverified)")],
  };
  return { ...base, layers: [engine, analyst] };
}

/** The prices printed on the axis tags (the default 1100-px chart: tags at x = 1033). */
const axisPrices = (svg: string) => [...svg.matchAll(/<text class="uc-t uc-tag" x="1033" y="[\d.-]+" style="fill:#ffffff">([^<]+)<\/text>/g)].map((m) => m[1]!);

describe("chartSvg focus view and labels", () => {
  const data = levelsChart();
  const focus = chartSvg(data);
  const full = chartSvg(data, { detail: "full" });

  it("draws the essential drawings only by default, and the last 130 bars", () => {
    for (const id of ["stop-structural", "target-1", "invalidation", "a-bsl"]) expect(focus).toContain(`data-line="${id}"`);
    expect(focus).toContain('data-zone="reload-short-1"');
    expect(focus).toContain('data-zone="a-rlz"');
    // higher-timeframe context and secondary items wait for the full view
    expect(focus).not.toContain('data-zone="w-fvg-1"');
    expect(focus).not.toContain('data-line="w-stop-structural"');
    expect(focus).not.toContain('data-zone="support-1"');
    expect(focus).not.toContain('data-line="liquidity-PMH"');
    expect(focus).toMatch(/Focus: \d+ of \d+ drawings/);
    // 130 daily candles plus the 6 weekly and 6 monthly of the inset
    expect(count(focus, /class="uc-wick"/)).toBe(130 + 12);
    expect(count(chartSvg(data, { bars: 0 }), /class="uc-wick"/)).toBe(200 + 12);
  });

  it("draws the higher-timeframe context faint and tagged in the full view", () => {
    const zone = tagOf(full, "data-zone", "w-fvg-1");
    expect(zone).toContain('data-priority="3"');
    expect(zone).toContain('stroke-dasharray="2 3"');
    expect(Number(/fill-opacity="([\d.]+)"/.exec(zone)![1])).toBeLessThan(0.22);
    expect(tagOf(full, "data-line", "w-stop-structural")).toContain('stroke-dasharray="2 3"');
    expect(full).toMatch(/>(FVG 1W|Stop 1W)</);
    expect(full).toContain('data-zone="support-1"');
  });

  it("never prints a price twice on the axis: levels at the same price share one tag", () => {
    for (const svg of [focus, full, chartSvg(sampleChart(), { detail: "full", bars: 0 })]) {
      const prices = axisPrices(svg);
      expect(prices.length).toBeGreaterThan(1);
      expect(new Set(prices).size).toBe(prices.length);
    }
    // the stop leads (essential), the pools at its price follow: one price, one tag
    expect(full).toContain(">Stop · PMH · BSL</text>");
    expect(focus).toContain(">Stop</text>");
  });

  it("lays the axis tags out without overlap, a moved tag keeping a leader to its level", () => {
    for (const svg of [focus, full]) {
      const ys = [...svg.matchAll(/<rect x="1028" y="([\d.-]+)" width="72" height="15"/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
      for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(14.9);
    }
  });

  it("labels the chart with short tags, the full text in the tooltips only, no inline label over 32 characters", () => {
    expect(focus).toContain(">CLT RLZ</text>");
    expect(focus).toContain(">RLZ ×4</text>");
    expect(focus).toContain(">Inv.</text>");
    expect(focus).toContain(">T1</text>");
    expect(focus).toContain(">CLT BSL</text>");
    // the analyst's words are in the <title> tooltips, never drawn on the chart
    expect(focus).toContain("<title>Crypto Le Trone · RLZ: short reload zone at the 0.382 of the last down leg (frame, unverified)");
    expect(focus).toContain("Crypto Le Trone · October 2026 high (blue line), buy-side liquidity above (frame, unverified)");
    const texts = [...focus.matchAll(/<text (?![^>]*uc-title)[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!.replace(/&[a-z]+;|&#\d+;/g, "x"));
    expect(texts.length).toBeGreaterThan(5);
    for (const t of texts) expect(t.length, t).toBeLessThanOrEqual(32);
  });

  it("pins an essential level beyond the scale to the axis edge, an arrow pointing to it", () => {
    const far: ChartData = structuredClone(data);
    const stop = far.layers[0]!.lines.find((l) => l.id === "stop-structural")!;
    stop.points[0]!.price *= 3;
    const svg = chartSvg(far);
    expect(svg).not.toContain('data-line="stop-structural"');
    expect(svg).toContain(">▲ Stop</text>");
    expect(axisPrices(svg)).toContain(stop.points[0]!.price.toFixed(2));
  });
});

describe("renderReport", () => {
  it("draws the structure chart when the run holds a chart.json, the price line otherwise", () => {
    const dir = mkdtempSync(join(tmpdir(), "us-chart-"));
    const s = EvidenceStore.open(dir, { subject: "TEST" });
    s.add({ key: "TEST.close", label: "close", value: 100, source: "test", fetchedAt: "2026-10-23T18:00:00Z", official: true });
    s.save();
    writeFileSync(join(dir, "bars.json"), JSON.stringify(sampleChart(30).bars));
    expect(renderReport(dir, "# T\n\nClose [E1].")).not.toContain("uc-chart");
    writeFileSync(join(dir, "chart.json"), JSON.stringify(sampleChart(60)));
    const page = renderReport(dir, "# T\n\nClose [E1].");
    expect(page).toContain('class="uc-chart"');
    expect(page).not.toMatch(/<script/i);
  });
});

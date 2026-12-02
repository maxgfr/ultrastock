import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyOverlays } from "../src/analytics/overlays.js";
import { EvidenceStore } from "../src/core/evidence.js";
import { chartSvg } from "../src/report/chart-svg.js";
import { renderReport } from "../src/report/html.js";
import { MALICIOUS, sampleChart } from "./helpers/chart.js";
import { constantBars } from "./helpers/series.js";

const count = (s: string, re: RegExp) => s.match(new RegExp(re.source, "g"))?.length ?? 0;
const tagOf = (svg: string, attr: string, id: string) => new RegExp(`<[a-z]+ [^>]*${attr}="${id}"[^>]*>`).exec(svg)?.[0] ?? "";

describe("chartSvg", () => {
  const data = sampleChart();
  const svg = chartSvg(data);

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
    const ticks = [...svg.matchAll(/<text class="uc-t uc-m" x="\d+(?:\.\d)?" y="[\d.]+">([\d.]+)<\/text>/g)].map((m) => Number(m[1]));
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
    expect(chartSvg(structuredClone(data))).toBe(svg);
  });

  it("filters layers and groups", () => {
    const engineOnly = chartSvg(data, { layers: ["engine"] });
    expect(engineOnly).not.toContain("a-rlz-1");
    expect(engineOnly).not.toContain("CryptoTrone");
    const noFvg = chartSvg(data, { groups: ["structure", "zones"] });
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

// `chart <symbol>`: the structure read registered as evidence, drawn, and
// compared with a video analyst's levels. Replays a recorded NDX history
// (assets/fixtures/chart-ndx: ULTRASTOCK_RECORD=1 records it again).
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analystFromVideoRun, analystLevelsRun } from "../src/analyze/analyst-video.js";
import { chartRun, citedIds, compareLevels, parseLookback } from "../src/analyze/chart.js";
import { type ChartData, emptyOverlays, type Overlays } from "../src/analytics/overlays.js";
import { checkAnswer, NOTE_KINDS } from "../src/check.js";
import { EvidenceStore, readDocText } from "../src/core/evidence.js";
import { argvFor, mcpAdapter, presentChart, TOOLS } from "../src/mcp.js";
import { NO_BROWSER_NOTE, PNG_MCP_MAX_BYTES } from "../src/report/chart-png.js";
import { withFixture } from "./helpers/fixtures.js";

const VIDEO = join(import.meta.dirname, "fixtures", "video", "Pn5tBAm1Kyo");

/** CHART.md up to its evidence listing: the part written as an answer would be. */
const answerOf = (md: string) => md.slice(0, md.indexOf("## Evidence"));

describe("lookback", () => {
  it("reads days, weeks, months and years", () => {
    expect(parseLookback("180")).toBe(180);
    expect(parseLookback("26w")).toBe(182);
    expect(parseLookback("6m")).toBe(180);
    expect(parseLookback("2y")).toBe(730);
    expect(parseLookback("1 y")).toBe(365);
    expect(parseLookback("3")).toBeUndefined();
    expect(parseLookback("forever")).toBeUndefined();
  });
});

describe("level comparison", () => {
  it("agrees within one ATR on a compatible kind, and lists what only one side has", () => {
    const engine: Overlays = {
      ...emptyOverlays("engine", "T", "1d", "2026-01-30"),
      zones: [{ id: "demand-1", kind: "demand", from: "2026-01-02", low: 95, high: 98, label: "Demand", evidence: "E5, E6" }],
      lines: [{ id: "stop-structural", kind: "stop", points: [{ date: "2026-01-10", price: 90 }], label: "Stop 90", evidence: "E7" }],
    };
    const analyst: Overlays = {
      ...emptyOverlays("analyst:Chan", "T", "1d", "2026-01-30"),
      zones: [{ id: "analyst-1-reload-long", kind: "reload-long", from: "2026-01-02", low: 98.5, high: 99, label: "reload", evidence: "E20" }],
      lines: [{ id: "analyst-2-resistance", kind: "key-level", points: [{ date: "2026-01-02", price: 120 }], label: "resistance 120", evidence: "E21" }],
    };
    const c = compareLevels(engine, analyst, 2);
    expect(c.channel).toBe("Chan");
    expect(c.agreed).toHaveLength(1);
    expect(c.agreed[0]!.engine.kind).toBe("demand");
    expect(c.agreed[0]!.distanceAtr).toBeCloseTo(0.25, 10);
    // the resistance kept its kind from the id: a stop at 90 is no match, and 120 is far anyway
    expect(c.analystOnly.map((l) => [l.kind, l.low])).toEqual([["resistance", 120]]);
    expect(c.engineOnly.map((l) => l.evidence)).toEqual(["E7"]);
    expect(compareLevels(engine, analyst, 0.1).agreed).toHaveLength(0);
  });
});

describe("chart command", () => {
  it("registers the structure read, draws it, and every drawing that cites a figure cites one of this run", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-chart-"));
    const r = await withFixture("chart-ndx", () => chartRun("NDX", dir));
    expect(r.symbol).toBe("NDX");
    expect(r.timeframe).toBe("1d");
    for (const f of Object.values(r.files)) expect(existsSync(f), f).toBe(true);
    const store = EvidenceStore.load(dir)!;
    const keys = store.items.map((i) => i.key);
    for (const k of [
      "NDX.chart.close",
      "NDX.chart.trend",
      "NDX.chart.higherLowsInRow",
      "NDX.chart.atr",
      "NDX.chart.po3",
      "NDX.chart.1w.trend",
      "NDX.chart.1w.close",
    ])
      expect(keys).toContain(k);
    expect(["up", "down", "range"]).toContain(store.byKey("NDX.chart.trend")!.value);
    const md = readFileSync(r.files.md, "utf8");
    expect(md).toMatch(/^# NDX — chart structure \(daily, as of \d{4}-\d{2}-\d{2}\)/);
    expect(md).toMatch(/## Weekly context/);
    expect(md).toMatch(/Invalidation/);
    expect(md).toMatch(/Structural stop/);
    // a close beyond its impulse (outside 0–100 % of the range) is above / below it, never premium or discount
    const pd = [
      ...md.matchAll(
        /The close sits (?:in the (premium|discount|equilibrium)|(above|below) the last (?:up|down) impulse)[^\n]*? at (-?[\d.]+) % of its range/g,
      ),
    ];
    expect(pd.length).toBe(2);
    // the recorded weekly close sits over the high of its last down impulse
    expect(pd.some((m) => m[2] === "above")).toBe(true);
    for (const m of pd) {
      const pct = Number(m[3]);
      if (pct > 100 || pct < 0) expect(m[2], m[0]).toBe(pct > 100 ? "above" : "below");
      else expect(m[1], m[0]).toBeDefined();
    }
    // CHART.md reads as a checked answer: every figure is in the evidence it cites
    const report = checkAnswer(dir, answerOf(md));
    expect("problems" in report && report.problems.filter((p) => !NOTE_KINDS.has(p.kind))).toEqual([]);
    const chart = JSON.parse(readFileSync(r.files.chart, "utf8")) as ChartData;
    expect(chart.layers.map((l) => l.source)).toEqual(["engine"]);
    expect(chart.htf["1w"]!.length).toBeGreaterThan(0);
    expect(chart.htf["1M"]!.length).toBeGreaterThan(0);
    const ids = new Set(store.items.map((i) => i.id));
    const cited = citedIds(chart.layers[0]!);
    expect(cited.length).toBeGreaterThan(5);
    for (const id of cited) expect(ids.has(id), id).toBe(true);
    // the weekly context is drawn on the daily chart, tagged with its timeframe
    expect(chart.layers[0]!.lines.some((l) => l.timeframe === "1w")).toBe(true);
    const svg = readFileSync(r.files.svg, "utf8");
    expect(svg).not.toMatch(/<script/);
    expect(readFileSync(r.files.html, "utf8")).toMatch(/TradingView Lightweight Charts/);
    const bars = JSON.parse(readFileSync(r.files.bars, "utf8")) as unknown[];
    expect(bars.length).toBe(chart.bars.length);
    expect(bars.length).toBeGreaterThan(200);
  });

  it("prints a price ladder top to bottom with the close among the levels, and the read in one glance, both checked", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-chart-ladder-"));
    const r = await withFixture("chart-ndx", () => chartRun("NDX", dir, { png: false }));
    const md = readFileSync(r.files.md, "utf8");
    // the ladder comes right after the title block, then the glance, then the structure
    const ladderAt = md.indexOf("## Price ladder (top → bottom)");
    expect(ladderAt).toBeGreaterThan(0);
    expect(ladderAt).toBeLessThan(md.indexOf("## Read in one glance"));
    expect(md.indexOf("## Read in one glance")).toBeLessThan(md.indexOf("## Daily structure"));
    const table = md
      .slice(ladderAt, md.indexOf("## Read in one glance"))
      .split("\n")
      .filter((l) => l.startsWith("| ") && !l.startsWith("| Price"));
    expect(table.length).toBe(r.ladder.length);
    const closeLine = table.findIndex((l) => l.includes("◀ close"));
    expect(table[closeLine]).toContain(`**${r.close}**`);
    // top to bottom: every level above the close is printed above it, every one below under it
    r.ladder.forEach((row, k) => {
      if (row.side === "above") expect(k, row.what).toBeLessThan(closeLine);
      if (row.side === "below") expect(k, row.what).toBeGreaterThan(closeLine);
    });
    const tops = r.ladder.map((x) => x.high);
    expect(tops).toEqual([...tops].sort((a, b) => b - a));
    // the essential levels are there: stop, invalidation, targets, the weekly stop and invalidation
    const items = r.ladder.flatMap((x) => x.items.map((i) => `${i}@${x.timeframes.join("+")}`));
    for (const k of ["stop@1d", "invalidation@1d", "target@1d", "stop@1w", "invalidation@1w", "close@1d"])
      expect(
        items.some((i) => i.startsWith(k.split("@")[0]!) && i.includes(k.split("@")[1]!)),
        k,
      ).toBe(true);
    // each level carries its distance from the close, signed, registered as evidence of its own
    const store = EvidenceStore.load(dir)!;
    for (const row of r.ladder.filter((x) => x.kind !== "close")) {
      expect(row.evidence.length, row.what).toBeGreaterThan(0);
      const [pct, atr] = row.distanceEvidence!;
      expect(store.get(pct!)!.value).toBeCloseTo(row.distancePct!, 6);
      expect(store.get(atr!)!.value).toBeCloseTo(row.distanceAtr!, 6);
      expect(Math.sign(row.distancePct!)).toBe(row.side === "above" ? 1 : row.side === "below" ? -1 : 0);
    }
    expect(table.some((l) => /\| -\d+\.\d\d % \| -\d+\.\d\d ATR \|/.test(l))).toBe(true);
    expect(table.some((l) => /\| \+\d+\.\d\d % \| \+\d+\.\d\d ATR \|/.test(l))).toBe(true);
    // the glance: trend, swing count, the close between its nearest levels, the invalidation, the weekly frame
    expect(r.glance).toMatch(/^Daily: a (downtrend|uptrend|range)[^.]* \[E\d+\]/);
    expect(r.glance).toMatch(/The close 27523\.77 \[E1\] sits under .*?% away \[E\d+\]; above .*?% away \[E\d+\]\./);
    expect(r.glance).toMatch(/A close (above|below) [\d.]+ \[E\d+\], [+-][\d.]+ % away \[E\d+\], invalidates/);
    expect(r.glance).toMatch(/Weekly context: a (downtrend|uptrend|range)[^.]*\[E\d+\] — it (agrees|disagrees) with the daily read\./);
    expect(md).toContain(r.glance);
    const glanceOnly = checkAnswer(dir, `${r.glance}\n`);
    expect("problems" in glanceOnly && glanceOnly.problems.filter((p) => !NOTE_KINDS.has(p.kind))).toEqual([]);
    const ladderOnly = checkAnswer(dir, md.slice(ladderAt, md.indexOf("## Daily structure")));
    expect("problems" in ladderOnly && ladderOnly.problems.filter((p) => !NOTE_KINDS.has(p.kind))).toEqual([]);
    // --no-png: no picture, no note about one
    expect(r.files.png).toBeUndefined();
    expect(r.notes.some((n) => n.includes("chart.png"))).toBe(false);
    // the JSON a harness reads: both reads with the [E#] of each field, the ladder, the glance
    expect(r.structure.timeframe).toBe("1d");
    expect(r.structure.evidence.close).toBe("E1");
    expect(r.structure.read.close).toBe(r.close);
    expect(r.context!.timeframe).toBe("1w");
    expect(r.context!.evidence.trend).toMatch(/^E\d+$/);
    expect(r.atr).toBeGreaterThan(0);
    const json = JSON.parse(JSON.stringify(r)) as typeof r;
    expect(json.ladder.length).toBe(r.ladder.length);
  });

  it("draws chart.png with the browser it finds, and says so when there is none", async () => {
    process.env.ULTRASTOCK_NO_CHART_PNG = "";
    const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
    const sizes: number[][] = [];
    const dir = mkdtempSync(join(tmpdir(), "us-chart-png-"));
    const drawn = await withFixture("chart-ndx", () =>
      chartRun("NDX", dir, {
        pngDeps: {
          detect: () => ({ kind: "chrome", path: "/x/chrome" }),
          rasterize: async (html, size) => {
            sizes.push([size.width, size.height]);
            expect(html).toMatch(/viewBox="0 0 1400 800"/);
            return new Uint8Array(pixel);
          },
        },
      }),
    );
    expect(drawn.files.png).toBe(join(dir, "chart.png"));
    expect(existsSync(drawn.files.png!)).toBe(true);
    expect(sizes).toEqual([[1400, 800]]);
    const md = readFileSync(drawn.files.md, "utf8");
    expect(md).toMatch(/Look at chart\.png/);
    expect(md).toMatch(/- chart\.png — the focus view as a picture/);
    // the MCP tool returns CHART.md and the picture
    const out = presentChart(JSON.stringify(drawn));
    expect(out.text).toContain("## Price ladder (top → bottom)");
    expect(out.text).toContain(`picture: ${drawn.files.png}`);
    expect(out.images).toEqual([{ data: pixel.toString("base64"), mimeType: "image/png" }]);
    // a picture over the cap is not sent, its path still is
    writeFileSync(drawn.files.png!, Buffer.alloc(PNG_MCP_MAX_BYTES + 1));
    const big = presentChart(JSON.stringify(drawn));
    expect(big.images).toBeUndefined();
    expect(big.text).toMatch(/too large to send here/);
    // not JSON: the text as it came
    expect(presentChart("oops")).toEqual({ text: "oops" });

    const none = mkdtempSync(join(tmpdir(), "us-chart-nopng-"));
    const r = await withFixture("chart-ndx", () => chartRun("NDX", none, { pngDeps: { detect: () => null } }));
    expect(r.files.png).toBeUndefined();
    expect(r.notes).toContain(NO_BROWSER_NOTE);
    const nmd = readFileSync(r.files.md, "utf8");
    expect(nmd).toContain(`${NO_BROWSER_NOTE}. The ladder lists`);
    expect(nmd).toMatch(/## Notes[\s\S]*no Chromium-family browser found/);
    expect(presentChart(JSON.stringify(r)).images).toBeUndefined();
  });

  it("reads weekly bars of an index resampled from its daily ones, the week still forming left out", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-chart-w-"));
    const { r, intraday } = await withFixture("chart-ndx-weekly", async () => ({
      r: await chartRun("NDX", dir, { interval: "1w", lookbackDays: 730 }),
      intraday: await chartRun("NDX", dir, { interval: "4h" }).catch((e: Error) => e),
    }));
    expect(r.timeframe).toBe("1w");
    const chart = JSON.parse(readFileSync(r.files.chart, "utf8")) as ChartData;
    expect(chart.timeframe).toBe("1w");
    expect(chart.htf["1w"]).toBeUndefined();
    expect(chart.bars.length).toBeGreaterThan(90);
    expect(chart.bars.length).toBeLessThan(110);
    expect(readFileSync(r.files.md, "utf8")).toMatch(/## Monthly context/);
    expect(String(intraday)).toMatch(/intraday charts are for crypto/);
  });

  it("draws an analyst's checked levels, cites their passages in this run, and compares them with the engine's", async () => {
    // the analyst run: the recorded video, the 2026 low the speaker says, and a level read on a frame
    const arun = mkdtempSync(join(tmpdir(), "us-chart-analyst-"));
    cpSync(VIDEO, join(arun, "video", "Pn5tBAm1Kyo"), { recursive: true });
    const todo = analystFromVideoRun(arun, join(arun, "video", "Pn5tBAm1Kyo"), { symbol: "NDX" });
    const low = todo.passages.find((p) => p.numbers.includes("23500"))!;
    const reload = todo.passages.find((p) => p.keywords.includes("rechargement"))!;
    writeFileSync(
      join(arun, "analyst-levels.json"),
      JSON.stringify([
        { kind: "key-level", low: 23500, label: "2026 low", evidence: low.id, stamp: "02:08", seenOn: "speech", instrument: "NQ1!" },
        { kind: "reload-short", low: 26800, high: 27200, label: "short reload at the 38.2 %", evidence: reload.id, stamp: "01:25", seenOn: "frame" },
      ]),
    );
    expect(analystLevelsRun(arun, join(arun, "analyst-levels.json")).accepted).toBe(2);
    const dir = mkdtempSync(join(tmpdir(), "us-chart-cmp-"));
    const r = await withFixture("chart-ndx", () => chartRun("NDX", dir, { analysts: [arun] }));
    expect(r.analysts).toEqual([arun]);
    const chart = JSON.parse(readFileSync(r.files.chart, "utf8")) as ChartData;
    expect(chart.layers.map((l) => l.source)).toEqual(["engine", "analyst:Crypto Le Trone"]);
    const layer = chart.layers[1]!;
    // the passages are documents of this run now, their text copied, their ids this run's
    const store = EvidenceStore.load(dir)!;
    for (const id of citedIds(layer)) {
      const item = store.get(id)!;
      expect(item.untrusted).toBe(true);
      expect(readDocText(dir, item)).toBeTruthy();
    }
    const md = readFileSync(r.files.md, "utf8");
    expect(md).toMatch(/## Analysts/);
    expect(md).toMatch(/### Crypto Le Trone/);
    expect(md).toMatch(/Agreed \(an analyst level within 1 ATR/);
    expect(md).toMatch(/Analyst only/);
    expect(md).toMatch(/Engine only/);
    expect(md).toMatch(/basis/);
    // a figure the analyst says, cited with the passage re-registered here, passes `check`
    const lowHere = citedIds(layer).find((id) => /23500/.test(readDocText(dir, store.get(id)!) ?? ""))!;
    const report = checkAnswer(dir, `Crypto Le Trone says the next objective is the 2026 low, 23500 points [${lowHere}].\n`);
    expect("problems" in report && report.problems.filter((p) => !NOTE_KINDS.has(p.kind))).toEqual([]);
    // a run that is not an analyst layer is refused
    await expect(withFixture("chart-ndx", () => chartRun("NDX", mkdtempSync(join(tmpdir(), "us-chart-x-")), { analysts: [dir] }))).rejects.toThrow(
      /not an analyst layer/,
    );
  });
});

describe("the chart MCP tool", () => {
  it("mirrors the command's flags", () => {
    const tool = TOOLS.find((t) => t.name === "chart")!;
    expect(argvFor(tool, { symbol: "NDX", interval: "1w", lookback: "2y", analyst: ["/runs/a", "/runs/b"], out: "/runs/c" })).toEqual([
      "chart",
      "NDX",
      "--interval=1w",
      "--lookback=2y",
      "--analyst=/runs/a,/runs/b",
      "--out=/runs/c",
      "--json",
    ]);
    expect(() => argvFor(tool, { symbol: "NDX", interval: "1y" })).toThrow(/one of/);
    expect(tool.writes).toMatch(/CHART\.md/);
    expect(tool.writes).toMatch(/chart\.png/);
    expect(tool.description).toMatch(/the chart picture/);
  });

  it("returns CHART.md as text and chart.png as an image block", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-chart-mcp-"));
    writeFileSync(join(dir, "CHART.md"), "# NDX — chart structure\n\n## Price ladder (top → bottom)\n");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
    writeFileSync(join(dir, "chart.png"), png);
    const line = JSON.stringify({ dir, files: { md: join(dir, "CHART.md"), html: join(dir, "chart.html"), png: join(dir, "chart.png") } });
    const argvs: string[][] = [];
    const adapter = mcpAdapter(async (argv) => {
      argvs.push(argv);
      return line;
    });
    const out = await adapter.callTool("chart", { symbol: "NDX", out: dir });
    expect(argvs).toEqual([["chart", "NDX", `--out=${dir}`, "--json"]]);
    expect(out.text).toMatch(/^# NDX — chart structure/);
    expect(out.text).toContain(`picture: ${join(dir, "chart.png")}`);
    expect(out.images).toEqual([{ data: png.toString("base64"), mimeType: "image/png" }]);
    // another tool's text comes back as it is
    expect((await adapter.callTool("quote", { symbol: "NDX" })).text).toBe(line);
  });
});

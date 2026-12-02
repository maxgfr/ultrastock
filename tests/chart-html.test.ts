import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyOverlays } from "../src/analytics/overlays.js";
import { CHART_APP_JS } from "../src/report/chart-app.js";
import { chartHtml, LIGHTWEIGHT_CHARTS_VERSION } from "../src/report/chart-html.js";
import { chartSvg } from "../src/report/chart-svg.js";
import { sampleChart } from "./helpers/chart.js";

const VENDOR = join(import.meta.dirname, "..", "src", "vendor", "lightweight-charts");
const LIB = "lightweight-charts.standalone.production.js.txt";

/** The page with every script body emptied: what the browser parses as markup. */
const markupOnly = (page: string) => page.replace(/(<script[^>]*>)[\s\S]*?<\/script>/gi, "$1</script>");

describe("vendored lightweight-charts", () => {
  const meta = JSON.parse(readFileSync(join(VENDOR, "lightweight-charts.meta.json"), "utf8")) as {
    version: string;
    license: string;
    files: Record<string, { sha256: string }>;
  };
  it("matches its sha256 pin, ships its Apache-2.0 licence, and is the version the page credits", () => {
    for (const [file, pin] of Object.entries(meta.files)) {
      expect(
        createHash("sha256")
          .update(readFileSync(join(VENDOR, file)))
          .digest("hex"),
        file,
      ).toBe(pin.sha256);
    }
    expect(Object.keys(meta.files)).toContain(LIB);
    expect(existsSync(join(VENDOR, "LICENSE"))).toBe(true);
    expect(readFileSync(join(VENDOR, "LICENSE"), "utf8")).toContain("Apache License");
    expect(meta.license).toBe("Apache-2.0");
    expect(meta.version).toBe(LIGHTWEIGHT_CHARTS_VERSION);
    expect(readFileSync(join(VENDOR, LIB), "utf8")).toContain(`Lightweight Charts™ v${meta.version}`);
  });
});

describe("chartHtml", () => {
  const data = sampleChart();
  const page = chartHtml(data);

  it("inlines the pinned library byte for byte and the app script", () => {
    expect(page).toContain("TradingView Lightweight Charts™ v5.3.0");
    expect(page).toContain('version:function(){return"5.3.0"}');
    expect(page).toContain(readFileSync(join(VENDOR, LIB), "utf8"));
    expect(page).toContain("createSeriesMarkers(candles");
    expect(page).toContain("attachPrimitive(primitive)");
    expect(page).toContain("attributionLogo: true");
    expect(count(page, /<script/g)).toBe(3);
  });

  it("carries the data as an escaped JSON block that parses back to the input", () => {
    const m = /<script type="application\/json" id="uc-data">([\s\S]*?)<\/script>/.exec(page);
    expect(m).not.toBeNull();
    expect(m![1]).not.toContain("<");
    expect(m![1]).toContain("\\u003cimg");
    const parsed = JSON.parse(m![1]!) as { data: unknown; style: { groups: unknown[] } };
    expect(parsed.data).toEqual(data);
    expect(parsed.style.groups.length).toBeGreaterThan(5);
    expect(page).not.toContain("<img");
  });

  it("opens on the focus view of the last bars: priorities, short and full labels, the window and the right offset", () => {
    const m = /<script type="application\/json" id="uc-data">([\s\S]*?)<\/script>/.exec(page)!;
    const parsed = JSON.parse(m[1]!) as {
      view: { zones: number[]; lines: number[]; markers: number[]; zoneLabels: [string, string][]; lineLabels: [string, string][]; initials?: string }[];
      opts: { visibleBars: number; rightOffset: number; mergeFraction: number; labelMax: number };
    };
    expect(parsed.opts).toEqual({ visibleBars: 130, rightOffset: 12, mergeFraction: 0.006, labelMax: 32 });
    expect(parsed.view).toHaveLength(data.layers.length);
    data.layers.forEach((layer, i) => {
      const v = parsed.view[i]!;
      expect(v.zones).toHaveLength(layer.zones.length);
      expect(v.lines).toHaveLength(layer.lines.length);
      expect(v.markers).toHaveLength(layer.markers.length);
      for (const p of [...v.zones, ...v.lines, ...v.markers]) expect([1, 2, 3]).toContain(p);
      for (const [short] of [...v.zoneLabels, ...v.lineLabels]) expect(short.length).toBeLessThanOrEqual(32);
    });
    // the analyst's label stays whole for the tooltip; the chart shows its initials and the kind
    expect(parsed.view[1]!.initials).toBe("CT");
    expect(parsed.view[1]!.zoneLabels[0]).toEqual(["CT RLZ", 'CryptoTrone · <img src=x onerror="alert(1)">']);
    expect(CHART_APP_JS).toContain('var detail = "focus"');
    expect(CHART_APP_JS).toContain("setVisibleLogicalRange");
    expect(CHART_APP_JS).toContain("rightOffset: opts.rightOffset");
    expect(CHART_APP_JS).toContain('"Focus"');
    expect(CHART_APP_JS).toContain('"All"');
  });

  it("puts the nonce on every script when given, and none otherwise", () => {
    const withNonce = chartHtml(data, { nonce: "r4nd0m+/=" });
    const scripts = withNonce.match(/<script[^>]*>/g)!;
    expect(scripts.length).toBe(3);
    for (const s of scripts) expect(s).toContain('nonce="r4nd0m+/="');
    expect(page).not.toContain("nonce=");
    expect(chartHtml(data, { nonce: '"><script>x' })).not.toContain('"><script>x');
  });

  it("loads nothing from the network: the only external URL is the attribution link", () => {
    const markup = markupOnly(page);
    const urls = [...markup.matchAll(/\s(?:src|href|action|srcset|poster|data)\s*=\s*["']?(https?:)?\/\/[^"'\s>]*/gi)].map((m) => m[0].trim());
    expect(urls).toEqual(['href="https://www.tradingview.com/lightweight-charts/']);
    expect(markup).not.toMatch(/<(link|img|iframe|object|embed)\b/i);
    expect(page).not.toMatch(/@import|url\(\s*["']?https?:/i);
    expect(page).not.toMatch(/<script[^>]*\ssrc=/i);
    expect(markup).toContain("Apache-2.0");
  });

  it("falls back to the static SVG without script", () => {
    const noscript = /<noscript>([\s\S]*?)<\/noscript>/.exec(page)![1]!;
    expect(noscript).toBe(chartSvg(data));
    expect(noscript).not.toMatch(/<script/i);
  });

  it("renders an empty chart and is deterministic", () => {
    const empty = chartHtml({ ...data, bars: [], htf: {}, layers: [emptyOverlays("engine", "TEST", "1d", "2020-01-01")] });
    expect(empty).toContain("no price data");
    expect(chartHtml(structuredClone(data))).toBe(page);
  });

  it("ships an app script node can parse", () => {
    expect(CHART_APP_JS).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/);
    const dir = mkdtempSync(join(tmpdir(), "us-chart-app-"));
    const file = join(dir, "app.js");
    writeFileSync(file, CHART_APP_JS);
    const r = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });

  // WRITE_SAMPLE=1 [CHART_SAMPLE_DIR=…] pnpm exec vitest run tests/chart-html.test.ts — a page and an SVG to look at.
  it.runIf(process.env.WRITE_SAMPLE === "1")("writes a sample page and SVG", () => {
    const dir = process.env.CHART_SAMPLE_DIR ?? mkdtempSync(join(tmpdir(), "us-chart-sample-"));
    mkdirSync(dir, { recursive: true });
    const big = sampleChart(260);
    writeFileSync(join(dir, "chart-sample.html"), chartHtml(big));
    writeFileSync(join(dir, "chart-sample.svg"), chartSvg(big));
    console.log(`chart samples in ${dir}`);
  });
});

function count(s: string, re: RegExp): number {
  return s.match(re)?.length ?? 0;
}

// chart.png: the focus view drawn by a headless browser, with the browser
// mocked — no test launches one, except the last, which runs only where a
// Chromium-family browser is installed (and never on CI).
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { detectBrowserBinary, resetNoWrite, setNoWrite } from "../src/engine.js";
import { drawChartPng, isPng, NO_BROWSER_NOTE, PNG_SIZE, pngPage, type Rasterizer } from "../src/report/chart-png.js";
import { chartSvg } from "../src/report/chart-svg.js";
import { sampleChart } from "./helpers/chart.js";

/** The smallest valid PNG: one white pixel. */
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
const chrome = { kind: "chrome" as const, path: "/Applications/Chrome" };
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 800"><rect width="10" height="10"/></svg>';

describe("chart.png", () => {
  afterEach(() => resetNoWrite());

  it("draws the SVG at a fixed size through the rasterizer and writes the PNG", async () => {
    process.env.ULTRASTOCK_NO_CHART_PNG = "";
    const dir = mkdtempSync(join(tmpdir(), "us-png-"));
    const calls: Array<{ html: string; size: { width: number; height: number }; timeoutMs: number }> = [];
    const rasterize: Rasterizer = async (html, size, timeoutMs) => {
      calls.push({ html, size, timeoutMs });
      return new Uint8Array(PIXEL);
    };
    const out = await drawChartPng(svg, join(dir, "chart.png"), { detect: () => chrome, rasterize });
    expect(out).toEqual({ png: join(dir, "chart.png") });
    expect(isPng(readFileSync(join(dir, "chart.png")))).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.size).toEqual({ width: 1400, height: 800 });
    expect(calls[0]!.timeoutMs).toBe(20_000);
    expect(calls[0]!.html).toContain(svg);
    expect(calls[0]!.html).toMatch(/color-scheme" content="light"/);
  });

  it("leaves a note and no file, never an error, when there is no browser or the draw fails", async () => {
    process.env.ULTRASTOCK_NO_CHART_PNG = "";
    const dir = mkdtempSync(join(tmpdir(), "us-png-"));
    const file = join(dir, "chart.png");
    const never: Rasterizer = async () => {
      throw new Error("must not be called");
    };
    expect(await drawChartPng(svg, file, { detect: () => null, rasterize: never })).toEqual({ note: NO_BROWSER_NOTE });
    expect(NO_BROWSER_NOTE).toMatch(/no Chromium-family browser found: chart\.png not drawn — read the price ladder/);
    const failing: Rasterizer = async () => {
      throw new Error("the browser exited before exposing a DevTools port\nstack");
    };
    expect((await drawChartPng(svg, file, { detect: () => chrome, rasterize: failing })).note).toBe(
      "chart.png not drawn (the browser exited before exposing a DevTools port) — read the price ladder",
    );
    const notPng: Rasterizer = async () => new Uint8Array([1, 2, 3]);
    expect((await drawChartPng(svg, file, { detect: () => chrome, rasterize: notPng })).note).toMatch(/returned no PNG/);
    const throwsOnDetect = () => {
      throw new Error("ULTRASTOCK_BROWSER_BIN names no file");
    };
    expect((await drawChartPng(svg, file, { detect: throwsOnDetect, rasterize: never })).note).toMatch(/BROWSER_BIN names no file/);
    expect(existsSync(file)).toBe(false);
  });

  it("is skipped by ULTRASTOCK_NO_CHART_PNG and under the engine's no-write mode", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-png-"));
    const file = join(dir, "chart.png");
    const ok: Rasterizer = async () => new Uint8Array(PIXEL);
    process.env.ULTRASTOCK_NO_CHART_PNG = "1";
    expect((await drawChartPng(svg, file, { detect: () => chrome, rasterize: ok })).note).toMatch(/skipped \(ULTRASTOCK_NO_CHART_PNG\)/);
    process.env.ULTRASTOCK_NO_CHART_PNG = "";
    setNoWrite(true);
    expect((await drawChartPng(svg, file, { detect: () => chrome, rasterize: ok })).note).toMatch(/no-write mode/);
    expect(existsSync(file)).toBe(false);
  });

  it("wraps the SVG in a page of the picture's size", () => {
    const page = pngPage(svg);
    expect(page).toMatch(/^<!DOCTYPE html>/);
    expect(page).toContain(`width:${PNG_SIZE.width}px;height:${PNG_SIZE.height}px`);
    expect(page).not.toMatch(/<script/);
  });

  // A real browser: slow (a launch), so only where one is installed and never on CI.
  const browser = process.env.CI
    ? null
    : (() => {
        try {
          return detectBrowserBinary();
        } catch {
          return null;
        }
      })();
  it.skipIf(!browser)("draws a real chart in a headless browser", { timeout: 40_000 }, async () => {
    process.env.ULTRASTOCK_NO_CHART_PNG = "";
    // a browser profile of the test's own, removed after
    const home = mkdtempSync(join(tmpdir(), "us-png-browser-"));
    process.env.ULTRASTOCK_BROWSER_DIR = home;
    try {
      const dir = mkdtempSync(join(tmpdir(), "us-png-real-"));
      const out = await drawChartPng(chartSvg(sampleChart(), { width: PNG_SIZE.width, height: PNG_SIZE.height }), join(dir, "chart.png"));
      expect(out.note).toBeUndefined();
      const png = readFileSync(out.png!);
      expect(isPng(png)).toBe(true);
      // IHDR: width and height, big-endian, at bytes 16–23
      expect(png.readUInt32BE(16)).toBe(PNG_SIZE.width);
      expect(png.readUInt32BE(20)).toBe(PNG_SIZE.height);
      expect(png.length).toBeGreaterThan(20_000);
    } finally {
      delete process.env.ULTRASTOCK_BROWSER_DIR;
      // the browser may still be writing its profile as it quits: retry, and never fail the test on the cleanup
      try {
        rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch {}
    }
  });
});

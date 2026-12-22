// chart.png: the focus view drawn by a headless browser, with the browser
// mocked or replaced by a script — no test launches one, except the last, which
// runs only where a Chromium-family browser is installed (and never on CI).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectBrowserBinary, resetNoWrite, setNoWrite } from "../src/engine.js";
import { browserRasterizer, drawChartPng, isPng, NO_BROWSER_NOTE, PNG_SIZE, pngPage, type Rasterizer, throwawayBrowser } from "../src/report/chart-png.js";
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
      expect(readdirSync(join(home, "profiles"))).toEqual([]);
    } finally {
      delete process.env.ULTRASTOCK_BROWSER_DIR;
      rmSync(home, { recursive: true, force: true });
    }
  });
});

// The launch and what is left of it, with a script in the browser's place: it notes its pid and arguments, writes
// to its profile like a browser does, and never answers DevTools.
describe.skipIf(process.platform === "win32")("the browser that draws chart.png", () => {
  let home: string;
  const profiles = () => readdirSync(join(home, "profiles"));
  const started = () => JSON.parse(readFileSync(join(home, "started.json"), "utf8")) as { pid: number; args: string[] };
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const fakeBrowser = (then: string) => {
    const file = join(home, "chrome");
    const script = `#!${process.execPath}
const { renameSync, writeFileSync } = require("node:fs");
const args = process.argv.slice(2);
writeFileSync(args.find((a) => a.startsWith("--user-data-dir=")).slice(16) + "/Local State", "{}");
writeFileSync(${JSON.stringify(join(home, "tmp.json"))}, JSON.stringify({ pid: process.pid, args }));
renameSync(${JSON.stringify(join(home, "tmp.json"))}, ${JSON.stringify(join(home, "started.json"))});
${then}
`;
    writeFileSync(file, script, { mode: 0o755 });
    process.env.ULTRASTOCK_BROWSER_BIN = file;
  };
  const savedBin = process.env.ULTRASTOCK_BROWSER_BIN;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "us-png-home-"));
    process.env.ULTRASTOCK_BROWSER_DIR = home;
  });
  afterEach(() => {
    delete process.env.ULTRASTOCK_BROWSER_DIR;
    if (savedBin === undefined) delete process.env.ULTRASTOCK_BROWSER_BIN;
    else process.env.ULTRASTOCK_BROWSER_BIN = savedBin;
    rmSync(home, { recursive: true, force: true });
  });

  it("never asks for the system keychain, and is gone once the browser fails", async () => {
    fakeBrowser("process.exit(3);");
    await expect(browserRasterizer("<p>", PNG_SIZE, 15_000)).rejects.toThrow(/exited before exposing a DevTools port/);
    const { args } = started();
    expect(args).toEqual(expect.arrayContaining(["--use-mock-keychain", "--password-store=basic", "--headless=new"]));
    expect(args.find((a) => a.startsWith("--user-data-dir="))).toContain(`${join(home, "profiles")}/chart-${process.pid}-`);
    expect(profiles()).toEqual([]);
  });

  it("goes, with the browser, when the draw takes too long", async () => {
    fakeBrowser("setInterval(() => {}, 1000);");
    const listeners = process.listenerCount("SIGTERM");
    await expect(browserRasterizer("<p>", PNG_SIZE, 1_500)).rejects.toThrow(/took over/);
    expect(alive(started().pid)).toBe(false);
    expect(profiles()).toEqual([]);
    expect(process.listenerCount("SIGTERM")).toBe(listeners);
  });

  it("goes, with the browser, when the process is told to stop", async () => {
    fakeBrowser("setInterval(() => {}, 1000);");
    const stop = vi.fn();
    process.once("SIGTERM", stop); // so that the signal does not end the test run
    const browser = throwawayBrowser();
    const opening = browser.open().catch((e: Error) => e);
    await vi.waitFor(() => expect(existsSync(join(home, "started.json"))).toBe(true), { timeout: 10_000 });
    expect(profiles()).toEqual([browser.profile]);
    process.emit("SIGTERM", "SIGTERM");
    expect(profiles()).toEqual([]);
    expect(await opening).toBeInstanceOf(Error);
    expect(alive(started().pid)).toBe(false);
    await browser.discard();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("still lets a signal nobody handles end the process", async () => {
    fakeBrowser("setInterval(() => {}, 1000);");
    const others = process.listeners("SIGTERM");
    process.removeAllListeners("SIGTERM");
    const kill = vi.spyOn(process, "kill");
    try {
      const browsers = [throwawayBrowser(), throwawayBrowser()];
      kill.mockImplementation(() => true);
      process.emit("SIGTERM", "SIGTERM");
      expect(kill.mock.calls.filter(([pid]) => pid === process.pid)).toEqual([[process.pid, "SIGTERM"]]);
      expect(process.listenerCount("SIGTERM")).toBe(0);
      for (const b of browsers) await b.discard();
    } finally {
      kill.mockRestore();
      for (const l of others) process.on("SIGTERM", l);
    }
  });

  it("removes what a draw killed outright left behind, and nothing else", async () => {
    fakeBrowser("process.exit(3);");
    const gone = `chart-${2 ** 30}-abcd1234`; // no such process
    const inUse = `chart-${process.ppid}-abcd1234`;
    for (const name of [gone, inUse, "default", "chart"]) mkdirSync(join(home, "profiles", name), { recursive: true });
    await browserRasterizer("<p>", PNG_SIZE, 15_000).catch(() => undefined);
    expect(profiles().sort()).toEqual(["chart", inUse, "default"].sort());
  });
});

// chart.png: the focus view as a picture a model can look at. An agent harness
// reads an image file; it cannot read an SVG as a picture, and CHART.md is a
// list. So, after chart.svg, the same chart is drawn at a fixed 1400×800 in a
// headless Chromium-family browser (the engine's browser session, raw CDP),
// light theme, and screenshotted to chart.png.
//
// Best effort, never an error: no browser, a browser that fails or a draw that
// takes over 20 s leaves no PNG and a note saying so ("read the price ladder").
// The browser is always shut down. Nothing is drawn under the engine's
// no-write mode, and `ULTRASTOCK_NO_CHART_PNG=1` skips it (the test suite and
// the evals set it: no browser in CI).
import { type BrowserBinary, detectBrowserBinary, envFlag, isNoWrite, openBrowserSession, writeFileAtomic } from "../engine.js";

/** The picture's size, in CSS pixels at a device scale factor of 1. */
export const PNG_SIZE = { width: 1400, height: 800 } as const;
/** How long a draw may take, browser launch included. */
export const PNG_TIMEOUT_MS = 20_000;
/** A PNG over this size is not sent as an MCP image: the text and the file path still are. */
export const PNG_MCP_MAX_BYTES = 1_500_000;
/** The note left when no browser could draw the picture. */
export const NO_BROWSER_NOTE = "no Chromium-family browser found: chart.png not drawn — read the price ladder";

/** Draws a page of HTML at a size and returns the PNG bytes. */
export type Rasterizer = (html: string, size: { width: number; height: number }, timeoutMs: number) => Promise<Uint8Array>;

export interface PngDeps {
  /** Finds the browser; `detectBrowserBinary` by default. */
  detect?: () => BrowserBinary | null;
  /** Draws the page; a headless browser session by default. */
  rasterize?: Rasterizer;
  timeoutMs?: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Whether `bytes` starts like a PNG file. */
export const isPng = (bytes: Uint8Array) => bytes.length > PNG_SIGNATURE.length && PNG_SIGNATURE.every((b, i) => bytes[i] === b);

/** The page the browser draws: the SVG alone, at the picture's size, on white. */
export function pngPage(svg: string, size: { width: number; height: number } = PNG_SIZE): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light"><style>html,body{margin:0;padding:0;background:#ffffff;overflow:hidden}svg{display:block;width:${size.width}px;height:${size.height}px}</style></head><body>${svg}</body></html>`;
}

/** The default rasterizer: a headless browser of its own profile, one scratch tab, shut down whatever happens. */
export const browserRasterizer: Rasterizer = async (html, size, timeoutMs) => {
  let session: Awaited<ReturnType<typeof openBrowserSession>> | undefined;
  let done = false;
  const close = async () => {
    if (!session) return;
    const s = session;
    session = undefined;
    await s.shutdown().catch(() => undefined);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      done = true;
      void close();
      reject(new Error(`the browser took over ${Math.round(timeoutMs / 1000)} s`));
    }, timeoutMs);
  });
  const work = (async () => {
    try {
      session = await openBrowserSession({ headless: true, profile: "chart", ownOnly: true, scratch: true });
      if (done) throw new Error("timed out");
      const page = session.page;
      await page.send("Page.enable");
      await page.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false });
      await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
      const tree = await page.send<{ frameTree: { frame: { id: string } } }>("Page.getFrameTree");
      await page.send("Page.setDocumentContent", { frameId: tree.frameTree.frame.id, html });
      // the fonts settle and one frame is laid out before the shot
      await page.send("Runtime.evaluate", {
        expression: "document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))",
        awaitPromise: true,
      });
      const shot = await page.send<{ data: string }>("Page.captureScreenshot", {
        format: "png",
        clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 },
        captureBeyondViewport: false,
      });
      return new Uint8Array(Buffer.from(shot.data, "base64"));
    } finally {
      await close();
    }
  })();
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
    // a draw the timeout abandoned still shuts its browser down once it returns
    work.catch(() => undefined);
  }
};

export interface PngOutcome {
  /** The PNG's path, when it was drawn. */
  png?: string;
  /** Why it was not, when it was not (a note for CHART.md and the JSON). */
  note?: string;
}

/** Draw `svg` (made at PNG_SIZE) to `path` as a PNG, or say why not (see the file header). */
export async function drawChartPng(svg: string, path: string, deps: PngDeps = {}): Promise<PngOutcome> {
  if (isNoWrite()) return { note: "no-write mode: chart.png not drawn — read the price ladder" };
  if (envFlag("NO_CHART_PNG")) return { note: "chart.png skipped (ULTRASTOCK_NO_CHART_PNG) — read the price ladder" };
  let found: BrowserBinary | null;
  try {
    found = (deps.detect ?? detectBrowserBinary)();
  } catch (e) {
    return { note: `chart.png not drawn (${(e as Error).message}) — read the price ladder` };
  }
  if (!found) return { note: NO_BROWSER_NOTE };
  try {
    const bytes = await (deps.rasterize ?? browserRasterizer)(pngPage(svg, PNG_SIZE), PNG_SIZE, deps.timeoutMs ?? PNG_TIMEOUT_MS);
    if (!isPng(bytes)) throw new Error("the browser returned no PNG");
    writeFileAtomic(path, bytes);
    return { png: path };
  } catch (e) {
    const why = ((e as Error).message ?? String(e)).split("\n")[0]!.slice(0, 200);
    return { note: `chart.png not drawn (${why}) — read the price ladder` };
  }
}

// The interactive chart: one self-contained HTML page — TradingView's
// lightweight-charts (vendored, pinned by sha256 in
// src/vendor/lightweight-charts/lightweight-charts.meta.json) inlined, the chart
// data as a JSON block, and the app script (chart-app.ts). It loads nothing
// from the network: no CDN, no font, no image.
//
// The library is Apache-2.0: the page keeps its TradingView attribution logo
// (`layout.attributionLogo`, the library's default) and credits it in the
// footer. With `nonce`, every <script> carries it, so a server can send
// `script-src 'nonce-…'` and still run nothing else. Without script, the
// <noscript> block shows the same chart as a static SVG.
//
// The page opens like the SVG: the focus view (chart-focus.ts) on the last
// ~130 bars, the rest a scroll away; a "Focus / All" switch shows every drawing.
import type { ChartData } from "../analytics/overlays.js";
import LIGHTWEIGHT_CHARTS from "../vendor/lightweight-charts/lightweight-charts.standalone.production.js.txt";
import { CHART_APP_JS } from "./chart-app.js";
import { DEFAULT_VISIBLE_BARS, LABEL_MAX, layerViews, MERGE_FRACTION, RIGHT_OFFSET_BARS } from "./chart-focus.js";
import { chartSvg } from "./chart-svg.js";
import { CANDLE, FIB_GROUP, GROUPS, LINE_STYLE, MARKER_STYLE, timeframeLabel, VOLUME_PROFILE_GROUP, ZONE_STYLE } from "./chart-style.js";

/** The vendored lightweight-charts version (the pin file's). */
export const LIGHTWEIGHT_CHARTS_VERSION = "5.3.0";

export interface ChartHtmlOptions {
  /** A CSP nonce put on every <script> of the page. */
  nonce?: string;
  title?: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** JSON safe inside a <script> element: no `<` can close it or open a comment. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Script text that cannot end its <script> element early. */
const scriptText = (js: string) => js.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

const CSS = `:root{--bg:#ffffff;--fg:#131722;--muted:#787b86;--rule:#e0e3eb;--btn:#f0f3fa;--on:#2962ff}
@media (prefers-color-scheme:dark){:root{--bg:#131722;--fg:#d1d4dc;--muted:#868993;--rule:#2a2e39;--btn:#1e222d;--on:#5b8def}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--fg);font:13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
#uc-app{display:flex;flex-direction:column;height:100vh;min-height:480px;padding:8px 10px}
header{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}h1{font-size:15px;margin:0 0 6px}header .uc-meta{color:var(--muted)}
#uc-toolbar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-bottom:6px}
#uc-toolbar button{font:inherit;font-size:12px;color:var(--muted);background:transparent;border:1px solid var(--rule);border-radius:4px;padding:2px 8px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
#uc-toolbar button[aria-pressed=true]{color:var(--fg);background:var(--btn);border-color:var(--on)}
.uc-swatch{display:inline-block;width:12px;height:8px;border:1px solid;border-radius:2px}.uc-swatch.uc-dashed{border-style:dashed;height:0;border-width:1px 0 0 0;width:14px}
.uc-sep{width:1px;height:18px;background:var(--rule);margin:0 4px}
#uc-wrap{position:relative;flex:1;min-height:360px}#uc-chart{position:absolute;inset:0}
#uc-tip{position:absolute;z-index:10;max-width:340px;pointer-events:none;background:var(--bg);color:var(--fg);border:1px solid var(--rule);border-radius:4px;padding:6px 8px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
.uc-tip-title{font-weight:600}.uc-tip-ev{color:var(--on);margin-top:2px}
footer{color:var(--muted);font-size:11px;margin-top:6px}footer a{color:inherit}
noscript svg{width:100%;height:auto}`;

/** How the page opens: the last bars shown, the empty bars on the right, when two axis labels merge, the longest inline label. */
const VIEW_OPTS = { visibleBars: DEFAULT_VISIBLE_BARS, rightOffset: RIGHT_OFFSET_BARS, mergeFraction: MERGE_FRACTION, labelMax: LABEL_MAX };

/** The drawing table the page script reads: the same colours and groups as the SVG. */
function styleTable() {
  return {
    groups: GROUPS,
    zones: ZONE_STYLE,
    lines: LINE_STYLE,
    markers: MARKER_STYLE,
    candle: CANDLE,
    volumeProfileGroup: VOLUME_PROFILE_GROUP,
    fibGroup: FIB_GROUP,
  };
}

/** The interactive chart page (see the file header). */
export function chartHtml(data: ChartData, opts: ChartHtmlOptions = {}): string {
  const n = opts.nonce ? ` nonce="${esc(opts.nonce)}"` : "";
  const last = data.bars[data.bars.length - 1];
  const title = opts.title ?? `${data.symbol}${data.name ? ` · ${data.name}` : ""} · ${timeframeLabel(data.timeframe)}`;
  const meta = [
    data.currency,
    last ? `last bar ${last.date.slice(0, 16).replace("T", " ")}` : "no price data",
    `${data.layers.length} layer${data.layers.length === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>${CSS}</style></head>
<body><div id="uc-app">
<header><h1>${esc(title)}</h1><span class="uc-meta">${esc(meta)}</span></header>
<div id="uc-toolbar" role="toolbar" aria-label="Chart layers"></div>
<div id="uc-wrap"><div id="uc-chart"></div><div id="uc-tip" role="tooltip" hidden></div></div>
<noscript>${chartSvg(data)}</noscript>
<footer>Charting by <a href="https://www.tradingview.com/lightweight-charts/" rel="noreferrer">TradingView Lightweight Charts™</a> v${LIGHTWEIGHT_CHARTS_VERSION}, Apache-2.0, © TradingView, Inc. Overlays are drawing aids computed by ultrastock or transcribed from an analyst; a level is evidence only where it shows its [E#]. Decision support, not personalised advice.</footer>
</div>
<script type="application/json" id="uc-data"${n}>${scriptJson({ data, style: styleTable(), view: layerViews(data.layers, last?.close ?? Number.NaN), opts: VIEW_OPTS })}</script>
<script${n}>${scriptText(LIGHTWEIGHT_CHARTS)}</script>
<script${n}>${scriptText(CHART_APP_JS)}</script>
</body></html>
`;
}

// A TradingView-style chart as one inline <svg>: candles and volume, the
// overlay layers (zones, lines, markers, fib, volume profile) and a
// higher-timeframe inset — the static chart of a report and the <noscript>
// fallback of the interactive page.
//
// The output is markup only: no script, no external asset, no id (two charts
// can share a page), every text XML-escaped and every colour taken from
// chart-style.ts, never from the data — so it embeds under a CSP that allows
// no script. It is a pure function of its input: the same data gives the same
// string, byte for byte.
//
// The price scale is the candles' range plus a small margin; an overlay
// extends it only when it lies within 15 % of that range, so one far-away
// level cannot flatten the candles. Anything outside is clipped.
import type { ChartData, FibOverlay, OverlayLine, OverlayMarker, Overlays, OverlayZone, Timeframe, VolumeProfile } from "../analytics/overlays.js";
import type { Bar } from "../providers/types.js";
import { analystChannel, CANDLE, GROUPS, type KindGroup, LINE_STYLE, layerName, MARKER_STYLE, timeframeLabel, ZONE_STYLE } from "./chart-style.js";

export interface ChartSvgOptions {
  width?: number;
  height?: number;
  /** The layer sources to draw ("engine", "analyst:<channel>"); all by default. */
  layers?: readonly string[];
  /** The kind groups to draw; all by default. */
  groups?: readonly KindGroup[];
}

/** XML-escape text for an element or a quoted attribute. */
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A coordinate with one decimal, never "-0". */
const n1 = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return r === 0 ? "0" : String(r);
};

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const DASH = { solid: "", dashed: "6 4", dotted: "1.5 3" } as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The style sheet, scoped by the `uc-` prefix: inline SVG shares the page's styles. */
const STYLE = `.uc-bg{fill:#ffffff}.uc-grid{stroke:#e0e3eb;stroke-width:1}.uc-axisline{stroke:#c3c6ce;stroke-width:1}
.uc-t{fill:#131722;font:11px ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}.uc-m{fill:#787b86}.uc-title{font-size:13px;font-weight:600}
.uc-tag{fill:#ffffff;font-size:10px}.uc-sep{stroke:#c3c6ce;stroke-dasharray:2 3}.uc-wick{stroke-width:1}
@media (prefers-color-scheme:dark){.uc-bg{fill:#131722}.uc-grid{stroke:#232632}.uc-axisline{stroke:#363a45}.uc-t{fill:#d1d4dc}.uc-m{fill:#868993}.uc-sep{stroke:#363a45}}`;

interface Visible {
  layer: Overlays;
  index: number;
  channel?: string;
}

/** The index of the last bar dated on or before `date`; −1 before the first bar. */
function floorIndex(dates: readonly string[], date: string): number {
  let lo = 0;
  let hi = dates.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid]! <= date) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** A round tick step giving about `target` ticks over `span`. */
function niceStep(span: number, target: number): number {
  const raw = span / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/** The decimals a tick step needs (0.25 → 2, 5 → 0). */
function stepDecimals(step: number): number {
  let d = 0;
  while (d < 8 && Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) > 1e-6) d++;
  return d;
}

/** Clips the segment (x1,y1)–(x2,y2) to a rectangle (Liang–Barsky); undefined when it lies outside. */
function clipSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  box: { l: number; r: number; t: number; b: number },
): [number, number, number, number] | undefined {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, x1 - box.l],
    [dx, box.r - x1],
    [-dy, y1 - box.t],
    [dy, box.b - y1],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return undefined;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return undefined;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return undefined;
        if (t < t1) t1 = t;
      }
    }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

/** The chart as an inline SVG string (see the file header). */
export function chartSvg(data: ChartData, opts: ChartSvgOptions = {}): string {
  const W = opts.width ?? 1100;
  const H = opts.height ?? 620;
  const bars = data.bars.filter((b) => finite(b.high) && finite(b.low) && finite(b.open) && finite(b.close));
  const tf = timeframeLabel(data.timeframe);
  const title = `${data.symbol}${data.name ? ` · ${data.name}` : ""} · ${tf}${data.currency ? ` · ${data.currency}` : ""}`;
  const head = `<svg xmlns="http://www.w3.org/2000/svg" class="uc-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${xml(
    bars.length ? `${title} chart from ${bars[0]!.date.slice(0, 10)} to ${bars[bars.length - 1]!.date.slice(0, 10)}` : `${title} chart`,
  )}"><style>${STYLE}</style><rect class="uc-bg" x="0" y="0" width="${W}" height="${H}"/>`;
  if (!bars.length) return `${head}<text class="uc-t uc-m" x="${W / 2}" y="${H / 2}" text-anchor="middle">${xml(title)}: no price data</text></svg>`;

  const showLayer = (o: Overlays) => !opts.layers || opts.layers.includes(o.source);
  const showGroup = (g: KindGroup) => !opts.groups || opts.groups.includes(g);
  const visible: Visible[] = data.layers.map((layer, index) => ({ layer, index, channel: analystChannel(layer.source) })).filter((v) => showLayer(v.layer));
  const zones = visible.flatMap((v) => v.layer.zones.filter((z) => ZONE_STYLE[z.kind] && showGroup(ZONE_STYLE[z.kind].group)).map((z) => ({ z, v })));
  const lines = visible.flatMap((v) => v.layer.lines.filter((l) => LINE_STYLE[l.kind] && showGroup(LINE_STYLE[l.kind].group)).map((l) => ({ l, v })));
  const markers = visible.flatMap((v) => v.layer.markers.filter((m) => MARKER_STYLE[m.kind] && showGroup(MARKER_STYLE[m.kind].group)).map((m) => ({ m, v })));
  const profiles = showGroup("volume") ? visible.flatMap((v) => (v.layer.volumeProfile ? [{ vp: v.layer.volumeProfile, v }] : [])) : [];
  const fibs = showGroup("fib") ? visible.flatMap((v) => (v.layer.fib ? [{ fib: v.layer.fib, v }] : [])) : [];

  // ---- price range: the candles, then the overlays within 15 % of them ----
  let lo = Math.min(...bars.map((b) => b.low));
  let hi = Math.max(...bars.map((b) => b.high));
  if (hi - lo <= 0) {
    const half = Math.abs(hi) * 0.01 || 0.5;
    lo -= half;
    hi += half;
  }
  const span = hi - lo;
  const nearLo = lo - 0.15 * span;
  const nearHi = hi + 0.15 * span;
  const candidates: number[] = [
    ...zones.flatMap(({ z }) => [z.low, z.high]),
    ...lines.flatMap(({ l }) => l.points.map((p) => p.price)),
    ...markers.map(({ m }) => m.price),
    ...fibs.flatMap(({ fib }) => fib.levels.map((x) => x.price)),
    ...profiles.flatMap(({ vp }) => [vp.val, vp.vah]),
  ];
  for (const p of candidates) {
    if (!finite(p) || p < nearLo || p > nearHi) continue;
    lo = Math.min(lo, p);
    hi = Math.max(hi, p);
  }
  const margin = (hi - lo) * 0.06;
  lo -= margin;
  hi += margin;

  // ---- geometry ----
  const htfCols = (["1w", "1M"] as Timeframe[]).filter((t) => t !== data.timeframe && (data.htf[t]?.length ?? 0) > 0);
  const colW = 66;
  const insetW = htfCols.length ? htfCols.length * colW + 10 : 0;
  const axisW = 72;
  const axisX = W - axisW;
  const plotL = 8;
  const plotR = axisX - insetW;
  const plotT = 44;
  const plotB = H - 24;
  const hasVolume = bars.some((b) => finite(b.volume) && b.volume > 0);
  const volH = hasVolume ? Math.round((plotB - plotT) * 0.16) : 0;
  const priceT = plotT;
  const priceB = hasVolume ? plotB - volH - 6 : plotB;
  const y = (p: number) => priceB - ((p - lo) / (hi - lo)) * (priceB - priceT);
  const inY = (yy: number) => yy >= priceT && yy <= priceB;
  const n = bars.length;
  const step = (plotR - plotL) / n;
  const xi = (i: number) => plotL + (i + 0.5) * step;
  const dates = bars.map((b) => b.date);
  const lastDate = dates[n - 1]!;
  const box = { l: plotL, r: axisX, t: priceT, b: priceB };
  const priceStep = niceStep(hi - lo, 7);
  const dec = stepDecimals(priceStep);
  // Levels with two decimals at least (TradingView's axis tags), more for sub-unit prices.
  const fmt = (p: number) => p.toFixed(Math.min(8, Math.max(dec, Math.abs(p) >= 1 ? 2 : Math.abs(p) >= 0.01 ? 4 : 6)));

  const out: string[] = [head];

  // ---- grid and axes ----
  const grid: string[] = [];
  const priceTicks: string[] = [];
  for (let k = Math.ceil(lo / priceStep); k * priceStep <= hi; k++) {
    const p = k * priceStep;
    const yy = y(p);
    if (!inY(yy)) continue;
    grid.push(`<line class="uc-grid" x1="${plotL}" y1="${n1(yy)}" x2="${axisX}" y2="${n1(yy)}"/>`);
    priceTicks.push(`<text class="uc-t uc-m" x="${axisX + 6}" y="${n1(yy + 4)}">${xml(p.toFixed(dec))}</text>`);
  }
  const dateTicks: string[] = [];
  for (const t of timeTicks(dates, Math.max(2, Math.floor((plotR - plotL) / 90)))) {
    const xx = xi(t.i);
    grid.push(`<line class="uc-grid" x1="${n1(xx)}" y1="${plotT}" x2="${n1(xx)}" y2="${plotB}"/>`);
    dateTicks.push(`<text class="uc-t uc-m" x="${n1(xx)}" y="${H - 8}" text-anchor="middle">${xml(t.label)}</text>`);
  }
  out.push(`<g class="uc-gridlines">${grid.join("")}</g>`);

  // ---- zones (behind the candles) ----
  const zoneOut: string[] = [];
  const zoneLabels: string[] = [];
  for (const { z, v } of zones) {
    const r = zoneRect(z);
    if (!r) continue;
    const st = ZONE_STYLE[z.kind];
    const faded = z.state === "mitigated" || z.state === "filled";
    const fill = st.fill * (faded ? 0.45 : 1);
    const stroke = v.channel ? ` stroke="${st.color}" stroke-width="1" stroke-dasharray="5 3"` : "";
    zoneOut.push(
      `<rect data-zone="${xml(z.id)}" data-kind="${xml(z.kind)}" data-layer="${xml(v.layer.source)}" x="${n1(r.x1)}" y="${n1(r.y1)}" width="${n1(Math.max(1, r.x2 - r.x1))}" height="${n1(Math.max(1, r.y2 - r.y1))}" fill="${st.color}" fill-opacity="${fill}"${stroke}><title>${xml(tooltip(zoneTitle(z, v), z.reasons, z.evidence, `${fmt(z.low)} – ${fmt(z.high)}`))}</title></rect>`,
    );
    if (z.kind === "premium" || z.kind === "discount" || z.kind === "leg-up" || z.kind === "leg-down") continue;
    const ly = r.y2 - r.y1 >= 14 ? r.y1 + 11 : r.y1 - 3;
    if (ly < priceT + 8) continue;
    zoneLabels.push(
      `<text class="uc-t" x="${n1(r.x1 + 3)}" y="${n1(ly)}" font-size="10" fill="${st.color}" style="fill:${st.color}">${xml(zoneTitle(z, v))}</text>`,
    );
  }
  out.push(`<g class="uc-zones">${zoneOut.join("")}</g>`);

  // ---- volume profile ----
  for (const { vp, v } of profiles) out.push(profileSvg(vp, v));

  // ---- volume pane ----
  if (hasVolume) {
    const maxVol = Math.max(...bars.map((b) => (finite(b.volume) ? b.volume : 0)));
    const vb = plotB;
    const vols = bars
      .map((b, i) => {
        if (!finite(b.volume) || b.volume <= 0) return "";
        const h = (b.volume / maxVol) * volH;
        const w = Math.max(1, step * 0.7);
        return `<rect x="${n1(xi(i) - w / 2)}" y="${n1(vb - h)}" width="${n1(w)}" height="${n1(Math.max(0.5, h))}" fill="${b.close >= b.open ? CANDLE.up : CANDLE.down}" fill-opacity="0.35"/>`;
      })
      .join("");
    out.push(`<g class="uc-volume"><line class="uc-axisline" x1="${plotL}" y1="${vb - volH - 3}" x2="${axisX}" y2="${vb - volH - 3}"/>${vols}</g>`);
  }

  // ---- fib ----
  for (const { fib, v } of fibs) out.push(fibSvg(fib, v));

  // ---- candles ----
  out.push(`<g class="uc-candles">${candlesSvg(bars, xi, Math.max(1, Math.min(step * 0.7, 14)))}</g>`);

  // ---- higher-timeframe inset ----
  htfCols.forEach((t, c) => {
    const hb = (data.htf[t] ?? []).filter((b) => finite(b.high) && finite(b.low) && finite(b.open) && finite(b.close)).slice(-6);
    const x0 = plotR + 10 + c * colW;
    const cw = colW / 6;
    out.push(
      `<g class="uc-htf" data-timeframe="${t}"><line class="uc-sep" x1="${n1(x0 - 5)}" y1="${plotT}" x2="${n1(x0 - 5)}" y2="${plotB}"/><text class="uc-t uc-m" x="${n1(x0 + colW / 2 - 3)}" y="${plotT + 12}" text-anchor="middle" font-weight="600">${timeframeLabel(t)}</text>${candlesSvg(hb, (i) => x0 + (i + 0.5) * cw, Math.max(2, cw * 0.6))}</g>`,
    );
  });

  // ---- lines ----
  const tags: { y: number; color: string; text: string; label?: string }[] = [];
  const lineOut: string[] = [];
  for (const { l, v } of lines) {
    const st = LINE_STYLE[l.kind];
    const pts = l.points.filter((p) => finite(p.price) && typeof p.date === "string");
    if (!pts.length) continue;
    const dash = v.channel ? DASH.dashed : DASH[l.style ?? st.dash];
    const label = lineTitle(l, v);
    const tip = `<title>${xml(tooltip(label, l.reasons, l.evidence, pts.map((p) => fmt(p.price)).join(" → ")))}</title>`;
    const attrs = `data-line="${xml(l.id)}" data-kind="${xml(l.kind)}" data-layer="${xml(v.layer.source)}" stroke="${st.color}" stroke-width="${st.width}"${dash ? ` stroke-dasharray="${dash}"` : ""} fill="none"`;
    if (pts.length === 1) {
      // A level: a horizontal ray from its date to the price axis, its price tagged on the axis.
      const p = pts[0]!;
      const yy = y(p.price);
      if (!inY(yy) || p.date > lastDate) continue;
      const i = floorIndex(dates, p.date);
      const x1 = i < 0 ? plotL : xi(i);
      lineOut.push(`<line ${attrs} x1="${n1(x1)}" y1="${n1(yy)}" x2="${axisX}" y2="${n1(yy)}">${tip}</line>`);
      tags.push({ y: yy, color: st.color, text: fmt(p.price), label });
      continue;
    }
    const segs: string[] = [];
    const xs = pts.map((p) => {
      const i = floorIndex(dates, p.date);
      return i < 0 ? plotL - step : xi(i);
    });
    for (let k = 1; k < pts.length; k++) {
      const c = clipSegment(xs[k - 1]!, y(pts[k - 1]!.price), xs[k]!, y(pts[k]!.price), box);
      if (c) segs.push(`M${n1(c[0])},${n1(c[1])}L${n1(c[2])},${n1(c[3])}`);
    }
    if (!segs.length) continue;
    lineOut.push(`<path ${attrs} d="${segs.join("")}">${tip}</path>`);
    const a = pts[pts.length - 2]!;
    const b = pts[pts.length - 1]!;
    const yb = y(b.price);
    if (!inY(yb)) continue;
    if (l.kind === "bos" || l.kind === "choch") {
      const xm = (Math.max(plotL, xs[pts.length - 2]!) + xs[pts.length - 1]!) / 2;
      lineOut.push(`<text class="uc-t" x="${n1(xm)}" y="${n1(yb - 4)}" text-anchor="middle" font-size="10" style="fill:${st.color}">${xml(label)}</text>`);
    } else if (a.price === b.price) tags.push({ y: yb, color: st.color, text: fmt(b.price), label });
    else lineOut.push(`<text class="uc-t" x="${n1(xs[pts.length - 1]! + 4)}" y="${n1(yb - 4)}" font-size="10" style="fill:${st.color}">${xml(label)}</text>`);
  }
  out.push(`<g class="uc-lines">${lineOut.join("")}</g>`);

  // ---- markers ----
  const markOut: string[] = [];
  for (const { m, v } of markers) {
    if (!finite(m.price) || m.date > lastDate) continue;
    const i = floorIndex(dates, m.date);
    if (i < 0) continue;
    const yy = y(m.price);
    if (!inY(yy)) continue;
    markOut.push(markerSvg(m, v, xi(i), yy));
  }
  out.push(`<g class="uc-markers">${markOut.join("")}</g>`);
  out.push(`<g class="uc-zone-labels">${zoneLabels.join("")}</g>`);

  // ---- price axis: ticks, then the level tags, nudged apart ----
  const last = bars[n - 1]!;
  tags.push({ y: y(last.close), color: last.close >= last.open ? CANDLE.up : CANDLE.down, text: fmt(last.close) });
  tags.sort((a, b) => a.y - b.y || a.text.localeCompare(b.text));
  let prev = -Infinity;
  const tagOut: string[] = [];
  for (const t of tags) {
    if (!inY(t.y)) continue;
    const ty = Math.max(t.y, prev + 15);
    prev = ty;
    tagOut.push(
      `<rect x="${axisX}" y="${n1(ty - 7.5)}" width="${axisW}" height="15" rx="2" fill="${t.color}"/><text class="uc-t uc-tag" x="${axisX + 5}" y="${n1(ty + 3.5)}" style="fill:#ffffff">${xml(t.text)}</text>`,
    );
    if (t.label)
      tagOut.push(`<text class="uc-t" x="${plotR - 4}" y="${n1(t.y - 3)}" text-anchor="end" font-size="10" style="fill:${t.color}">${xml(t.label)}</text>`);
  }
  out.push(
    `<g class="uc-axis"><line class="uc-axisline" x1="${axisX}" y1="${plotT}" x2="${axisX}" y2="${plotB}"/><line class="uc-axisline" x1="${plotL}" y1="${plotB}" x2="${axisX}" y2="${plotB}"/>${priceTicks.join("")}${dateTicks.join("")}${tagOut.join("")}</g>`,
  );

  // ---- title and legend ----
  out.push(`<text class="uc-t uc-title" x="${plotL}" y="17">${xml(title)}</text>`);
  out.push(`<text class="uc-t uc-m" x="${W - 8}" y="17" text-anchor="end">${xml(`as of ${lastDate.slice(0, 16).replace("T", " ")}`)}</text>`);
  out.push(legendSvg());
  out.push("</svg>");
  return out.join("\n");

  // ---------- helpers that close over the geometry ----------

  function zoneRect(z: OverlayZone): { x1: number; x2: number; y1: number; y2: number } | undefined {
    if (!finite(z.low) || !finite(z.high) || typeof z.from !== "string") return undefined;
    if (z.from > lastDate) return undefined;
    if (z.to !== undefined && z.to < dates[0]!) return undefined;
    const iFrom = floorIndex(dates, z.from);
    const x1 = iFrom < 0 ? plotL : xi(iFrom) - step / 2;
    const x2 = z.to === undefined ? plotR : xi(Math.max(0, floorIndex(dates, z.to))) + step / 2;
    const top = y(Math.max(z.low, z.high));
    const bottom = y(Math.min(z.low, z.high));
    const y1 = Math.max(priceT, top);
    const y2 = Math.min(priceB, bottom);
    if (y2 < y1 || x2 <= x1) return undefined;
    return { x1, x2, y1, y2 };
  }

  function profileSvg(vp: VolumeProfile, v: Visible): string {
    const bins = vp.bins.filter((b) => finite(b.low) && finite(b.high) && finite(b.volume) && b.volume > 0);
    if (!bins.length || vp.from > lastDate) return "";
    const iFrom = floorIndex(dates, vp.from);
    const iTo = floorIndex(dates, vp.to);
    const x0 = iFrom < 0 ? plotL : xi(iFrom) - step / 2;
    const xEnd = iTo < 0 ? x0 : xi(iTo) + step / 2;
    const maxLen = Math.min(240, Math.max(60, (xEnd - x0) * 0.55));
    const maxVol = Math.max(...bins.map((b) => b.volume));
    const pocBin = bins.find((b) => vp.poc >= b.low && vp.poc <= b.high);
    const rects: string[] = [];
    for (const b of bins) {
      const y1 = Math.max(priceT, y(b.high));
      const y2 = Math.min(priceB, y(b.low));
      if (y2 <= y1) continue;
      const inside = b.high > vp.val && b.low < vp.vah;
      const color = b === pocBin ? "#d81b60" : inside ? "#00897b" : "#787b86";
      rects.push(
        `<rect x="${n1(x0)}" y="${n1(y1 + 0.5)}" width="${n1((b.volume / maxVol) * maxLen)}" height="${n1(Math.max(0.5, y2 - y1 - 1))}" fill="${color}" fill-opacity="${b === pocBin ? 0.6 : 0.35}"/>`,
      );
    }
    const py = y(vp.poc);
    const poc =
      finite(vp.poc) && inY(py)
        ? `<line x1="${n1(x0)}" y1="${n1(py)}" x2="${n1(Math.max(xEnd, x0 + maxLen))}" y2="${n1(py)}" stroke="#d81b60" stroke-width="1" stroke-dasharray="4 3"/>`
        : "";
    return `<g class="uc-profile" data-layer="${xml(v.layer.source)}"${v.channel ? ' stroke-dasharray="4 3"' : ""}><title>${xml(
      `${v.channel ? `${v.channel} · ` : ""}Volume profile ${vp.from.slice(0, 10)} → ${vp.to.slice(0, 10)}: POC ${fmt(vp.poc)}, value area ${fmt(vp.val)} – ${fmt(vp.vah)}`,
    )}</title>${rects.join("")}${poc}</g>`;
  }

  function fibSvg(fib: FibOverlay, v: Visible): string {
    if (!finite(fib.from.price) || !finite(fib.to.price)) return "";
    const iA = floorIndex(dates, fib.from.date);
    const iB = floorIndex(dates, fib.to.date);
    const xa = iA < 0 ? plotL : xi(iA);
    const xb = iB < 0 ? plotL : xi(iB);
    const x0 = Math.min(xa, xb);
    const parts: string[] = [];
    const diag = clipSegment(xa, y(fib.from.price), xb, y(fib.to.price), box);
    if (diag)
      parts.push(
        `<path d="M${n1(diag[0])},${n1(diag[1])}L${n1(diag[2])},${n1(diag[3])}" stroke="#787b86" stroke-width="1" stroke-dasharray="3 3" fill="none"/>`,
      );
    for (const lv of fib.levels) {
      if (!finite(lv.price) || !finite(lv.ratio)) continue;
      const yy = y(lv.price);
      if (!inY(yy)) continue;
      const key = lv.ratio === 0.5 || lv.ratio === 0.618 || lv.ratio === 0.705;
      parts.push(
        `<line data-fib="${lv.ratio}" x1="${n1(x0)}" y1="${n1(yy)}" x2="${plotR}" y2="${n1(yy)}" stroke="${key ? "#5d606b" : "#9598a1"}" stroke-width="1"${v.channel ? ' stroke-dasharray="5 3"' : ""}/><text class="uc-t uc-m" x="${n1(x0 + 3)}" y="${n1(yy - 3)}" font-size="10">${xml(`${v.channel ? `${v.channel} · ` : ""}${lv.ratio} (${fmt(lv.price)})`)}</text>`,
      );
    }
    return `<g class="uc-fib" data-layer="${xml(v.layer.source)}">${parts.join("")}</g>`;
  }

  function markerSvg(m: OverlayMarker, v: Visible, x: number, yy: number): string {
    const st = MARKER_STYLE[m.kind];
    const below = m.position === "below";
    const text = m.text || m.kind;
    const attrs = `data-marker="${xml(m.id)}" data-kind="${xml(m.kind)}" data-layer="${xml(v.layer.source)}"`;
    const tip = `<title>${xml(tooltip(`${v.channel ? `${v.channel} · ` : ""}${text}`, undefined, m.evidence, fmt(m.price)))}</title>`;
    const s = 5;
    const ty = below ? yy + 6 : yy - 6;
    const op = v.channel ? ' fill-opacity="0.7"' : "";
    switch (st.shape) {
      case "up":
        return `<path ${attrs} d="M${n1(x)},${n1(ty)}l${s},${s * 1.6}h${-2 * s}z" fill="${st.color}"${op}>${tip}</path>`;
      case "down":
        return `<path ${attrs} d="M${n1(x)},${n1(ty)}l${s},${-s * 1.6}h${-2 * s}z" fill="${st.color}"${op}>${tip}</path>`;
      case "cross":
        return `<g ${attrs}>${tip}<path d="M${n1(x - 4)},${n1(ty - 4)}l8,8M${n1(x + 4)},${n1(ty - 4)}l-8,8" stroke="${st.color}" stroke-width="2"/>${m.text ? `<text class="uc-t" x="${n1(x + 7)}" y="${n1(ty + 3)}" font-size="10" style="fill:${st.color}">${xml(m.text)}</text>` : ""}</g>`;
      case "tag": {
        const w = text.length * 6 + 8;
        const by = below ? ty + 2 : ty - 15;
        return `<g ${attrs}>${tip}<rect x="${n1(x - w / 2)}" y="${n1(by)}" width="${w}" height="13" rx="2" fill="${st.color}"${op}/><text class="uc-t uc-tag" x="${n1(x)}" y="${n1(by + 10)}" text-anchor="middle" style="fill:#ffffff">${xml(text)}</text></g>`;
      }
      default:
        return `<text ${attrs} class="uc-t" x="${n1(x)}" y="${n1(below ? ty + 9 : ty)}" text-anchor="middle" font-size="10" font-weight="600" style="fill:${st.color}">${tip}${xml(text)}</text>`;
    }
  }

  function candlesSvg(list: readonly Bar[], x: (i: number) => number, bodyW: number): string {
    const clamp = (v: number) => Math.min(priceB, Math.max(priceT, v));
    return list
      .map((b, i) => {
        const color = b.close >= b.open ? CANDLE.up : CANDLE.down;
        const cx = x(i);
        const yh = clamp(y(b.high));
        const yl = clamp(y(b.low));
        // A candle wholly above or below the visible range is clipped away.
        if (yh === yl && (yh === priceT || yh === priceB)) return "";
        const yo = clamp(y(b.open));
        const yc = clamp(y(b.close));
        return `<line class="uc-wick" x1="${n1(cx)}" y1="${n1(yh)}" x2="${n1(cx)}" y2="${n1(yl)}" stroke="${color}"/><rect x="${n1(cx - bodyW / 2)}" y="${n1(Math.min(yo, yc))}" width="${n1(bodyW)}" height="${n1(Math.max(1, Math.abs(yo - yc)))}" fill="${color}"/>`;
      })
      .join("");
  }

  function legendSvg(): string {
    const items: string[] = [];
    let x = plotL;
    const yy = 34;
    const add = (swatch: string, label: string) => {
      const w = 22 + label.length * 6;
      if (x + w > W - 8) return;
      items.push(`${swatch}<text class="uc-t uc-m" x="${n1(x + 18)}" y="${yy + 4}">${xml(label)}</text>`);
      x += w + 8;
    };
    for (const v of visible) {
      add(
        `<line x1="${n1(x)}" y1="${yy}" x2="${n1(x + 14)}" y2="${yy}" stroke="#787b86" stroke-width="2"${v.channel ? ' stroke-dasharray="4 2"' : ""}/>`,
        v.channel ? `${layerName(v.layer.source)} (analyst)` : "Engine",
      );
    }
    const present = new Set<KindGroup>([
      ...zones.map(({ z }) => ZONE_STYLE[z.kind].group),
      ...lines.map(({ l }) => LINE_STYLE[l.kind].group),
      ...markers.map(({ m }) => MARKER_STYLE[m.kind].group),
      ...(profiles.length ? (["volume"] as KindGroup[]) : []),
      ...(fibs.length ? (["fib"] as KindGroup[]) : []),
    ]);
    for (const g of GROUPS) {
      if (!present.has(g.id)) continue;
      add(`<rect x="${n1(x)}" y="${yy - 5}" width="14" height="10" rx="2" fill="${g.color}" fill-opacity="0.5"/>`, g.name);
    }
    return `<g class="uc-legend">${items.join("")}</g>`;
  }
}

function zoneTitle(z: OverlayZone, v: Visible): string {
  const st = ZONE_STYLE[z.kind];
  let label = z.label?.trim() || st.name;
  if (finite(z.score) && z.score > 1 && !label.includes("×")) label += ` ×${z.score}`;
  if (z.timeframe) label += ` ${timeframeLabel(z.timeframe)}`;
  if (z.state && z.state !== "fresh") label += ` (${z.state})`;
  return v.channel ? `${v.channel} · ${label}` : label;
}

function lineTitle(l: OverlayLine, v: Visible): string {
  let label = l.label?.trim() || LINE_STYLE[l.kind].name;
  if (l.timeframe) label += ` ${timeframeLabel(l.timeframe)}`;
  return v.channel ? `${v.channel} · ${label}` : label;
}

/** A native SVG tooltip: the label, the prices, why it is there and the evidence that cites it. */
function tooltip(label: string, reasons: string[] | undefined, evidence: string | undefined, prices: string): string {
  return [`${label}: ${prices}`, ...(reasons ?? []).map((r) => `- ${r}`), ...(evidence ? [`[${evidence}]`] : [])].join("\n");
}

/** Date-axis ticks: month starts on a long daily series, evenly spaced bars otherwise. */
function timeTicks(dates: readonly string[], max: number): { i: number; label: string }[] {
  const n = dates.length;
  if (!n) return [];
  const intraday = dates[0]!.length > 10;
  const days = (Date.parse(dates[n - 1]!.slice(0, 10)) - Date.parse(dates[0]!.slice(0, 10))) / 86_400_000;
  let ticks: { i: number; label: string }[];
  if (!intraday && days > 75) {
    ticks = [];
    for (let i = 1; i < n; i++) {
      if (dates[i]!.slice(0, 7) === dates[i - 1]!.slice(0, 7)) continue;
      const month = Number(dates[i]!.slice(5, 7));
      ticks.push({ i, label: month === 1 ? dates[i]!.slice(0, 4) : MONTHS[month - 1]! });
    }
    const k = Math.ceil(ticks.length / max);
    // Keep the year starts when thinning: they anchor the axis.
    ticks = ticks.filter((t, j) => j % k === 0 || /^\d{4}$/.test(t.label));
  } else {
    const k = Math.max(1, Math.ceil(n / max));
    ticks = [];
    for (let i = 0; i < n; i += k) ticks.push({ i, label: intraday ? dates[i]!.slice(5, 16).replace("T", " ") : dates[i]!.slice(5, 10) });
  }
  return ticks;
}

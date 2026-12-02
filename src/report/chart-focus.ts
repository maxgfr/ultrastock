// What a chart shows by default, and how it names what it shows. Shared by the
// static SVG (chart-svg.ts) and the interactive page (chart-html.ts hands the
// results to its script), so both draw the same focus set with the same tags.
//
// A discretionary chartist keeps few drawings on a chart: the recent swings,
// the last break, the invalidation, the stop, the targets, the zone to reload
// in, the nearest demand and supply, the nearest gaps — and the analysts'
// levels. That is the focus view (priority 1); the full view adds the rest
// (priority 2) and the higher-timeframe context (priority 3, drawn faint).
//
// Labels come in two lengths: a short tag drawn on the chart and the price
// axis ("Stop", "Inv.", "T1", "RLZ ×4", "CLT Target") and the full text, which
// only the tooltips carry.
import type { OverlayLine, OverlayMarker, Overlays, OverlayZone, Priority, Timeframe } from "../analytics/overlays.js";
import { analystChannel, LINE_STYLE, timeframeLabel, ZONE_STYLE } from "./chart-style.js";

/** "focus": the essential drawings only (the default); "full": every drawing. */
export type ChartDetail = "focus" | "full";

/** The bars a chart opens on: about six months of daily bars, the rest scrollable in the page. */
export const DEFAULT_VISIBLE_BARS = 130;
/** Empty bars right of the last one, where zones and labels that run to the last bar have room. */
export const RIGHT_OFFSET_BARS = 12;
/** The longest label drawn on the chart itself; the tooltip keeps the rest. */
export const LABEL_MAX = 32;
/** Price-axis tags closer than this fraction of the price pane's height share one tag. */
export const MERGE_FRACTION = 0.006;
/** Pivot labels (HH / HL / LH / LL) the focus view keeps when the data carries no priority. */
const FOCUS_PIVOTS = 12;

/** The highest priority a detail level draws. */
export const maxPriority = (detail: ChartDetail): Priority => (detail === "full" ? 3 : 1);

/** `s` cut to `max` characters with an ellipsis. */
export function clip(s: string, max = LABEL_MAX): string {
  const t = s.trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** "Crypto Le Trone" → "CLT", "CryptoTrone" → "CT", "trader" → "TRA". */
export function channelInitials(channel: string): string {
  const words = channel
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (words.length > 1)
    return words
      .map((w) => w[0]!.toUpperCase())
      .join("")
      .slice(0, 4);
  return (words[0] ?? "AN").slice(0, 3).toUpperCase();
}

const isHtf = (layer: Overlays, tf?: Timeframe) => tf !== undefined && tf !== layer.timeframe;
const PIVOTS = new Set(["HH", "HL", "LH", "LL", "swing-high", "swing-low"]);

export interface LayerPriorities {
  zones: Priority[];
  lines: Priority[];
  markers: Priority[];
}

/**
 * Each drawing's priority: its own when it has one, otherwise derived — every
 * analyst level is essential, a higher-timeframe item is context, and on the
 * engine's layer the best reload zone, the demand just below and the supply
 * just above the close, the two gaps nearest the close, the stops, targets and
 * key levels, the last BOS / CHoCH and the last twelve pivots are essential.
 */
export function layerPriorities(layer: Overlays, close: number): LayerPriorities {
  const analyst = layer.source !== "engine";
  const base = (own: Priority | undefined, tf?: Timeframe): Priority | undefined => own ?? (isHtf(layer, tf) ? 3 : analyst ? 1 : undefined);

  // ---- zones
  const zones = layer.zones.map((z) => base(z.priority, z.timeframe));
  const open = (k: number) => zones[k] === undefined;
  const pick = (k: number) => {
    if (k >= 0) zones[k] = 1;
  };
  const idx = layer.zones.map((z, k) => ({ z, k })).filter(({ k }) => open(k));
  pick(idx.find(({ z }) => z.kind === "reload-long" || z.kind === "reload-short")?.k ?? -1);
  const below = idx
    .filter(({ z }) => z.kind === "demand" && Math.max(z.low, z.high) < close)
    .sort((a, b) => Math.max(b.z.low, b.z.high) - Math.max(a.z.low, a.z.high));
  pick(below[0]?.k ?? -1);
  const above = idx
    .filter(({ z }) => z.kind === "supply" && Math.min(z.low, z.high) > close)
    .sort((a, b) => Math.min(a.z.low, a.z.high) - Math.min(b.z.low, b.z.high));
  pick(above[0]?.k ?? -1);
  const mid = (z: OverlayZone) => Math.abs((z.low + z.high) / 2 - close);
  idx
    .filter(({ z }) => (z.kind === "fvg-bull" || z.kind === "fvg-bear") && z.state !== "filled")
    .sort((a, b) => mid(a.z) - mid(b.z) || a.k - b.k)
    .slice(0, 2)
    .forEach(({ k }) => pick(k));

  // ---- lines
  const lines = layer.lines.map((l) => base(l.priority, l.timeframe));
  const lastOf = (kind: OverlayLine["kind"]) => {
    for (let k = layer.lines.length - 1; k >= 0; k--) if (layer.lines[k]!.kind === kind && lines[k] === undefined) return k;
    return -1;
  };
  const lastBreaks = new Set([lastOf("bos"), lastOf("choch")]);
  layer.lines.forEach((l, k) => {
    if (lines[k] !== undefined) return;
    lines[k] = l.kind === "stop" || l.kind === "target" || l.kind === "key-level" || ((l.kind === "bos" || l.kind === "choch") && lastBreaks.has(k)) ? 1 : 2;
  });
  const breakLines = layer.lines.filter((l, k) => (l.kind === "bos" || l.kind === "choch") && lines[k] === 1);

  // ---- markers
  const markers = layer.markers.map((m) => base(m.priority));
  const order = layer.markers.map((m, k) => ({ m, k })).filter(({ k }) => markers[k] === undefined);
  const pivots = order.filter(({ m }) => PIVOTS.has(m.kind)).sort((a, b) => (a.m.date < b.m.date ? -1 : a.m.date > b.m.date ? 1 : a.k - b.k));
  for (const { k } of pivots.slice(-FOCUS_PIVOTS)) markers[k] = 1;
  for (const kind of ["BOS", "CHoCH"] as const) {
    const last = order
      .filter(({ m }) => m.kind === kind)
      .sort((a, b) => (a.m.date < b.m.date ? -1 : a.m.date > b.m.date ? 1 : a.k - b.k))
      .pop();
    // a break already drawn as a line carries its label there
    if (last && !breakLines.some((l) => drawnAs(l, last.m))) markers[last.k] = 1;
  }
  return { zones: zones.map((p) => p ?? 2), lines: lines.map((p) => p ?? 2), markers: markers.map((p) => p ?? 2) };
}

/** A BOS / CHoCH marker that a break line already draws (same price, ending on its date). */
function drawnAs(l: OverlayLine, m: OverlayMarker): boolean {
  const end = l.points[l.points.length - 1];
  return l.kind === m.kind.toLowerCase() && !!end && end.price === m.price && end.date === m.date;
}

// ---- labels ----------------------------------------------------------------------------------------

const prefix = (layer: Overlays) => {
  const ch = analystChannel(layer.source);
  return ch ? `${channelInitials(ch)} ` : "";
};
const tfSuffix = (layer: Overlays, tf?: Timeframe) => (isHtf(layer, tf) ? ` ${timeframeLabel(tf!)}` : "");

/** A zone's short tag: "RLZ ×4", "Supply", "FVG 1W", "CLT RLZ". */
export function zoneShort(z: OverlayZone, layer: Overlays): string {
  const st = ZONE_STYLE[z.kind];
  let name: string;
  switch (z.kind) {
    case "reload-long":
    case "reload-short":
      name = `RLZ${typeof z.score === "number" && Number.isFinite(z.score) && z.score > 1 ? ` ×${z.score}` : ""}`;
      break;
    case "demand":
      name = "Demand";
      break;
    case "supply":
      name = "Supply";
      break;
    case "value-area":
      name = "VA";
      break;
    default:
      name = st?.name ?? z.kind;
  }
  return clip(`${prefix(layer)}${name}${tfSuffix(layer, z.timeframe)}`);
}

/** A line's short tag: "Stop", "Inv.", "T1", "PMH", "CLT Target", "Stop 1W". */
export function lineShort(l: OverlayLine, layer: Overlays): string {
  const label = l.label?.trim() ?? "";
  let name: string;
  switch (l.kind) {
    case "stop":
      name = "Stop";
      break;
    case "target": {
      const t = /^T(\d+)\b/.exec(label) ?? /^target-(\d+)$/.exec(l.id);
      name = t ? `T${t[1]}` : "Target";
      break;
    }
    case "key-level":
      name = /(^|-)invalidation$/.test(l.id) || /^invalidation\b/i.test(label) ? "Inv." : "Key";
      break;
    case "liquidity-buy":
    case "liquidity-sell": {
      const m = /^(BSL|SSL|P[DWM][HL])\b/.exec(label);
      name = m ? m[1]! : l.kind === "liquidity-buy" ? "BSL" : "SSL";
      break;
    }
    case "trendline":
      name = "Trend";
      break;
    default:
      name = LINE_STYLE[l.kind]?.name ?? l.kind;
  }
  return clip(`${prefix(layer)}${name}${tfSuffix(layer, l.timeframe)}`);
}

/** A zone's full title, for its tooltip: the label, its confluence count, timeframe and state, the analyst's channel. */
export function zoneFull(z: OverlayZone, layer: Overlays): string {
  const st = ZONE_STYLE[z.kind];
  let label = z.label?.trim() || st?.name || z.kind;
  if (typeof z.score === "number" && Number.isFinite(z.score) && z.score > 1 && !label.includes("×")) label += ` ×${z.score}`;
  if (z.timeframe) label += ` ${timeframeLabel(z.timeframe)}`;
  if (z.state && z.state !== "fresh") label += ` (${z.state})`;
  const ch = analystChannel(layer.source);
  return ch ? `${ch} · ${label}` : label;
}

/** A line's full title, for its tooltip. */
export function lineFull(l: OverlayLine, layer: Overlays): string {
  let label = l.label?.trim() || LINE_STYLE[l.kind]?.name || l.kind;
  if (l.timeframe) label += ` ${timeframeLabel(l.timeframe)}`;
  const ch = analystChannel(layer.source);
  return ch ? `${ch} · ${label}` : label;
}

/** What the interactive page needs per layer: each item's priority, its short and full labels, the analyst's initials. */
export interface LayerView extends LayerPriorities {
  zoneLabels: [short: string, full: string][];
  lineLabels: [short: string, full: string][];
  initials?: string;
}

export function layerViews(layers: readonly Overlays[], close: number): LayerView[] {
  return layers.map((layer) => {
    const ch = analystChannel(layer.source);
    return {
      ...layerPriorities(layer, close),
      zoneLabels: layer.zones.map((z) => [zoneShort(z, layer), zoneFull(z, layer)]),
      lineLabels: layer.lines.map((l) => [lineShort(l, layer), lineFull(l, layer)]),
      ...(ch ? { initials: channelInitials(ch) } : {}),
    };
  });
}

/** Price tags closer than `tol` (pixels) merged into one: one price printed once, the names joined ("PMH · BSL"). */
export function mergeTags<T extends { y: number; text: string; name: string; rank: number }>(tags: readonly T[], tol: number): { y: number; members: T[] }[] {
  const sorted = [...tags].sort((a, b) => a.y - b.y || a.rank - b.rank);
  const groups: { y: number; members: T[] }[] = [];
  for (const t of sorted) {
    const g = groups[groups.length - 1];
    if (g && (t.y - g.members[0]!.y <= tol || g.members.some((m) => m.text === t.text))) g.members.push(t);
    else groups.push({ y: t.y, members: [t] });
  }
  for (const g of groups) {
    g.members.sort((a, b) => a.rank - b.rank);
    g.y = g.members[0]!.y;
  }
  return groups;
}

/**
 * The joined name of a merged tag: each distinct name once, an analyst's
 * initials (`prefixes`) said once ("CLT Target · Key"), cut to LABEL_MAX.
 */
export function mergedName(names: readonly string[], prefixes: Iterable<string> = []): string {
  const pre = new Set(prefixes);
  const said = new Set<string>();
  const out: string[] = [];
  for (const name of new Set(names.filter(Boolean))) {
    const sp = name.indexOf(" ");
    const head = sp > 0 ? name.slice(0, sp) : "";
    if (head && pre.has(head)) {
      out.push(said.has(head) ? name.slice(sp + 1) : name);
      said.add(head);
    } else out.push(name);
  }
  return clip(out.join(" · "));
}

/**
 * Greedy vertical layout of axis tags: sorted by y, each pushed below the one
 * above by at least `h`, then pulled back up from the bottom edge. Returns the
 * laid-out y of each input, in input order.
 */
export function layoutTags(ys: readonly number[], h: number, top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const out = new Array<number>(ys.length);
  let prev = -Infinity;
  for (const o of order) {
    const y = Math.max(o.y, top + h / 2, prev + h);
    out[o.i] = y;
    prev = y;
  }
  let next = Infinity;
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k]!.i;
    const y = Math.min(out[i]!, bottom - h / 2, next - h);
    out[i] = y;
    next = y;
  }
  return out;
}

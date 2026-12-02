// How each overlay kind looks on a chart: colour, default name and the toggle
// group it belongs to. Shared by the static SVG (chart-svg.ts) and the
// interactive page (chart-html.ts, which hands the same table to its script),
// so both renderers draw a demand zone, a stop or a swing marker alike.
//
// The palette follows TradingView's defaults (teal up / red down candles,
// blue swing lows, red swing highs, pink FVGs) so a chart reads like the ones
// analysts publish.
import type { LineKind, MarkerKind, OverlaySource, Timeframe, ZoneKind } from "../analytics/overlays.js";

/** The toggle groups: one switch in the interactive page hides or shows every kind in it. */
export type KindGroup = "structure" | "zones" | "fvg" | "liquidity" | "levels" | "fib" | "volume" | "risk";

export const GROUPS: ReadonlyArray<{ id: KindGroup; name: string; color: string }> = [
  { id: "structure", name: "Structure", color: "#2962ff" },
  { id: "zones", name: "Zones", color: "#26a69a" },
  { id: "fvg", name: "FVG", color: "#e91e63" },
  { id: "liquidity", name: "Liquidity", color: "#ff9800" },
  { id: "levels", name: "Levels", color: "#f57c00" },
  { id: "fib", name: "Fib", color: "#787b86" },
  { id: "volume", name: "Volume profile", color: "#00897b" },
  { id: "risk", name: "Stops / targets", color: "#f23645" },
];

export interface ZoneStyle {
  group: KindGroup;
  color: string;
  /** Fill opacity of a fresh zone (a mitigated or filled one is drawn fainter). */
  fill: number;
  /** Shown when the zone's own label is empty. */
  name: string;
}

export const ZONE_STYLE: Record<ZoneKind, ZoneStyle> = {
  demand: { group: "zones", color: "#26a69a", fill: 0.2, name: "Buy zone" },
  supply: { group: "zones", color: "#ef5350", fill: 0.2, name: "Sell zone" },
  "reload-long": { group: "zones", color: "#2e7d32", fill: 0.24, name: "RLZ" },
  "reload-short": { group: "zones", color: "#c62828", fill: 0.24, name: "RLZ" },
  support: { group: "zones", color: "#66bb6a", fill: 0.12, name: "Support" },
  resistance: { group: "zones", color: "#e57373", fill: 0.12, name: "Resistance" },
  "fvg-bull": { group: "fvg", color: "#e91e63", fill: 0.22, name: "FVG" },
  "fvg-bear": { group: "fvg", color: "#ad1457", fill: 0.22, name: "FVG" },
  range: { group: "structure", color: "#787b86", fill: 0.1, name: "Range" },
  "leg-up": { group: "structure", color: "#26a69a", fill: 0.05, name: "Up leg" },
  "leg-down": { group: "structure", color: "#ef5350", fill: 0.05, name: "Down leg" },
  "value-area": { group: "volume", color: "#00897b", fill: 0.16, name: "Value area" },
  premium: { group: "fib", color: "#ef5350", fill: 0.06, name: "Premium" },
  discount: { group: "fib", color: "#2962ff", fill: 0.06, name: "Discount" },
};

export interface LineStyle {
  group: KindGroup;
  color: string;
  width: number;
  dash: "solid" | "dashed" | "dotted";
  name: string;
}

export const LINE_STYLE: Record<LineKind, LineStyle> = {
  trendline: { group: "structure", color: "#2962ff", width: 1.5, dash: "solid", name: "Trendline" },
  bos: { group: "structure", color: "#787b86", width: 1, dash: "solid", name: "BOS" },
  choch: { group: "structure", color: "#ff9800", width: 1, dash: "solid", name: "CHoCH" },
  neckline: { group: "structure", color: "#9c27b0", width: 1.5, dash: "solid", name: "Neckline" },
  stop: { group: "risk", color: "#f23645", width: 1.5, dash: "dashed", name: "Stop" },
  target: { group: "risk", color: "#089981", width: 1.5, dash: "dashed", name: "Target" },
  fib: { group: "fib", color: "#787b86", width: 1, dash: "solid", name: "Fib" },
  "liquidity-buy": { group: "liquidity", color: "#2962ff", width: 1, dash: "dotted", name: "Buy-side liquidity" },
  "liquidity-sell": { group: "liquidity", color: "#ff9800", width: 1, dash: "dotted", name: "Sell-side liquidity" },
  "key-level": { group: "levels", color: "#f57c00", width: 1.5, dash: "solid", name: "Key level" },
  sma200: { group: "levels", color: "#ab47bc", width: 1.5, dash: "solid", name: "SMA 200" },
  poc: { group: "volume", color: "#d81b60", width: 1, dash: "dashed", name: "POC" },
};

export interface MarkerStyle {
  group: KindGroup;
  color: string;
  shape: "up" | "down" | "text" | "tag" | "cross";
}

export const MARKER_STYLE: Record<MarkerKind, MarkerStyle> = {
  "swing-high": { group: "structure", color: "#f23645", shape: "down" },
  "swing-low": { group: "structure", color: "#2962ff", shape: "up" },
  HH: { group: "structure", color: "#f23645", shape: "text" },
  LH: { group: "structure", color: "#f23645", shape: "text" },
  HL: { group: "structure", color: "#2962ff", shape: "text" },
  LL: { group: "structure", color: "#2962ff", shape: "text" },
  BOS: { group: "structure", color: "#787b86", shape: "tag" },
  CHoCH: { group: "structure", color: "#ff9800", shape: "tag" },
  sweep: { group: "liquidity", color: "#ff9800", shape: "cross" },
};

export const CANDLE = { up: "#089981", down: "#f23645" } as const;

/** The volume profile and the fib overlay are not zones or lines: they get their own group. */
export const VOLUME_PROFILE_GROUP: KindGroup = "volume";
export const FIB_GROUP: KindGroup = "fib";

/** "1D", "1W", "1M", "4H"… as chart platforms write them. */
export function timeframeLabel(tf: Timeframe): string {
  return tf === "1M" || tf === "15m" ? tf : tf.toUpperCase();
}

/** The analyst's channel for an analyst layer, undefined for the engine. */
export function analystChannel(source: OverlaySource): string | undefined {
  return source.startsWith("analyst:") ? source.slice("analyst:".length) || "analyst" : undefined;
}

/** The name a legend or a toggle shows for a layer. */
export function layerName(source: OverlaySource): string {
  return analystChannel(source) ?? "Engine";
}

// Chart overlays: what a chart draws on top of the candles, as plain data.
//
// The analytics (src/analytics/structure.ts, src/analytics/smc.ts) produce
// overlays; the renderers (src/report/chart-svg.ts, src/report/chart-html.ts)
// only draw them. Overlays are drawing data, not evidence: a level becomes an
// evidence [E#] only when a command registers it, and the overlay then carries
// that id in `evidence` so a chart can show what the answer cites.
//
// Dates are the bars' own `date` strings (YYYY-MM-DD for daily and weekly bars,
// an ISO timestamp intraday). Prices are in the instrument's currency.
import type { Bar, Interval } from "../providers/types.js";

/** The chart timeframes: the bar intervals plus the monthly resample. */
export type Timeframe = Interval | "1M";

export type ZoneKind =
  /** Buy zone: the base before an impulse that broke structure upward. */
  | "demand"
  /** Sell zone: the base before an impulse that broke structure downward. */
  | "supply"
  /** Zone de rechargement, long side: confluence in the discount half of an up impulse. */
  | "reload-long"
  /** Zone de rechargement, short side: confluence in the premium half of a down impulse. */
  | "reload-short"
  | "fvg-bull"
  | "fvg-bear"
  | "resistance"
  | "support"
  /** A consolidation range (PO3's consolidation, a Darvas box). */
  | "range"
  /** Volume-profile value area (VAL → VAH). */
  | "value-area"
  /** Above 0.5 of the last impulse. */
  | "premium"
  /** Below 0.5 of the last impulse. */
  | "discount"
  | "leg-up"
  | "leg-down";

/**
 * How much a drawing matters to a chartist reading the chart: 1 = essential (the
 * focus view draws only these: the recent swings, the last BOS / CHoCH, the
 * invalidation, the stop, the targets, the best reload zone, the nearest
 * demand / supply, the nearest FVGs, an analyst's levels), 2 = secondary (the
 * full view adds them), 3 = higher-timeframe context (full view, drawn faint).
 * Absent: the renderers derive it from the kind (src/report/chart-focus.ts).
 */
export type Priority = 1 | 2 | 3;

export type ZoneState = "fresh" | "tested" | "mitigated" | "unfilled" | "partial" | "filled";

export interface ChartPoint {
  date: string;
  price: number;
}

export interface OverlayZone {
  /** Stable within one overlay set, e.g. "demand-3". */
  id: string;
  kind: ZoneKind;
  /** Left edge. */
  from: string;
  /** Right edge; absent = the zone extends to the last bar (still live). */
  to?: string;
  low: number;
  high: number;
  label: string;
  state?: ZoneState;
  /** Confluence count for reload zones, touches for S/R. */
  score?: number;
  /** The evidence id that cites this zone, when one was registered. */
  evidence?: string;
  /** The timeframe the zone was found on, when not the chart's own. */
  timeframe?: Timeframe;
  /** Why the zone is there: each confluence or check, in words. */
  reasons?: string[];
  priority?: Priority;
}

export type LineKind =
  | "trendline"
  | "stop"
  | "target"
  | "bos"
  | "choch"
  | "neckline"
  | "fib"
  | "liquidity-buy"
  | "liquidity-sell"
  | "key-level"
  | "sma200"
  | "poc";

export interface OverlayLine {
  id: string;
  kind: LineKind;
  /**
   * Two or more points: a segment / polyline. One point: a horizontal ray from
   * that date to the last bar (a level).
   */
  points: ChartPoint[];
  label: string;
  style?: "solid" | "dashed" | "dotted";
  evidence?: string;
  timeframe?: Timeframe;
  reasons?: string[];
  priority?: Priority;
}

export type MarkerKind = "HH" | "HL" | "LH" | "LL" | "BOS" | "CHoCH" | "sweep" | "swing-high" | "swing-low";

export interface OverlayMarker {
  id: string;
  kind: MarkerKind;
  date: string;
  price: number;
  text: string;
  position: "above" | "below";
  evidence?: string;
  priority?: Priority;
}

export interface VolumeProfileBin {
  low: number;
  high: number;
  volume: number;
}

export interface VolumeProfile {
  from: string;
  to: string;
  bins: VolumeProfileBin[];
  /** Point of control: the mid price of the heaviest bin. */
  poc: number;
  /** Value area high / low (70 % of the volume around the POC). */
  vah: number;
  val: number;
  /** Bins well below the mean volume: the "trous dans le volume profile". */
  lowVolumeNodes: { low: number; high: number }[];
}

export interface FibOverlay {
  /** The impulse the retracement is drawn on: from its start to its end. */
  from: ChartPoint;
  to: ChartPoint;
  /** Retracements (0.382, 0.5, 0.618, 0.705, 0.75, 0.786) and extensions (1.272, 1.618, 2). */
  levels: { ratio: number; price: number }[];
}

/** Where an overlay set comes from: the engine, or an external analyst's video. */
export type OverlaySource = "engine" | `analyst:${string}`;

export interface Overlays {
  version: 1;
  source: OverlaySource;
  symbol: string;
  timeframe: Timeframe;
  /** The last bar the overlays were computed at. */
  asOf: string;
  zones: OverlayZone[];
  lines: OverlayLine[];
  markers: OverlayMarker[];
  volumeProfile?: VolumeProfile;
  fib?: FibOverlay;
}

/** Everything a chart renderer needs: the bars, the higher-timeframe bars for the inset, and the overlay layers. */
export interface ChartData {
  symbol: string;
  name?: string;
  currency?: string;
  timeframe: Timeframe;
  bars: Bar[];
  /** Higher-timeframe candles for the right-hand inset (the last few weekly and monthly bars). */
  htf: Partial<Record<Timeframe, Bar[]>>;
  /** Engine first, then each analyst. */
  layers: Overlays[];
}

export function emptyOverlays(source: OverlaySource, symbol: string, timeframe: Timeframe, asOf: string): Overlays {
  return { version: 1, source, symbol, timeframe, asOf, zones: [], lines: [], markers: [] };
}

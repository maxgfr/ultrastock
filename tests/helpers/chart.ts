// A hand-built ChartData for the renderer tests: a seeded random walk with one
// overlay of every zone, line and marker kind, an analyst layer (with a
// malicious label), a volume profile, a fib and the weekly / monthly inset.
import type { ChartData, LineKind, MarkerKind, Overlays, OverlayZone, ZoneKind } from "../../src/analytics/overlays.js";
import type { Bar } from "../../src/providers/types.js";
import { randomWalk } from "./series.js";

export const MALICIOUS = `<img src=x onerror="alert(1)">`;

/** Weekly (Monday-keyed) or monthly candles from daily bars. */
export function resampleBars(bars: readonly Bar[], tf: "1w" | "1M"): Bar[] {
  const out: Bar[] = [];
  let key = "";
  for (const b of bars) {
    const t = Date.parse(`${b.date}T00:00:00Z`);
    const k = tf === "1M" ? b.date.slice(0, 7) : new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
    const cur = out[out.length - 1];
    if (k !== key || !cur) {
      key = k;
      out.push({ ...b });
    } else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      cur.volume = (cur.volume ?? 0) + (b.volume ?? 0);
    }
  }
  return out;
}

export function sampleChart(n = 160): ChartData {
  const bars = randomWalk(n, 7, 100);
  const lo = Math.min(...bars.map((b) => b.low));
  const hi = Math.max(...bars.map((b) => b.high));
  const at = (f: number) => lo + (hi - lo) * f;
  const d = (i: number) => bars[Math.min(n - 1, Math.max(0, i))]!.date;
  const zoneKinds: ZoneKind[] = [
    "demand",
    "supply",
    "reload-long",
    "reload-short",
    "fvg-bull",
    "fvg-bear",
    "resistance",
    "support",
    "range",
    "value-area",
    "premium",
    "discount",
    "leg-up",
    "leg-down",
  ];
  const zones: OverlayZone[] = zoneKinds.map((kind, k) => ({
    id: `${kind}-1`,
    kind,
    from: d(10 + k * 8),
    ...(k % 3 === 0 ? {} : { to: d(30 + k * 8) }),
    low: at(0.1 + k * 0.05),
    high: at(0.16 + k * 0.05),
    label: kind === "reload-long" ? "RLZ" : "",
    score: kind === "reload-long" ? 3 : undefined,
    state: kind === "fvg-bear" ? "filled" : "fresh",
    evidence: kind === "demand" ? "E4" : undefined,
    reasons: kind === "reload-long" ? ["0.618 of the up leg", "unfilled FVG", "prior demand"] : undefined,
  }));
  // Far above the candles: never drawn, never stretches the scale.
  zones.push({ id: "far-1", kind: "supply", from: d(5), low: hi * 4, high: hi * 4.2, label: "Far away" });
  const lineKinds: LineKind[] = [
    "trendline",
    "stop",
    "target",
    "bos",
    "choch",
    "neckline",
    "fib",
    "liquidity-buy",
    "liquidity-sell",
    "key-level",
    "sma200",
    "poc",
  ];
  const lines = lineKinds.map((kind, k) => {
    const label = kind === "stop" ? "Stop" : kind === "target" ? "Target 1" : "";
    if (kind === "trendline")
      return {
        id: "trend-1",
        kind,
        label,
        points: [
          { date: d(20), price: at(0.2) },
          { date: d(120), price: at(0.7) },
        ],
      };
    if (kind === "bos" || kind === "choch")
      return {
        id: `${kind}-1`,
        kind,
        label,
        points: [
          { date: d(40 + k * 5), price: at(0.6) },
          { date: d(60 + k * 5), price: at(0.6) },
        ],
      };
    return { id: `${kind}-1`, kind, label, points: [{ date: d(50 + k * 4), price: at(0.05 + k * 0.075) }], evidence: kind === "stop" ? "E7" : undefined };
  });
  const markerKinds: MarkerKind[] = ["HH", "HL", "LH", "LL", "BOS", "CHoCH", "sweep", "swing-high", "swing-low"];
  const markers = markerKinds.map((kind, k) => {
    const b = bars[Math.min(n - 1, 15 + k * 14)]!;
    const above = kind === "HH" || kind === "LH" || kind === "swing-high" || kind === "BOS";
    return {
      id: `${kind}-1`,
      kind,
      date: b.date,
      price: above ? b.high : b.low,
      text: kind.startsWith("swing") ? "" : kind,
      position: above ? ("above" as const) : ("below" as const),
    };
  });
  const engine: Overlays = {
    version: 1,
    source: "engine",
    symbol: "TEST",
    timeframe: "1d",
    asOf: d(n - 1),
    zones,
    lines,
    markers,
    volumeProfile: {
      from: d(20),
      to: d(80),
      bins: Array.from({ length: 12 }, (_, k) => ({ low: at(k / 12), high: at((k + 1) / 12), volume: 100 + ((k * 37) % 11) * 50 })),
      poc: at(5.5 / 12),
      vah: at(0.7),
      val: at(0.3),
      lowVolumeNodes: [{ low: at(0), high: at(1 / 12) }],
    },
    fib: {
      from: { date: d(60), price: at(0.05) },
      to: { date: d(110), price: at(0.95) },
      levels: [0.382, 0.5, 0.618, 0.705, 0.786].map((ratio) => ({ ratio, price: at(0.95 - ratio * 0.9) })),
    },
  };
  const analyst: Overlays = {
    version: 1,
    source: "analyst:CryptoTrone",
    symbol: "TEST",
    timeframe: "1d",
    asOf: d(n - 1),
    zones: [{ id: "a-rlz-1", kind: "reload-short", from: d(130), low: at(0.75), high: at(0.82), label: MALICIOUS, reasons: ["said at 01:03"] }],
    lines: [{ id: "a-key-1", kind: "key-level", points: [{ date: d(100), price: at(0.9) }], label: "2026 low" }],
    markers: [],
  };
  return {
    symbol: "TEST",
    name: "Test & Co",
    currency: "EUR",
    timeframe: "1d",
    bars,
    htf: { "1w": resampleBars(bars, "1w").slice(-6), "1M": resampleBars(bars, "1M").slice(-6) },
    layers: [engine, analyst],
  };
}

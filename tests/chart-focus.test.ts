import { describe, expect, it } from "vitest";
import { emptyOverlays, type OverlayMarker, type Overlays } from "../src/analytics/overlays.js";
import {
  channelInitials,
  clip,
  LABEL_MAX,
  layerPriorities,
  layerViews,
  layoutTags,
  lineShort,
  mergedName,
  mergeTags,
  zoneShort,
} from "../src/report/chart-focus.js";
import { day } from "./helpers/series.js";

describe("chart labels", () => {
  it("cuts a label to 32 characters with an ellipsis", () => {
    expect(clip("short")).toBe("short");
    const long = clip("October 2026 high (blue line), buy-side liquidity above (frame, unverified)");
    expect(long).toBe("October 2026 high (blue line),…");
    expect(long.length).toBeLessThanOrEqual(LABEL_MAX);
    expect(long.endsWith("…")).toBe(true);
    expect(clip("x".repeat(32))).toBe("x".repeat(32));
  });

  it("names an analyst by initials", () => {
    expect(channelInitials("Crypto Le Trone")).toBe("CLT");
    expect(channelInitials("CryptoTrone")).toBe("CT");
    expect(channelInitials("trader")).toBe("TRA");
  });

  it("gives every drawing a short tag", () => {
    const engine = emptyOverlays("engine", "T", "1d", day(9));
    const analyst = emptyOverlays("analyst:Crypto Le Trone", "T", "1d", day(9));
    const line = (id: string, kind: Parameters<typeof lineShort>[0]["kind"], label: string, timeframe?: "1w") => ({
      id,
      kind,
      label,
      points: [{ date: day(1), price: 1 }],
      ...(timeframe ? { timeframe } : {}),
    });
    expect(lineShort(line("stop-structural", "stop", "Stop 28837.07"), engine)).toBe("Stop");
    expect(lineShort(line("invalidation", "key-level", "Invalidation (close above)"), engine)).toBe("Inv.");
    expect(lineShort(line("target-2", "target", "T2 26606.43 (0.7 R)"), engine)).toBe("T2");
    expect(lineShort(line("liquidity-PMH", "liquidity-buy", "PMH 28829.66"), engine)).toBe("PMH");
    expect(lineShort(line("w-stop-structural", "stop", "Stop 31792.83", "1w"), engine)).toBe("Stop 1W");
    expect(lineShort(line("analyst-1-target", "target", "2026 low: the next objective if the rebound fails"), analyst)).toBe("CLT Target");
    const zone = { id: "reload-short-1", kind: "reload-short" as const, from: day(1), low: 1, high: 2, label: "Reload short", score: 4 };
    expect(zoneShort(zone, engine)).toBe("RLZ ×4");
    expect(zoneShort({ ...zone, kind: "supply", label: "Supply", score: undefined }, engine)).toBe("Supply");
    expect(zoneShort({ ...zone, kind: "fvg-bull", label: "FVG bullish", timeframe: "1w" }, engine)).toBe("FVG 1W");
    expect(zoneShort({ ...zone, label: "RLZ: short reload zone at the 0.382 of the last down leg", score: undefined }, analyst)).toBe("CLT RLZ");
  });
});

describe("axis tags", () => {
  it("merges tags at the same or a near price: one price, the names joined, the most essential first", () => {
    const tag = (y: number, text: string, name: string, rank: number) => ({ y, text, name, rank });
    const groups = mergeTags(
      [tag(100, "28829.66", "PMH", 2001), tag(100, "28829.66", "BSL", 2002), tag(99, "28837.07", "Stop", 1000), tag(300, "26606.43", "T2", 1001)],
      3,
    );
    expect(groups).toHaveLength(2);
    expect(groups[0]!.members.map((m) => m.name)).toEqual(["Stop", "PMH", "BSL"]);
    expect(groups[0]!.y).toBe(99);
    expect(mergedName(groups[0]!.members.map((m) => m.name))).toBe("Stop · PMH · BSL");
    expect(mergedName(["CLT Target", "CLT Key", "CLT Target"], ["CLT"])).toBe("CLT Target · Key");
    expect(mergedName(["Stop", "Stop 1W"])).toBe("Stop · Stop 1W");
  });

  it("lays tags out without overlap inside the pane", () => {
    const ys = [50, 52, 51, 300, 595, 598];
    const out = layoutTags(ys, 15, 40, 600);
    const sorted = [...out].sort((a, b) => a - b);
    for (let k = 1; k < sorted.length; k++) expect(sorted[k]! - sorted[k - 1]!).toBeGreaterThanOrEqual(15);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(40 + 7.5);
    expect(Math.max(...out)).toBeLessThanOrEqual(600 - 7.5);
    expect(out[3]).toBe(300);
  });
});

describe("layerPriorities", () => {
  it("keeps its own priority when the data has one", () => {
    const o: Overlays = {
      ...emptyOverlays("engine", "T", "1d", day(9)),
      zones: [{ id: "s", kind: "support", from: day(1), low: 1, high: 2, label: "", priority: 1 }],
    };
    expect(layerPriorities(o, 5).zones).toEqual([1]);
  });

  it("derives one otherwise: analysts and essentials 1, the rest 2, the higher timeframe 3", () => {
    const pivots: OverlayMarker[] = Array.from({ length: 16 }, (_, k) => ({
      id: `p${k}`,
      kind: k % 2 ? "HH" : "HL",
      date: day(k),
      price: 100 + k,
      text: k % 2 ? "HH" : "HL",
      position: k % 2 ? "above" : "below",
    }));
    const engine: Overlays = {
      ...emptyOverlays("engine", "T", "1d", day(20)),
      zones: [
        { id: "d-far", kind: "demand", from: day(1), low: 80, high: 85, label: "" },
        { id: "d-near", kind: "demand", from: day(1), low: 90, high: 95, label: "" },
        { id: "s-near", kind: "supply", from: day(1), low: 110, high: 112, label: "" },
        { id: "rlz-1", kind: "reload-short", from: day(1), low: 105, high: 106, label: "", score: 3 },
        { id: "rlz-2", kind: "reload-short", from: day(1), low: 107, high: 108, label: "", score: 2 },
        { id: "fvg-a", kind: "fvg-bull", from: day(1), low: 99, high: 99.5, label: "" },
        { id: "fvg-b", kind: "fvg-bear", from: day(1), low: 101, high: 102, label: "" },
        { id: "fvg-c", kind: "fvg-bull", from: day(1), low: 60, high: 61, label: "" },
        { id: "w-fvg", kind: "fvg-bull", from: day(1), low: 100, high: 100.2, label: "", timeframe: "1w" },
        { id: "sup", kind: "support", from: day(1), low: 70, high: 71, label: "" },
      ],
      lines: [
        { id: "stop", kind: "stop", points: [{ date: day(2), price: 120 }], label: "" },
        { id: "pmh", kind: "liquidity-buy", points: [{ date: day(2), price: 130 }], label: "PMH 130" },
        {
          id: "bos-old",
          kind: "bos",
          points: [
            { date: day(2), price: 90 },
            { date: day(4), price: 90 },
          ],
          label: "",
        },
        {
          id: "bos-new",
          kind: "bos",
          points: [
            { date: day(6), price: 95 },
            { date: day(8), price: 95 },
          ],
          label: "",
        },
      ],
      markers: [
        ...pivots,
        { id: "bos-m", kind: "BOS", date: day(8), price: 95, text: "BOS", position: "above" },
        { id: "choch-m", kind: "CHoCH", date: day(9), price: 97, text: "CHoCH", position: "below" },
        { id: "sweep", kind: "sweep", date: day(9), price: 97, text: "Sweep", position: "below" },
      ],
    };
    const p = layerPriorities(engine, 100);
    const z = Object.fromEntries(engine.zones.map((x, k) => [x.id, p.zones[k]]));
    expect(z).toEqual({ "d-far": 2, "d-near": 1, "s-near": 1, "rlz-1": 1, "rlz-2": 2, "fvg-a": 1, "fvg-b": 1, "fvg-c": 2, "w-fvg": 3, sup: 2 });
    expect(p.lines).toEqual([1, 2, 2, 1]);
    // the last 12 pivots; the BOS drawn as a line leaves its marker to the full view; the last CHoCH has no line
    expect(p.markers.slice(0, 16)).toEqual([...Array(4).fill(2), ...Array(12).fill(1)]);
    expect(p.markers.slice(16)).toEqual([2, 1, 2]);
    const analyst: Overlays = { ...emptyOverlays("analyst:X", "T", "1d", day(20)), zones: [{ ...engine.zones[9]! }] };
    expect(layerPriorities(analyst, 100).zones).toEqual([1]);
    const [view] = layerViews([analyst], 100);
    expect(view!.initials).toBe("X");
    expect(view!.zoneLabels[0]).toEqual(["X Support", "X · Support"]);
  });
});

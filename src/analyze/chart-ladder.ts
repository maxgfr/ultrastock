// The price ladder: the chart's essential levels as a table, top to bottom,
// with the close inserted where it sits — the picture of a chart a model reads
// best as text. The rows are the focus view's essential drawings (chart-focus.ts)
// that cite a figure, of the engine and of every analyst layer, the weekly
// invalidation and stop, the last swing high and low and the SMA 200. Levels at
// the same price share one row. Each row's distance from the close (in % and
// in ATR, signed) is registered as evidence of its own, so the table passes
// `check` as written.
//
// "Read in one glance" is a templated paragraph over the same read: the trend
// and its swing count, the last break, where the close sits between the
// nearest levels above and below, the invalidation and the higher timeframe —
// each figure next to its [E#]. Deterministic: no model writes it.
import type { StructureRead } from "../analytics/chart-read.js";
import type { Overlays, Timeframe } from "../analytics/overlays.js";
import { type Dataset, type Point, type Registered, registerDatasets } from "../core/datasets.js";
import { formatNumber } from "../core/evidence.js";
import { sanitizeExternalText } from "../core/untrusted.js";
import { layerPriorities } from "../report/chart-focus.js";
import { analystChannel } from "../report/chart-style.js";
import { timeframeWords } from "./chart-evidence.js";

export interface LadderRow {
  /** "close" for the close's own row; "level" for a price, "zone" for a low–high span. */
  kind: "close" | "level" | "zone";
  low: number;
  high: number;
  /** What the row is, in words (the merged items joined with " · "). */
  what: string;
  /** The item kinds merged into the row: "stop", "target", "invalidation", "supply", "analyst:key-level"… */
  items: string[];
  /** "engine" and / or "analyst:<channel>". */
  layers: string[];
  timeframes: Timeframe[];
  /** Where the row sits against the close; "at" when the close is inside it. */
  side: "above" | "below" | "at";
  /** Signed distance from the close to the row's nearest edge, in % of the close (0 inside a zone). */
  distancePct?: number;
  /** The same in ATR of the chart's timeframe. */
  distanceAtr?: number;
  /** The [E#] that hold the row's figures (its price, its R, its confluence count). */
  evidence: string[];
  /** The [E#] of distancePct and distanceAtr, once registered. */
  distanceEvidence?: string[];
}

export interface LadderInput {
  symbol: string;
  currency: string;
  /** The chart's timeframe read, and the [E#] of its fields (idsByField). */
  main: { read: StructureRead; ids: ReadonlyMap<string, string>; overlays: Overlays };
  /** The weekly (or monthly) read, when there is one. */
  context?: { read: StructureRead; ids: ReadonlyMap<string, string> };
  /** Analyst layers, their evidence ids already this run's. */
  analysts?: readonly Overlays[];
}

const num = (x: number) => formatNumber(Number(x.toPrecision(10)));
const two = (x: number) => x.toFixed(2);
const signed = (x: number) => `${x > 0 ? "+" : ""}${two(Math.abs(x) < 0.005 ? 0 : x)}`;
const split = (ev?: string) => (ev ? ev.split(", ").filter(Boolean) : []);
const cite = (ids: readonly string[]) => [...new Set(ids)].map((x) => `[${x}]`).join("");
/** Table-safe text: no pipe, no line break. */
const cell = (s: string) => s.replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const r10 = (x: number) => Number(x.toPrecision(10));

interface Item {
  low: number;
  high: number;
  what: string;
  item: string;
  layer: string;
  tf: Timeframe;
  evidence: string[];
}

/** The ladder's rows, top to bottom, the close among them (distances computed, not registered yet). */
export function ladderRows(input: LadderInput): LadderRow[] {
  const { read, ids, overlays } = input.main;
  const close = read.close;
  const atr = read.atr;
  if (!Number.isFinite(close)) return [];
  const tf = read.timeframe;
  const id = (f: string) => split(ids.get(f));
  const items: Item[] = [];
  const add = (it: Item) => {
    if (!it.evidence.length || !Number.isFinite(it.low) || !Number.isFinite(it.high)) return;
    items.push({ ...it, low: r10(Math.min(it.low, it.high)), high: r10(Math.max(it.low, it.high)) });
  };

  // ---- the engine's essential drawings (the focus view), that cite a figure
  const pr = layerPriorities(overlays, close);
  overlays.zones.forEach((z, k) => {
    if (pr.zones[k] !== 1 || z.timeframe) return;
    const ev = split(z.evidence);
    let what: string;
    let extra: string[] = [];
    switch (z.kind) {
      case "reload-long":
      case "reload-short": {
        const side = z.kind === "reload-long" ? "long" : "short";
        what = read.reload && read.reload.low === z.low ? `Reload zone ${side}, ${read.reload.score} confluences` : `Reload zone ${side}`;
        if (read.reload && read.reload.low === z.low) extra = id("reload.score");
        break;
      }
      case "demand":
        what = `Demand${z.state ? ` (${z.state})` : ""}`;
        break;
      case "supply":
        what = `Supply${z.state ? ` (${z.state})` : ""}`;
        break;
      case "fvg-bull":
      case "fvg-bear":
        what = `FVG ${z.kind === "fvg-bull" ? "bullish" : "bearish"}${z.state === "partial" ? " (partly filled)" : z.state === "unfilled" ? " (unfilled)" : ""}`;
        break;
      default:
        what = z.label;
    }
    add({ low: z.low, high: z.high, what, item: z.kind, layer: "engine", tf, evidence: [...ev, ...extra] });
  });
  const ctxTf = input.context?.read.timeframe;
  overlays.lines.forEach((l, k) => {
    const ctx = l.timeframe !== undefined && l.timeframe !== tf;
    // the higher timeframe's stop and invalidation are kept; the rest of the context is the full view's
    if (ctx ? !/-(stop-structural|invalidation)$/.test(l.id) : pr.lines[k] !== 1) return;
    const ps = l.points.map((p) => p.price);
    if (!ps.length || Math.max(...ps) !== Math.min(...ps)) return;
    const r = ctx && input.context ? input.context.read : read;
    const lineTf = ctx ? (l.timeframe ?? ctxTf ?? tf) : tf;
    let what: string;
    let item: string = l.kind;
    let extra: string[] = [];
    if (l.kind === "stop") what = `Structural stop${r.structuralStop ? ` (${r.structuralStop.side})` : ""}`;
    else if (l.kind === "target") {
      const n = Number(/^target-([123])$/.exec(l.id)?.[1] ?? 0);
      const t = r.targets[n - 1];
      what = t ? `T${n} (${[t.kind, ...(t.merged ?? [])].join(" + ")}) at ${two(t.r)} R` : `T${n}`;
      if (t && !ctx) extra = id(`target.${n}.r`);
    } else if (/(^|-)invalidation$/.test(l.id)) {
      what = `Invalidation (a close ${r.trend === "down" ? "above" : "below"})`;
      item = "invalidation";
    } else if (l.kind === "bos" || l.kind === "choch") {
      const b = l.kind === "bos" ? r.bos : r.choch;
      what = `${l.kind === "bos" ? "BOS" : "CHoCH"}${b ? ` ${b.direction}` : ""}`;
    } else what = l.label;
    add({ low: ps[0]!, high: ps[0]!, what, item, layer: "engine", tf: lineTf, evidence: [...split(l.evidence), ...extra] });
  });
  overlays.markers.forEach((m, k) => {
    if (pr.markers[k] !== 1) return;
    const what = m.kind === "HL" ? "Last higher low (HL)" : m.kind === "BOS" || m.kind === "CHoCH" ? m.kind : m.text;
    add({ low: m.price, high: m.price, what, item: m.kind, layer: "engine", tf, evidence: split(m.evidence) });
  });
  // the last swings and the SMA 200: where the structure turns, and the long trend
  if (read.lastSwingHigh)
    add({
      low: read.lastSwingHigh.price,
      high: read.lastSwingHigh.price,
      what: "Last swing high",
      item: "swing-high",
      layer: "engine",
      tf,
      evidence: id("lastSwingHigh"),
    });
  if (read.lastSwingLow)
    add({
      low: read.lastSwingLow.price,
      high: read.lastSwingLow.price,
      what: "Last swing low",
      item: "swing-low",
      layer: "engine",
      tf,
      evidence: id("lastSwingLow"),
    });
  if (read.sma200 !== undefined) add({ low: read.sma200, high: read.sma200, what: "SMA 200", item: "sma200", layer: "engine", tf, evidence: id("sma200") });

  // ---- analysts: every level they gave, each cited by its passage
  for (const o of input.analysts ?? []) {
    const ch = sanitizeExternalText(analystChannel(o.source) ?? "analyst", 60);
    const given = (s: string) => /^analyst-\d+-([a-z-]+?)(?:-high)?$/.exec(s)?.[1];
    for (const z of o.zones)
      add({
        low: z.low,
        high: z.high,
        what: `analyst ${ch}: ${sanitizeExternalText(z.label, 80)}`,
        item: `analyst:${given(z.id) ?? z.kind}`,
        layer: o.source,
        tf: z.timeframe ?? tf,
        evidence: split(z.evidence),
      });
    for (const l of o.lines) {
      const ps = l.points.map((p) => p.price);
      if (!ps.length || Math.max(...ps) !== Math.min(...ps)) continue;
      add({
        low: ps[0]!,
        high: ps[0]!,
        what: `analyst ${ch}: ${sanitizeExternalText(l.label, 80)}`,
        item: `analyst:${given(l.id) ?? l.kind}`,
        layer: o.source,
        tf: l.timeframe ?? tf,
        evidence: split(l.evidence),
      });
    }
  }

  // ---- one row per span: levels at the same price share it
  const rows = new Map<string, LadderRow>();
  for (const it of items) {
    const key = `${it.low}|${it.high}`;
    const row = rows.get(key);
    if (row) {
      if (!row.what.split(" · ").includes(it.what)) row.what += ` · ${it.what}`;
      for (const x of it.evidence) if (!row.evidence.includes(x)) row.evidence.push(x);
      if (!row.items.includes(it.item)) row.items.push(it.item);
      if (!row.layers.includes(it.layer)) row.layers.push(it.layer);
      if (!row.timeframes.includes(it.tf)) row.timeframes.push(it.tf);
      continue;
    }
    const side = it.low > close ? "above" : it.high < close ? "below" : "at";
    const edge = side === "above" ? it.low : side === "below" ? it.high : close;
    const d = edge - close;
    rows.set(key, {
      kind: it.low === it.high ? "level" : "zone",
      low: it.low,
      high: it.high,
      what: it.what,
      items: [it.item],
      layers: [it.layer],
      timeframes: [it.tf],
      side,
      distancePct: (d / close) * 100,
      distanceAtr: atr > 0 ? d / atr : undefined,
      evidence: [...it.evidence],
    });
  }
  const closeRow: LadderRow = {
    kind: "close",
    low: close,
    high: close,
    what: "close",
    items: ["close"],
    layers: ["engine"],
    timeframes: [tf],
    side: "at",
    evidence: id("close"),
  };
  // top to bottom by each row's top edge (a zone is listed where it starts, from above); at one price, the close first
  return [...rows.values(), closeRow].sort((a, b) => b.high - a.high || (a.kind === "close" ? -1 : b.kind === "close" ? 1 : 0) || b.low - a.low);
}

/** Register each row's distance from the close (in % and in ATR) and put the ids on the rows. */
export function registerLadder(
  dir: string,
  rows: LadderRow[],
  opts: { symbol: string; read: StructureRead; provenance: Dataset["provenance"] },
): Registered | undefined {
  const tf = timeframeWords(opts.read.timeframe);
  const points: Point[] = [];
  const owners: Array<[LadderRow, "pct" | "atr"]> = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.kind === "close" || r.distancePct === undefined) continue;
    let slug = `${r.items[0]}.${r.timeframes[0]}.${r10(r.low)}${r.high !== r.low ? `-${r10(r.high)}` : ""}`.replace(/[^A-Za-z0-9.:_-]/g, "_");
    while (seen.has(slug)) slug += "_";
    seen.add(slug);
    const span = r.low === r.high ? num(r.low) : `${num(r.low)}–${num(r.high)}`;
    const what = `${opts.symbol} ${tf} price ladder: ${cell(r.what)} (${span})`;
    const edge = r.side === "above" ? "its low edge" : r.side === "below" ? "its high edge" : "the close inside it";
    points.push({
      key: `${opts.symbol}.chart.ladder.${slug}.pct`,
      label: `${what}, distance from the close in %`,
      value: r6(r.distancePct),
      unit: "%",
      formula: `(level − close) / close × 100, to ${r.kind === "zone" ? edge : "the level"}`,
    });
    owners.push([r, "pct"]);
    if (r.distanceAtr !== undefined) {
      points.push({
        key: `${opts.symbol}.chart.ladder.${slug}.atr`,
        label: `${what}, distance from the close in ATR(14)`,
        value: r6(r.distanceAtr),
        unit: "ATR",
        formula: `(level − close) / ATR(14) ${num(opts.read.atr)}`,
      });
      owners.push([r, "atr"]);
    }
  }
  if (!points.length) return undefined;
  const [reg] = registerDatasets(dir, [
    {
      kind: "chart",
      title: `${opts.symbol} — price ladder: each level's distance from the close ${num(opts.read.close)} (${tf}, ${opts.read.asOf})`,
      subject: opts.symbol,
      points,
      provenance: { ...opts.provenance, asOf: opts.read.asOf.slice(0, 10) },
      notes: ["derived by the engine from the cited levels and the close: (level − close) / close, and / ATR(14)"],
    },
  ]);
  owners.forEach(([r], k) => {
    const ev = reg?.ids[k];
    if (ev) r.distanceEvidence = [...(r.distanceEvidence ?? []), ev];
  });
  return reg;
}

const r6 = (x: number) => Number(x.toPrecision(10));
const span = (r: LadderRow) => (r.low === r.high ? num(r.low) : `${num(r.low)}–${num(r.high)}`);
const tfWords = (tfs: readonly Timeframe[]) => tfs.map(timeframeWords).join(", ");

/** The ladder as a Markdown table, every figure of a row cited in its row. */
export function ladderMarkdown(rows: readonly LadderRow[], currency: string): string[] {
  if (!rows.length) return ["- no ladder: not enough bars"];
  const L = [`| Price (${currency}) | What | From the close | In ATR | Timeframe | Evidence |`, "|---:|---|---:|---:|---|---|"];
  for (const r of rows) {
    if (r.kind === "close") {
      L.push(`| **${num(r.low)}** | **◀ close** | — | — | ${tfWords(r.timeframes)} | ${cite(r.evidence)} |`);
      continue;
    }
    const [pctId, atrId] = r.distanceEvidence ?? [];
    const pct = r.distancePct === undefined ? "—" : `${signed(r.distancePct)} %`;
    const atr = r.distanceAtr === undefined ? "—" : `${signed(r.distanceAtr)} ATR`;
    L.push(
      `| ${span(r)} | ${cell(r.what)} | ${pct} | ${atr} | ${tfWords(r.timeframes)} | ${cite([...r.evidence, ...(pctId ? [pctId] : []), ...(atrId ? [atrId] : [])])} |`,
    );
  }
  return L;
}

const trendWords = (t: string) => (t === "up" ? "an uptrend" : t === "down" ? "a downtrend" : "a range (no break of structure yet)");

/** The swing count that carries the trend: higher lows in an uptrend, lower highs in a downtrend. */
function swingCount(read: StructureRead, ids: ReadonlyMap<string, string>): string {
  const c = (f: string) => cite(split(ids.get(f)));
  const parts: string[] = [];
  if (read.trend !== "down" && read.higherLowsInRow) parts.push(`${read.higherLowsInRow} higher lows in a row ${c("higherLowsInRow")}`);
  if (read.trend !== "up" && read.lowerHighsInRow) parts.push(`${read.lowerHighsInRow} lower highs in a row ${c("lowerHighsInRow")}`);
  if (!parts.length && read.trend === "up" && read.higherHighsInRow) parts.push(`${read.higherHighsInRow} higher highs in a row ${c("higherHighsInRow")}`);
  if (!parts.length && read.trend === "down" && read.lowerLowsInRow) parts.push(`${read.lowerLowsInRow} lower lows in a row ${c("lowerLowsInRow")}`);
  return parts.join(" and ");
}

/** "Read in one glance": the read in one templated paragraph (see the file header). */
export function glanceParagraph(rows: readonly LadderRow[], input: LadderInput): string {
  const { read, ids } = input.main;
  if (!Number.isFinite(read.close)) return "No read: not enough bars.";
  const c = (...fs: string[]) => cite(fs.flatMap((f) => split(ids.get(f))));
  const words = timeframeWords(read.timeframe);
  const S: string[] = [];
  const count = swingCount(read, ids);
  // the last break of either kind
  const brk = [read.bos && { ...read.bos, kind: "BOS", f: "bos" }, read.choch && { ...read.choch, kind: "CHoCH", f: "choch" }]
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];
  S.push(
    `${words[0]!.toUpperCase()}${words.slice(1)}: ${trendWords(read.trend)} ${c("trend")}${count ? `, ${count}` : ""}${brk ? `; the last break is a ${brk.kind} ${brk.direction}, a close through ${num(brk.level)} on ${brk.date} ${c(brk.f)}` : ""}.`,
  );
  // the engine's levels only: an analyst's level is an opinion, compared in its own section (and one read on a frame is unverified)
  const levels = rows.filter((r) => r.kind !== "close" && r.layers.includes("engine"));
  const inside = levels.filter((r) => r.side === "at" && r.kind === "zone");
  const above = levels.filter((r) => r.side === "above").sort((a, b) => a.low - b.low)[0];
  const below = levels.filter((r) => r.side === "below").sort((a, b) => b.high - a.high)[0];
  const at = (r: LadderRow) => `${cell(r.what)}: ${span(r)} ${cite(r.evidence)}`;
  const away = (r: LadderRow) =>
    r.distanceEvidence?.[0] && r.distancePct !== undefined ? `, ${signed(r.distancePct)} % away ${cite([r.distanceEvidence[0]])}` : "";
  const where: string[] = [];
  if (inside.length) where.push(`inside ${inside.map(at).join("; and inside ")}`);
  if (above) where.push(`under ${at(above)}${away(above)}`);
  if (below) where.push(`above ${at(below)}${away(below)}`);
  S.push(`The close ${num(read.close)} ${c("close")} sits ${where.length ? where.join("; ") : "with no cited level near it"}.`);
  if (read.invalidation !== undefined) {
    const inv = levels.find((r) => r.items.includes("invalidation") && r.timeframes.includes(read.timeframe) && r.low === r10(read.invalidation!));
    S.push(
      `A close ${read.trend === "down" ? "above" : "below"} ${num(read.invalidation)} ${c("invalidation")}${inv ? `${away(inv)},` : ""} invalidates the ${read.trend} structure${read.structuralStop ? `; the structural stop sits at ${num(read.structuralStop.price)} ${c("stop")}` : ""}.`,
    );
  } else S.push("No invalidation while the structure is a range: a close out of it sets the trend.");
  const ctx = input.context;
  if (ctx && Number.isFinite(ctx.read.close)) {
    const cw = timeframeWords(ctx.read.timeframe);
    const cc = (f: string) => cite(split(ctx.ids.get(f)));
    const agree = ctx.read.trend === read.trend ? `agrees with the ${words} read` : `disagrees with the ${words} read`;
    S.push(`${cw[0]!.toUpperCase()}${cw.slice(1)} context: ${trendWords(ctx.read.trend)} ${cc("trend")} — it ${agree}.`);
  }
  return S.join(" ");
}

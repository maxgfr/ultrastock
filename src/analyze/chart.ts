// `chart <symbol>`: the chart read the way a chartist reads it — swing
// structure (HH/HL/LH/LL, "N higher lows in a row", the last BOS / CHoCH),
// the invalidation level, the structural stop, reload zones, buy and sell
// zones, targets with their R, fair value gaps, liquidity and sweeps,
// premium / discount, PO3, double bottoms and tops, the SMA 200 — on the
// chart's timeframe and, for context, on the weekly (monthly for a weekly
// chart). Every figure is an [E#]; the overlays that draw it carry that id.
//
// Stocks, ETFs and indices have daily bars only: their weekly and monthly bars
// are resampled from the daily ones (analytics/resample.ts), and a week or a
// month that has not closed yet is left out of the read (it still shows in
// the inset). Crypto pairs read their intraday intervals natively.
//
// Analyst layers (`--analyst <run>`, written by `analyst … --levels`) are
// drawn beside the engine's, their passages re-registered in this run so the
// answer cites them here, and compared level by level with the engine's.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { analyzeStructure, type StructureRead } from "../analytics/chart-read.js";
import type { ChartData, OverlayLine, OverlayZone, Overlays, Timeframe } from "../analytics/overlays.js";
import { resampleMonthly, resampleWeekly } from "../analytics/resample.js";
import { type Dataset, formatDatasets, type Point, type Registered, registerDatasets } from "../core/datasets.js";
import { EvidenceStore, formatNumber } from "../core/evidence.js";
import { clockNow } from "../core/net.js";
import { sanitizeExternalText } from "../core/untrusted.js";
import { writeArtifact } from "../engine.js";
import { getHistory, type Resolved, resolveSymbol } from "../providers/router.js";
import type { Bar, Instrument, Interval, PriceSeries } from "../providers/types.js";
import { chartHtml } from "../report/chart-html.js";
import { drawChartPng, PNG_SIZE, type PngDeps } from "../report/chart-png.js";
import { chartSvg } from "../report/chart-svg.js";
import { canonicalSymbol } from "./analyst-video.js";
import { glanceParagraph, type LadderRow, ladderMarkdown, ladderRows, registerLadder } from "./chart-ladder.js";
import { fvgZonePoints, idsByField, linkOverlayEvidence, structurePoints, timeframeWords } from "./chart-evidence.js";

export const CHART_INTERVALS: Interval[] = ["1d", "1w", "4h", "1h", "15m"];

/** How far back a chart shows by default, in days. */
export const DEFAULT_LOOKBACK_DAYS: Record<Interval, number> = { "1d": 365, "1w": 3 * 365, "4h": 90, "1h": 30, "15m": 7 };

/** "180", "180d", "26w", "6m", "1y", "2y" → days. */
export function parseLookback(s: string): number | undefined {
  const m = /^(\d{1,4})\s*(d|w|m|y)?$/i.exec(s.trim());
  if (!m) return undefined;
  const n = Number(m[1]);
  const per = { d: 1, w: 7, m: 30, y: 365 }[(m[2] ?? "d").toLowerCase() as "d" | "w" | "m" | "y"];
  const days = n * per;
  return days >= 5 && days <= 20 * 365 ? days : undefined;
}

const DAY = 86_400_000;
/** Daily history read for the context (weekly and monthly bars): five years. */
const CONTEXT_DAYS = 5 * 365 + 10;
/** Bars of warm-up before the window, so the SMA 200 and the swings exist at its first bar. */
const WARMUP_BARS = 260;
const BARS_PER_DAY: Partial<Record<Interval, number>> = { "4h": 6, "1h": 24, "15m": 96 };

export interface ChartOptions {
  interval?: Interval;
  lookbackDays?: number;
  now?: Date;
}

/** One timeframe's read: the structure and the overlays that draw it. */
export interface TimeframeRead {
  timeframe: Timeframe;
  read: StructureRead;
  overlays: Overlays;
  /** The bars the read was made on (closed bars only). */
  bars: Bar[];
  /** The last session the read includes: a weekly or monthly bar is dated by its first session. */
  session: string;
}

export interface ChartBuild {
  instrument: Instrument;
  symbol: string;
  interval: Interval;
  /** The chart's timeframe. */
  main: TimeframeRead;
  /** The weekly read (the monthly one for a weekly chart), when there are bars enough. */
  context?: TimeframeRead;
  /** The bars the chart shows: the main read's last `window`. */
  window: Bar[];
  htf: ChartData["htf"];
  provenance: PriceSeries["provenance"];
  notes: string[];
}

/** Closed periods only: a resampled week or month still forming is dropped, and said. */
function closedOf(r: { bars: Bar[]; partialLast: boolean }, what: string, notes: string[]): Bar[] {
  if (!r.partialLast) return r.bars;
  const last = r.bars[r.bars.length - 1];
  if (last) notes.push(`the ${what} of ${last.date.slice(0, 10)} has not closed yet: left out of the ${what === "week" ? "weekly" : "monthly"} read`);
  return r.bars.slice(0, -1);
}

/**
 * Read the history and the structure, without writing anything: the `chart`
 * command writes what this returns, the dashboard draws it.
 */
export async function buildChart(raw: string, opts: ChartOptions = {}, resolvedIn?: Resolved): Promise<ChartBuild> {
  const now = opts.now ?? clockNow();
  const interval = opts.interval ?? "1d";
  if (!CHART_INTERVALS.includes(interval)) throw new Error(`interval must be one of ${CHART_INTERVALS.join(", ")}`);
  const lookback = opts.lookbackDays ?? DEFAULT_LOOKBACK_DAYS[interval];
  const resolved = resolvedIn ?? (await resolveSymbol(raw));
  const crypto = resolved.instrument.market === "crypto";
  const intraday = interval !== "1d" && interval !== "1w";
  if (intraday && !crypto) throw new Error(`only daily bars for ${resolved.instrument.symbol}: intraday charts are for crypto pairs (use --interval 1d or 1w)`);
  const notes: string[] = [];

  // Daily bars: the main series for 1d and 1w, and the context's source for every interval.
  const dailyDays = Math.max(CONTEXT_DAYS, lookback + Math.ceil((WARMUP_BARS * 7) / 5) + (interval === "1w" ? WARMUP_BARS * 7 : 0));
  const daily = await getHistory(resolved, { from: new Date(now.getTime() - dailyDays * DAY), to: now, interval: "1d" });
  const inst = crypto ? daily.instrument : resolved.instrument;
  const sym = inst.symbol;
  notes.push(...daily.notes);
  if (daily.bars.length < 30) throw new Error(`only ${daily.bars.length} daily bars for ${sym}: a chart read needs at least 30`);
  const weekly = closedOf(resampleWeekly(daily.bars), "week", notes);
  const monthly = closedOf(resampleMonthly(daily.bars), "month", notes);
  let mainBars: Bar[];
  let provenance = daily.provenance;
  let session = daily.bars[daily.bars.length - 1]!.date;
  if (interval === "1d") mainBars = daily.bars;
  else if (interval === "1w") {
    mainBars = weekly;
    const next = resampleWeekly(daily.bars).bars[weekly.length]?.date;
    session = [...daily.bars].reverse().find((d) => !next || d.date < next)?.date ?? session;
    notes.push("weekly bars resampled from the daily ones (ISO weeks, Monday to Friday — to Sunday for a pair that trades weekends)");
  } else {
    const per = BARS_PER_DAY[interval]!;
    const from = new Date(now.getTime() - (lookback + Math.ceil(WARMUP_BARS / per)) * DAY);
    const s = await getHistory(resolved, { from, to: now, interval });
    mainBars = s.bars;
    provenance = s.provenance;
    session = s.bars[s.bars.length - 1]?.date ?? session;
    for (const n of s.notes) if (!notes.includes(n)) notes.push(n);
  }
  if (mainBars.length < 30) throw new Error(`only ${mainBars.length} ${interval} bars for ${sym}: a chart read needs at least 30`);
  const since = new Date(now.getTime() - lookback * DAY).toISOString().slice(0, 10);
  let window = mainBars.filter((b) => b.date.slice(0, 10) >= since).length;
  if (window < 20) window = Math.min(mainBars.length, 20);
  const main = analyzeStructure(mainBars, { symbol: sym, timeframe: interval, window });
  const ctxTf: Timeframe = interval === "1w" ? "1M" : "1w";
  const ctxBars = ctxTf === "1w" ? weekly : monthly;
  // The last daily session inside the last closed period.
  const nextPeriod = (ctxTf === "1w" ? resampleWeekly(daily.bars) : resampleMonthly(daily.bars)).bars[ctxBars.length]?.date;
  const ctxSession = [...daily.bars].reverse().find((d) => !nextPeriod || d.date < nextPeriod)?.date ?? "";
  const context =
    ctxBars.length >= 20
      ? {
          timeframe: ctxTf,
          bars: ctxBars,
          session: ctxSession,
          ...analyzeStructure(ctxBars, { symbol: sym, timeframe: ctxTf, window: ctxTf === "1w" ? 156 : 60 }),
        }
      : undefined;
  if (!context) notes.push(`only ${ctxBars.length} closed ${timeframeWords(ctxTf)} bars: no ${timeframeWords(ctxTf)} context read`);
  const htf: ChartData["htf"] = {};
  const allWeeks = resampleWeekly(daily.bars).bars;
  const allMonths = resampleMonthly(daily.bars).bars;
  if (interval !== "1w") htf["1w"] = allWeeks.slice(-12);
  htf["1M"] = allMonths.slice(-12);
  return {
    instrument: inst,
    symbol: sym,
    interval,
    main: { timeframe: interval, bars: mainBars, session, ...main },
    context,
    window: mainBars.slice(-window),
    htf,
    provenance,
    notes,
  };
}

/** The context items drawn on the main chart, tagged with their timeframe: the weekly stop, invalidation, reload zone and open FVGs. */
function contextItems(ctx: TimeframeRead): { zones: OverlayZone[]; lines: OverlayLine[] } {
  const tag = ctx.timeframe === "1w" ? "W" : "M";
  const zones: OverlayZone[] = [];
  const lines: OverlayLine[] = [];
  for (const z of ctx.overlays.zones) {
    const reload = z.kind === "reload-long" || z.kind === "reload-short";
    const fvg = z.kind === "fvg-bull" || z.kind === "fvg-bear";
    // The renderers add the timeframe to the label.
    // Context: the full view draws it, faint; the focus view leaves it out.
    if ((reload && /-1$/.test(z.id)) || fvg) zones.push({ ...z, id: `${tag.toLowerCase()}-${z.id}`, timeframe: ctx.timeframe, priority: 3 });
  }
  for (const l of ctx.overlays.lines)
    if (l.id === "stop-structural" || l.id === "invalidation") lines.push({ ...l, id: `${tag.toLowerCase()}-${l.id}`, timeframe: ctx.timeframe, priority: 3 });
  return { zones: zones.filter((z) => z.kind.startsWith("reload")).concat(zones.filter((z) => z.kind.startsWith("fvg")).slice(0, 2)), lines };
}

// ---- analyst layers ---------------------------------------------------------------------------

/** What `analyst … --levels` leaves in its run, as `chart --analyst` reads it. */
export interface AnalystLayer {
  run: string;
  channel: string;
  overlays: Overlays;
  /** The analyst run's symbol (canonical), and notes on the instrument (futures basis). */
  symbol: string;
  notes: string[];
  /** Video upload date, when known. */
  uploadDate?: string;
}

export function readAnalystLayer(run: string): AnalystLayer {
  const dir = resolve(run);
  const file = join(dir, "overlays.json");
  if (!existsSync(file)) throw new Error(`${run} holds no overlays.json: run \`ultrastock analyst --out ${run} --levels <analyst-levels.json>\` first`);
  const overlays = JSON.parse(readFileSync(file, "utf8")) as Overlays;
  if (overlays.version !== 1 || typeof overlays.source !== "string" || !overlays.source.startsWith("analyst:"))
    throw new Error(`${run}/overlays.json is not an analyst layer (source ${String(overlays.source)})`);
  const todoFile = join(dir, "ANALYST.todo.json");
  const todo = existsSync(todoFile)
    ? (JSON.parse(readFileSync(todoFile, "utf8")) as { symbol?: string; notes?: string[]; uploadDate?: string; channel?: string })
    : {};
  return {
    run: dir,
    channel: overlays.source.slice("analyst:".length),
    overlays,
    symbol: todo.symbol ?? overlays.symbol,
    notes: (todo.notes ?? []).filter((n) => /basis|futures|instrument/i.test(n)),
    uploadDate: todo.uploadDate,
  };
}

/**
 * Re-register the passages an analyst layer cites in this run (their text
 * copied to sources/E#.md here), and rewrite the layer's ids to this run's —
 * so an answer about this chart cites them here, and `check` reads them.
 */
export function importAnalystEvidence(dir: string, layer: AnalystLayer): Overlays {
  const src = EvidenceStore.load(layer.run);
  const out: Overlays = JSON.parse(JSON.stringify(layer.overlays)) as Overlays;
  if (!src) return out;
  const map = new Map<string, string>();
  EvidenceStore.update(dir, (store) => {
    for (const ev of new Set([...out.zones, ...out.lines, ...out.markers].map((x) => x.evidence).filter((x): x is string => !!x))) {
      const item = src.get(ev);
      if (!item) continue;
      const { id: _id, ...rest } = item;
      const before = store.byKey(item.key);
      const id = store.add({ ...rest });
      const added = store.get(id)!;
      if (item.doc && !(before?.id === id && added.doc?.path)) {
        const path = `sources/${id}.md`;
        mkdirSync(join(dir, "sources"), { recursive: true });
        const from = join(layer.run, item.doc.path);
        if (existsSync(from)) copyFileSync(from, join(dir, path));
        added.doc = { ...item.doc, path };
      }
      map.set(ev, id);
    }
  });
  for (const x of [...out.zones, ...out.lines, ...out.markers]) if (x.evidence) x.evidence = map.get(x.evidence) ?? undefined;
  return out;
}

/** Draw an analyst's levels from a few dozen bars before the video, so a level said yesterday is not a one-bar ray. */
function anchorAnalyst(o: Overlays, bars: readonly Bar[], uploadDate?: string): Overlays {
  const dates = bars.map((b) => b.date.slice(0, 10));
  const at = uploadDate
    ? Math.max(
        0,
        dates.findIndex((d) => d >= uploadDate),
      )
    : dates.length - 1;
  const from = bars[Math.max(0, (at < 0 ? dates.length - 1 : at) - 40)]?.date ?? o.asOf;
  return {
    ...o,
    zones: o.zones.map((z) => ({ ...z, from })),
    lines: o.lines.map((l) => (l.points.length === 1 ? { ...l, points: [{ date: from, price: l.points[0]!.price }] } : l)),
  };
}

// ---- comparison -------------------------------------------------------------------------------

/** A level a layer draws, as the comparison reads it. */
export interface LevelRef {
  kind: string;
  low: number;
  high: number;
  label: string;
  evidence?: string;
}

/** The engine level kinds an analyst level of each kind agrees with. */
const COMPATIBLE: Record<string, readonly string[]> = {
  "reload-long": ["reload-long", "demand", "support", "fvg-bull", "discount", "swing-low", "liquidity-sell"],
  "reload-short": ["reload-short", "supply", "resistance", "fvg-bear", "premium", "swing-high", "liquidity-buy"],
  demand: ["demand", "reload-long", "support", "fvg-bull", "swing-low"],
  supply: ["supply", "reload-short", "resistance", "fvg-bear", "swing-high"],
  support: ["support", "demand", "reload-long", "swing-low", "liquidity-sell", "key-level", "stop", "neckline"],
  resistance: ["resistance", "supply", "reload-short", "swing-high", "liquidity-buy", "key-level", "neckline"],
  stop: ["stop", "key-level", "swing-low", "swing-high", "support", "resistance"],
  target: ["target", "resistance", "support", "liquidity-buy", "liquidity-sell", "swing-high", "swing-low"],
  "key-level": ["*"],
  "liquidity-buy": ["liquidity-buy", "resistance", "swing-high", "target"],
  "liquidity-sell": ["liquidity-sell", "support", "swing-low", "target"],
  neckline: ["neckline", "support", "resistance", "key-level"],
  "fvg-bull": ["fvg-bull", "demand", "reload-long"],
  "fvg-bear": ["fvg-bear", "supply", "reload-short"],
};

const tagged = (label: string, tf?: Timeframe) => (tf ? `${label} (${tf === "1w" ? "weekly" : tf === "1M" ? "monthly" : tf})` : label);

/** The levels a layer draws: zones, horizontal lines and swing markers. */
export function layerLevels(o: Overlays): LevelRef[] {
  const out: LevelRef[] = [];
  // An analyst's level keeps the kind it was given (in its id): a support drawn as a plain line is still a support.
  const given = (id: string) => /^analyst-\d+-([a-z-]+?)(?:-high)?$/.exec(id)?.[1];
  for (const z of o.zones) {
    if (z.kind === "leg-up" || z.kind === "leg-down" || z.kind === "value-area" || z.kind === "range") continue;
    out.push({ kind: given(z.id) ?? z.kind, low: z.low, high: z.high, label: tagged(z.label, z.timeframe), evidence: z.evidence });
  }
  for (const l of o.lines) {
    if (l.kind === "sma200" || l.kind === "trendline" || l.kind === "fib") continue;
    const ps = l.points.map((p) => p.price);
    if (Math.max(...ps) !== Math.min(...ps)) continue;
    out.push({
      kind: given(l.id) ?? (l.kind === "bos" || l.kind === "choch" ? "key-level" : l.kind),
      low: ps[0]!,
      high: ps[0]!,
      label: tagged(l.label, l.timeframe),
      evidence: l.evidence,
    });
  }
  for (const m of o.markers) {
    const kind =
      m.kind === "HL" || m.kind === "LL" || m.kind === "swing-low"
        ? "swing-low"
        : m.kind === "HH" || m.kind === "LH" || m.kind === "swing-high"
          ? "swing-high"
          : undefined;
    if (kind) out.push({ kind, low: m.price, high: m.price, label: `${m.text} ${m.date}`, evidence: m.evidence });
  }
  return out;
}

export interface LevelComparison {
  channel: string;
  agreed: Array<{ analyst: LevelRef; engine: LevelRef; distanceAtr: number }>;
  analystOnly: LevelRef[];
  engineOnly: LevelRef[];
}

/** Gap between two price intervals (0 when they overlap). */
const gap = (a: LevelRef, b: LevelRef) => Math.max(0, Math.max(a.low, b.low) - Math.min(a.high, b.high));

/**
 * Agreed: an analyst level within `tolerance` (1 ATR) of an engine level of a
 * compatible kind. Engine-only: the engine's cited key levels (with an [E#])
 * no analyst level came near.
 */
export function compareLevels(engine: Overlays, analyst: Overlays, atr: number, tolerance = 1): LevelComparison {
  const eng = layerLevels(engine);
  const ana = layerLevels(analyst);
  const agreed: LevelComparison["agreed"] = [];
  const analystOnly: LevelRef[] = [];
  const matched = new Set<LevelRef>();
  for (const a of ana) {
    const ok = COMPATIBLE[a.kind] ?? ["*"];
    const cands = eng
      .filter((e) => ok.includes("*") || ok.includes(e.kind))
      .map((e) => ({ e, d: gap(a, e) }))
      .filter((x) => x.d <= tolerance * atr)
      .sort((x, y) => x.d - y.d || Number(!!y.e.evidence) - Number(!!x.e.evidence));
    const best = cands[0];
    if (best) {
      agreed.push({ analyst: a, engine: best.e, distanceAtr: atr > 0 ? best.d / atr : 0 });
      for (const c of cands) if (c.d <= tolerance * atr) matched.add(c.e);
    } else analystOnly.push(a);
  }
  const engineOnly = eng.filter((e) => e.evidence && !matched.has(e) && e.kind !== "premium" && e.kind !== "discount");
  return { channel: analyst.source.slice("analyst:".length), agreed, analystOnly, engineOnly };
}

// ---- the run ----------------------------------------------------------------------------------

export interface ChartRunOptions extends ChartOptions {
  /** Analyst runs (`analyst … --levels`) to draw and compare. */
  analysts?: string[];
  /** Draw chart.png (default true): false skips it (`--no-png`). */
  png?: boolean;
  /** The browser seams of chart.png, for tests. */
  pngDeps?: PngDeps;
}

/** One timeframe's read as the JSON gives it: the read, and the [E#] of each of its fields. */
export interface ChartReadJson {
  timeframe: Timeframe;
  read: StructureRead;
  evidence: Record<string, string>;
}

export interface ChartResult {
  dir: string;
  symbol: string;
  timeframe: Timeframe;
  asOf: string;
  close: number;
  atr: number;
  currency: string;
  evidence: number;
  trend: string;
  higherLowsInRow: number;
  /** The chart's timeframe read. */
  structure: ChartReadJson;
  /** The weekly read (monthly for a weekly chart), when there are bars enough. */
  context?: ChartReadJson;
  /** The essential levels top to bottom, the close among them, each with its [E#]. */
  ladder: LadderRow[];
  /** "Read in one glance", as CHART.md prints it. */
  glance: string;
  /** Each analyst layer's levels compared with the engine's. */
  comparisons: LevelComparison[];
  files: Record<"md" | "evidence" | "bars" | "chart" | "overlays" | "svg" | "html", string> & { png?: string };
  analysts: string[];
  notes: string[];
}

const num = (x: number) => formatNumber(Number(x.toPrecision(10)));
/** A percentage or an R multiple: two decimals (`check` holds a figure to the precision written). */
const two = (x: number) => x.toFixed(2);

/** Register a timeframe read's points (and its drawn FVGs), and put the ids on its overlays. */
function registerRead(
  store: string,
  tf: TimeframeRead,
  opts: { prefix: string; currency: string; provenance: Dataset["provenance"]; title: string; notes: string[] },
): { reg: Registered; ids: Map<string, string> } {
  const sp = structurePoints(tf.read, { prefix: opts.prefix, currency: opts.currency });
  const fv = fvgZonePoints(tf.overlays, { prefix: opts.prefix, currency: opts.currency, symbol: tf.read.symbol, limit: 4 });
  const points: Point[] = [...sp.points, ...fv.points];
  const ds: Dataset = {
    kind: "chart",
    title: opts.title,
    subject: tf.read.symbol,
    points,
    provenance: { ...opts.provenance, asOf: tf.session.slice(0, 10) },
    notes: opts.notes,
  };
  const [reg] = registerDatasets(store, [ds]);
  const ids = idsByField(sp.fields, reg!.ids);
  linkOverlayEvidence(tf.overlays, tf.read, ids);
  fv.zones.forEach((z, k) => {
    const lo = reg!.ids[sp.points.length + 2 * k];
    const hi = reg!.ids[sp.points.length + 2 * k + 1];
    z.evidence = [lo, hi].filter(Boolean).join(", ") || undefined;
    ids.set(`fvg.${z.id}`, z.evidence ?? "");
  });
  return { reg: reg!, ids };
}

/** "[E3]" or "[E3][E4]" for the fields given, empty when none was registered. */
const citeOf =
  (ids: ReadonlyMap<string, string>) =>
  (...fields: string[]) =>
    fields
      .map((f) => ids.get(f))
      .filter((x): x is string => !!x)
      .flatMap((x) => x.split(", "))
      .map((x) => `[${x}]`)
      .join("");

/** The structure read as Markdown, every figure next to its [E#]. */
function readMarkdown(tf: TimeframeRead, ids: ReadonlyMap<string, string>, currency: string): string[] {
  const r = tf.read;
  const c = citeOf(ids);
  const L: string[] = [];
  const words = timeframeWords(tf.timeframe);
  if (!Number.isFinite(r.close)) return [`- no ${words} read: not enough bars`];
  const when = tf.timeframe === "1w" ? `the week of ${r.asOf.slice(0, 10)}` : tf.timeframe === "1M" ? `the month of ${r.asOf.slice(0, 7)}` : r.asOf;
  L.push(`- Close ${num(r.close)} ${currency} on ${when} ${c("close")}; ATR(14) ${num(r.atr)} ${c("atr")}.`);
  const trendWord = r.trend === "up" ? "an uptrend" : r.trend === "down" ? "a downtrend" : "a range (no break of structure yet)";
  L.push(`- Trend: ${trendWord} ${c("trend")}.`);
  const counts: string[] = [];
  if (r.higherLowsInRow) counts.push(`${r.higherLowsInRow} higher lows in a row ${c("higherLowsInRow")}`);
  if (r.higherHighsInRow) counts.push(`${r.higherHighsInRow} higher highs in a row ${c("higherHighsInRow")}`);
  if (r.lowerHighsInRow) counts.push(`${r.lowerHighsInRow} lower highs in a row ${c("lowerHighsInRow")}`);
  if (r.lowerLowsInRow) counts.push(`${r.lowerLowsInRow} lower lows in a row ${c("lowerLowsInRow")}`);
  if (counts.length) L.push(`- Swings: ${counts.join(", ")}.`);
  if (r.lastHigherLow)
    L.push(
      `- Last higher low ${num(r.lastHigherLow.price)} on ${r.lastHigherLow.date} ${c("lastHigherLow")}${r.trend === "down" ? " — broken since: the structure turned down" : ""}.`,
    );
  const sw: string[] = [];
  if (r.lastSwingHigh) sw.push(`swing high ${num(r.lastSwingHigh.price)} (${r.lastSwingHigh.date}) ${c("lastSwingHigh")}`);
  if (r.lastSwingLow) sw.push(`swing low ${num(r.lastSwingLow.price)} (${r.lastSwingLow.date}) ${c("lastSwingLow")}`);
  if (sw.length) L.push(`- Last ${sw.join(", last ")}.`);
  if (r.bos) L.push(`- Last BOS: ${r.bos.direction}, a close through ${num(r.bos.level)} on ${r.bos.date} ${c("bos")}.`);
  if (r.choch) L.push(`- Last CHoCH: ${r.choch.direction}, a close through ${num(r.choch.level)} on ${r.choch.date} ${c("choch")}.`);
  if (r.invalidation !== undefined)
    L.push(
      `- **Invalidation**: a close ${r.trend === "down" ? "above" : "below"} ${num(r.invalidation)} ${c("invalidation")} prints a change of character and ends the ${r.trend} structure.`,
    );
  else L.push("- Invalidation: none while the structure is a range — a close out of it sets the trend.");
  if (r.structuralStop)
    L.push(
      `- Structural stop (${r.structuralStop.side}): ${num(r.structuralStop.price)} ${c("stop")}, ${two(r.structuralStop.distancePct)} % from the close ${c("stopDistancePct")}.`,
    );
  else L.push("- Structural stop: none — no swing on the protective side of the close.");
  if (r.targets.length)
    L.push(
      `- Targets: ${r.targets.map((t, k) => `T${k + 1} ${num(t.price)} (${t.kind}) ${c(`target.${k + 1}`)} at ${two(t.r)} R ${c(`target.${k + 1}.r`)}`).join("; ")}.`,
    );
  if (r.reload)
    L.push(
      `- Reload zone (${r.reload.side}): ${num(r.reload.low)}–${num(r.reload.high)} ${c("reload.low", "reload.high")}, ${r.reload.score} confluences ${c("reload.score")} (${r.reload.confluences.join(", ")}).`,
    );
  else L.push("- Reload zone: none — fewer than two confluences overlap on the trend's side.");
  if (r.demandBelow)
    L.push(
      `- Buy zone (demand, ${r.demandBelow.state}) below: ${num(r.demandBelow.low)}–${num(r.demandBelow.high)} ${c("demandBelow.low", "demandBelow.high")}.`,
    );
  if (r.supplyAbove)
    L.push(
      `- Sell zone (supply, ${r.supplyAbove.state}) above: ${num(r.supplyAbove.low)}–${num(r.supplyAbove.high)} ${c("supplyAbove.low", "supplyAbove.high")}.`,
    );
  const f = r.fvg;
  L.push(
    `- Fair value gaps in the window: bullish ${f.bullUnfilled} unfilled ${c("fvg.bullUnfilled")} and ${f.bullPartial} partly filled ${c("fvg.bullPartial")}; bearish ${f.bearUnfilled} unfilled ${c("fvg.bearUnfilled")} and ${f.bearPartial} partly filled ${c("fvg.bearPartial")}.`,
  );
  for (const z of tf.overlays.zones.filter((x) => (x.kind === "fvg-bull" || x.kind === "fvg-bear") && x.evidence && !x.timeframe))
    L.push(
      `  - ${z.kind === "fvg-bull" ? "bullish" : "bearish"} FVG of ${z.from}: ${num(z.low)}–${num(z.high)}${z.state ? `, ${z.state}` : ""} ${c(`fvg.${z.id}`)}`,
    );
  if (r.lastSweep)
    L.push(
      `- Last liquidity sweep: ${r.lastSweep.side === "buy" ? "buy-side (a wick above a high, close back under)" : "sell-side (a wick below a low, close back above)"} at ${num(r.lastSweep.level)} on ${r.lastSweep.date} ${c("sweep")}.`,
    );
  if (r.premiumDiscount) {
    const pd = r.premiumDiscount;
    L.push(
      pd.zone === "above" || pd.zone === "below"
        ? `- The close sits ${pd.zone} the last ${pd.impulse} impulse ${c("premiumDiscount")}, at ${two(pd.position * 100)} % of its range ${c("premiumDiscount.position")}: beyond the impulse, neither premium nor discount.`
        : `- The close sits in the ${pd.zone} ${c("premiumDiscount")} of the last ${pd.impulse} impulse, at ${two(pd.position * 100)} % of its range ${c("premiumDiscount.position")}.`,
    );
  }
  L.push(`- PO3 (consolidation, manipulation, expansion): ${r.po3.phase}${r.po3.direction ? `, ${r.po3.direction}` : ""} ${c("po3")}.`);
  if (r.doubleBottom) L.push(`- Double bottom (${r.doubleBottom.status}), neckline ${num(r.doubleBottom.neckline)} ${c("doubleBottom.neckline")}.`);
  if (r.doubleTop) L.push(`- Double top (${r.doubleTop.status}), neckline ${num(r.doubleTop.neckline)} ${c("doubleTop.neckline")}.`);
  if (r.range) L.push(`- Range ${num(r.range.bottom)}–${num(r.range.top)} ${c("range.bottom", "range.top")}: ${r.range.status}.`);
  if (r.sma200 !== undefined) L.push(`- SMA 200 ${num(r.sma200)} ${c("sma200")}: the close is ${r.aboveSma200 ? "above" : "below"} it ${c("aboveSma200")}.`);
  else L.push("- SMA 200: not enough bars.");
  return L;
}

function comparisonMarkdown(cmp: LevelComparison, layer: AnalystLayer, atrCite: string, symbol: string): string[] {
  const cite = (ev?: string) =>
    ev
      ? ev
          .split(", ")
          .map((x) => `[${x}]`)
          .join("")
      : "";
  const span = (l: LevelRef) => (l.low === l.high ? num(l.low) : `${num(l.low)}–${num(l.high)}`);
  const L = [`### ${sanitizeExternalText(layer.channel, 80)} (analyst run ${layer.run})`, ""];
  L.push(
    `What the analyst says is an opinion, cited as "${sanitizeExternalText(layer.channel, 80)} says… [E#]" — the [E#] is the transcript passage, never evidence of a price. A level read from a frame is unverified.`,
    "",
  );
  for (const n of layer.notes) L.push(`- note: ${sanitizeExternalText(n, 300)}`);
  if (canonicalSymbol(layer.symbol) !== canonicalSymbol(symbol))
    L.push(`- note: the analyst run was about ${sanitizeExternalText(layer.symbol, 20)}, this chart is ${symbol}: its levels are another instrument's.`);
  if (L[L.length - 1] !== "") L.push("");
  L.push(`Agreed (an analyst level within 1 ATR ${atrCite} of an engine level of a compatible kind):`);
  if (!cmp.agreed.length) L.push("- none");
  for (const a of cmp.agreed)
    L.push(
      `- ${sanitizeExternalText(a.analyst.label, 160)}: ${span(a.analyst)} ${cite(a.analyst.evidence)} ↔ engine ${a.engine.label}: ${span(a.engine)} ${cite(a.engine.evidence)} (${a.distanceAtr === 0 ? "overlapping" : "under 1 ATR apart"})`,
    );
  L.push("", "Analyst only (no engine level of a compatible kind within 1 ATR):");
  if (!cmp.analystOnly.length) L.push("- none");
  for (const a of cmp.analystOnly) L.push(`- ${sanitizeExternalText(a.label, 160)}: ${span(a)} ${cite(a.evidence)}`);
  L.push("", "Engine only (cited engine levels no analyst level came near):");
  if (!cmp.engineOnly.length) L.push("- none");
  for (const e of cmp.engineOnly) L.push(`- ${e.label}: ${span(e)} ${cite(e.evidence)}`);
  L.push("");
  return L;
}

/** Read, register, draw and write the run (see the file header). */
export async function chartRun(raw: string, dir: string, opts: ChartRunOptions = {}): Promise<ChartResult> {
  const now = opts.now ?? clockNow();
  const layers = (opts.analysts ?? []).map(readAnalystLayer);
  const b = await buildChart(raw, { ...opts, now });
  const sym = b.symbol;
  const cur = b.instrument.currency;
  mkdirSync(dir, { recursive: true });
  EvidenceStore.update(dir, () => undefined, { subject: sym, createdAt: now.toISOString() });
  const prov = { ...b.provenance };
  const mainTitle = `${sym}${b.instrument.name ? ` — ${b.instrument.name}` : ""} — chart structure (${timeframeWords(b.main.timeframe)}, ${b.main.bars.length} bars to ${b.main.read.asOf})`;
  const main = registerRead(dir, b.main, { prefix: `${sym}.chart`, currency: cur, provenance: prov, title: mainTitle, notes: b.notes });
  const regs: Registered[] = [main.reg];
  let ctx: { reg: Registered; ids: Map<string, string> } | undefined;
  if (b.context) {
    ctx = registerRead(dir, b.context, {
      prefix: `${sym}.chart.${b.context.timeframe}`,
      currency: cur,
      provenance: prov,
      title: `${sym} — ${timeframeWords(b.context.timeframe)} context (${b.context.bars.length} closed bars to ${b.context.read.asOf})`,
      notes: [],
    });
    regs.push(ctx.reg);
    const items = contextItems(b.context);
    b.main.overlays.zones.push(...items.zones);
    b.main.overlays.lines.push(...items.lines);
  }
  const analystOverlays = layers.map((l) => anchorAnalyst(importAnalystEvidence(dir, l), b.window, l.uploadDate));
  const data: ChartData = {
    symbol: sym,
    name: b.instrument.name,
    currency: cur,
    timeframe: b.main.timeframe,
    bars: b.window,
    htf: b.htf,
    layers: [b.main.overlays, ...analystOverlays],
  };
  const files: ChartResult["files"] = {
    md: join(dir, "CHART.md"),
    evidence: join(dir, "evidence.json"),
    bars: join(dir, "bars.json"),
    chart: join(dir, "chart.json"),
    overlays: join(dir, "overlays.json"),
    svg: join(dir, "chart.svg"),
    html: join(dir, "chart.html"),
  };
  // the ladder: the essential levels top to bottom, each one's distance from the close registered
  const ladderIn = {
    symbol: sym,
    currency: cur,
    main: { read: b.main.read, ids: main.ids, overlays: b.main.overlays },
    context: b.context && ctx ? { read: b.context.read, ids: ctx.ids } : undefined,
    analysts: analystOverlays,
  };
  const ladder = ladderRows(ladderIn);
  const ladderReg = registerLadder(dir, ladder, { symbol: sym, read: b.main.read, provenance: prov });
  if (ladderReg) regs.push(ladderReg);
  const glance = glanceParagraph(ladder, ladderIn);
  const comparisons = layers.map((_, k) => compareLevels(b.main.overlays, analystOverlays[k]!, b.main.read.atr));

  writeArtifact(files.bars, `${JSON.stringify(b.window)}\n`);
  writeArtifact(files.chart, `${JSON.stringify(data)}\n`);
  writeArtifact(files.overlays, `${JSON.stringify(b.main.overlays, null, 1)}\n`);
  writeArtifact(files.svg, `${chartSvg(data)}\n`);
  writeArtifact(files.html, chartHtml(data));
  // the picture a model can look at: the focus view at a fixed size, light theme
  const notes = [...b.notes];
  if (opts.png !== false) {
    const drawn = await drawChartPng(chartSvg(data, { width: PNG_SIZE.width, height: PNG_SIZE.height }), join(dir, "chart.png"), opts.pngDeps);
    if (drawn.png) files.png = drawn.png;
    if (drawn.note) notes.push(drawn.note);
  }

  const tfTitle = (tf: Timeframe) => `${timeframeWords(tf)[0]!.toUpperCase()}${timeframeWords(tf).slice(1)}`;
  const pngNote = notes.find((n) => n.includes("chart.png"));
  const md: string[] = [
    `# ${sym} — chart structure (${timeframeWords(b.main.timeframe)}, as of ${b.main.read.asOf})`,
    "",
    "Every figure is an [E#] of this run: a deterministic read of the swings (fractal pivots three bars either side, swings smaller than half an ATR ignored), closed bars only. A description of the chart, not a forecast — and every level is stated with the close that invalidates it.",
    "",
    files.png
      ? "Look at chart.png (the focus view as a picture), then read the ladder: the same levels, top to bottom, the close among them."
      : `${pngNote ?? "chart.png not drawn"}. The ladder lists the chart's levels, top to bottom, the close among them.`,
    "",
    "## Price ladder (top → bottom)",
    "",
    ...ladderMarkdown(ladder, cur),
    "",
    "## Read in one glance",
    "",
    glance,
    "",
    `## ${tfTitle(b.main.timeframe)} structure`,
    "",
    ...readMarkdown(b.main, main.ids, cur),
    "",
  ];
  if (b.context && ctx) md.push(`## ${tfTitle(b.context.timeframe)} context`, "", ...readMarkdown(b.context, ctx.ids, cur), "");
  if (layers.length) {
    md.push("## Analysts", "");
    layers.forEach((l, k) => {
      md.push(...comparisonMarkdown(comparisons[k]!, { ...l, overlays: analystOverlays[k]! }, citeOf(main.ids)("atr"), sym));
    });
  }
  md.push(
    "## Files",
    "",
    files.png
      ? "- chart.png — the focus view as a picture (light theme): look at it before answering"
      : "- chart.png — not drawn (see the notes): read the price ladder",
    "- chart.html — the interactive chart (zoom, layers, tooltips with each level's [E#]); chart.svg — the same, static",
    "- chart.json — the chart data (bars, weekly and monthly inset, layers); overlays.json — the engine's drawings; bars.json — the bars shown",
    "",
    "## Evidence",
    "",
    formatDatasets(regs),
  );
  if (notes.length) md.push("## Notes", "", ...notes.map((n) => `- ${n}`), "");
  writeArtifact(files.md, `${md.join("\n").trimEnd()}\n`);
  const store = EvidenceStore.load(dir);
  return {
    dir,
    symbol: sym,
    timeframe: b.main.timeframe,
    asOf: b.main.read.asOf,
    close: b.main.read.close,
    atr: b.main.read.atr,
    currency: cur,
    evidence: store?.items.length ?? 0,
    trend: b.main.read.trend,
    higherLowsInRow: b.main.read.higherLowsInRow,
    structure: { timeframe: b.main.timeframe, read: b.main.read, evidence: Object.fromEntries(main.ids) },
    context: b.context && ctx ? { timeframe: b.context.timeframe, read: b.context.read, evidence: Object.fromEntries(ctx.ids) } : undefined,
    ladder,
    glance,
    comparisons,
    files,
    analysts: layers.map((l) => l.run),
    notes,
  };
}

/** The evidence items an overlay set cites (for tests and the dashboard). */
export function citedIds(o: Overlays): string[] {
  return [...new Set([...o.zones, ...o.lines, ...o.markers].flatMap((x) => (x.evidence ? x.evidence.split(", ") : [])))];
}

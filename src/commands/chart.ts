// `chart <symbol>` and the video side of `analyst` (a YouTube chartist's
// levels, in two phases). The work is in analyze/chart.ts and
// analyze/analyst-video.ts; this module reads the flags and prints.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analystLevelsRun, analystVideoRun } from "../analyze/analyst-video.js";
import { CHART_INTERVALS, chartRun, parseLookback } from "../analyze/chart.js";
import { runDirFor } from "../core/paths.js";
import { argBool, argList, argOneOf, argValue, type CommandArgs, jsonLine, runId, UsageError } from "../engine.js";
import type { Interval } from "../providers/types.js";

const CHART_USAGE =
  "usage: ultrastock chart <symbol> [--interval 1d|1w|4h|1h|15m] [--lookback <days|26w|6m|1y|2y>] [--analyst <run>[,<run>…]] [--no-png] [--out <run>] [--json]";

const slug = (s: string) => s.toUpperCase().replace(/[^A-Z0-9.-]/g, "_");

export async function chartCommand(args: CommandArgs, asJson: boolean): Promise<void> {
  const sym = args.positional[0];
  if (!sym) throw new UsageError(CHART_USAGE);
  const interval = (argValue(args, "interval") ?? "1d") as Interval;
  if (!CHART_INTERVALS.includes(interval)) throw new UsageError(`--interval must be one of ${CHART_INTERVALS.join(", ")}`);
  const lb = argValue(args, "lookback");
  const lookbackDays = lb === undefined ? undefined : parseLookback(lb);
  if (lb !== undefined && lookbackDays === undefined)
    throw new UsageError("--lookback is a number of days (180), or 26w, 6m, 1y, 2y — between 5 days and 20 years");
  const dir = argValue(args, "out") ? resolve(argValue(args, "out")!) : runDirFor(undefined, `${slug(sym)}-chart-${runId()}`);
  const analysts = argList(args, "analyst").map((r) => resolve(r));
  const r = await chartRun(sym, dir, { interval, lookbackDays, analysts, png: !argBool(args, "no-png") });
  // one line, compact: a harness reads it whole (the read, the ladder, the [E#] of every figure)
  if (asJson) process.stdout.write(`${JSON.stringify(r)}\n`);
  else process.stdout.write(`${readFileSync(r.files.md, "utf8")}\nrun: ${dir}\nchart: ${r.files.html}\n${r.files.png ? `picture: ${r.files.png}\n` : ""}`);
}

const ANALYST_VIDEO_USAGE = [
  "usage: ultrastock analyst <video url> --symbol <SYM> [--out <run>] [--lang fr] [--frames low|med|high|none] [--json]",
  "       ultrastock analyst --out <run> --levels <analyst-levels.json> [--json]",
].join("\n");

/** Whether `analyst` is asked about a video (a URL, or the levels of a video run) rather than a US listing's ratings. */
export function isVideoAnalyst(args: CommandArgs): boolean {
  const first = args.positional[0];
  return (first !== undefined && /^https?:\/\//i.test(first)) || argValue(args, "levels") !== undefined;
}

export async function analystVideoCommand(args: CommandArgs, asJson: boolean): Promise<void> {
  const levels = argValue(args, "levels");
  const out = argValue(args, "out");
  if (levels !== undefined) {
    if (!out) throw new UsageError(ANALYST_VIDEO_USAGE);
    const r = analystLevelsRun(resolve(out), levels);
    if (asJson) process.stdout.write(jsonLine({ ...r, levels: r.levels.map((l) => ({ ...l.level, ok: l.ok, reasons: l.reasons })) }));
    else process.stdout.write(`${readFileSync(r.report, "utf8")}\nrun: ${r.dir}\n`);
    return;
  }
  const url = args.positional[0];
  const symbol = argValue(args, "symbol");
  if (!url || !symbol) throw new UsageError(ANALYST_VIDEO_USAGE);
  const frames = argOneOf(args, "frames", ["low", "med", "high", "none"] as const) ?? "med";
  const dir = out ? resolve(out) : runDirFor(undefined, `${slug(symbol)}-analyst-${runId()}`);
  const r = await analystVideoRun(url, dir, { symbol, lang: argValue(args, "lang"), frames });
  if (asJson) process.stdout.write(jsonLine(r));
  else process.stdout.write(`${readFileSync(r.instructions, "utf8")}\nrun: ${dir}\n`);
}

#!/usr/bin/env node
// ultrastock evals, run against the BUILT bundle (scripts/ultrastock.mjs) — the
// thing users install — never against the source.
//
// Each case is one instrument with a recorded fixture (assets/fixtures/<name>/,
// the raw HTTP answers its sources gave once):
//   mc-pa     a Euronext equity, answered in French (decimal commas, €, −)
//   nvda      a US equity from an unofficial source, answered with a table
//   btcusdt   a crypto pair, 24/7, closed daily bars only
//   cw8-full  a PEA world ETF at --depth full: ETF.md and the full-depth extras
//   research-mc-pa  LVMH's own H1 2026 releases, ingested as document evidence
//   research-strategy-fed-put  a strategy's literature: the NBER paper, its PDF, SSRN, OpenAlex's records
//   value-pt  a recorded crible screen through the value pipeline to VALUE.md
//   events-br a book exposed to Brazil and the US: the run-off just past, the Fed ahead
//   etf-propose-pea  `etf propose` for a PEA at risk 4: the convention, the picks, PROPOSAL.md
//   chart-ndx `chart NDX`: the Nasdaq-100's structure read (trend, swings, invalidation, stop, zones), CHART.md
//
// offline  replays the fixture: `analyze` must produce the expected evidence,
//          the case's `calc`s must register the expected ids, the good answer
//          must pass `check` and the bad one must fail it with exactly the
//          expected number of problems. Deterministic, no network — CI runs it.
// network  runs `analyze` live and asserts the same evidence keys exist and
//          that every source still answers in the shape the parsers expect.
//          Weekly, never gating a PR. A case that fails is tried again, then judged
//          (evals/canary.mjs): red at once when a source answers in another shape,
//          red for a silent one only after several runs in a row (--state <file>
//          keeps the count between runs).
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fold, judge } from "./canary.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const bundle = join(root, "scripts", "ultrastock.mjs");
const suite = process.argv.includes("--suite") ? process.argv[process.argv.indexOf("--suite") + 1] : "offline";
if (suite !== "offline" && suite !== "network") {
  console.error(`evals: --suite must be offline or network, not "${suite}"`);
  process.exit(2);
}
const stateFile = process.argv.includes("--state") ? process.argv[process.argv.indexOf("--state") + 1] : undefined;

// Never read or write the user's own state while evaluating.
const scratch = mkdtempSync(join(tmpdir(), "ultrastock-evals-"));
const env = {
  ...process.env,
  ULTRASTOCK_HOME: join(scratch, "home"),
  ULTRASTOCK_CACHE_DIR: join(scratch, "cache"),
  ULTRASTOCK_CODE_CHANNELS: "none",
  ULTRASTOCK_NO_CHART_PNG: "1",
};

/** Run the bundle; returns exit status and parsed JSON stdout. `home` gives a case a state directory of its own. */
function cli(args, home) {
  try {
    const out = execFileSync(process.execPath, [bundle, ...args, "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 5 * 60_000,
      env: home ? { ...env, ULTRASTOCK_HOME: home } : env,
    });
    return { status: 0, json: JSON.parse(out) };
  } catch (e) {
    let json;
    try {
      json = JSON.parse(e.stdout ?? "");
    } catch {
      /* not JSON: a usage error */
    }
    return { status: e.status ?? 1, json, stderr: String(e.stderr ?? "") };
  }
}

/** The network suite's results, one per case: `{ id, verdict, detail }`. */
const results = [];
/** Run a live case, once more when it fails, and judge what is left. */
const live = (id, args, wanted) => {
  let judged;
  for (let attempt = 0; attempt < 2 && judged?.verdict !== "ok"; attempt++) {
    const run = mkdtempSync(join(scratch, "live-"));
    const r = cli([...args, "--out", run, ...(attempt ? ["--refresh"] : [])]);
    const keys = (cli(["evidence", run]).json?.items ?? []).map((i) => i.key);
    judged = judge({ ...r, missing: wanted.filter((k) => !keys.some((x) => (k.endsWith(".") ? x.startsWith(k) : x === k))) });
  }
  results.push({ id, ...judged });
  console.log(`  ${judged.verdict.padEnd(11)} ${id}${judged.detail ? ` (${judged.detail})` : ""}`);
};

const NOTES = new Set(["inert", "unsourced"]);
let failed = 0;
let passed = 0;
const ok = (cond, what) => {
  if (cond) passed++;
  else failed++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${what}`);
};

for (const name of readdirSync(join(here, "cases")).sort()) {
  const dir = join(here, "cases", name);
  const spec = JSON.parse(readFileSync(join(dir, "case.json"), "utf8"));
  console.log(`${name} — ${spec.kind}`);
  const run = mkdtempSync(join(scratch, `${name}-`));
  const source = suite === "offline" ? ["--fixture", join(root, spec.fixture)] : [];
  if (spec.events || spec.morning) {
    // A book case: a small book set up in the eval's own home, then `events` (the calendar, the study and the impact)
    // or `morning` (the day's brief over the book and the names followed).
    if (suite !== "offline") continue;
    const [cmd, c] = spec.events ? ["events", spec.events] : ["morning", spec.morning];
    // Its own home: the book it sets up must not leak into the other cases' portfolio context.
    const home = mkdtempSync(join(scratch, `${name}-home-`));
    for (const step of c.setup ?? []) cli(step, home);
    const v = cli([cmd, ...c.args, "--out", run, ...source], home);
    ok(
      v.status === 0,
      `${cmd} ${c.args.join(" ")} (${v.status === 0 ? (spec.events ? `${v.json.ahead.length} ahead, ${v.json.past.length} past` : `${v.json.flags.length} flags`) : v.stderr.trim()})`,
    );
    if (v.status !== 0) continue;
    const ev = cli(["evidence", run], home);
    const keys = new Set((ev.json?.items ?? []).map((i) => i.key));
    ok((ev.json?.items ?? []).length >= spec.expect.evidenceMin, `at least ${spec.expect.evidenceMin} evidence items (got ${(ev.json?.items ?? []).length})`);
    const missing = spec.expect.keys.filter((k) => !keys.has(k));
    ok(missing.length === 0, `evidence keys present (${missing.length ? `missing ${missing.join(", ")}` : spec.expect.keys.join(", ")})`);
  } else if (spec.value) {
    // A value case: a recorded crible screen through hygiene, gates and ranking to VALUE.md.
    if (suite !== "offline") continue;
    const v = cli(["value", ...spec.value.args, "--out", run, ...source]);
    ok(v.status === 0, `value ${spec.value.args.join(" ")} (${v.status === 0 ? `${v.json.evidence} evidence` : v.stderr.trim()})`);
    if (v.status !== 0) continue;
    const ev = cli(["evidence", run]);
    const keys = new Set((ev.json?.items ?? []).map((i) => i.key));
    ok((ev.json?.items ?? []).length >= spec.expect.evidenceMin, `at least ${spec.expect.evidenceMin} evidence items (got ${(ev.json?.items ?? []).length})`);
    const missing = spec.expect.keys.filter((k) => !keys.has(k));
    ok(missing.length === 0, `evidence keys present (${missing.length ? `missing ${missing.join(", ")}` : spec.expect.keys.join(", ")})`);
    const absent = (spec.expect.files ?? []).filter((f) => !existsSync(join(run, f)));
    ok(absent.length === 0, `files written (${absent.length ? `missing ${absent.join(", ")}` : spec.expect.files.join(", ")})`);
  } else if (spec.etf) {
    // An etf case: an `etf` subcommand that writes into the run (propose → PROPOSAL.md, TARGETS.json).
    if (suite !== "offline") continue;
    const e = cli(["etf", ...spec.etf.args, "--out", run, ...source]);
    ok(e.status === 0, `etf ${spec.etf.args.join(" ")} (${e.status === 0 ? `${e.json.evidence} evidence` : e.stderr.trim()})`);
    if (e.status !== 0) continue;
    const ev = cli(["evidence", run]);
    const keys = new Set((ev.json?.items ?? []).map((i) => i.key));
    ok((ev.json?.items ?? []).length >= spec.expect.evidenceMin, `at least ${spec.expect.evidenceMin} evidence items (got ${(ev.json?.items ?? []).length})`);
    const missing = spec.expect.keys.filter((k) => !keys.has(k));
    ok(missing.length === 0, `evidence keys present (${missing.length ? `missing ${missing.join(", ")}` : spec.expect.keys.join(", ")})`);
    const absent = (spec.expect.files ?? []).filter((f) => !existsSync(join(run, f)));
    ok(absent.length === 0, `files written (${absent.length ? `missing ${absent.join(", ")}` : spec.expect.files.join(", ")})`);
    if (e.json.targets) {
      const sum = Object.values(e.json.targets).reduce((a, b) => a + b, 0);
      ok(sum === 100, `the targets sum to 100 % (got ${sum})`);
    }
  } else if (spec.chart) {
    // A chart case: `chart` reads the structure, registers it and draws it into the run.
    if (suite !== "offline") continue;
    const c = cli(["chart", ...spec.chart.args, "--out", run, ...source]);
    ok(
      c.status === 0,
      `chart ${spec.chart.args.join(" ")} (${c.status === 0 ? `${c.json.evidence} evidence, trend ${c.json.trend}, as of ${c.json.asOf}` : c.stderr.trim()})`,
    );
    if (c.status !== 0) continue;
    const ev = cli(["evidence", run]);
    const keys = new Set((ev.json?.items ?? []).map((i) => i.key));
    ok((ev.json?.items ?? []).length >= spec.expect.evidenceMin, `at least ${spec.expect.evidenceMin} evidence items (got ${(ev.json?.items ?? []).length})`);
    const missing = spec.expect.keys.filter((k) => !keys.has(k));
    ok(missing.length === 0, `evidence keys present (${missing.length ? `missing ${missing.join(", ")}` : spec.expect.keys.join(", ")})`);
    const absent = (spec.expect.files ?? []).filter((f) => !existsSync(join(run, f)));
    ok(absent.length === 0, `files written (${absent.length ? `missing ${absent.join(", ")}` : spec.expect.files.join(", ")})`);
  } else if (spec.research) {
    // A research case: the worklist, then the recorded pages compiled into document evidence.
    if (suite !== "offline") continue;
    const plan = cli([
      "research",
      spec.research.subject,
      ...(spec.research.kind ? ["--kind", spec.research.kind] : []),
      ...(spec.research.focus ? ["--focus", spec.research.focus] : []),
      "--out",
      run,
      ...source,
    ]);
    ok(
      plan.status === 0 && plan.json?.angles?.length > 0,
      `research ${spec.research.subject} worklist (${plan.status === 0 ? `${plan.json.angles.length} angles` : plan.stderr.trim()})`,
    );
    const ingest = cli(["research", "--out", run, "--web-results", join(dir, spec.research.webResults), ...source]);
    ok(
      ingest.status === 0 && ingest.json?.total === spec.expect.documents,
      `research ingests ${spec.expect.documents} documents (${ingest.status === 0 ? `${ingest.json.total} kept, ${ingest.json.dropped.length} dropped` : ingest.stderr.trim()})`,
    );
    const ev = cli(["evidence", run]);
    const keys = new Set((ev.json?.items ?? []).map((i) => i.key));
    ok((ev.json?.items ?? []).length >= spec.expect.evidenceMin, `at least ${spec.expect.evidenceMin} evidence items (got ${(ev.json?.items ?? []).length})`);
    const missing = spec.expect.keys.filter((k) => !keys.has(k));
    ok(missing.length === 0, `evidence keys present (${missing.length ? `missing ${missing.join(", ")}` : spec.expect.keys.join(", ")})`);
    for (const c of spec.calcs) {
      const r = cli(["calc", run, c.figure, "--from", c.from, "--label", c.label]);
      ok(r.status === 0 && r.json?.id === c.expectId, `calc --from ${c.from} "${c.figure}" → ${c.expectId} (got ${r.json?.id ?? r.stderr.trim()})`);
    }
  } else {
    if (suite === "network") {
      live(`analyze ${spec.symbol}`, ["analyze", spec.symbol, "--depth", spec.depth ?? "quick"], spec.expect.keys);
      continue;
    }
    const a = cli(["analyze", spec.symbol, "--depth", spec.depth ?? "quick", "--out", run, ...source]);
    ok(a.status === 0, `analyze ${spec.symbol} (${a.status === 0 ? `${a.json.evidence} evidence, as of ${a.json.asOf}` : a.stderr.trim()})`);
    if (a.status !== 0) continue;
    ok(a.json.evidence >= spec.expect.evidenceMin, `at least ${spec.expect.evidenceMin} evidence items (got ${a.json.evidence})`);
    const ev = cli(["evidence", run]);
    const keys = new Set((ev.json?.items ?? []).map((i) => i.key));
    const missing = spec.expect.keys.filter((k) => !keys.has(k));
    ok(missing.length === 0, `evidence keys present (${missing.length ? `missing ${missing.join(", ")}` : spec.expect.keys.join(", ")})`);

    for (const c of spec.calcs) {
      const r = cli(["calc", run, c.formula, "--label", c.label, ...(c.unit ? ["--unit", c.unit] : [])]);
      ok(r.status === 0 && r.json?.id === c.expectId, `calc ${c.formula} → ${c.expectId} (got ${r.json?.id ?? r.stderr.trim()})`);
    }
  }
  const good = cli(["check", run, join(dir, "answer.good.md")]);
  const goodFails = (good.json?.problems ?? []).filter((p) => !NOTES.has(p.kind));
  ok(good.status === 0 && goodFails.length === spec.answers.good, `good answer passes check (${goodFails.map((p) => p.message).join("; ") || "clean"})`);
  const bad = cli(["check", run, join(dir, "answer.bad.md")]);
  const badFails = (bad.json?.problems ?? []).filter((p) => !NOTES.has(p.kind));
  ok(
    bad.status === 1 && badFails.length === spec.answers.bad,
    `bad answer fails check with ${spec.answers.bad} problems (got ${badFails.length}${badFails.length !== spec.answers.bad ? `: ${badFails.map((p) => p.message).join("; ")}` : ""})`,
  );
}

if (suite === "offline") {
  // The safety contracts: what must be refused, whatever the agent asks.
  console.log("guards — refusals that never need the network");
  cli(["profile", "init", "--jurisdiction", "FR"]);
  const poly = cli(["predict", "polymarket", "election"]);
  ok(poly.status !== 0 && /BLOCKED_JURISDICTION/.test(poly.stderr), "Polymarket is refused for a French resident (BLOCKED_JURISDICTION), before any request");
  // PRIIPs: a US-domiciled ETF has no KID for an EU retail investor — the plan's risk gate blocks it.
  cli(["portfolio", "deposit", "cto", "20000", "--book", "paper", "--date", "2026-01-02"]);
  const usEtf = cli(["plan", "URTH", "--account", "cto", "--fixture", join(root, "assets", "fixtures", "etf-plan-urth")]);
  ok(
    usEtf.status === 0 &&
      usEtf.json?.order?.domicile === "US" &&
      usEtf.json?.verdict === "reject" &&
      (usEtf.json?.gate?.checks ?? []).some((c) => c.code === "PRIIPS" && c.status === "block"),
    `a US-domiciled ETF (URTH) is blocked for a French resident (PRIIPS, domicile ${usEtf.json?.order?.domicile ?? usEtf.stderr?.trim()})`,
  );
  const noKey = cli(["broker", "submit", "t-20260101000000-deadbeef", "--venue", "kraken", "--env", "live"]);
  ok(noKey.status !== 0, "broker submit on an unknown ticket is refused");
  const loosen = cli(["broker", "limits", "set", "--max-order", "100000", "--max-daily", "100000"]);
  ok(
    loosen.status === 0 && loosen.json?.applied === false && /approval code/.test(loosen.json?.reason ?? ""),
    "loosening the live limits without an approval code is refused",
  );
  const tighten = cli(["broker", "limits", "set", "--max-order", "100", "--max-daily", "200"]);
  ok(tighten.status === 0 && tighten.json?.applied === true, "tightening the live limits applies at once");
  const code = cli(["broker", "code", "limits", "--max-order", "500"]);
  ok(!JSON.stringify(code.json ?? {}).match(/\b\d{6}\b/) && !/\b\d{6}\b/.test(code.stderr ?? ""), "an approval code never appears in the command's output");

  // An agent calls tools in parallel: eight `calc` on one run at once must each get an id of their own, and keep it.
  console.log("concurrency — one run, several writers");
  const shared = mkdtempSync(join(scratch, "shared-"));
  cli(["analyze", "BTCUSDT", "--fixture", join(root, "assets", "fixtures", "btcusdt"), "--out", shared]);
  const before = (cli(["evidence", shared]).json?.items ?? []).length;
  const calcs = await Promise.all(
    Array.from(
      { length: 8 },
      (_, k) =>
        new Promise((done) =>
          execFile(process.execPath, [bundle, "calc", shared, `E1 * ${k + 2}`, "--label", `times ${k + 2}`, "--json"], { env }, (err, stdout) => {
            try {
              done(err ? {} : JSON.parse(stdout));
            } catch {
              done({});
            }
          }),
        ),
    ),
  );
  const items = cli(["evidence", shared]).json?.items ?? [];
  const kept = calcs.filter((c, k) => items.some((i) => i.id === c.id && i.formula === `E1 * ${k + 2}`)).length;
  ok(
    new Set(calcs.map((c) => c.id)).size === 8 && items.length === before + 8 && kept === 8,
    `8 parallel calc on one run: 8 ids of their own, each still holding its figure (${new Set(calcs.map((c) => c.id)).size} ids, ${items.length - before} items, ${kept} kept)`,
  );
}

if (suite === "network") {
  console.log("sources — one live call per family");
  const { checks } = JSON.parse(readFileSync(join(here, "sources.json"), "utf8"));
  for (const c of checks) live(c.args.join(" "), c.args, c.keys);

  let previous;
  try {
    previous = JSON.parse(readFileSync(stateFile, "utf8"));
  } catch {
    // no state yet: the count starts here
  }
  const verdict = fold(previous, results);
  if (stateFile) writeFileSync(stateFile, `${JSON.stringify({ missed: verdict.missed }, null, 2)}\n`);
  console.log(`\nevals (network): ${results.filter((r) => r.verdict === "ok").length} of ${results.length} answered as expected`);
  for (const f of verdict.findings) console.log(`RED ${f}`);
  process.exit(verdict.red ? 1 : 0);
}

console.log(`\nevals (${suite}): ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

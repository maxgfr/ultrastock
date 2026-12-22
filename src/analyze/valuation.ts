// `valuation <symbol>`: what the business is, what it earns, and what the price
// assumes — from filings first. Every input and every output is an [E#]:
// statements (SEC XBRL or ESEF, gaps filled by crible), the price, the
// risk-free rate and the beta; then quality, the three accounting scores,
// multiples, a three-scenario DCF, the growth the price implies, and the
// margin of safety. Assumptions (equity risk premium, terminal growth,
// scenario weights) are parameters, printed, never hidden.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { annualizedVol } from "../analytics/indicators.js";
import { relativeTo, simpleReturns } from "../analytics/performance.js";
import { altmanZ, beneishM, capm, dcf, multiples, piotroski, qualityMetrics, reverseDcf, type Score, scenarioValue } from "../analytics/fundamentals.js";
import { fillGaps, growthOf, periodsFromCrible, periodsFromFilingEvidence, type SourcedPeriod } from "../analytics/statements.js";
import { registerDatasets } from "../core/datasets.js";
import { type EvidenceItem, EvidenceStore, formatEvidence } from "../core/evidence.js";
import { clockNow } from "../core/net.js";
import { writeArtifact } from "../engine.js";
import { cribleCompany, cribleStaleWarning } from "../providers/external/crible.js";
import { esefFundamentals } from "../providers/fundamentals/esef.js";
import { secFundamentals } from "../providers/fundamentals/sec.js";
import { ecbYieldCurve } from "../providers/macro/ecb.js";
import { treasuryCurve } from "../providers/macro/treasury.js";
import { referenceRates } from "./portfolio/book.js";
import { getHistory, getQuote, getSplits, resolveSymbol } from "../providers/router.js";
import { benchmarkNote, chooseBenchmark, listingConvention } from "./benchmark.js";

export interface ValuationOptions {
  /** Equity risk premium for CAPM (default 5 %). */
  erp?: number;
  terminalGrowth?: number;
  /** Explicit DCF years (default 5). */
  years?: number;
  now?: Date;
  /**
   * An already-open register to write into (the caller saves nothing itself):
   * several valuations then run one after the other on one run without a
   * last-writer-wins on evidence.json. Default: open the register at `dir`.
   */
  store?: EvidenceStore;
  /** Where the write-up goes, relative to `dir` (default VALUATION.md). */
  artifact?: string;
}

export interface ValuationResult {
  dir: string;
  symbol: string;
  currency: string;
  evidence: number;
  piotroski?: number;
  altman?: string;
  beneish?: string;
  fairValue?: number;
  marginOfSafety?: number;
  impliedGrowth?: number;
  notes: string[];
}

const clip = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** The currency a crible period reports in (`reporting_currency`), when crible knows it. */
export function reportingCurrencyOf(period: Record<string, unknown>): string | undefined {
  const r = period.reporting_currency;
  return typeof r === "string" && /^[A-Z]{3}$/.test(r.trim().toUpperCase()) ? r.trim().toUpperCase() : undefined;
}

/**
 * The currencies a filing's statements are in: the units of the evidence behind the periods' monetary fields
 * ("USD", "EUR/shares" → the currency; "shares" is none). One for a consistent filing.
 */
export function statementCurrencies(periods: readonly SourcedPeriod[], items: readonly EvidenceItem[]): string[] {
  const used = new Set(periods.flatMap((p) => Object.values(p.ids)));
  const found = new Set<string>();
  for (const it of items) {
    const unit = used.has(it.id) ? it.unit?.split("/")[0] : undefined;
    if (unit && /^[A-Z]{3}$/.test(unit)) found.add(unit);
  }
  return [...found];
}

export async function valuationRun(raw: string, dir: string, opts: ValuationOptions = {}): Promise<ValuationResult> {
  const now = opts.now ?? clockNow();
  const notes: string[] = [];
  const resolved = await resolveSymbol(raw);
  const inst = resolved.instrument;
  const sym = inst.symbol;
  const quoteCcy = inst.currency;
  /** The currency every per-share figure is computed in: the statements' (the filing's, else crible's reporting currency), else the quote's. */
  let ccy = quoteCcy;
  const store = opts.store ?? EvidenceStore.open(dir, { subject: sym, createdAt: now.toISOString() });
  const reg = (ds: Parameters<typeof registerDatasets>[1]) => registerDatasets(store, ds);

  // Price.
  const q = await getQuote(resolved, now);
  let priceId = store.add({ key: `${sym}.quote.price`, label: `${sym} latest price`, value: q.price, unit: quoteCcy, ...q.provenance, asOf: q.at });
  let price = q.price;
  store.save();

  // Statements: the filing, then crible to fill gaps.
  let periods: SourcedPeriod[] = [];
  try {
    const ds =
      inst.market === "us"
        ? await secFundamentals(sym, { years: 5, quarters: 0 })
        : inst.isin
          ? await esefFundamentals(inst.isin, { subject: sym })
          : undefined;
    if (ds) {
      reg([ds]);
      periods = periodsFromFilingEvidence(store.items, sym);
    } else notes.push("no official filing source for this listing: statements come from crible");
  } catch (e) {
    notes.push(`filings unavailable (${(e as Error).message})`);
  }
  let rows: Array<Record<string, unknown>> = [];
  try {
    const c = await cribleCompany(sym);
    rows = Array.isArray(c?.periods) ? (c!.periods as Array<Record<string, unknown>>) : [];
    const stale = rows.length ? await cribleStaleWarning() : undefined;
    if (stale) notes.push(stale);
  } catch (e) {
    notes.push(`crible unavailable (${(e as Error).message})`);
  }
  /**
   * Statements in `rep`, a price quoted in another currency: the price is converted at the reference rate and every
   * per-share figure is computed in `rep`. Without a rate the valuation is refused — a price is never divided by
   * statements in another currency.
   */
  const priceInto = async (rep: string) => {
    const fx = await referenceRates([quoteCcy, rep], "EUR");
    const perEur = (c: string) => (c === "EUR" ? 1 : fx.rates[c] ? 1 / fx.rates[c]! : undefined);
    const [a, b] = [perEur(quoteCcy), perEur(rep)];
    if (a === undefined || b === undefined)
      throw new Error(`${sym}: statements in ${rep}, price in ${quoteCcy}, and no ${quoteCcy}/${rep} rate to compare them — not valued`);
    const fxIds = registerDatasets(store, fx.datasets).flatMap((r) =>
      r.items.filter((i) => [quoteCcy, rep].some((c) => i.key === `EUR.fx.${c}`)).map((i) => i.id),
    );
    price = Number(((q.price * b) / a).toPrecision(10));
    priceId = store.addDerived(
      `${sym}.quote.price.${rep}`,
      `${sym} latest price converted to ${rep}, the statements' currency`,
      price,
      rep,
      [priceId, ...fxIds],
      `price (${quoteCcy}) × (${rep} per EUR) / (${quoteCcy} per EUR)`,
    );
    ccy = rep;
    notes.push(
      ...fx.notes,
      `${sym} reports in ${rep} and trades in ${quoteCcy}: the price is converted to ${rep} [${priceId}] and every per-share figure is in ${rep}`,
    );
  };
  // Outside the try blocks above: a missing rate fails the valuation, it never compares a CNY value with an HKD price.
  const rep = rows.length ? reportingCurrencyOf(rows[0]!) : undefined;
  if (periods.length) {
    // A filing keeps the issuer's reporting currency (an ESEF report of a Paris listing may be in USD): its
    // statements are in the unit they were registered with, whatever the listing trades in.
    const filed = statementCurrencies(periods, store.items);
    if (filed.length > 1) throw new Error(`${sym}: the filing's statements are in ${filed.join(" and ")} — figures in more than one currency are not valued`);
    const own = filed[0] ?? quoteCcy;
    if (rows.length && (rep ? rep !== own : own !== quoteCcy)) {
      notes.push(
        rep
          ? `crible holds ${sym}'s statements in ${rep}, the filing reports in ${own}: crible is not used to fill what the filing did not tag`
          : `crible gives no reporting currency for ${sym}'s statements and the filing reports in ${own}, not in ${quoteCcy}, the quote's: crible is not used to fill what the filing did not tag`,
      );
      rows = [];
    }
    if (own !== quoteCcy) await priceInto(own);
  } else if (rows.length) {
    // Statements from crible alone: in its reporting currency, which may not be the quote's (a Hong Kong line reporting in CNY).
    if (!rep) {
      if (inst.market === "world")
        notes.push(
          `crible gives no reporting currency for ${sym}'s statements: they are taken to be in ${quoteCcy}, the quote's — check the annual report before using the DCF`,
        );
    } else if (rep !== quoteCcy) await priceInto(rep);
  }
  if (rows.length) {
    const fetchedAt = now.toISOString();
    const criblePeriods = periodsFromCrible(rows.slice(0, 6), (col, period, value) =>
      store.add({
        key: `${sym}.crible.${col}.${period}`,
        label: `${sym} ${col.replace(/_/g, " ")} (period ending ${period}, crible)`,
        value,
        unit: /shares/.test(col) ? "shares" : ccy,
        source: "crible",
        fetchedAt,
        asOf: period,
        delay: "filing",
        official: false,
      }),
    );
    const before = periods.length;
    periods = fillGaps(periods, criblePeriods);
    const filled = periods.reduce((s, p) => s + p.filled.length, 0);
    if (filled)
      notes.push(
        `${filled} field(s) the filing did not tag were filled from crible (unofficial aggregate)${before ? "" : " — all statements come from crible"}`,
      );
  }
  store.save();
  if (!periods[0]) {
    const why = notes.filter((n) => /unavailable|no official filing source/.test(n));
    throw new Error(`${sym} is not valued: no financial statements could be read${why.length ? ` — ${why.join("; ")}` : ""}`);
  }

  const latest = periods[0];
  // A split after the share count was reported: today's price is per new share, the count and the EPS are per old one.
  const sharesAsOf = store.items.find((i) => i.id === latest.ids.sharesOutstanding)?.asOf?.slice(0, 10) ?? latest.period.end;
  try {
    const splits = await getSplits(inst, sharesAsOf, now);
    if (splits.length) {
      const list = splits.map((s) => `${s.numerator}:${s.denominator} on ${s.date}`).join(", ");
      periods = [{ ...latest, period: { ...latest.period, sharesOutstanding: undefined, eps: undefined } }, ...periods.slice(1)];
      notes.push(
        `${sym} split its shares (${list}) after the share count of the statements (${sharesAsOf}): the price is per new share, so no multiple and no value per share is given until a filing states the new count`,
      );
    }
  } catch (e) {
    notes.push(
      `splits since ${sharesAsOf} not checked (${(e as Error).message.split("\n")[0]}): a split after that date would put every multiple out by its ratio`,
    );
  }
  const months = Math.round((now.getTime() - Date.parse(`${latest.period.end}T00:00:00Z`)) / (30.44 * 86_400_000));
  if (months >= 6)
    notes.push(
      `the multiples set today's price against the fiscal year ended ${latest.period.end}, ${months} months ago — not the last twelve months: \`fundamentals ${sym}\` has the quarters since`,
    );

  // Discount rate: risk-free (10-year government), beta against a benchmark, CAPM.
  const erp = opts.erp ?? 0.05;
  const g = opts.terminalGrowth ?? 0.02;
  let rf: number | undefined;
  let rfId: string | undefined;
  try {
    const curve = ccy === "USD" ? await treasuryCurve(now) : await ecbYieldCurve(["10Y"]);
    if (ccy !== "USD" && ccy !== "EUR")
      notes.push(
        `no ${ccy} risk-free curve here: the euro area AAA 10-year stands in — ${ccy} cash flows discounted at a euro rate leave out the inflation and country-risk gap, so read the DCF as indicative`,
      );
    // This curve's own 10-year point: a shared register may already hold the other currency's.
    const tenItem = reg([curve])[0]?.items.find((i) => /\.(ust|aaa)\.10Y$/.test(i.key) && typeof i.value === "number");
    if (tenItem) {
      rf = (tenItem.value as number) / 100;
      rfId = tenItem.id;
    }
  } catch (e) {
    notes.push(`risk-free rate unavailable (${(e as Error).message}) — 3 % assumed`);
  }
  rf ??= 0.03;
  // The beta's benchmark: the profile's, else the convention — SPY for a US listing, the CAC 40 for Paris (XPAR), CW8.PA otherwise.
  const benchChoice = chooseBenchmark(listingConvention(inst.market === "us" ? "us" : "other", inst.mic === "XPAR" ? "XPAR" : undefined))!;
  const benchSym = benchChoice.symbol;
  notes.push(`${benchmarkNote(benchChoice)} (for the beta)`);
  let beta = 1;
  let betaId: string | undefined;
  try {
    const from = new Date(now.getTime() - 729 * 86_400_000);
    const [a, b] = await Promise.all([getHistory(resolved, { from, to: now }), getHistory(await resolveSymbol(benchSym), { from, to: now })]);
    const bm = new Map(b.bars.map((x) => [x.date, x.close]));
    const aligned = a.bars.filter((x) => bm.has(x.date));
    const rel = relativeTo(simpleReturns(aligned.map((x) => x.close)), simpleReturns(aligned.map((x) => bm.get(x.date)!)), 252);
    beta = rel.beta;
    betaId = store.add({
      key: `${sym}.beta.${benchSym}`,
      label: `${sym} beta vs ${benchSym} (2 years, daily)`,
      value: Number(beta.toFixed(4)),
      unit: "x",
      ...a.provenance,
      asOf: aligned[aligned.length - 1]?.date,
      formula: "cov(r, r_bench) / var(r_bench) on aligned daily simple returns",
    });
    store.add({
      key: `${sym}.vol2y`,
      label: `${sym} annualised volatility (2 years)`,
      value: Number(
        (
          (annualizedVol(
            aligned.map((x) => x.close),
            252,
          ) ?? 0) * 100
        ).toFixed(4),
      ),
      unit: "%",
      ...a.provenance,
      asOf: aligned[aligned.length - 1]?.date,
    });
  } catch (e) {
    notes.push(`beta unavailable (${(e as Error).message}) — 1.0 assumed`);
  }

  const out = computeValuation(store, { sym, ccy, price, priceId, periods, rf, rfId, beta, betaId, erp, g, years: opts.years ?? 5, notes });
  const cur = periods[0]!;
  mkdirSync(dir, { recursive: true });
  store.save();
  const lines = [
    `# ${sym}${inst.name ? ` — ${inst.name}` : ""} — valuation`,
    "",
    `Statements: latest fiscal year ending ${cur.period.end}${cur.filled.length ? ` (${cur.filled.length} field(s) from crible)` : ""}. Price ${q.price} ${quoteCcy}${ccy !== quoteCcy ? ` (${price} ${ccy})` : ""} as of ${q.at}. Assumptions: ERP ${(erp * 100).toFixed(1)} %, terminal growth ${(g * 100).toFixed(1)} %, scenario weights 25/50/25.`,
    "",
  ];
  // A shared register holds other symbols too: list this one's figures (and the rate it used).
  const own = (key: string) => key.startsWith(`${sym}.`);
  const section = (title: string, re: RegExp) => {
    const items = store.items.filter((i) => re.test(i.key) && (own(i.key) || i.id === rfId));
    if (items.length)
      lines.push(`## ${title}`, "", ...items.map((i) => `- ${formatEvidence(i)}${i.formula && i.source === "ultrastock" ? ` — ${i.formula}` : ""}`), "");
  };
  section("Scores", new RegExp(`^${sym.replace(/\./g, "\\.")}\\.score\\.`));
  section("Quality", /\.quality\./);
  section("Multiples", /\.mult\./);
  section("Discount rate", /\.(coe|beta\.|vol2y)|\.(ust|aaa)\.10Y$/);
  section("DCF", /\.dcf\./);
  if (notes.length) lines.push("## Notes", "", ...notes.map((n) => `- ${n}`), "");
  const artifact = join(dir, opts.artifact ?? "VALUATION.md");
  mkdirSync(dirname(artifact), { recursive: true });
  writeArtifact(artifact, `${lines.join("\n")}\n`);
  return { dir, symbol: sym, currency: ccy, evidence: store.items.length, ...out, notes };
}

export interface ValuationContext {
  sym: string;
  ccy: string;
  price: number;
  priceId: string;
  /** Newest first. */
  periods: SourcedPeriod[];
  rf: number;
  rfId?: string;
  beta: number;
  betaId?: string;
  erp: number;
  g: number;
  years: number;
  notes: string[];
}

const COMPONENT_UNITS: Record<string, string> = { eq_offer: "shares" };
/** The score components that hold an amount, not a ratio. */
const AMOUNT_COMPONENTS: ReadonlySet<string> = new Set(["cfo", "accrual"]);

/** The computation, on inputs already registered in `store`: scores, quality, multiples, CAPM, DCF. Pure but for writing evidence. */
export function computeValuation(
  store: EvidenceStore,
  ctx: ValuationContext,
): { piotroski?: number; altman?: string; beneish?: string; fairValue?: number; marginOfSafety?: number; impliedGrowth?: number } {
  const { sym, ccy, price, priceId, periods, rf, rfId, beta, betaId, erp, g, notes } = ctx;
  const opts = { years: ctx.years };
  const cur = periods[0]!;
  const prev = periods[1];
  const ids = (sp: SourcedPeriod | undefined, ...fields: Array<keyof SourcedPeriod["ids"]>) => fields.map((f) => sp?.ids[f]).filter((x): x is string => !!x);
  const yr = cur.period.end.slice(0, 4);
  // Scores, each with its components.
  const addScore = (key: string, s: Score, inputs: string[]) => {
    if (!Number.isFinite(s.value)) {
      notes.push(`${s.name}: ${s.verdict} (${s.computed} component(s) computable)`);
      return;
    }
    store.addDerived(
      `${sym}.score.${key}`,
      `${sym} ${s.name} (FY${yr}${s.computed < s.components.length ? `, ${s.computed} of ${s.components.length} criteria computable` : ""})`,
      s.value,
      "score",
      inputs,
      `${s.name}: ${s.verdict}`,
    );
    store.addDerived(`${sym}.score.${key}.verdict`, `${sym} ${s.name} verdict`, s.verdict, undefined, inputs, s.components.map((c) => c.reason).join("; "));
    for (const c of s.components)
      if (c.value !== undefined)
        store.addDerived(
          `${sym}.score.${key}.${c.id}`,
          `${sym} ${s.name}: ${c.label}`,
          c.value,
          COMPONENT_UNITS[c.id] ?? (AMOUNT_COMPONENTS.has(c.id) ? ccy : "ratio"),
          inputs,
          c.reason,
        );
  };
  const all = (sp?: SourcedPeriod) => (sp ? (Object.values(sp.ids) as string[]) : []);
  // The year before `prev` gives the paper's beginning-of-year assets for ROA and asset turnover.
  const prior = periods[2];
  const pio = prev ? piotroski(cur.period, prev.period, prior?.period) : undefined;
  if (pio) addScore("piotroski", pio, [...all(cur), ...all(prev), ...ids(prior, "totalAssets")]);
  const shares = cur.period.sharesOutstanding;
  const mcap = shares ? price * shares : undefined;
  const alt = altmanZ(cur.period, mcap, "non-manufacturer");
  addScore("altman", alt, [...all(cur), priceId]);
  const ben = prev ? beneishM(cur.period, prev.period) : undefined;
  if (ben) {
    addScore("beneish", ben, [...all(cur), ...all(prev)]);
    const sgi = ben.components.find((c) => c.id === "sgi")?.value;
    if (sgi !== undefined && sgi > 1.3 && ben.value > -1.78)
      notes.push(
        `Beneish M is pushed up by sales growth alone (SGI ${sgi.toFixed(2)}): a fast grower often trips it — read the other indices before suspecting the accounts`,
      );
  }

  // Quality and multiples.
  const qm = qualityMetrics(cur.period);
  // Both change what "net debt" and "EV" mean, and neither shows in the figure.
  const withDebt = "the net debt, the enterprise value and every multiple on it";
  if (qm.netDebt !== undefined && cur.period.cash === undefined)
    notes.push(`${sym}: no cash figure in the statements — ${withDebt} count the cash as zero, so they are overstated by it`);
  if (qm.netDebt !== undefined && cur.period.totalDebt === undefined)
    notes.push(`${sym}: no total debt in the statements — ${withDebt} count the long-term debt only, so they are understated by the short-term part`);
  const qLabels: Record<string, [string, string]> = {
    grossMargin: ["gross margin", "ratio"],
    operatingMargin: ["operating margin", "ratio"],
    netMargin: ["net margin", "ratio"],
    fcf: ["free cash flow", ccy],
    fcfMargin: ["FCF margin", "ratio"],
    fcfAfterSbc: ["FCF after share-based compensation", ccy],
    cashConversion: ["FCF / net income", "ratio"],
    roe: ["return on equity", "ratio"],
    roa: ["return on assets", "ratio"],
    roic: ["return on invested capital", "ratio"],
    netDebt: ["net debt (total debt − cash and equivalents; other financial investments not deducted)", ccy],
    netDebtToEbitda: ["net debt / EBITDA", "x"],
    interestCoverage: ["interest coverage (EBIT / interest)", "x"],
    currentRatio: ["current ratio", "x"],
    accrualRatio: ["Sloan accrual ratio", "ratio"],
    payoutRatio: ["dividend payout ratio", "ratio"],
    dividendCover: ["FCF / dividends", "x"],
  };
  for (const [k, v] of Object.entries(qm))
    if (typeof v === "number" && Number.isFinite(v))
      store.addDerived(`${sym}.quality.${k}`, `${sym} ${qLabels[k]?.[0] ?? k} (FY${yr})`, v, qLabels[k]?.[1], all(cur), k);
  // Diluted EPS × the share count should be close to the net income. When it is not — a split since the annual report, an
  // ADR's ratio, several share classes — the EPS is not per the share that is priced, and no P/E is better than that one.
  const perShare = cur.period.netIncome !== undefined && shares ? cur.period.netIncome / shares : undefined;
  const eps = cur.period.eps;
  const mismatch = eps && perShare ? perShare / eps : 1;
  if (mismatch < 0.6 || mismatch > 1.6)
    notes.push(
      `EPS of ${eps} and net income per share outstanding of ${perShare!.toFixed(2)} disagree (a split since the annual report, an ADR ratio or several share classes): no P/E, PEG or Graham number is given`,
    );
  const comparable = mismatch >= 0.6 && mismatch <= 1.6;
  const m = multiples(cur.period, price, { epsGrowthPct: (growthOf(periods, "eps") ?? Number.NaN) * 100 || undefined });
  if (m) {
    const mLabels: Record<string, [string, string]> = {
      marketCap: ["market capitalisation", ccy],
      enterpriseValue: ["enterprise value", ccy],
      pe: ["P/E", "x"],
      pb: ["price / book", "x"],
      ps: ["price / sales", "x"],
      evToEbitda: ["EV / EBITDA", "x"],
      evToEbit: ["EV / EBIT", "x"],
      evToFcf: ["EV / FCF", "x"],
      fcfYield: ["FCF yield", "ratio"],
      earningsYield: ["earnings yield (EBIT / EV)", "ratio"],
      dividendYield: ["dividend yield", "ratio"],
      grahamNumber: ["Graham number", ccy],
      peg: ["PEG", "x"],
    };
    for (const [k, v] of Object.entries(m))
      if (typeof v === "number" && Number.isFinite(v) && (comparable || !["pe", "peg", "grahamNumber"].includes(k)))
        store.addDerived(
          `${sym}.mult.${k}`,
          `${sym} ${mLabels[k]?.[0] ?? k} at ${price} ${ccy}${k === "marketCap" ? "" : `, fiscal year ended ${cur.period.end}`}`,
          v,
          mLabels[k]?.[1],
          [priceId, ...all(cur)],
          k,
        );
  }

  const betaUsed = clip(beta, 0.6, 2);
  const coe = capm(rf, betaUsed, erp);
  const coeId = store.addDerived(
    `${sym}.coe`,
    `${sym} cost of equity (CAPM, beta ${betaUsed.toFixed(2)}, ERP ${(erp * 100).toFixed(1)} %)`,
    coe * 100,
    "%",
    [rfId, betaId].filter((x): x is string => !!x),
    `rf + beta × ERP, beta clipped to [0.6, 2], ERP ${erp} (a parameter — Damodaran publishes a monthly implied ERP: verify it)`,
  );

  // Three-scenario DCF on free cash flow to equity, discounted at the cost of equity.
  let fairValue: number | undefined;
  let mos: number | undefined;
  let implied: number | undefined;
  const fcf = qm.fcf;
  if (fcf !== undefined && fcf > 0 && shares && coe > g + 0.01) {
    const hist = growthOf(periods, "revenue", 3) ?? 0.03;
    const base = clip(hist, -0.05, 0.2);
    if (hist !== base)
      notes.push(
        `3-year revenue growth of ${(hist * 100).toFixed(1)} % capped at ${(base * 100).toFixed(1)} % for the base case — the bull case and the reverse DCF show what more growth is worth`,
      );
    const years = opts.years ?? 5;
    const fade = (start: number) => Array.from({ length: years }, (_, i) => start + ((g - start) * i) / years);
    const inputs = [
      ...ids(cur, "operatingCashFlow", "capex", "sharesOutstanding", "revenue"),
      ...ids(periods[3] ?? periods[periods.length - 1], "revenue"),
      coeId,
    ];
    const scen = [
      { name: "bear", probability: 0.25, growth: clip(base / 2 - 0.02, -0.1, 0.1) },
      { name: "base", probability: 0.5, growth: base },
      { name: "bull", probability: 0.25, growth: clip(base * 1.5 + 0.01, -0.05, 0.35) },
    ];
    const values = scen.map((s) => {
      const r = dcf({ baseCashFlow: fcf, growth: fade(s.growth), terminalGrowth: g, discountRate: coe, netDebt: 0, shares, equityBased: true });
      store.addDerived(
        `${sym}.dcf.${s.name}`,
        `${sym} DCF value per share — ${s.name} (start growth ${(s.growth * 100).toFixed(1)} %, fading to ${(g * 100).toFixed(1)} % over ${years} years)`,
        r.perShare,
        ccy,
        inputs,
        `FCF ${fcf} grown, discounted at ${(coe * 100).toFixed(2)} %, terminal ${(g * 100).toFixed(1)} %; terminal value is ${(r.terminalShare * 100).toFixed(0)} % of the total`,
      );
      return { name: s.name, probability: s.probability, perShare: r.perShare, terminalShare: r.terminalShare };
    });
    const sv = scenarioValue(values, price);
    fairValue = sv.expected;
    mos = sv.marginOfSafety;
    store.addDerived(
      `${sym}.dcf.expected`,
      `${sym} probability-weighted DCF value per share (25/50/25)`,
      sv.expected,
      ccy,
      inputs,
      "0.25 × bear + 0.5 × base + 0.25 × bull",
    );
    store.addDerived(
      `${sym}.dcf.marginOfSafety`,
      `${sym} margin of safety at ${price} ${ccy}`,
      sv.marginOfSafety * 100,
      "%",
      [...inputs, priceId],
      "(expected / price − 1) × 100",
    );
    store.addDerived(`${sym}.dcf.bearDownside`, `${sym} downside to the bear value`, sv.downside * 100, "%", [...inputs, priceId], "(bear / price − 1) × 100");
    if ((values[1]?.terminalShare ?? 0) > 0.75)
      notes.push("over 75 % of the DCF value is the terminal value: the result is mostly an assumption about the far future");
    implied = reverseDcf(price, { baseCashFlow: fcf, terminalGrowth: g, discountRate: coe, netDebt: 0, shares, equityBased: true, years });
    if (implied !== undefined)
      store.addDerived(
        `${sym}.dcf.impliedGrowth`,
        `${sym} FCF growth the price implies over ${years} years (reverse DCF)`,
        implied * 100,
        "%",
        [...inputs, priceId],
        "constant growth g such that DCF(g) = price",
      );
  } else
    notes.push(
      fcf !== undefined && fcf <= 0
        ? "free cash flow is not positive: no DCF — value it on assets, a turnaround case or not at all"
        : "DCF skipped: free cash flow, share count or a discount rate above terminal growth is missing",
    );
  return { piotroski: pio?.value, altman: alt.verdict, beneish: ben?.verdict, fairValue, marginOfSafety: mos, impliedGrowth: implied };
}

// Derived figures, computed by the tool and never by the model.
//
// `ultrastock calc <run> "(E3 / E7 - 1) * 100" --label "LVMH vs 52-week high" --unit %`
// evaluates the formula over the run's evidence and registers the result as a
// new [E#] that records what it was computed from. An answer can then state
// the figure and cite it, and `check` accepts it like any read value. A
// formula over a missing or non-numeric id is refused, not guessed.
//
// `ultrastock calc <run> --from E12 "4,2 Md€" --label "LVMH H1 net income"`
// promotes a figure a document states into a number a formula can use: it is
// registered only if the document [E12] holds it, and it records where it was
// read.
//
// A result is in the currency its inputs are in: `--unit` can name it, never
// change it, and two currencies are added or compared only through a rate.
import { documentFigures, extractFigures, figureMatches, itemCurrency, sameCurrency } from "./check.js";
import { type EvidenceItem, EvidenceStore, readDocText } from "./core/evidence.js";
import { type CompiledExpr, compileExpr, evaluateExpr, exprVariables } from "./core/expr.js";

export interface CalcResult {
  id: string;
  value: number;
  item: EvidenceItem;
}

export function calcEvidence(dir: string, formula: string, opts: { label: string; unit?: string; key?: string }): CalcResult {
  if (!EvidenceStore.load(dir)) throw new Error(`${dir} holds no evidence.json — gather evidence first (analyze, quote, history with --out)`);
  // Read, number and write as one step: two calcs on the same run at once would both take the next id.
  return EvidenceStore.update(dir, (store) => computed(store, formula, opts));
}

/** Powers of each currency in an amount: { EUR: 1 } is euros, { USD: 1, EUR: -1 } dollars per euro, {} a plain number. */
type Money = Readonly<Record<string, number>>;

/** One name per currency: a dollar stablecoin is written and read as a dollar. */
const canonical = (c: string) => (c !== "$" && sameCurrency("USD", c) ? "USD" : sameCurrency("EUR", c) ? "EUR" : c === "GBX" ? "GBp" : c);

/** A rate says so in its key: "EUR.fx.USD" and "BTCUSDT.quote.price" are dollars per one euro, per one bitcoin. */
function moneyOf(item: EvidenceItem): Money {
  const own = itemCurrency(item.unit);
  if (!own) return {};
  const pair = /^([A-Z]{3,5})\.fx\.[A-Z]{3,5}(?![A-Za-z])/.exec(item.key) ?? /^([A-Z]{3,5}?)[-/]?([A-Z]{3,5})(?:=X)?\./.exec(item.key);
  const base = pair && itemCurrency(pair[1]) === pair[1] && (pair[2] === undefined || pair[2] === own) ? canonical(pair[1]!) : undefined;
  return base && base !== canonical(own) ? { [canonical(own)]: 1, [base]: -1 } : { [canonical(own)]: 1 };
}

const combine = (a: Money, b: Money, sign: number): Money =>
  Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].map((c) => [c, (a[c] ?? 0) + sign * (b[c] ?? 0)] as const).filter(([, power]) => power !== 0),
  );
const COINS: ReadonlySet<string> = new Set(["BTC", "ETH"]);
/** Without the coins, where a currency remains: an amount of bitcoin at its price is dollars, whatever names the price. */
const settled = (m: Money): Money => {
  const real = Object.entries(m).filter(([c]) => !COINS.has(c));
  return real.length ? Object.fromEntries(real) : m;
};
/** What an amount counts in. A price stays in dollars per bitcoin or per nothing named: "BTCUSDT.quote.price" and "BTC.index" compare. */
const countedIn = (m: Money): Money => Object.fromEntries(Object.entries(settled(m)).filter(([, power]) => power > 0));
const same = (a: Money, b: Money) => !Object.keys(combine(a, b, -1)).length;
const spell = (m: Money) =>
  Object.keys(m)
    .sort((a, b) => m[b]! - m[a]!)
    .join(m[Object.keys(m)[0]!] === undefined ? "" : " and ");

/** The currency a formula's result is in. Throws where it adds or compares two currencies. */
function moneyIn(node: CompiledExpr, of: (id: string) => Money): Money {
  const alike = (xs: Money[]): Money => {
    const stated = xs.filter((m) => Object.keys(m).length);
    const [first = {}] = stated;
    for (const m of stated)
      if (!same(countedIn(first), countedIn(m)))
        throw new Error(
          `the formula adds or compares ${spell(first)} with ${spell(m)}: bring one into the other's currency with an exchange rate of the run (an [E#] whose key reads EUR.fx.USD; \`ultrastock fx --out <run>\` registers them)`,
        );
    return first;
  };
  const go = (n: CompiledExpr): Money => {
    if (n.t === "num") return {};
    if (n.t === "var") return of(n.name);
    if (n.t === "un") return n.op === "not" ? {} : go(n.a);
    if (n.t === "call") {
      const args = n.args.map(go);
      if (n.fn === "min" || n.fn === "max") return alike(args);
      if (n.fn === "pct" || n.fn === "share" || n.fn === "cagr") return alike(args.slice(0, 2)) && {};
      return /^(?:abs|round|floor|ceil)$/.test(n.fn) ? args[0]! : {};
    }
    const [a, b] = [go(n.a), go(n.b)];
    if (n.op === "*") return combine(a, b, 1);
    if (n.op === "/") return combine(a, b, -1);
    if (n.op === "^") return n.b.t === "num" ? Object.fromEntries(Object.entries(a).map(([c, power]) => [c, power * (n.b as { v: number }).v])) : {};
    if (n.op === "+" || n.op === "-" || n.op === "%") return alike([a, b]);
    return alike([a, b]) && {};
  };
  return go(node);
}

/** The unit a result is registered under: the one asked for, when the inputs bear it out; else the currency they are in. */
function unitOf(ast: CompiledExpr, inputs: readonly EvidenceItem[], asked: string | undefined): string | undefined {
  const whole = moneyIn(ast, (id) => moneyOf(inputs.find((i) => i.id === id)!));
  const money = settled(whole);
  const currencies = Object.keys(money);
  const counted = countedIn(whole);
  const [only] = Object.keys(counted).length === 1 ? Object.keys(counted) : [];
  const wanted = itemCurrency(asked);
  if (wanted) {
    // An input without a unit may be an amount: what it is in is the caller's to say.
    if (!currencies.length && inputs.some((i) => i.unit === undefined)) return asked;
    if (only === canonical(wanted) && counted[only] === 1) return asked;
    throw new Error(
      `--unit ${asked}: the inputs give ${currencies.length ? spell(money) : "no amount of money"} (${inputs.map((i) => `${i.id} in ${i.unit ?? "no unit"}`).join(", ")}) — convert with an exchange rate of the run, or give the unit the result is in`,
    );
  }
  // An exchange rate, or a multiple of one, is in its own currency; two amounts divided by each other are in none.
  const rate = inputs.some((i) => same(moneyOf(i), whole));
  if (currencies.length > 1 && !(rate && asked === undefined) && (asked === undefined || /^(?:%|x|ratio|pp)$/.test(asked)))
    throw new Error(
      `the formula compares ${spell(money)}: bring one into the other's currency with an exchange rate of the run (\`ultrastock fx --out <run>\` registers them)`,
    );
  if (asked !== undefined || only === undefined || counted[only] !== 1) return asked;
  return inputs.map((i) => itemCurrency(i.unit)).find((c) => c !== undefined && canonical(c) === only);
}

function computed(store: EvidenceStore, formula: string, opts: { label: string; unit?: string; key?: string }): CalcResult {
  const ast = compileExpr(formula);
  const vars = exprVariables(ast);
  const inputs: EvidenceItem[] = [];
  for (const v of vars) {
    if (!/^E\d+$/.test(v)) throw new Error(`"${v}" is not an evidence id — a calc reads only [E#] ids of the run (E1, E2…)`);
    const item = store.get(v);
    if (!item) throw new Error(`${v} is not in this run's evidence`);
    if (typeof item.value !== "number") throw new Error(`${v} (${item.label}) is not a number`);
    inputs.push(item);
  }
  if (!inputs.length) throw new Error("a calc must read at least one evidence id — a bare constant is not evidence");
  const value = evaluateExpr(ast, { get: (name, offset) => (offset === 0 ? (store.get(name)?.value as number | undefined) : undefined) });
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`"${formula}" does not evaluate to a finite number`);
  const unit = unitOf(ast, inputs, opts.unit);
  // Conservative provenance: as fresh as its stalest input, as official as its least official one.
  const oldest = inputs.reduce((a, b) => (Date.parse(a.fetchedAt) <= Date.parse(b.fetchedAt) ? a : b));
  const asOfs = inputs
    .map((i) => i.asOf)
    .filter((x): x is string => !!x)
    .sort();
  const id = store.add({
    key: opts.key ?? `calc:${formula.replace(/\s+/g, "")}`,
    label: opts.label,
    value: Number(value.toPrecision(12)),
    unit,
    source: "calc",
    fetchedAt: oldest.fetchedAt,
    asOf: asOfs[0],
    official: inputs.every((i) => i.official),
    derivedFrom: inputs.map((i) => i.id),
    formula,
  });
  return { id, value, item: store.get(id)! };
}

/** The code a sign is registered as, where it stands for one: "¥" is two currencies, and is asked for. */
const CODE_OF: Readonly<Record<string, string>> = { "€": "EUR", $: "USD", "£": "GBP", "₹": "INR", "₩": "KRW" };

/** Register a figure read in a document [E#] as a number of its own, refused when the document does not state it. */
export function calcFromDocument(dir: string, docId: string, written: string, opts: { label: string; unit?: string; key?: string }): CalcResult {
  if (!EvidenceStore.load(dir)) throw new Error(`${dir} holds no evidence.json — run \`ultrastock research\` with --out ${dir} first`);
  return EvidenceStore.update(dir, (store) => promoted(store, dir, docId, written, opts));
}

function promoted(store: EvidenceStore, dir: string, docId: string, written: string, opts: { label: string; unit?: string; key?: string }): CalcResult {
  const doc = store.get(docId);
  if (!doc) throw new Error(`${docId} is not in this run's evidence`);
  if (!doc.doc) throw new Error(`${docId} (${doc.label}) is not a document — --from reads a figure out of a document [E#]`);
  const text = readDocText(dir, doc);
  if (text === undefined) throw new Error(`${docId}: its text (${doc.doc.path}) is missing from the run`);
  const figs = extractFigures(written);
  if (figs.length !== 1) throw new Error(`give exactly one figure as the document writes it ("4,2 Md€", "12.5 %"), not "${written}"`);
  const f = figs[0]!;
  const asked = itemCurrency(opts.unit);
  if (asked && f.percent) throw new Error(`--unit ${opts.unit}: "${written}" is a percentage`);
  if (f.currency && opts.unit !== undefined && !(asked && sameCurrency(f.currency, asked)))
    throw new Error(`--unit ${opts.unit} is not the currency "${written}" is written in`);
  const currency = asked ?? f.currency;
  const where = `${docId}${doc.url ? ` (${doc.url})` : ""}`;
  const stated = documentFigures(doc, text).filter((d) => figureMatches({ ...f, currency: undefined }, [d]));
  if (!stated.length) throw new Error(`${f.raw} is not in ${where} — copy the figure as the document states it`);
  const held = stated.filter((d) => figureMatches({ ...f, currency }, [d]));
  const inDoc = [...new Set((held.length ? held : stated).flatMap((d) => d.currencies))];
  if (!held.length)
    throw new Error(
      `${where} states ${f.raw} ${inDoc.length ? `in ${inDoc.join(" or ")}, not in ${currency}` : `without a currency: nothing there says it is in ${currency}`} — give the figure as the document writes it`,
    );
  // The document's own word for it: the code it writes, else the one its sign stands for.
  const read = inDoc
    .filter((c) => currency === undefined || sameCurrency(currency, c))
    .map((c) => (currency && itemCurrency(currency) ? currency : (CODE_OF[c] ?? c)));
  const codes = [...new Set(read)];
  if (!f.percent && !opts.unit && (codes.length > 1 || codes[0] === "¥"))
    throw new Error(`${where} does not settle the currency of ${f.raw} (${inDoc.join(", ")}): write it with its currency, or pass --unit`);
  const unit = opts.unit ?? (f.percent ? "%" : codes[0]);
  const value = Number(f.value.toPrecision(12));
  const id = store.add({
    key: opts.key ?? `${doc.key}.fig.${value}`,
    label: opts.label,
    value,
    unit,
    source: doc.source,
    url: doc.url,
    fetchedAt: doc.fetchedAt,
    asOf: doc.asOf ?? doc.doc.publishedAt?.slice(0, 10),
    official: doc.official,
    derivedFrom: [docId],
    formula: `read from ${docId}: "${f.raw}"`,
  });
  return { id, value, item: store.get(id)! };
}

// The flags each action of a command takes. `COMMAND_FLAGS` (cli.ts) refuses a
// flag no action of the command reads; this table refuses the ones another
// action reads. Without it, `portfolio add … --dry-run` recorded the trade.
import { ALLOCATIONS } from "../backtest/allocation.js";
import type { CommandArgs } from "../engine.js";

const MARKET = ["from", "to", "years", "interval", "capital", "fee", "maker", "taker", "slippage", "leverage", "perp", "benchmark", "universe", "out"];
const STRATEGY = [...MARKET, "stop", "target", "trail", "risk", "max-dd", "time-stop", "atr-stop", "entry", "limit-offset"];
const TAX_INPUT = [
  "country",
  "regime",
  "year",
  "book",
  "tmi",
  "marginal-rate",
  "filing",
  "income",
  "carryforward",
  "envelope-value",
  "lot-method",
  "household",
];
const LIVE_LIMITS = ["max-order", "max-daily", "venues", "attest"];
const READING = ["limit", "browser", "no-wayback", "out"];
const SEARCHING = ["search-with", "search-model", "engine-search", ...READING];
const WORKLIST = ["kind", "focus", "ask", "name", "for", "out"];

/**
 * Command → action → its flags. An action is the command's first word or its
 * first two (the longer wins); `<…>` names a form that no word tells apart
 * (FORMS below). The action a command runs without a word is DEFAULT_ACTION's.
 * The network flags and --json go with every action.
 */
export const ACTION_FLAGS: Record<string, Record<string, readonly string[]>> = {
  profile: {
    init: ["jurisdiction", "currency"],
    show: [],
    set: ["code"],
    code: [],
    envelope: ["type", "broker", "currency"],
    suitability: ["answers", "code", "request-code"],
  },
  jurisdiction: { show: ["jurisdiction"], verify: ["jurisdiction", "venues", "out"] },
  calendar: {
    sessions: ["market", "days", "year"],
    holidays: ["market", "year"],
    verify: ["market", "year"],
    econ: ["out"],
    earnings: ["limit", "out"],
    dividends: ["limit", "out"],
  },
  macro: { fred: ["days", "out"], "<area>": ["out"] },
  morning: {
    "<brief>": ["days", "book", "symbols", "market", "research-with", "search-model", "no-news", "no-social", "notify", "out"],
    "<--confirm>": ["confirm", "out"],
  },
  research: {
    "<worklist>": WORKLIST,
    "<worklist and search>": [...WORKLIST, ...SEARCHING],
    "<search results>": ["web-results", "urls", "for", ...SEARCHING],
  },
  screen: {
    "<query>": ["engine", "market", "universe", "limit", "sort", "bootstrap", "all-listings", "out"],
    "<--list>": ["list", "engine"],
    "<--bootstrap>": ["bootstrap", "engine"],
  },
  etf: {
    compare: ["out"],
    overlap: ["out"],
    find: ["pea", "acc", "dist", "ucits", "currency", "limit", "asset", "focus", "exposure", "sort", "leveraged", "out"],
    propose: ["goal", "envelope", "risk", "amount", "max-funds", "acc", "dist", "currency", "hedged", "out"],
  },
  filings: { "<symbol>": ["forms", "days", "limit", "out"], "<--search>": ["search", "forms", "days", "out"] },
  analyst: { "<symbol>": ["out"], "<video>": ["symbol", "lang", "frames", "out"], "<--levels>": ["levels", "out"] },
  congress: { "<list>": ["member", "year", "limit", "out"], "<--doc>": ["doc", "year", "out"] },
  people: {
    search: ["source"],
    show: ["source", "since", "filings", "limit", "positions", "out"],
    research: ["source", "since", "filings", "limit", "search-with", "search-model", "engine-search", "out"],
    follow: ["source", "message"],
    unfollow: [],
    list: [],
    check: ["notify"],
  },
  portfolio: {
    show: ["book", "out"],
    perf: ["book", "out"],
    import: ["format", "account", "book", "map", "fee-sign", "dry-run"],
    "fix-pence": ["fees", "apply", "book"],
    deposit: ["currency", "date", "book"],
    withdraw: ["currency", "date", "book"],
    add: ["account", "symbol", "quantity", "price", "amount", "fee", "currency", "date", "book"],
    "db init": [],
    "db status": [],
    "db export": ["book"],
    "db off": [],
    "db query": [],
    track: ["book"],
    history: ["symbol", "days", "book", "out"],
    news: ["days", "book", "mark-seen"],
    risk: ["benchmark", "book", "out"],
    stress: ["book", "out"],
    optimize: ["universe", "max-weight", "book", "out"],
    location: ["book", "out"],
    lookthrough: ["book", "out"],
    income: ["book", "out"],
    rebalance: ["targets", "band", "rel-band", "contribution", "book", "out"],
    goals: ["target", "years", "monthly", "book", "out"],
  },
  ticket: { list: ["status"], show: [], check: [], cancel: [] },
  paper: { book: ["out"], submit: [], sweep: [], readiness: [] },
  facts: {
    research: ["country", "key", "year", "web-results", "engine-search", ...READING],
    template: ["country", "key", "year", "currency"],
    show: ["country", "key", "year"],
    set: ["country", "file"],
    "set tax": ["country", "file", "year"],
  },
  tax: {
    "rules template": ["country", "regime", "year", "currency"],
    "rules set": ["country", "regime", "year", "file"],
    "rules show": ["country", "regime", "year"],
    rules: ["country", "regime", "year"],
    verify: ["country", "regime", "year"],
    report: [...TAX_INPUT, "neutral", "out"],
    lots: TAX_INPUT,
    harvest: TAX_INPUT,
    export: [...TAX_INPUT, "neutral", "format", "out"],
  },
  backtest: {
    run: STRATEGY,
    "<allocation>": [...MARKET, "rebalance", "lookback", "cash-rate"],
    walkforward: [...STRATEGY, "grid", "objective", "train", "test", "anchored"],
    sweep: [...STRATEGY, "grid", "objective", "trials", "groups", "test-groups", "purge", "embargo"],
    montecarlo: [...STRATEGY, "paths", "seed"],
    compare: STRATEGY,
    review: [...STRATEGY, "grid", "objective", "trials", "train", "test", "anchored", "paths", "seed"],
    decisions: ["rating", "horizon", "out"],
  },
  strategy: { list: [], show: [], validate: [], new: ["like"] },
  // `broker panic` and `broker live off` stop trading: they run whatever comes with them, and are not listed.
  broker: {
    status: ["venue", "env"],
    setup: ["venue", "env"],
    limits: [],
    "limits set": [...LIVE_LIMITS, "code"],
    "live on": ["code"],
    "code live": [],
    "code limits": LIVE_LIMITS,
    code: ["venue", "env", "conid", "not-placed"],
    balances: ["venue", "env"],
    open: ["venue", "env"],
    preview: ["venue", "env", "conid"],
    submit: ["venue", "env", "conid", "code"],
    reconcile: ["venue", "env", "code"],
    cancel: ["venue", "env"],
  },
  journal: {
    settle: [],
    hits: [],
    review: ["book"],
    digest: ["book"],
    "thesis list": [],
    "thesis add": ["symbol", "thesis", "invalidation", "catalysts", "review-by", "out"],
    "thesis show": [],
    "thesis move": ["note", "outcome", "ticket-id"],
    thesis: [],
    lesson: ["tags"],
    lessons: ["tag"],
  },
  watch: {
    list: [],
    add: ["message"],
    "add events": ["message", "days", "min-weight"],
    rm: [],
    run: ["notify"],
  },
  watchlist: { list: [], add: ["note"], rm: [] },
  "crypto-analysis": { "<coin>": ["days", "out"], yields: ["limit", "out"] },
  crypto: {
    global: ["out"],
    top: ["limit", "out"],
    coin: ["out"],
    derivatives: ["out"],
    defi: ["limit", "out"],
    yields: ["limit", "out"],
    stables: ["limit", "out"],
    fees: ["limit", "out"],
    onchain: ["out"],
    dex: ["limit", "out"],
    holders: ["out"],
  },
  predict: {
    kalshi: ["limit", "out"],
    manifold: ["limit", "out"],
    polymarket: ["limit", "out"],
    order: ["contracts", "price", "account"],
  },
};

/** What a command runs without a word: `ultrastock portfolio` is `portfolio show`. */
export const DEFAULT_ACTION: Record<string, string> = {
  profile: "show",
  jurisdiction: "show",
  calendar: "sessions",
  people: "list",
  portfolio: "show",
  ticket: "list",
  paper: "book",
  tax: "report",
  broker: "status",
  journal: "digest",
  watch: "list",
  watchlist: "list",
};

/** The commands whose form is told by a flag or by what the first word is, not by an action's name. */
const FORMS: Record<string, (args: CommandArgs) => string | undefined> = {
  macro: ({ positional: [area] }) => (area?.toLowerCase() === "fred" ? "fred" : "<area>"),
  morning: ({ bools }) => (bools.has("confirm") ? "<--confirm>" : "<brief>"),
  research: ({ positional, values, bools }) =>
    !positional.length ? "<search results>" : values["search-with"] !== undefined || bools.has("engine-search") ? "<worklist and search>" : "<worklist>",
  screen: ({ positional, bools }) => (bools.has("list") ? "<--list>" : !positional.length && bools.has("bootstrap") ? "<--bootstrap>" : "<query>"),
  filings: ({ values }) => (values.search !== undefined ? "<--search>" : "<symbol>"),
  analyst: ({ positional: [what], values }) => (values.levels !== undefined ? "<--levels>" : /^https?:\/\//i.test(what ?? "") ? "<video>" : "<symbol>"),
  congress: ({ values }) => (values.doc !== undefined ? "<--doc>" : "<list>"),
  "crypto-analysis": ({ positional: [coin] }) => (coin?.toLowerCase() === "yields" ? "yields" : "<coin>"),
  // `run` takes an asset allocation in place of a strategy: it rebalances, and has no stop or entry.
  backtest: ({ positional: [action, what] }) =>
    action === "run" && (ALLOCATIONS as readonly (string | undefined)[]).includes(what) ? "<allocation>" : undefined,
};

const EVERYWHERE = new Set(["json", "record", "fixture", "refresh", "offline"]);

/** The action a command line runs, as ACTION_FLAGS names it; undefined for a command with one form, or for a word it does not know. */
export function actionOf(args: CommandArgs): string | undefined {
  const actions = ACTION_FLAGS[args.command];
  if (!actions) return undefined;
  const form = FORMS[args.command]?.(args);
  if (form) return form;
  const [first = DEFAULT_ACTION[args.command], second] = args.positional;
  return [`${first} ${second}`, `${first}`].find((a) => Object.hasOwn(actions, a));
}

/** Why a command line is refused before it runs: an option its action does not read. Undefined when there is none. */
export function unsupportedFlag(args: CommandArgs): string | undefined {
  const action = actionOf(args);
  if (action === undefined) return undefined;
  const takes = ACTION_FLAGS[args.command]![action]!;
  const extra = [...Object.keys(args.values), ...args.bools].filter((f) => !EVERYWHERE.has(f) && !takes.includes(f));
  if (!extra.length) return undefined;
  return `${args.command} ${action} does not take ${extra.map((f) => `--${f}`).join(", ")} — nothing was done. It takes ${takes.length ? takes.map((f) => `--${f}`).join(", ") : "no option of its own"}`;
}

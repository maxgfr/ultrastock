// An option an action does not take is refused (exit 2) before anything is read, written, sent or deleted:
// `portfolio add … --dry-run` recorded the trade it was asked only to show.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOOL_FLAGS, COMMAND_FLAGS, COMMANDS, HELP, main, parseCommandLine, VALUE_FLAGS } from "../src/cli.js";
import { defaultProfile, saveProfile } from "../src/core/profile.js";
import { appendTransactions } from "../src/portfolio/ledger.js";
import { stubHttp } from "./helpers/http.js";

/** Options a user expects to make a command harmless, or to send its output elsewhere, and one that names the book. */
const PROBES = ["--dry-run", "--stdout", "--list", "--out=elsewhere", "--book=paper"];

/** Every command, and every action of the ones that have several: a line that would run, and the probes it takes. */
const LINES: Array<[line: string, takes?: string]> = [
  ["analyze NVDA", "--out"],
  ["report run"],
  ["quote NVDA", "--out"],
  ["history NVDA"],
  ["calc run E1*2 --label x"],
  ["evidence run"],
  ["check run answer.md"],
  ["profile"],
  ["profile init --jurisdiction FR"],
  ["profile show"],
  ["profile set limits.maxPositionPct 5"],
  ["profile code limits.maxPositionPct 50"],
  ["profile envelope pea --type PEA"],
  ["profile suitability"],
  ["jurisdiction show"],
  ["jurisdiction verify", "--out"],
  ["calendar"],
  ["calendar sessions"],
  ["calendar holidays"],
  ["calendar verify"],
  ["calendar econ", "--out"],
  ["calendar earnings", "--out"],
  ["calendar dividends", "--out"],
  ["resolve LVMH", "--out"],
  ["fundamentals NVDA", "--out"],
  ["screen momentum", "--out --list"],
  ["screen --list", "--list"],
  ["screen --engine crible --bootstrap", "--list"],
  ["etf compare CW8.PA,EWLD.PA", "--out"],
  ["etf overlap CW8.PA,EWLD.PA", "--out"],
  ["etf find world", "--out"],
  ["etf propose", "--out"],
  ["value", "--out"],
  ["regime", "--out"],
  ["sectors", "--out"],
  ["catalysts NVDA", "--out"],
  ["technicals NVDA", "--out"],
  ["chart NVDA", "--out"],
  ["valuation NVDA", "--out"],
  ["filings NVDA", "--out"],
  ["filings --search copper", "--out"],
  ["insiders NVDA", "--out"],
  ["holdings berkshire", "--out"],
  ["analyst NVDA", "--out"],
  ["analyst https://example.com/v --symbol NVDA", "--out"],
  ["analyst --levels levels.json", "--out"],
  ["short NVDA", "--out"],
  ["dividends NVDA", "--out"],
  ["congress", "--out"],
  ["congress --doc 123", "--out"],
  ["people"],
  ["people search pelosi"],
  ["people show pelosi", "--out"],
  ["people research pelosi", "--out"],
  ["people follow pelosi"],
  ["people unfollow house:x"],
  ["people list"],
  ["people check"],
  ["options NVDA", "--out"],
  ["options-analysis NVDA", "--out"],
  ["stats NVDA", "--out"],
  ["crypto-analysis BTC", "--out"],
  ["crypto-analysis yields USDC", "--out"],
  ["predict-analysis kalshi KXFED", "--out"],
  ...["global", "top", "coin btc", "derivatives BTC", "defi", "yields", "stables", "fees", "onchain", "dex sol", "holders x"].map(
    (a) => [`crypto ${a}`, "--out"] as [string, string],
  ),
  ["predict kalshi", "--out"],
  ["predict manifold recession", "--out"],
  ["predict polymarket", "--out"],
  ["predict order kalshi KXFED yes --contracts 1 --price 0.5"],
  ["snapshot NVDA", "--out"],
  ["fund FR0010315770", "--out"],
  ["macro us", "--out"],
  ["macro fred DFF", "--out"],
  ["rates", "--out"],
  ["fx", "--out"],
  ["cot ES", "--out"],
  ["sentiment", "--out"],
  ["news lvmh", "--out"],
  ["social NVDA", "--out"],
  ["research NVDA", "--out"],
  ["research NVDA --engine-search", "--out"],
  ["research --urls https://example.com", "--out"],
  ["events", "--out --book"],
  ["morning", "--out --book"],
  ["morning --confirm", "--out"],
  ...["searxng", "firecrawl", "stack"].flatMap((c) => ["up", "down", "status"].map((a) => [`${c} ${a}`] as [string])),
  ["universe CAC40", "--out"],
  ["portfolio", "--out --book"],
  ["portfolio show", "--out --book"],
  ["portfolio perf", "--out --book"],
  ["portfolio import statement.csv --format generic --account cto", "--dry-run --book"],
  ["portfolio fix-pence", "--book"],
  ["portfolio deposit cto 100", "--book"],
  ["portfolio withdraw cto 100", "--book"],
  ["portfolio add buy --account cto --symbol SAP.DE --quantity 1 --price 20", "--book"],
  ["portfolio add sell --account cto --symbol SAP.DE --quantity 1 --price 20", "--book"],
  ["portfolio db init"],
  ["portfolio db status"],
  ["portfolio db export", "--book"],
  ["portfolio db off"],
  ["portfolio db query x"],
  ["portfolio track", "--book"],
  ["portfolio history", "--out --book"],
  ["portfolio news", "--book"],
  ...["risk", "stress", "optimize", "location", "lookthrough", "income", "rebalance", "goals"].map(
    (a) => [`portfolio ${a}`, "--out --book"] as [string, string],
  ),
  ["plan NVDA --account cto", "--out"],
  ["ticket"],
  ["ticket list"],
  ["ticket show t1"],
  ["ticket check t1"],
  ["ticket cancel t1"],
  ["paper", "--out"],
  ["paper book", "--out"],
  ["paper submit t1"],
  ["paper sweep"],
  ["paper readiness"],
  ["decide run decision.json"],
  ["tax", "--out --book"],
  ["tax report", "--out --book"],
  ["tax lots", "--book"],
  ["tax harvest", "--book"],
  ["tax export", "--out --book"],
  ["tax verify"],
  ["tax rules"],
  ["tax rules template"],
  ["tax rules set --file rules.json"],
  ["tax rules show"],
  ["facts research geo", "--out"],
  ["facts template geo"],
  ["facts show geo"],
  ["facts set geo --file facts.json"],
  ["facts set tax --file facts.json"],
  ["knowledge import source.md"],
  ["watch"],
  ["watch list"],
  ["watch add NVDA close<100"],
  ["watch add stops"],
  ["watch add events"],
  ["watch rm a1"],
  ["watch run"],
  ["watchlist"],
  ["watchlist list"],
  ["watchlist add NVDA"],
  ["watchlist rm NVDA"],
  ["journal", "--book"],
  ["journal settle"],
  ["journal hits"],
  ["journal review", "--book"],
  ["journal digest", "--book"],
  ["journal thesis"],
  ["journal thesis list"],
  ["journal thesis add --symbol NVDA --thesis a --invalidation b", "--out"],
  ["journal thesis show t1"],
  ["journal thesis move t1 active"],
  ["journal lesson text"],
  ["journal lessons"],
  ["backtest run sma-cross NVDA", "--out"],
  ["backtest run equal-weight NVDA,AMD", "--out"],
  ...["walkforward", "sweep", "montecarlo", "compare", "review"].map((a) => [`backtest ${a} sma-cross NVDA`, "--out"] as [string, string]),
  ["backtest decisions", "--out"],
  ["strategy list"],
  ["strategy show sma-cross"],
  ["strategy validate sma-cross"],
  ["strategy new mine"],
  ["broker"],
  ["broker status"],
  ["broker setup binance"],
  ["broker limits"],
  ["broker limits set --max-order 5"],
  ["broker live on"],
  ["broker live off"],
  ["broker panic"],
  ["broker code live"],
  ["broker code limits"],
  ["broker code t1"],
  ["broker balances"],
  ["broker open"],
  ["broker preview t1"],
  ["broker submit t1"],
  ["broker reconcile t1"],
  ["broker cancel t1"],
  ["mcp"],
  ["serve", "--book"],
  ["doctor"],
];

const name = (flag: string) => flag.replace(/^--|=.*$/g, "");
const cases = LINES.flatMap(([line, takes = ""]) =>
  PROBES.filter((p) => !takes.split(" ").map(name).includes(name(p))).map((probe) => [`${line} ${probe}`] as const),
);

/** Every file under a directory, with its content. */
const tree = (dir: string): Record<string, string> =>
  Object.fromEntries(
    (readdirSync(dir, { recursive: true }) as string[])
      .map((f) => join(dir, f))
      .filter((f) => statSync(f).isFile())
      .sort()
      .map((f) => [f, readFileSync(f, "base64")]),
  );

describe("an option an action does not take", () => {
  let home: string;
  let cwd: string;
  const from = process.cwd();
  beforeEach(async () => {
    home = process.env.ULTRASTOCK_HOME = mkdtempSync(join(tmpdir(), "ultrastock-options-"));
    saveProfile(defaultProfile("FR", "EUR"));
    await appendTransactions([{ date: "2026-01-05", type: "deposit", account: "cto", amount: 1000, currency: "EUR", origin: "manual" }]);
    mkdirSync(join(home, "alerts"), { recursive: true });
    writeFileSync(join(home, "alerts", "kept.json"), "{}");
    cwd = mkdtempSync(join(tmpdir(), "ultrastock-options-cwd-"));
    process.chdir(cwd);
  });
  afterEach(() => {
    process.chdir(from);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("has a line here for every command", () => {
    const covered = new Set(LINES.map(([l]) => l.split(" ")[0]));
    expect(COMMANDS.filter((c) => !covered.has(c) && c !== "help" && c !== "version")).toEqual([]);
  });

  it.each(cases)("%s: exit 2, nothing touched", async (line) => {
    const asked = stubHttp({});
    const before = tree(home);
    let said = "";
    vi.spyOn(process.stderr, "write").mockImplementation((c) => {
      said += String(c);
      return true;
    });
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const exit = vi.spyOn(process, "exit").mockImplementation((code) => {
      throw new Error(`exit ${code}`);
    });
    await expect(main(line.split(" "))).rejects.toThrow("exit 2");
    expect(exit).toHaveBeenCalledTimes(1);
    expect(said).toContain(`--${name(line.split(" ").at(-1)!)}`);
    expect(stdout).not.toHaveBeenCalled();
    expect(asked).toEqual([]);
    expect(tree(home)).toEqual(before);
    expect(readdirSync(cwd)).toEqual([]);
  });

  it("refuses the ones another action takes: they would have been dropped without a word", () => {
    for (const line of [
      "portfolio deposit cto 100 --account pea",
      "portfolio track --mark-seen",
      "portfolio db off --book paper",
      "journal thesis add --symbol A --thesis b --invalidation c --note lost",
      "watch add NVDA close<1 --days 3",
      "profile init --jurisdiction FR --broker x",
      "ticket cancel t1 --status open",
      "broker limits --max-order 5",
      "tax lots --neutral",
      "backtest run sma-cross NVDA --rebalance monthly",
      "screen --list --market europe",
    ])
      expect(() => parseCommandLine(line.split(" ")), line).toThrow(/does not take --/);
  });

  it("never refuses to stop trading over an option", () => {
    for (const line of ["broker panic --venue binance", "broker live off --env live"])
      expect(parseCommandLine(line.split(" "))).toMatchObject({ kind: "command" });
  });
});

describe("the options each action takes", () => {
  it("are the ones its usage line shows", () => {
    const usage = HELP.slice(HELP.indexOf("\nUSAGE\n"), HELP.indexOf("\n  Any command that reads"))
      .split("\n")
      .map((l) => l.trim());
    const bools = new Set(BOOL_FLAGS);
    // One usage line per action: the lines that spell several actions out are read by LINES above.
    const lines = usage.filter((l) => /^ultrastock portfolio (?:import|fix-pence|goals|track|history|news|rebalance)\b/.test(l));
    expect(lines.length).toBe(7);
    for (const l of lines) {
      const flags = [...l.matchAll(/--([a-z-]+)/g)].map((m) => m[1]!).filter((f) => VALUE_FLAGS.includes(f) || bools.has(f));
      const argv = [...l.split(" ").slice(1, 3), ...flags.map((f) => (bools.has(f) ? `--${f}` : `--${f}=x`))];
      expect(() => parseCommandLine(argv), argv.join(" ")).not.toThrow();
    }
  });

  it("leave no option of a command that no action of it reads", async () => {
    const { ACTION_FLAGS } = await import("../src/commands/actions.js");
    const shared = ["json", "record", "fixture", "refresh", "offline"];
    for (const [command, actions] of Object.entries(ACTION_FLAGS)) {
      const read = new Set(Object.values(actions).flat());
      expect(
        [...read].filter((f) => !COMMAND_FLAGS[command]!.includes(f)),
        `${command}: read, not declared`,
      ).toEqual([]);
      expect(
        COMMAND_FLAGS[command]!.filter((f) => !read.has(f) && !shared.includes(f)),
        `${command}: declared, not read`,
      ).toEqual([]);
    }
  });

  it("keeps the dry run of an import a dry run", async () => {
    expect(parseCommandLine(["portfolio", "import", "f.csv", "--format=generic", "--account=cto", "--dry-run"])).toMatchObject({ kind: "command" });
  });
});

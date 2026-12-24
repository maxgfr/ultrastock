// Trades an earlier release booked in pence as pounds: found against the day's
// prices, named one by one, and corrected only on demand, with a backup.
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { portfolioCommand } from "../src/commands/trading.js";
import { sqliteSupported } from "../src/core/db.js";
import { type ColumnMap, parseStatement } from "../src/portfolio/import/index.js";
import { appendTransactions, buildBook, ledgerPath, readJsonlLedger, readLedger, type Transaction } from "../src/portfolio/ledger.js";
import { exportStore, initStore } from "../src/portfolio/store.js";
import { stubHttp } from "./helpers/http.js";

beforeEach(() => {
  process.env.ULTRASTOCK_HOME = mkdtempSync(join(tmpdir(), "ultrastock-fix-pence-"));
});
afterEach(() => vi.unstubAllGlobals());

async function run(positional: string[], values: Record<string, string> = {}): Promise<string> {
  let out = "";
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((c: string | Uint8Array) => {
    out += String(c);
    return true;
  });
  await portfolioCommand({ command: "portfolio", positional, values, bools: new Set() }, false).finally(() => spy.mockRestore());
  return out;
}

const at = (day: string) => Date.parse(`${day}T08:00:00Z`) / 1000;
/** A Yahoo chart: a few closes, in the listing's own unit, and its splits. */
const chart = (symbol: string, currency: string, closes: Record<string, number>, splits: Array<[string, number, number]> = []) => {
  const days = Object.keys(closes);
  const px = Object.values(closes);
  return {
    body: {
      chart: {
        result: [
          {
            meta: { symbol, currency, instrumentType: "EQUITY", gmtoffset: 0, regularMarketPrice: px.at(-1), regularMarketTime: at(days.at(-1)!) },
            timestamp: days.map(at),
            events: { splits: Object.fromEntries(splits.map(([d, n, m]) => [at(d), { date: at(d), numerator: n, denominator: m }])) },
            indicators: { quote: [{ open: px, high: px, low: px, close: px, volume: px }] },
          },
        ],
      },
    },
  };
};
const buy = (symbol: string, price: number, over: Partial<Transaction> = {}) => ({
  date: "2026-02-02",
  type: "buy" as const,
  account: "cto",
  symbol,
  quantity: 10,
  price,
  currency: "GBP",
  origin: "manual",
  ...over,
});
const codeIn = (out: string) => /--apply ([0-9a-f]{8})\b/.exec(out)?.[1];
const backups = () => {
  const dir = join(process.env.ULTRASTOCK_HOME!, "ledger", "backups");
  return existsSync(dir) ? readdirSync(dir).map((f) => join(dir, f)) : [];
};

describe("portfolio fix-pence", () => {
  it("names each trade about 100 times the day's price, and writes nothing", async () => {
    stubHttp({ "/chart/AAA.L": chart("AAA.L", "GBp", { "2026-01-30": 2790, "2026-02-02": 2810 }) });
    await appendTransactions([buy("AAA.L", 2800), buy("AAA.L", 28.05, { quantity: 3 })]);
    const before = readFileSync(ledgerPath("real"), "utf8");
    const out = await run(["fix-pence"]);
    expect(out).toMatch(/1 trade\(s\)/);
    expect(out).toMatch(/2026-02-02 buy 10 AAA\.L in cto.*2800 GBP.*28\.1 GBP/);
    expect(out).toMatch(/→ 28 GBP/);
    expect(out).toMatch(/nothing was written/);
    expect(codeIn(out)).toBeDefined();
    expect(readFileSync(ledgerPath("real"), "utf8")).toBe(before);
    expect(backups()).toEqual([]);
  });

  it("corrects exactly the list that was shown, and keeps the ledger as it was", async () => {
    stubHttp({ "/chart/BBB.L": chart("BBB.L", "GBp", { "2026-02-02": 2810, "2026-02-03": 2850 }) });
    await appendTransactions([buy("BBB.L", 2800), buy("BBB.L", 2850, { date: "2026-02-03", type: "sell" as never, quantity: 4 })]);
    const before = readFileSync(ledgerPath("real"), "utf8");
    const code = codeIn(await run(["fix-pence"]))!;
    expect(await run(["fix-pence"], { apply: code })).toMatch(/2 trade\(s\) corrected/);
    expect(readLedger("real").map((t) => [t.type, t.price])).toEqual([
      ["buy", 28],
      ["sell", 28.5],
    ]);
    expect(buildBook(readLedger("real")).cash[0]!.amount).toBeCloseTo(-280 + 114, 9);
    expect(backups()).toHaveLength(1);
    expect(readFileSync(backups()[0]!, "utf8")).toBe(before);
    // Nothing left to correct.
    expect(await run(["fix-pence"])).toMatch(/no trade/);
  });

  it("refuses a code that is not the one of the current list", async () => {
    stubHttp({ "/chart/CCC.L": chart("CCC.L", "GBp", { "2026-02-02": 2810 }) });
    await appendTransactions([buy("CCC.L", 2800)]);
    const code = codeIn(await run(["fix-pence"]))!;
    await appendTransactions([buy("CCC.L", 2801)]);
    await expect(run(["fix-pence"], { apply: code })).rejects.toThrow(/list has changed/);
    await expect(run(["fix-pence"], { apply: "00000000" })).rejects.toThrow(/list has changed/);
    expect(readLedger("real").map((t) => t.price)).toEqual([2800, 2801]);
  });

  it("asks which unit the fees are in rather than guess", async () => {
    stubHttp({ "/chart/DDD.L": chart("DDD.L", "GBp", { "2026-02-02": 2810 }) });
    await appendTransactions([buy("DDD.L", 2800, { fee: 5 })]);
    const asked = await run(["fix-pence"]);
    expect(asked).toMatch(/--fees sub-unit.*--fees main-unit/s);
    expect(codeIn(asked)).toBeUndefined();
    await expect(run(["fix-pence"], { apply: "00000000" })).rejects.toThrow(/--fees/);
    const code = codeIn(await run(["fix-pence"], { fees: "main-unit" }))!;
    expect(codeIn(await run(["fix-pence"], { fees: "sub-unit" }))).not.toBe(code);
    await run(["fix-pence"], { fees: "main-unit", apply: code });
    expect(readLedger("real")[0]).toMatchObject({ price: 28, fee: 5 });
  });

  it("undoes the splits since: a 100-for-1 is no pence, and pence before a 2-for-1 are still found", async () => {
    stubHttp({
      "/chart/EEE.L": chart("EEE.L", "GBp", { "2026-02-02": 28, "2026-06-01": 30 }, [["2026-05-01", 100, 1]]),
      "/chart/FFF.L": chart("FFF.L", "GBp", { "2026-02-02": 1405, "2026-06-01": 1500 }, [["2026-05-01", 2, 1]]),
    });
    await appendTransactions([buy("EEE.L", 28), buy("FFF.L", 2800)]);
    const out = await run(["fix-pence"]);
    expect(out).toMatch(/1 trade\(s\)/);
    expect(out).toMatch(/FFF\.L/);
    expect(out).not.toMatch(/EEE\.L/);
  });

  it("names what it cannot judge: a failed source, a price that fits neither, cash rows", async () => {
    stubHttp({
      "/chart/GGG.L": { status: 404, body: { chart: { result: null, error: { code: "Not Found" } } } },
      "/chart/HHH.L": chart("HHH.L", "GBp", { "2026-02-02": 2810 }),
    });
    await appendTransactions([
      buy("GGG.L", 2800),
      buy("HHH.L", 280),
      { date: "2026-03-02", type: "dividend", account: "cto", symbol: "HHH.L", amount: 150, currency: "GBP", origin: "manual" },
    ]);
    const out = await run(["fix-pence"]);
    expect(out).toMatch(/not checked.*GGG\.L/);
    expect(out).toMatch(/left alone.*HHH\.L.*9\.96 times/);
    expect(out).toMatch(/1 cash row.*2026-03-02 dividend 150 GBP/s);
    expect(codeIn(out)).toBeUndefined();
  });

  it("takes a row whose currency itself says pence at its word, cash included", async () => {
    stubHttp({});
    await appendTransactions([
      buy("III.L", 2800, { currency: "GBX" }),
      { date: "2026-03-02", type: "dividend", account: "cto", symbol: "III.L", amount: 150, currency: "GBX", origin: "manual" },
    ]);
    await run(["fix-pence"], { apply: codeIn(await run(["fix-pence"]))! });
    expect(readLedger("real").map((t) => [t.currency, t.price ?? t.amount])).toEqual([
      ["GBP", 28],
      ["GBP", 1.5],
    ]);
  });

  it("drops the wrong copy of a trade that is also booked right", async () => {
    stubHttp({ "/chart/JJJ.L": chart("JJJ.L", "GBp", { "2026-02-02": 2810 }) });
    await appendTransactions([buy("JJJ.L", 2800), buy("JJJ.L", 28)]);
    const out = await run(["fix-pence"]);
    expect(out).toMatch(/already booked right.*removed/);
    await run(["fix-pence"], { apply: codeIn(out)! });
    expect(readLedger("real").map((t) => t.price)).toEqual([28]);
  });

  it.runIf(sqliteSupported())("corrects the SQLite store and its JSONL copy: an export never brings the row back", async () => {
    stubHttp({ "/chart/KKK.L": chart("KKK.L", "GBp", { "2026-02-02": 2810 }) });
    await appendTransactions([buy("KKK.L", 2800)]);
    await initStore();
    await run(["fix-pence"], { apply: codeIn(await run(["fix-pence"]))! });
    expect(readLedger("real").map((t) => t.price)).toEqual([28]);
    await exportStore();
    expect(readJsonlLedger("real").map((t) => t.price)).toEqual([28]);
    expect(backups()).toHaveLength(2);
    // The store refuses any other rewrite, as before.
    const { withStore } = await import("../src/core/db.js");
    expect(() => withStore((db) => db.exec("UPDATE transactions SET price = 1"))).toThrow(/append-only/);
    expect(() => withStore((db) => db.exec("DELETE FROM transactions"))).toThrow(/append-only/);
  });
});

describe("a statement in pence imported again", () => {
  it("does not take £1,000 for a £10 of the same day: fix-pence corrects no cash row booked in pounds", async () => {
    const map: ColumnMap = { date: "Date", type: "Type", amount: "Amount", currency: "Ccy" };
    for (const amount of [10, 1000])
      await appendTransactions(parseStatement("generic", `Date,Type,Amount,Ccy\n2026-02-02,deposit,${amount},GBP\n`, { account: "cto", map }).transactions);
    expect(readLedger("real").map((t) => t.amount)).toEqual([10, 1000]);
  });

  it("adds nothing to a ledger an earlier release filled from the same file", async () => {
    const map: ColumnMap = { date: "Date", type: "Type", symbol: "Ticker", quantity: "Qty", price: "Price", fee: "Fees", currency: "Ccy" };
    for (const ccy of ["GBp", "GBX"]) {
      const r = parseStatement("generic", `Date,Type,Ticker,Qty,Price,Fees,Ccy\n2026-02-02,buy,LLL.L,10,2800,500,${ccy}\n`, {
        account: ccy.toLowerCase(),
        map,
      });
      // What the release before the conversion stored: the amounts as printed, under the code in capitals.
      await appendTransactions([buy("LLL.L", 2800, { account: ccy.toLowerCase(), fee: 500, currency: ccy.toUpperCase(), origin: "import:generic" })]);
      expect(await appendTransactions(r.transactions)).toMatchObject({ added: [], duplicates: 1 });
    }
  });

  const map: ColumnMap = { date: "Date", type: "Type", symbol: "Ticker", quantity: "Qty", price: "Price", fee: "Fees", currency: "Ccy" };
  const file = (ccy: string) => `Date,Type,Ticker,Qty,Price,Fees,Ccy\n2026-02-02,buy,MMM.L,10,2800,5,${ccy}\n`;
  const held = () => buildBook(readLedger("real")).positions.map((p) => [p.symbol, p.quantity]);

  for (const ccy of ["GBX", "GBp", "GBP"])
    for (const fees of ["main-unit", "sub-unit"])
      for (const store of ["JSONL", ...(sqliteSupported() ? ["SQLite"] : [])])
        it(`adds nothing after fix-pence corrected the row (${ccy}, fees in the ${fees}, ${store})`, async () => {
          stubHttp({ "/chart/MMM.L": chart("MMM.L", "GBp", { "2026-02-02": 2810 }) });
          // What the earlier release stored of this file: the printed amounts, under the printed code in capitals.
          await appendTransactions([buy("MMM.L", 2800, { fee: 5, currency: ccy.toUpperCase(), origin: "import:generic" })]);
          if (store === "SQLite") await initStore();
          await run(["fix-pence"], { fees, apply: codeIn(await run(["fix-pence"], { fees }))! });
          const corrected = readLedger("real");
          expect(corrected).toMatchObject([{ price: 28, fee: fees === "main-unit" ? 5 : 0.05, currency: "GBP" }]);

          const again = parseStatement("generic", file(ccy), { account: "cto", map });
          expect(await appendTransactions(again.transactions)).toMatchObject({ added: [], duplicates: 1 });
          expect(await appendTransactions(again.transactions)).toMatchObject({ added: [], duplicates: 1 });
          expect(held()).toEqual([["MMM.L", 10]]);
          expect(readLedger("real")).toEqual(corrected);
        });

  it("still adds a trade the correction did not touch: another day, another fee", async () => {
    stubHttp({ "/chart/MMM.L": chart("MMM.L", "GBp", { "2026-02-02": 2810 }) });
    await appendTransactions([buy("MMM.L", 2800, { fee: 5, currency: "GBX", origin: "import:generic" })]);
    await run(["fix-pence"], { fees: "main-unit", apply: codeIn(await run(["fix-pence"], { fees: "main-unit" }))! });
    const more = parseStatement("generic", `${file("GBX")}2026-02-03,buy,MMM.L,10,2800,5,GBX\n2026-02-02,buy,MMM.L,10,2800,7,GBX\n`, { account: "cto", map });
    expect(await appendTransactions(more.transactions)).toMatchObject({ duplicates: 1 });
    expect(held()).toEqual([["MMM.L", 30]]);
  });
});

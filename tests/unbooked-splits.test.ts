// A quote is per share of today's count. A quantity bought before a split and never adjusted is not: the position was
// shown at a tenth of its value, with a loss of 90 %, and nothing said so.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { taxCommand } from "../src/commands/tax.js";
import { markBook } from "../src/commands/trading.js";
import { defaultProfile, saveProfile } from "../src/core/profile.js";
import { appendTransactions, type Transaction } from "../src/portfolio/ledger.js";
import { checkSplits, unbookedSplits } from "../src/portfolio/splits.js";
import { readEquity } from "../src/trading/breaker.js";
import { stubHttp } from "./helpers/http.js";
import { installTaxTestRules } from "./helpers/tax-rules.js";

const tx = (over: Partial<Transaction>): Transaction => ({
  id: "x",
  date: "2024-01-10",
  type: "buy",
  account: "cto",
  symbol: "AAA",
  quantity: 10,
  price: 500,
  currency: "USD",
  origin: "manual",
  ...over,
});
/** 500 a share before a 10-for-1 on 2024-06-10: 50 once adjusted. */
const history = {
  splits: [{ date: "2024-06-10", numerator: 10, denominator: 1 }],
  closes: [
    { date: "2024-01-09", close: 50 },
    { date: "2024-06-10", close: 60 },
  ],
};
const of = (...txs: Transaction[]) => unbookedSplits(txs, "AAA", "USD", history);

describe("unbookedSplits", () => {
  it("names a line bought before a split the ledger does not hold", () => {
    expect(of(tx({}))).toEqual([{ account: "cto", symbol: "AAA", date: "2024-06-10", ratio: 10 }]);
  });

  it("accepts the split once booked, on its date, a few days early or months late", () => {
    for (const date of ["2024-06-10", "2024-06-07", "2024-11-02"])
      expect(of(tx({}), tx({ type: "split", quantity: 10, price: undefined, date })), date).toEqual([]);
  });

  it("reads the line in date order, whatever order the statements were imported in", () => {
    const [first, later] = [tx({}), tx({ date: "2024-07-01", price: 60 })];
    expect(of(later, first)).toEqual(of(first, later));
    expect(of(later, first)).toHaveLength(1);
    // Listed newest first: the sale of the whole line comes before its purchase.
    expect(of(later, tx({ type: "sell", date: "2024-03-01" }), first)).toEqual([]);
  });

  it("does not take a wrong ratio, an older split or another account's split for this one", () => {
    expect(of(tx({}), tx({ type: "split", quantity: 0.1, price: undefined, date: "2024-06-10" }))).toHaveLength(1);
    expect(of(tx({}), tx({ type: "split", quantity: 10, price: undefined, date: "2024-02-01" }))).toHaveLength(1);
    expect(of(tx({}), tx({ account: "pea" }), tx({ account: "pea", type: "split", quantity: 10, price: undefined, date: "2024-06-10" }))).toMatchObject([
      { account: "cto" },
    ]);
  });

  it("leaves out a line bought after the split, or sold and bought again", () => {
    expect(of(tx({ date: "2024-06-10", price: 60 }))).toEqual([]);
    expect(of(tx({}), tx({ type: "sell", date: "2024-03-01" }), tx({ date: "2024-07-01", price: 60 }))).toEqual([]);
  });

  it("leaves out units the broker already restated on the new count, and says so of none it cannot tell", () => {
    expect(of(tx({ quantity: 100, price: 50.4 }))).toEqual([]);
    // One purchase restated, one not: the line is still wrong.
    expect(of(tx({ quantity: 100, price: 50.4 }), tx({ price: 501 }))).toHaveLength(1);
    // Booked in another currency, the price tells nothing.
    expect(of(tx({ quantity: 100, price: 50.4, currency: "EUR" }))).toHaveLength(1);
  });

  it("tells a small bonus issue (11 for 10) from the price too", () => {
    const bonus = { splits: [{ date: "2024-06-10", numerator: 11, denominator: 10 }], closes: [{ date: "2024-01-10", close: 100 }] };
    expect(unbookedSplits([tx({ price: 109 })], "AAA", "USD", bonus)).toMatchObject([{ ratio: 1.1 }]);
    expect(unbookedSplits([tx({ price: 101 })], "AAA", "USD", bonus)).toEqual([]);
  });
});

describe("a marked book", () => {
  beforeEach(() => {
    process.env.ULTRASTOCK_HOME = mkdtempSync(join(tmpdir(), "ultrastock-splits-"));
    process.env.ULTRASTOCK_CACHE_DIR = mkdtempSync(join(tmpdir(), "ultrastock-splits-cache-"));
    saveProfile(defaultProfile("FR", "EUR"));
  });
  afterEach(() => vi.unstubAllGlobals());

  const at = (day: string) => Date.parse(`${day}T08:00:00Z`) / 1000;
  const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
  const chart = (splits: Array<[string, number, number]>) => ({
    body: {
      chart: {
        result: [
          {
            meta: { symbol: "SAP.DE", currency: "EUR", instrumentType: "EQUITY", gmtoffset: 0, regularMarketPrice: 20, regularMarketTime: at(day(1)) },
            timestamp: [at(day(60)), at(day(1))],
            events: { splits: Object.fromEntries(splits.map(([d, n, m]) => [at(d), { date: at(d), numerator: n, denominator: m }])) },
            indicators: { quote: [{ open: [20, 20], high: [20, 20], low: [20, 20], close: [20, 20], volume: [1, 1] }] },
          },
        ],
      },
    },
  });
  const buy = () => appendTransactions([tx({ symbol: "SAP.DE", currency: "EUR", date: day(60), price: 200 })].map(({ id: _, ...t }) => t));

  it("says the split is missing, gives the command that books it, and writes no equity point", async () => {
    stubHttp({ "/chart/SAP.DE": chart([[day(30), 10, 1]]) });
    await buy();
    const wrong = await markBook("real");
    expect(wrong.valued.positions[0]!.value).toBeUndefined();
    expect(wrong.valued.missing).toEqual([`split of SAP.DE in cto (10 for 1 on ${day(30)})`]);
    expect(wrong.notes.join("\n")).toContain(`portfolio add split --account cto --symbol SAP.DE --quantity 10 --date ${day(30)} --book real`);
    expect(readEquity("real")).toEqual([]);

    await appendTransactions([{ date: day(30), type: "split", account: "cto", symbol: "SAP.DE", quantity: 10, currency: "EUR", origin: "manual" }]);
    const right = await markBook("real");
    expect(right.valued.positions[0]!.value).toBe(2000);
    expect(right.notes.join("\n")).not.toMatch(/split/);
  });

  it("does not offer the loss a missing split invents as a tax-loss candidate", async () => {
    installTaxTestRules([new Date().getUTCFullYear()]);
    stubHttp({ frankfurter: { body: { rates: { [day(60)]: { USD: 1.1 } } } }, "/chart/SAP.DE": chart([[day(30), 10, 1]]) });
    await buy();
    let out = "";
    const spy = vi.spyOn(process.stdout, "write").mockImplementation((c: string | Uint8Array) => {
      out += String(c);
      return true;
    });
    await taxCommand({ command: "tax", positional: ["harvest"], values: { jurisdiction: "FR" }, bools: new Set() }, false).finally(() => spy.mockRestore());
    expect(out).toMatch(/no open position under water \(0 of 1 priced\)/);
    expect(out).toMatch(/SAP\.DE: left out of the candidates until the split is booked/);
  });

  it("says a listing whose splits could not be read was not checked", async () => {
    stubHttp({});
    const instrument = { symbol: "SAP.DE", market: "europe", kind: "equity", currency: "EUR", venueId: "SAP.DE" } as const;
    const r = await checkSplits([tx({ symbol: "SAP.DE" })], new Map([["SAP.DE", instrument as never]]), "real");
    expect(r.unbooked).toEqual([]);
    expect(r.notes.join("\n")).toMatch(/not checked for SAP\.DE/);
  });
});

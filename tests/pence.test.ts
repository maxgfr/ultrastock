// London, Johannesburg and Tel Aviv print prices in a hundredth of their
// currency. A ledger that books 2800 pence as 2800 pounds is wrong by 100.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { portfolioCommand } from "../src/commands/trading.js";
import { buildBook, readLedger } from "../src/portfolio/ledger.js";
import { type ColumnMap, parseStatement } from "../src/portfolio/import/index.js";

beforeEach(() => {
  process.env.ULTRASTOCK_HOME = mkdtempSync(join(tmpdir(), "ultrastock-pence-"));
});

async function run(positional: string[], values: Record<string, string>): Promise<string> {
  let out = "";
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((c: string | Uint8Array) => {
    out += String(c);
    return true;
  });
  await portfolioCommand({ command: "portfolio", positional, values, bools: new Set() }, false).finally(() => spy.mockRestore());
  return out;
}

describe("a trade recorded in pence", () => {
  it.each(["GBp", "GBX", "gbx"])("is booked in pounds (%s), and said so", async (currency) => {
    const out = await run(["add", "buy"], { account: "cto", symbol: "SHEL.L", quantity: "10", price: "2800", fee: "500", currency, date: "2026-02-02" });
    expect(out).toMatch(/pence.*divided by 100.*GBP/);
    const book = buildBook(readLedger("real"));
    expect(book.positions[0]).toMatchObject({ symbol: "SHEL.L", currency: "GBP", averageCost: 28.5 });
    expect(book.cash).toEqual([{ account: "cto", currency: "GBP", amount: -285 }]);
  });
  it("leaves pounds alone", async () => {
    expect(await run(["add", "buy"], { account: "cto", symbol: "SHEL.L", quantity: "10", price: "28", currency: "gbp" })).not.toMatch(/pence/);
    expect(readLedger("real")[0]).toMatchObject({ price: 28, currency: "GBP" });
  });
  it("covers the rand's cents, the agorot, and a dividend's amount", async () => {
    await run(["add", "buy"], { account: "cto", symbol: "NPN.JO", quantity: "1", price: "95000", currency: "ZAc" });
    await run(["add", "dividend"], { account: "cto", symbol: "TEVA.TA", amount: "150", currency: "ILA" });
    expect(readLedger("real").map((t) => [t.currency, t.price ?? t.amount])).toEqual([
      ["ZAR", 950],
      ["ILS", 1.5],
    ]);
  });
});

describe("a statement in pence", () => {
  const map: ColumnMap = { date: "Date", type: "Type", symbol: "Ticker", quantity: "Qty", price: "Price", fee: "Fees", amount: "Amount", currency: "Ccy" };
  const csv = (row: string) => `Date,Type,Ticker,Qty,Price,Fees,Amount,Ccy\n${row}\n`;
  it("converts the price, and the amounts written in pence with it", () => {
    const r = parseStatement("generic", csv("2026-02-02,buy,SHEL.L,10,2800,500,-28500,GBX"), { account: "cto", map });
    expect(r.transactions[0]).toMatchObject({ price: 28, fee: 5, currency: "GBP" });
    expect(r.warnings.join(" ")).toMatch(/1 row\(s\) in pence/);
  });
  it("keeps an amount already in pounds beside a price in pence", () => {
    const r = parseStatement("generic", csv("2026-02-02,buy,SHEL.L,10,2800,5,-285,GBX"), { account: "cto", map });
    expect(r.transactions[0]).toMatchObject({ price: 28, fee: 5, currency: "GBP" });
  });
});

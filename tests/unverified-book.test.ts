// What a book is worth is a sum: with a split not booked, a price or a rate missing, or a price read in another
// currency than the line's, the sum is not the book's value. The gate then refuses new risk, and no command gives the
// sum as the total, a weight, or a return, nor files one as evidence.
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkAnswer } from "../src/check.js";
import { main } from "../src/cli.js";
import { EvidenceStore } from "../src/core/evidence.js";
import { defaultProfile, saveProfile } from "../src/core/profile.js";
import { appendTransactions, ledgerPath, readLedger, type Transaction } from "../src/portfolio/ledger.js";
import { portfolioView } from "../src/serve/views.js";
import { gateContextFor } from "../src/trading/context.js";
import { type Order, riskGate } from "../src/trading/riskgate.js";
import { stubHttp } from "./helpers/http.js";

const NOW = new Date("2026-12-22T10:00:00Z");
const at = (day: string) => Date.parse(`${day}T09:00:00Z`) / 1000;
const days = Array.from({ length: 90 }, (_, i) => new Date(NOW.getTime() - (89 - i) * 86_400_000).toISOString().slice(0, 10));

/** A Yahoo listing at a steady price, with its splits. */
const listing = (symbol: string, price: number, currency = "EUR", splits: Array<[string, number, number]> = []) => ({
  [`/chart/${symbol}`]: {
    body: {
      chart: {
        result: [
          {
            meta: {
              symbol,
              currency,
              instrumentType: "EQUITY",
              gmtoffset: 0,
              exchangeTimezoneName: "Europe/Berlin",
              regularMarketPrice: price,
              regularMarketTime: NOW.getTime() / 1000 - 60,
            },
            timestamp: days.map(at),
            events: { splits: Object.fromEntries(splits.map(([d, n, m]) => [at(d), { date: at(d), numerator: n, denominator: m }])) },
            indicators: {
              quote: [
                {
                  open: days.map(() => price),
                  high: days.map(() => price * 1.01),
                  low: days.map(() => price * 0.99),
                  close: days.map(() => price),
                  volume: days.map(() => 1000),
                },
              ],
            },
          },
        ],
      },
    },
  },
});
const row = (over: Partial<Transaction>) =>
  ({ date: "2026-10-01", type: "buy" as const, account: "cto", currency: "EUR", origin: "manual", ...over }) as Omit<Transaction, "id">;
const deposit = (amount: number, currency = "EUR") => row({ type: "deposit", amount, currency, date: "2026-09-30" });
const order = (over: Partial<Order> = {}): Order => ({
  account: "cto",
  symbol: "SAP.DE",
  side: "buy",
  quantity: 3,
  price: 20,
  stop: 17,
  orderType: "limit",
  currency: "EUR",
  assetKind: "equity",
  venue: "paper",
  sector: "Technology",
  ...over,
});

async function cli(line: string[]): Promise<string> {
  let out = "";
  const spies = [
    vi.spyOn(process.stdout, "write").mockImplementation((c: string | Uint8Array) => {
      out += String(c);
      return true;
    }),
    vi.spyOn(process.stderr, "write").mockImplementation((c: string | Uint8Array) => {
      out += String(c);
      return true;
    }),
    vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error(out);
    }),
  ];
  try {
    await main(line);
  } finally {
    for (const s of spies) s.mockRestore();
  }
  return out;
}
const gate = async (o: Order, book: "paper" | "real" = "paper") => riskGate(o, (await gateContextFor(o, { now: NOW, book })).ctx);

beforeEach(() => {
  process.env.ULTRASTOCK_HOME = mkdtempSync(join(tmpdir(), "ultrastock-unverified-"));
  process.env.ULTRASTOCK_CACHE_DIR = mkdtempSync(join(tmpdir(), "ultrastock-unverified-cache-"));
  saveProfile(defaultProfile("FR", "EUR"));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a split the ledger misses", () => {
  // 2 000 € in, one share at 200, then ten for one: 1 800 in cash and 10 shares at 20, a 10 % line.
  const split = () => stubHttp(listing("SAP.DE", 20, "EUR", [["2026-11-02", 10, 1]]));
  beforeEach(() => appendTransactions([deposit(2000), row({ symbol: "SAP.DE", quantity: 1, price: 200 })], "paper"));

  it("blocks the order that would take the line to 13 %, on paper too, and says what is missing", async () => {
    split();
    const out = await cli("plan SAP.DE --account cto --entry 20 --stop 17 --ticket --json".split(" "));
    const plan = JSON.parse(out);
    expect(plan.gate.verdict).toBe("block");
    expect(plan.verdict).toBe("reject");
    expect(plan.gate.checks.find((c: { code: string }) => c.code === "BOOK_UNVERIFIED")).toMatchObject({
      status: "block",
      reason: expect.stringMatching(/split of SAP\.DE in cto \(10 for 1 on 2026-11-02\)/),
    });
  });

  it("is judged on the real weight once booked", async () => {
    split();
    await appendTransactions([row({ type: "split", symbol: "SAP.DE", quantity: 10, date: "2026-11-02" })], "paper");
    const r = await gate(order());
    expect(r.checks.map((c) => c.code)).not.toContain("BOOK_UNVERIFIED");
    expect(r.checks.find((c) => c.status === "block")).toMatchObject({ reason: expect.stringMatching(/13\.0/) });
  });

  it("still lets what is held be sold, with a warning", async () => {
    split();
    const r = await gate(order({ side: "sell", quantity: 1, stop: undefined }));
    expect(r.verdict).toBe("pass");
    expect(r.checks.find((c) => c.code === "BOOK_UNVERIFIED")).toMatchObject({ status: "warn" });
  });

  it("does not let more be sold than a missing reverse split leaves", async () => {
    stubHttp(listing("REV.DE", 2000, "EUR", [["2026-11-02", 1, 10]]));
    await appendTransactions([row({ symbol: "REV.DE", quantity: 1, price: 200 })], "paper");
    const r = await gate(order({ symbol: "REV.DE", side: "sell", quantity: 1, price: 2000, stop: undefined }));
    expect(r.verdict).toBe("block");
  });

  it("counts what was sold since a missing reverse split in new shares", async () => {
    stubHttp(listing("RVS.DE", 200, "EUR", [["2026-11-02", 1, 10]]));
    // 100 old shares are 10 new ones; 5 of them sold: 5 are left, not (100 - 5) / 10.
    await appendTransactions(
      [row({ symbol: "RVS.DE", quantity: 100, price: 10 }), row({ type: "sell", symbol: "RVS.DE", quantity: 5, price: 200, date: "2026-11-10" })],
      "paper",
    );
    const sell = (quantity: number) => gate(order({ symbol: "RVS.DE", side: "sell", quantity, price: 200, stop: undefined }));
    expect((await sell(9)).verdict).toBe("block");
    expect((await sell(5)).verdict).toBe("pass");
  });

  it("gives no total, no weight, no return, and files none", async () => {
    split();
    for (const action of ["show", "perf"]) {
      const dir = mkdtempSync(join(tmpdir(), "ultrastock-run-"));
      const j = JSON.parse(await cli(["portfolio", action, "--book", "paper", "--out", dir, "--json"]));
      expect(j.total, action).toBeUndefined();
      expect(j.xirr, action).toBeUndefined();
      expect(j.realized, action).toBeUndefined();
      expect(j.missing.join(), action).toMatch(/split of SAP\.DE/);
      expect(EvidenceStore.load(dir)?.items.map((i) => i.key) ?? [], action).toEqual(action === "show" ? ["PORTFOLIO.paper.cash"] : []);
      if (action === "show") expect(checkAnswer(dir, "The book is worth 1 820.00 EUR [E1].")).toMatchObject({ problems: [{ kind: "unsupported" }] });
      expect(await cli(["portfolio", action, "--book", "paper"]), action).toMatch(/total not known \(missing split of SAP\.DE/);
    }
  });

  it("prints a command that books it in the book it was found in", async () => {
    split();
    const note = JSON.parse(await cli(["portfolio", "show", "--book", "paper", "--json"])).notes.find((n: string) => n.includes("Book it"));
    const command = /`ultrastock ([^`]+)`/.exec(note)![1]!;
    await cli(command.split(" "));
    expect(existsSync(ledgerPath("real"))).toBe(false);
    expect(readLedger("paper").at(-1)).toMatchObject({ type: "split", symbol: "SAP.DE", quantity: 10 });
    const j = JSON.parse(await cli(["portfolio", "show", "--book", "paper", "--json"]));
    expect(j).toMatchObject({ total: 2000 });
    expect(j.missing).toBeUndefined();
  });

  it("labels what the analyses compute on the rest, and refuses the ones that need the whole", async () => {
    split();
    const dir = mkdtempSync(join(tmpdir(), "ultrastock-run-"));
    await cli(["portfolio", "stress", "--book", "paper", "--out", dir]);
    const items = EvidenceStore.load(dir)!.items;
    expect(items.map((i) => i.key)).not.toContain("PORTFOLIO.paper.total");
    expect(items.find((i) => i.key === "PORTFOLIO.paper.valuedPart")?.label).toMatch(/valued part of the book only: SAP\.DE left out/);
    expect(items.find((i) => i.key === "PORTFOLIO.paper.SAP.DE.quantity")?.label).toMatch(/old share count: split of SAP\.DE/);
    await expect(cli(["portfolio", "rebalance", "--targets", '{"SAP.DE":50,"CASH":50}', "--book", "paper"])).rejects.toThrow(/whole paper book.*SAP\.DE/);
    await expect(cli("portfolio goals --target 10000 --years 5 --book paper".split(" "))).rejects.toThrow(/whole paper book.*SAP\.DE/);
  });

  it("is not a total on the dashboard either", async () => {
    split();
    const v = await portfolioView("paper", NOW);
    expect(v).toMatchObject({ unpriced: ["SAP.DE"], cash: 1800 });
    expect(v).toMatchObject({ total: undefined, performance: { xirr: undefined } });
    expect((v as { positions: Array<{ pnlBase?: number; pnlPct?: number }> }).positions[0]).toMatchObject({ pnlBase: undefined, pnlPct: undefined });
  });
});

describe("a price or a rate that could not be read", () => {
  it("blocks new risk on the understated total", async () => {
    stubHttp(listing("SAP.DE", 20));
    await appendTransactions([deposit(2000), row({ symbol: "GONE.DE", quantity: 10, price: 100 })], "paper");
    const r = await gate(order({ quantity: 1 }));
    expect(r.checks.find((c) => c.code === "BOOK_UNVERIFIED")).toMatchObject({ status: "block", reason: expect.stringMatching(/price of GONE\.DE/) });
  });

  it("blocks it for cash in a currency with no rate", async () => {
    stubHttp({ ...listing("SAP.DE", 20), frankfurter: { body: { base: "EUR", date: "2026-12-21", rates: {} } } });
    await appendTransactions([deposit(2000), deposit(500, "SEK")], "paper");
    const r = await gate(order({ quantity: 1 }));
    expect(r.checks.find((c) => c.code === "BOOK_UNVERIFIED")).toMatchObject({ status: "block", reason: expect.stringMatching(/SEK→EUR rate/) });
  });

  it("refuses a live order, and warns a paper one, when the splits could not be read", async () => {
    const ctx = { profile: defaultProfile("FR", "EUR"), splitsUnread: ["SAP.DE"] };
    const base = {
      equityBase: 50_000,
      cashBase: 20_000,
      fxToBase: 1,
      positionValueBase: 0,
      heldQuantity: 0,
      cryptoValueBase: 0,
      openSymbols: [],
      pendingBuysBase: {},
      ordersToday: 0,
      lastPrice: 20,
      quoteAt: NOW.toISOString(),
      now: NOW,
      maxQuoteAgeMs: 900_000,
      breaker: { tripped: false, sizeMultiplier: 1 },
    };
    const status = (o: Order) => riskGate(o, { ...base, ...ctx }).checks.find((c) => c.code === "SPLITS_UNREAD")?.status;
    expect(status(order())).toBe("warn");
    expect(status(order({ venue: "ibkr" }))).toBe("block");
  });
});

describe("a line booked in another currency than its quote", () => {
  const rates = { frankfurter: { body: { base: "EUR", date: "2026-12-21", rates: { USD: 1.25 } } }, "data-api.ecb": { status: 503, body: "" } };

  it("is valued at the converted price, not at that many units of the booked one", async () => {
    stubHttp({ ...listing("DUAL.DE", 125, "USD"), ...rates });
    await appendTransactions([deposit(2000), row({ symbol: "DUAL.DE", quantity: 10, price: 90 })], "paper");
    const j = JSON.parse(await cli(["portfolio", "show", "--book", "paper", "--json"]));
    // 125 $ at 1.25 is 100 €: 1 100 left in cash and 10 × 100.
    expect(j.total).toBeCloseTo(2100, 6);
    expect(j.positions[0]).toMatchObject({ currency: "EUR", price: 100, unrealized: 100 });
  });

  it("has no value without the rate", async () => {
    // Another currency: a rate read once stays in the process's cache.
    stubHttp({ ...listing("DUAL.TO", 125, "CAD"), frankfurter: { body: { base: "EUR", date: "2026-12-21", rates: {} } } });
    await appendTransactions([deposit(2000), row({ symbol: "DUAL.TO", quantity: 10, price: 90 })], "paper");
    const j = JSON.parse(await cli(["portfolio", "show", "--book", "paper", "--json"]));
    expect(j.total).toBeUndefined();
    expect(j.missing.join()).toMatch(/CAD→EUR rate/);
  });
});

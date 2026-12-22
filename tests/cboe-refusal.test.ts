// Cboe refuses its delayed quotes to some networks (HTTP 403, a web page) while
// it still serves its official daily closes, and Nasdaq still serves the option
// chains: what is read instead, and what is said about it.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { blackScholes } from "../src/analytics/options.js";
import { vixTermStructure } from "../src/providers/macro/sentiment.js";
import { usChain, usOptions } from "../src/providers/options/us.js";
import { stubHttp } from "./helpers/http.js";

const refusal = { status: 403, body: "<!DOCTYPE html><html><head><title>Attention Required!</title></head></html>" };
const missing = { status: 403, body: '<?xml version="1.0"?><Error><Code>AccessDenied</Code></Error>' };

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // 04:40 in New York: the options were last quoted at Monday's close, the shares trade overnight.
  vi.setSystemTime(new Date("2026-12-22T09:40:00Z"));
});
afterAll(() => vi.useRealTimers());
afterEach(() => vi.unstubAllGlobals());

const value = (ds: { points: Array<{ key: string; value: unknown }> }, key: string) => ds.points.find((p) => p.key === key)?.value;

describe("the VIX term structure when the delayed quotes are refused", () => {
  const csv = (last: number, before: number) => ({
    body: `DATE,OPEN,HIGH,LOW,CLOSE\n12/18/2026,1,1,1,${before}\n12/21/2026,1,1,1,${last}\n`,
  });
  it("reads the official daily closes, dated and named as such", async () => {
    stubHttp({ "delayed_quotes/quotes/": refusal, "/VIX_History": csv(17, 17.39), "/VIX3M_History": csv(19.89, 20.29) });
    const ds = await vixTermStructure(["VIX", "VIX3M"]);
    expect(ds.points.find((p) => p.key === "US.vol.vix")).toMatchObject({ value: 17, asOf: "2026-12-21", label: expect.stringMatching(/close/) });
    expect(value(ds, "US.vol.vix.chg")).toBeCloseTo(-0.39, 6);
    expect(value(ds, "US.vol.ratio.vix_vix3m")).toBeCloseTo(17 / 19.89, 3);
    expect(ds.provenance).toMatchObject({ source: "cboe", delay: "eod", official: true, asOf: "2026-12-21" });
    expect(ds.title).toMatch(/daily closes/);
    expect(ds.notes.join(" ")).toMatch(/refused.*HTTP 403/);
  });
  it("never sets a live quote against a close: one refusal puts every index on its close", async () => {
    stubHttp({
      "quotes/_VIX9D.json": { body: { data: { current_price: 99, last_trade_time: "2026-12-22T04:30:00" } } },
      "quotes/_VIX6M.json": refusal,
      "/VIX9D_History": csv(14.83, 14.29),
      "/VIX6M_History": csv(21.5, 21.7),
    });
    const ds = await vixTermStructure(["VIX9D", "VIX6M"]);
    expect(value(ds, "US.vol.vix9d")).toBe(14.83);
    expect(value(ds, "US.vol.vix6m")).toBe(21.5);
  });
  it("fails with both reasons when the closes are refused too", async () => {
    stubHttp({ "cdn.cboe.com": refusal });
    await expect(vixTermStructure(["SKEW"])).rejects.toThrow(/quote.*403.*history.*403/i);
  });
});

// --- Options ---------------------------------------------------------------------

const SPOT = 141.44;
const RATE = 0.0364;
const T = (Date.parse("2027-01-15T21:00:00Z") - Date.parse("2026-12-21T21:00:00Z")) / (365 * 86_400_000);
const treasury = { "home.treasury.gov": { body: 'Date,"3 Mo","10 Yr"\n12/21/2026,3.64,4.10\n' } };
const info = (sym: string, extra = {}) => ({
  body: {
    data: {
      symbol: sym,
      exchange: "NASDAQ-GS",
      marketStatus: "Global Trading Session",
      primaryData: { lastSalePrice: "$135.411", lastTradeTimestamp: "Dec 22, 2026 4:39 AM ET" },
      secondaryData: { lastSalePrice: `$${SPOT}`, lastTradeTimestamp: "Closed at Dec 21, 2026 4:00 PM ET" },
      ...extra,
    },
  },
});
const row = (sym: string, strike: number, vol: number, over = {}) => {
  const px = (right: "call" | "put") => blackScholes(right, { spot: SPOT, strike, t: T, r: RATE, vol }).price;
  const quote = (p: number) => ({ bid: (p - 0.02).toFixed(4), ask: (p + 0.02).toFixed(4) });
  const c = quote(px("call"));
  const p = quote(px("put"));
  return {
    strike: strike.toFixed(2),
    c_Last: "1.00",
    c_Bid: c.bid,
    c_Ask: c.ask,
    c_Volume: "1,200",
    c_Openinterest: "2,000",
    p_Last: "--",
    p_Bid: p.bid,
    p_Ask: p.ask,
    p_Volume: "--",
    p_Openinterest: "500",
    drillDownURL: `/market-activity/stocks/x/option-chain/call-put-options/${sym.toLowerCase()}--270115c${String(strike * 1000).padStart(8, "0")}`,
    ...over,
  };
};
const chainAnswer = (rows: unknown[], totalRecord = rows.length) => ({ body: { data: { totalRecord, table: { rows } }, status: { rCode: 200 } } });

describe("US options when CBOE refuses its chains", () => {
  const nasdaq = (sym: string, answer: { body: unknown }, extra = {}) => ({
    [`options/${sym}.json`]: refusal,
    [`/quote/${sym}/info`]: info(sym, extra),
    [`/quote/${sym}/option-chain`]: answer,
    ...treasury,
  });
  const rows = (sym: string) => [
    { expirygroup: "January 15, 2027", strike: null, drillDownURL: null },
    row(sym, 135, 0.42),
    row(sym, 140, 0.4),
    row(sym, 145, 0.39, { p_Bid: "--" }),
  ];

  it("reads Nasdaq's chain and says what it is and what it lacks", async () => {
    stubHttp(nasdaq("FALL", chainAnswer(rows("FALL"))));
    const chain = await usChain("FALL");
    expect(chain.contracts).toHaveLength(6);
    expect(chain.contracts[1]).toMatchObject({
      contract: "FALL270115P00135000",
      right: "put",
      strike: 135,
      expiry: "2027-01-15",
      openInterest: 500,
      volume: 0,
    });
    expect(chain.contracts[0]).toMatchObject({ openInterest: 2000, volume: 1200, last: 1 });
    expect(chain.provenance).toMatchObject({ source: "nasdaq", official: false });
    const notes = chain.notes.join(" ");
    expect(notes).toMatch(/CBOE refused.*403/);
    expect(notes).toMatch(/no implied volatility.*greeks/i);
    expect(notes).toMatch(/5 of 6 contracts/);
  });
  it("inverts the price the options were quoted against, not the overnight one", async () => {
    stubHttp(nasdaq("CLOSE", chainAnswer(rows("CLOSE"))));
    const chain = await usChain("CLOSE");
    expect(chain).toMatchObject({ underlyingPrice: SPOT, asOf: "2026-12-21" });
    const iv = (strike: number, right: string) => chain.contracts.find((c) => c.strike === strike && c.right === right)?.iv;
    expect(iv(140, "call")).toBeCloseTo(40, 1);
    expect(iv(140, "put")).toBeCloseTo(40, 1);
    expect(iv(135, "put")).toBeCloseTo(42, 1);
    // One side has no bid: its price, hence its volatility, is unknown.
    expect(iv(145, "put")).toBeUndefined();
  });
  it("summarises it with the at-the-money volatility", async () => {
    stubHttp(nasdaq("SUMM", chainAnswer(rows("SUMM"))));
    const { dataset } = await usOptions("SUMM");
    expect(value(dataset, "SUMM.opt.2027-01-15.atm_iv")).toBeCloseTo(40, 1);
    expect(value(dataset, "SUMM.opt.oi.total")).toBe(7500);
    expect(value(dataset, "SUMM.opt.iv30")).toBeUndefined();
  });
  it("uses the last sale while the market is open", async () => {
    const open = { marketStatus: "Open", primaryData: { lastSalePrice: "$142.10", lastTradeTimestamp: "Dec 22, 2026 10:30 AM ET" }, secondaryData: null };
    stubHttp(nasdaq("OPEN", chainAnswer(rows("OPEN")), open));
    expect(await usChain("OPEN")).toMatchObject({ underlyingPrice: 142.1, asOf: "2026-12-22" });
  });
  it("refuses a chain cut short", async () => {
    stubHttp(nasdaq("CUT", chainAnswer(rows("CUT"), 900)));
    await expect(usChain("CUT")).rejects.toThrow(/4 of 900/);
  });
  it("refuses a chain with a strike it cannot name, instead of totals without its open interest", async () => {
    const noLink = row("NOLINK", 145, 0.39, { drillDownURL: null, c_Openinterest: "90,000" });
    stubHttp(nasdaq("NOLINK", chainAnswer([...rows("NOLINK").slice(0, 3), noLink])));
    await expect(usChain("NOLINK")).rejects.toThrow(/came incomplete: 1 of 3 strikes name no contract \(145\.00\)/);
    await expect(usOptions("NOLINK")).rejects.toThrow(/came incomplete/);
  });
  it("reads Nasdaq's chain when CBOE's own has a contract with no readable symbol", async () => {
    const option = (name: unknown) => ({ option: name, bid: 1, ask: 1.1, iv: 0.4, open_interest: 100, volume: 1 });
    stubHttp({
      ...nasdaq("PART", chainAnswer(rows("PART"))),
      "options/PART.json": { body: { timestamp: "2026-12-22 09:30:00", data: { current_price: 141, options: [option("PART270115C00140000"), option(null)] } } },
    });
    const chain = await usChain("PART");
    expect(chain.provenance.source).toBe("nasdaq");
    expect(chain.notes.join(" ")).toMatch(/1 of 2 contracts have no readable symbol/);
  });
  it("says there are no listed options only when Nasdaq says so", async () => {
    stubHttp(nasdaq("NONE", chainAnswer([])));
    await expect(usChain("NONE")).rejects.toThrow(/lists no options/);
    stubHttp(nasdaq("WRONG", { body: { data: null, status: { rCode: 200, bCodeMessage: [{ errorMessage: "Something went wrong." }] } } }));
    await expect(usChain("WRONG")).rejects.toThrow(/CBOE refused.*nasdaq: no option chain.*unknown/s);
    await expect(usChain("WRONG")).rejects.not.toThrow(/lists no options/);
  });
  it("leaves index options to CBOE and says it refuses", async () => {
    const asked = stubHttp({ "options/_SPX.json": refusal });
    await expect(usChain("SPX")).rejects.toThrow(/CBOE refused.*403.*index options/s);
    expect(asked.some((u) => u.includes("nasdaq.com"))).toBe(false);
  });
  it("takes CBOE's word when it answers that nothing is listed", async () => {
    const asked = stubHttp({ "options/NADA.json": missing });
    await expect(usChain("NADA")).rejects.toThrow(/lists no options/);
    expect(asked.some((u) => u.includes("nasdaq.com"))).toBe(false);
  });
});

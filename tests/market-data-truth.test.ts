import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEuronext } from "../src/providers/euronext.js";
import { cboeIndexHistory } from "../src/providers/macro/sentiment.js";
import { cboeChain } from "../src/providers/options/cboe.js";
import { easternInstant, nasdaqQuote, resolveNasdaq } from "../src/providers/nasdaq.js";
import { parseYahooChart } from "../src/providers/markets/yahoo.js";
import type { Instrument } from "../src/providers/types.js";
import { stubHttp } from "./helpers/http.js";

afterEach(() => vi.unstubAllGlobals());

const listing = (isin: string, mic: string, symbol: string, name = symbol) => ({
  isin,
  mic,
  link: `/en/product/etfs/${isin}-${mic}`,
  label: `<span class='name'><a href='/x'>${name}</a></span><span class='symbol'>${symbol}</span><span class='mic'>${mic}</span>`,
});
const factsheet = (currency: string) =>
  `<table><tr>\n<td>Trading currency</td>\n<td><strong>${currency}</strong></td></tr><tr><td>Quantity notation</td><td><strong>Number of units</strong></td></tr></table>`;

describe("Euronext listing currency", () => {
  it("reads the currency of a multi-currency listing from the exchange, never assumes EUR", async () => {
    const asked = stubHttp({
      "searchJSON?q=FR0000000011": { body: [listing("FR0000000011", "XPMC", "ESD")] },
      "FR0000000011-XPMC/fs_tradinginfo_block": { body: factsheet("USD") },
    });
    expect(await resolveEuronext("FR0000000011")).toMatchObject({ currency: "USD", symbol: "ESD.PA", mic: "XPMC" });
    expect(asked).toHaveLength(2);
  });
  it("finds a multi-currency ticker by its suffix", async () => {
    stubHttp({
      "searchJSON?q=USDX": { body: [listing("IE0000000012", "XAMC", "USDX")] },
      "IE0000000012-XAMC/": { body: factsheet("USD") },
    });
    expect(await resolveEuronext("USDX.AS")).toMatchObject({ currency: "USD", mic: "XAMC" });
  });
  it("refuses a listing whose currency cannot be read", async () => {
    stubHttp({
      "searchJSON?q=FR0000000029": { body: [listing("FR0000000029", "XPMC", "NOCCY")] },
      "FR0000000029-XPMC/": { status: 503, body: "busy" },
    });
    await expect(resolveEuronext("FR0000000029")).rejects.toThrow(/currency/);
  });
  it("prefers the EUR line of an ISIN listed in several currencies", async () => {
    stubHttp({
      "searchJSON?q=IE0000000038": {
        body: [listing("IE0000000038", "XAMC", "MANY"), listing("IE0000000038", "ETFP", "MANY"), listing("IE0000000038", "XAMS", "MANE")],
      },
      "IE0000000038-XAMS/": { body: factsheet("EUR") },
    });
    expect(await resolveEuronext("IE0000000038")).toMatchObject({ currency: "EUR", mic: "XAMS", symbol: "MANE.AS" });
  });
  it("resolves a Milan ETF (ETFplus) by its .MI ticker, with no extra request", async () => {
    const asked = stubHttp({ "searchJSON?q=MILETF": { body: [listing("IE0000000046", "ETFP", "MILETF")] } });
    expect(await resolveEuronext("MILETF.MI")).toMatchObject({ currency: "EUR", mic: "ETFP" });
    expect(asked).toHaveLength(1);
  });
});

const info = (over: Record<string, unknown>) => ({
  data: {
    symbol: "TICK",
    marketStatus: "Global Trading Session",
    primaryData: { lastSalePrice: "$135.21", netChange: "-6.23", percentageChange: "-4.40%", lastTradeTimestamp: "Dec 22, 2026 3:24 AM ET", isRealTime: true },
    secondaryData: { lastSalePrice: "$141.44", netChange: "+0.22", percentageChange: "+0.16%", lastTradeTimestamp: "Closed at Dec 21, 2026 4:00 PM ET" },
    ...over,
  },
});
const TICK: Instrument = { symbol: "TICK", market: "us", kind: "equity", name: "Tick", mic: "NASDAQ-GS", currency: "USD", venueId: "TICK|stocks" };

describe("Nasdaq quote time", () => {
  it("reads US Eastern times with the daylight-saving offset of their date", () => {
    expect(easternInstant("Dec 22, 2026 3:24 AM ET")).toBe("2026-12-22T03:24:00-05:00");
    expect(easternInstant("Jul 1, 2026 12:05 PM ET")).toBe("2026-07-01T12:05:00-04:00");
    expect(easternInstant("Jul 1, 2026 12:05 AM ET")).toBe("2026-07-01T00:05:00-04:00");
    expect(easternInstant("Oct 22, 2026")).toBeUndefined();
  });
  it("gives a trade its time and says when it is outside the regular session", async () => {
    stubHttp({ "/quote/TICK/info": { body: info({}) } });
    const q = await nasdaqQuote(TICK);
    expect(q.at).toBe("2026-12-22T03:24:00-05:00");
    expect(q.previousClose).toBe(141.44);
    expect(q.notes.join(" ")).toMatch(/outside the regular session.*141\.44 USD.*2026-12-21/);
  });
  it("keeps a closed market's price at its day, without a note", async () => {
    stubHttp({
      "/quote/TOCK/info": {
        body: info({
          marketStatus: "Closed",
          secondaryData: null,
          primaryData: { lastSalePrice: "$141.44", netChange: "+0.22", lastTradeTimestamp: "Dec 21, 2026" },
        }),
      },
    });
    const q = await nasdaqQuote({ ...TICK, symbol: "TOCK", venueId: "TOCK|stocks" });
    expect(q.at).toBe("2026-12-21");
    expect(q.notes).toEqual([]);
  });
});

describe("Nasdaq lookup", () => {
  it("reports an outage as an outage, not as an unknown ticker", async () => {
    stubHttp({ "/quote/OUTAGE/info": { status: 503, body: "down" } });
    await expect(resolveNasdaq("OUTAGE")).rejects.toMatchObject({ transient: true });
    await expect(resolveNasdaq("OUTAGE")).rejects.toThrow(/could not be looked up/);
  });
  it("still says there is no listing when every class answers without one", async () => {
    stubHttp({ "/quote/NOLIST/info": { body: { data: null, status: { rCode: 400 } } } });
    await expect(resolveNasdaq("NOLIST")).rejects.toThrow(/no US listing/);
  });
});

describe("CBOE refusals", () => {
  const cloudflare = "<!DOCTYPE html><html><head><title>Just a moment...</title></head></html>";
  const s3 = '<?xml version="1.0" encoding="UTF-8"?><Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>';
  it("reads the store's own AccessDenied as a symbol with no options", async () => {
    stubHttp({ "delayed_quotes/options/": { status: 403, body: s3 } });
    await expect(cboeChain("NOOPT")).rejects.toThrow(/lists no options/);
  });
  it("reads any other 403 as a refusal: whether options exist is unknown", async () => {
    stubHttp({ "delayed_quotes/options/": { status: 403, body: cloudflare } });
    await expect(cboeChain("NVDA")).rejects.toThrow(/refused.*unknown/);
    await expect(cboeChain("NVDA")).rejects.not.toThrow(/lists no options/);
  });
  it("applies the same rule to index histories", async () => {
    stubHttp({ "cdn.cboe.com": { status: 403, body: cloudflare } });
    await expect(cboeIndexHistory("VIX")).rejects.toThrow(/refused/);
  });
});

describe("Yahoo bars", () => {
  const day = 86_400;
  const t0 = Date.UTC(2026, 11, 16, 8) / 1000;
  const body = (close: Array<number | null>, price = 188) => ({
    chart: {
      result: [
        {
          meta: { symbol: "SAP.DE", currency: "EUR", gmtoffset: 3600, regularMarketPrice: price },
          timestamp: close.map((_, i) => t0 + i * day),
          indicators: { quote: [{ close, open: close, high: close, low: close, volume: close.map(() => 1) }] },
        },
      ],
    },
  });
  it("names the sessions Yahoo lists without a close when they are the latest", () => {
    const c = parseYahooChart(body([187, 188, null]))!;
    expect(c.bars.at(-1)!.date).toBe("2026-12-17");
    expect(c.notes.join(" ")).toMatch(/no close.*2026-12-18/);
    expect(parseYahooChart(body([187, null, 188]))!.notes.join(" ")).not.toMatch(/no close/);
  });
  it("drops the noise of Yahoo's 32-bit prices, and keeps a 64-bit price as sent", () => {
    const c = parseYahooChart(body([187.1999969482422, 0.10000000149011612, 41250.12345678]))!;
    expect(c.bars.map((b) => b.close)).toEqual([187.2, 0.1, 41250.12345678]);
  });
});

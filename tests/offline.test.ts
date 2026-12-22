// `--offline` serves only what is on disk: no request leaves, and what is not
// on disk is unavailable — not absent.
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchBytes, fetchText } from "../src/core/net.js";
import { setCacheMode } from "../src/engine.js";
import { resolveEuronext } from "../src/providers/euronext.js";
import { nasdaqQuote, resolveNasdaq } from "../src/providers/nasdaq.js";
import { stubHttp } from "./helpers/http.js";

afterEach(() => {
  setCacheMode({ refresh: false, offline: false });
  vi.unstubAllGlobals();
});

describe("--offline", () => {
  it("sends no request, whatever asks for one", async () => {
    const asked = stubHttp({ "": { body: "live" } });
    setCacheMode({ refresh: false, offline: true });
    expect(await fetchText("https://example.com/a")).toMatchObject({ ok: false, status: 0, error: expect.stringMatching(/offline/) });
    expect(await fetchBytes("https://example.com/b")).toMatchObject({ ok: false, status: 0 });
    await expect(nasdaqQuote({ symbol: "OFFL", market: "us", kind: "equity", currency: "USD", venueId: "OFFL|stocks" })).rejects.toThrow(/offline/);
    expect(asked).toEqual([]);
  });
  it("does not say a symbol is not listed when it was never looked up", async () => {
    setCacheMode({ refresh: false, offline: true });
    await expect(resolveNasdaq("NEVERSEEN")).rejects.toThrow(/offline/);
    await expect(resolveEuronext("NEVERSEEN.PA")).rejects.toThrow(/offline/);
  });
  it("asks again once back online", async () => {
    stubHttp({ "example.com/c": { body: "live" } });
    setCacheMode({ refresh: false, offline: true });
    await fetchText("https://example.com/c");
    setCacheMode({ refresh: false, offline: false });
    expect(await fetchText("https://example.com/c")).toMatchObject({ ok: true, body: "live" });
  });
});

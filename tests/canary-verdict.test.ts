import { describe, expect, it } from "vitest";
import { fold, judge, PATIENCE } from "../evals/canary.mjs";

const failed = (stderr: string) => judge({ status: 1, stderr }).verdict;

describe("what a failed network case means", () => {
  it("reads the cause in the words of the command", () => {
    expect(failed("ultrastock: cboe: CBOE refused the request for NVDA (HTTP 403) — whether it has listed options is unknown")).toBe("refused");
    expect(failed("ultrastock: ecb: series unavailable (503, busy)")).toBe("unreachable");
    expect(failed("ultrastock: euronext: instrument search failed (0, fetch failed)")).toBe("unreachable");
    expect(failed("ultrastock: binance-futures: Binance refuses requests from this location (HTTP 451) for BTCUSDT")).toBe("barred");
    expect(judge({ status: 1, stderr: "" })).toMatchObject({ verdict: "unreachable" });
  });
  it("calls an answer in another shape a drift", () => {
    expect(failed("ultrastock: yahoo: no price for SAP.DE")).toBe("drift");
    expect(judge({ status: 0, json: { notes: [] }, missing: ["US.rates.ust."] })).toMatchObject({
      verdict: "drift",
      detail: expect.stringMatching(/US\.rates/),
    });
  });
  it("reads why a run that exits 0 came back without its keys", () => {
    const json = { notes: ["binance unavailable (HTTP 451) — kraken stood in"] };
    expect(judge({ status: 0, json, missing: ["BTCUSDT.close"] }).verdict).toBe("barred");
    expect(judge({ status: 0, json, missing: [] }).verdict).toBe("ok");
  });
});

describe("when the canary turns red", () => {
  const run = (previous: unknown, verdict: string) => fold(previous, [{ id: "options", verdict, detail: "x" }]);
  it("is red at once on a drift", () => expect(run(undefined, "drift").red).toBe(true));
  it("lets an outage pass, then turns red when it lasts", () => {
    let state: ReturnType<typeof fold> | undefined;
    const reds = Array.from({ length: PATIENCE.unreachable }, () => {
      state = run(state, "unreachable");
      return state.red;
    });
    expect(reds).toEqual([false, false, false, true]);
    expect(run(run(undefined, "refused"), "refused").red).toBe(true);
  });
  it("starts the count again once the source answers", () => {
    expect(run(run(run(undefined, "refused"), "ok"), "refused")).toMatchObject({ red: false, missed: { options: 1 } });
  });
  it("never turns red on a location barred by law", () => expect(run(run(undefined, "barred"), "barred")).toMatchObject({ red: false, missed: {} }));
});

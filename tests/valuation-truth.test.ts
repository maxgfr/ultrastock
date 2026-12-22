// What `valuation` says of its own figures: the year they are from, their
// unit, and when a split or a share-count mismatch makes them wrong. Every
// source is stubbed.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dataset } from "../src/core/datasets.js";
import type { Instrument } from "../src/providers/types.js";

const fetchedAt = "2026-11-09T08:00:00.000Z";
const instrument: Instrument = {
  symbol: "SPLT.PA",
  market: "euronext",
  kind: "equity",
  currency: "EUR",
  isin: "FR0000000001",
  mic: "XPAR",
  venueId: "FR0000000001-XPAR",
};
const state = vi.hoisted(() => ({
  eps: 1.1,
  splits: [] as Array<{ date: string; numerator: number; denominator: number }>,
  splitError: undefined as string | undefined,
  statements: true,
}));

vi.mock("../src/providers/router.js", () => ({
  resolveSymbol: async () => ({ instrument, notes: [] }),
  getQuote: async () => ({ instrument, price: 20, at: "2026-11-06", provenance: { source: "euronext", fetchedAt, official: true }, notes: [] }),
  getHistory: async () => {
    throw new Error("no history in this test");
  },
  getSplits: async (_i: Instrument, since: string) => {
    if (state.splitError) throw new Error(state.splitError);
    return state.splits.filter((s) => s.date > since);
  },
}));
vi.mock("../src/providers/fundamentals/esef.js", () => ({
  esefFundamentals: async (): Promise<Dataset> => {
    if (!state.statements) throw new Error("filings.xbrl.org: no report (503)");
    const year = (fy: number, v: Record<string, number>) =>
      Object.entries(v).map(([id, value]) => ({ key: `SPLT.PA.fund.${id}.FY${fy}`, label: `SPLT.PA ${id} FY${fy}`, value, unit: "EUR", asOf: `${fy}-12-31` }));
    return {
      kind: "fundamentals",
      title: "SPLT.PA key metrics",
      subject: "SPLT.PA",
      points: [
        ...year(2025, {
          revenue: 1150,
          netIncome: 110,
          operatingCashFlow: 150,
          capex: 50,
          assets: 2000,
          liabilities: 800,
          equity: 1200,
          epsDiluted: state.eps,
        }),
        ...year(2024, { revenue: 1000, netIncome: 80, operatingCashFlow: 120, capex: 40, assets: 1000, liabilities: 400, equity: 600 }),
        { key: "SPLT.PA.fund.weightedAverageShares.FY2025", label: "SPLT.PA shares FY2025", value: 100, unit: "shares", asOf: "2025-12-31" },
      ],
      provenance: { source: "esef", fetchedAt, delay: "filing", official: true, asOf: "2025-12-31" },
      notes: [],
    };
  },
}));
vi.mock("../src/providers/external/crible.js", () => ({
  cribleCompany: async () => {
    throw new Error("crible is not installed");
  },
  cribleStaleWarning: async () => undefined,
}));
const down = async () => {
  throw new Error("no curve in this test");
};
vi.mock("../src/providers/macro/ecb.js", () => ({ ecbYieldCurve: down }));
vi.mock("../src/providers/macro/treasury.js", () => ({ treasuryCurve: down }));

const { valuationRun } = await import("../src/analyze/valuation.js");
const { valuationLine } = await import("../src/analyze/full.js");
const { EvidenceStore } = await import("../src/core/evidence.js");
const now = new Date("2026-11-09T09:00:00Z");
const value = async () => {
  const dir = mkdtempSync(join(tmpdir(), "us-val-truth-"));
  const v = await valuationRun("SPLT.PA", dir, { now });
  return { v, item: (key: string) => EvidenceStore.load(dir)!.byKey(`SPLT.PA.${key}`), notes: v.notes.join("\n") };
};

beforeEach(() => Object.assign(state, { eps: 1.1, splits: [], splitError: undefined, statements: true }));

describe("what the figures of a valuation say of themselves", () => {
  it("names the fiscal year behind a multiple, and how old it is", async () => {
    const { item, notes } = await value();
    expect(item("mult.pe")).toMatchObject({ label: "SPLT.PA P/E at 20 EUR, fiscal year ended 2025-12-31" });
    expect(notes).toMatch(/fiscal year ended 2025-12-31, 10 months ago — not the last twelve months/);
  });
  it("gives every figure its unit: an accrual test holds an amount, ROA a ratio", async () => {
    const { item } = await value();
    expect(item("score.piotroski.accrual")).toMatchObject({ value: 150, unit: "EUR" });
    expect(item("quality.roa")).toMatchObject({ unit: "ratio", label: "SPLT.PA return on assets (FY2025)" });
  });
  it("says how many criteria a partial score rests on", async () => {
    const { item } = await value();
    expect(item("score.piotroski")!.label).toMatch(/Piotroski.*\(FY2025, \d of 9 criteria computable\)/);
  });
  it("prints the margin of safety in %, as registered", async () => {
    const { v, item } = await value();
    const registered = item("dcf.marginOfSafety")!.value as number;
    expect(valuationLine(v)).toContain(`margin of safety ${registered.toFixed(1)} %`);
  });
});

describe("share counts that no longer match the price", () => {
  it("gives no multiple after a split the statements predate", async () => {
    state.splits = [{ date: "2026-06-10", numerator: 10, denominator: 1 }];
    const { v, item, notes } = await value();
    for (const k of ["mult.pe", "mult.marketCap", "dcf.expected"]) expect(item(k)).toBeUndefined();
    expect(v.marginOfSafety).toBeUndefined();
    expect(notes).toMatch(/split its shares \(10:1 on 2026-06-10\)/);
    expect(item("quality.netMargin")).toBeDefined();
  });
  it("says so when splits could not be checked", async () => {
    state.splitError = "yahoo: throttled";
    expect((await value()).notes).toMatch(/splits since 2025-12-31 not checked \(yahoo: throttled\)/);
  });
  it("gives no P/E on an EPS that is not per the share priced", async () => {
    state.eps = 11; // ten times the net income per share outstanding
    const { item, notes } = await value();
    expect(item("mult.pe")).toBeUndefined();
    expect(item("mult.grahamNumber")).toBeUndefined();
    expect(item("mult.marketCap")).toMatchObject({ value: 2000 });
    expect(notes).toMatch(/EPS of 11 and net income per share outstanding of 1\.10 disagree/);
  });
});

describe("no statements", () => {
  it("says which sources failed, not that there are none", async () => {
    state.statements = false;
    await expect(value()).rejects.toThrow(/could be read — filings unavailable \(filings\.xbrl\.org.*crible unavailable/);
  });
});

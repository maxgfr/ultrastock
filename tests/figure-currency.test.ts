// A figure is evidence with its currency: "5.7 billion euros" in a release supports no claim in dollars, and a calc
// neither changes a currency nor adds two of them without a rate.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { calcEvidence, calcFromDocument } from "../src/calc.js";
import { checkAnswer, NOTE_KINDS } from "../src/check.js";
import { EvidenceStore } from "../src/core/evidence.js";

const fetchedAt = "2026-10-23T18:00:00Z";

/** A run whose E1 is a document holding `text`, followed by `items` (E2…). */
function run(text: string, items: Array<{ key: string; value: number; unit?: string }> = []): string {
  const dir = mkdtempSync(join(tmpdir(), "us-currency-"));
  mkdirSync(join(dir, "sources"), { recursive: true });
  writeFileSync(join(dir, "sources", "E1.md"), text);
  const s = EvidenceStore.open(dir);
  s.add({
    key: "doc.release",
    label: "half-year release",
    value: "half-year release",
    source: "example.com",
    fetchedAt,
    official: true,
    doc: { path: "sources/E1.md", chars: text.length, hash: "x" },
  });
  for (const i of items) s.add({ ...i, label: i.key, source: "yahoo", fetchedAt, official: false });
  s.save();
  return dir;
}

/** What `check` fails in an answer (notes left out). */
function failures(dir: string, answer: string): string[] {
  const r = checkAnswer(dir, answer);
  if ("error" in r) throw new Error(r.error);
  return r.problems.filter((p) => !NOTE_KINDS.has(p.kind)).map((p) => p.message);
}
const from = (dir: string, written: string, unit?: string) => calcFromDocument(dir, "E1", written, { label: "x", unit }).item;

const RELEASE = `# First half 2026

Net profit, Group share, came to 5.7 billion euros, up 4 % from a year before.
Operating margin was 22.6 %. The Group employs 213,000 people.
`;

describe("a figure read in a document", () => {
  it("is refused in a currency the document does not give it", () => {
    const dir = run(RELEASE);
    expect(() => from(dir, "5.7 billion USD")).toThrow(/states .* in EUR, not in USD/);
    expect(() => from(dir, "$5.7 billion")).toThrow(/not in \$/);
    expect(() => from(dir, "5.7 billion", "USD")).toThrow(/not in USD/);
    expect(() => from(dir, "5.7 billion euros", "USD")).toThrow(/not the currency/);
    expect(failures(dir, "Net profit was 5.7 billion USD [E1].")).toHaveLength(1);
    expect(failures(dir, "Net profit was $5.7 billion [E1].")).toHaveLength(1);
    expect(failures(dir, "Net profit was 5.7 billion dollars [E1].")).toHaveLength(1);
  });
  it("is registered in the document's currency, asked for or not", () => {
    for (const written of ["5.7 billion euros", "€5.7bn", "5,7 milliards d'euros", "5.7 billion EUR", "5.7 billion"])
      expect(from(run(RELEASE), written)).toMatchObject({ value: 5.7e9, unit: "EUR" });
    expect(from(run(RELEASE), "5.7 billion", "EUR")).toMatchObject({ value: 5.7e9, unit: "EUR" });
    expect(failures(run(RELEASE), "Net profit was €5.7 billion [E1], a 22.6 % margin [E1].")).toEqual([]);
  });
  it("gets no currency from a document that names none", () => {
    const dir = run("Net profit came to 5.7 billion in the first half.\n");
    expect(() => from(dir, "5.7 billion EUR")).toThrow(/without a currency/);
    expect(from(dir, "5.7 billion").unit).toBeUndefined();
    expect(failures(dir, "Net profit was 5.7 billion euros [E1].")).toHaveLength(1);
    expect(failures(dir, "Net profit was 5.7 billion [E1].")).toEqual([]);
  });
  it("takes a bare table figure in the currency its heading names", () => {
    const dir = run("(in millions of euros)\n\n| | 2026 | 2025 |\n|---|---|---|\n| Revenue | 84,683 | 86,153 |\n");
    expect(failures(dir, "Revenue was 84,683 EUR [E1].")).toEqual([]);
    expect(failures(dir, "Revenue was 84,683 USD [E1].")).toHaveLength(1);
  });
  it("keeps two currencies of one page apart", () => {
    const dir = run("Revenue was $12.4 billion.\nThe acquisition cost 3.1 billion euros.\n");
    expect(failures(dir, "Revenue was $12.4 billion [E1] and the acquisition cost €3.1 billion [E1].")).toEqual([]);
    expect(failures(dir, "Revenue was €12.4 billion [E1].")).toHaveLength(1);
    expect(failures(dir, "The acquisition cost $3.1 billion [E1].")).toHaveLength(1);
  });
  it("tells one dollar from another when the page does", () => {
    const hk = run("Revenue rose to HK$45.2 billion.\n");
    expect(failures(hk, "Revenue was HK$45.2 billion [E1].")).toEqual([]);
    expect(failures(hk, "Revenue was US$45.2 billion [E1].")).toHaveLength(1);
    expect(from(hk, "HK$45.2 billion").unit).toBe("HKD");
    expect(from(run("Revenue rose to US$45.2 billion.\n"), "$45.2 billion").unit).toBe("USD");
  });
  it("asks which currency a sign for two stands for", () => {
    const dir = run("Operating income was ¥1.2 trillion.\n");
    expect(() => from(dir, "¥1.2 trillion")).toThrow(/pass --unit/);
    expect(from(dir, "¥1.2 trillion", "JPY")).toMatchObject({ value: 1.2e12, unit: "JPY" });
    expect(() => from(dir, "¥1.2 trillion", "EUR")).toThrow(/not the currency/);
  });
  it("never files a percentage as an amount", () => {
    expect(() => from(run(RELEASE), "22.6 %", "EUR")).toThrow(/percentage/);
    expect(from(run(RELEASE), "22.6 %")).toMatchObject({ value: 22.6, unit: "%" });
  });
});

describe("a figure that is no amount", () => {
  it("is not read as one because a currency is named after it", () => {
    const dir = run(RELEASE, [
      { key: "PORTFOLIO.real.usd", value: 62.1, unit: "%" }, // E2
      { key: "PORTFOLIO.real.eur", value: 12.3, unit: "%" }, // E3
      { key: "DG.stores", value: 20594, unit: "count" }, // E4
      { key: "AAA.PA.quote.price", value: 62.1, unit: "EUR" }, // E5
    ]);
    expect(failures(dir, "The book is 62.1 % USD [E2].")).toEqual([]);
    expect(failures(dir, "The book is 62.1% dollar [E2] and 12.3 % euro [E3].")).toEqual([]);
    expect(failures(dir, "It runs 20,594 Dollar General stores [E4].")).toEqual([]);
    // An amount stays held to its currency, and a price is still no percentage.
    expect(failures(dir, "The price is 62.1 dollars [E5].")).toHaveLength(1);
    expect(failures(dir, "The book is 62.1 % euro [E5].")).toHaveLength(1);
  });
});

describe("a formula over amounts", () => {
  const items = [
    { key: "AAA.PA.quote.price", value: 100, unit: "EUR" }, // E2
    { key: "BBB.quote.price", value: 50, unit: "USD" }, // E3
    { key: "EUR.fx.USD", value: 1.25, unit: "USD" }, // E4
    { key: "AAA.PA.shares", value: 10, unit: "shares" }, // E5
    { key: "AAA.PA.quote.low", value: 80, unit: "EUR" }, // E6
    { key: "BTCUSDT.quote.price", value: 80000, unit: "USDT" }, // E7
    { key: "BTC.deriv.index", value: 79000, unit: "USD" }, // E8
    { key: "BTC.held", value: 0.5, unit: "BTC" }, // E9
  ];
  const calc = (formula: string, unit?: string) => calcEvidence(run(RELEASE, items), formula, { label: "x", unit }).item;

  it("refuses a unit its inputs do not bear out", () => {
    expect(() => calc("E2 * E5", "USD")).toThrow(/--unit USD: the inputs give EUR/);
    expect(() => calc("(E2 / E6 - 1) * 100", "EUR")).toThrow(/no amount of money/);
    expect(calc("E2 * E5", "EUR")).toMatchObject({ value: 1000, unit: "EUR" });
  });
  it("adds or compares two currencies only through a rate", () => {
    for (const f of ["E2 + E3", "max(E2, E3)", "(E2 - E3) / E2 * 100"]) expect(() => calc(f), f).toThrow(/adds or compares EUR with USD/);
    expect(() => calc("E2 / E3", "x")).toThrow(/exchange rate/);
    expect(calc("E2 * E4 + E3", "USD")).toMatchObject({ value: 175, unit: "USD" });
    expect(calc("E2 + E3 / E4")).toMatchObject({ value: 140, unit: "EUR" });
  });
  it("keeps a price or a rate in its own currency, coins included", () => {
    expect(calc("E7 * 3")).toMatchObject({ value: 240000, unit: "USDT" });
    expect(calc("E7 - E8", "USD")).toMatchObject({ value: 1000, unit: "USD" });
    expect(calc("E8 * E9")).toMatchObject({ value: 39500, unit: "USD" });
    expect(calc("E9 * E7", "USDT")).toMatchObject({ value: 40000, unit: "USDT" });
    expect(calc("(E7 / E8 - 1) * 100", "%")).toMatchObject({ unit: "%" });
    expect(calc("E4 * 100")).toMatchObject({ value: 125, unit: "USD" });
    expect(() => calc("E7 + E2")).toThrow(/adds or compares/);
    expect(() => calc("E9 * E7", "EUR")).toThrow(/--unit EUR/);
  });
  it("is registered in its inputs' currency when none is asked", () => {
    expect(calc("E2 - E6")).toMatchObject({ value: 20, unit: "EUR" });
    expect(calc("(E2 / E6 - 1) * 100", "%")).toMatchObject({ value: 25, unit: "%" });
    expect(calc("E2 / E6").unit).toBeUndefined();
    const dir = run(RELEASE, items);
    calcEvidence(dir, "E2 - E6", { label: "gap" });
    expect(failures(dir, "The gap is 20 USD [E10].")).toHaveLength(1);
    expect(failures(dir, "The gap is 20 EUR [E10].")).toEqual([]);
  });
});

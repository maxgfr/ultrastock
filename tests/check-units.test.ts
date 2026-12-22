// `check` reads the unit and the sign written on a figure, not its digits
// alone: "141.44 EUR" is not the 141.44 USD the evidence holds.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer, NOTE_KINDS } from "../src/check.js";
import { EvidenceStore } from "../src/core/evidence.js";

const dir = mkdtempSync(join(tmpdir(), "check-units-"));
EvidenceStore.update(dir, (s) => {
  const items: Array<[string, number, string | undefined]> = [
    ["usd", 141.44, "USD"], // E1
    ["pct", -4.4, "%"], // E2
    ["ratio", 0.718, "ratio"], // E3
    ["fx", 1.0707, "USD"], // E4
    ["usdt", 45446.82, "USDT"], // E5
    ["index", 8120.5, "EUR"], // E6, an index stored in its currency
    ["big", 188_576_644_501, "USD"], // E7
    ["rsi", 62.1, "index"], // E8
    ["bp", 26.6, "bp"], // E9
    ["count", 1500, "count"], // E10
    ["debt", 5.2, "USD bn"], // E11
    ["pp", 141.44, undefined], // E12
  ];
  for (const [key, value, unit] of items)
    s.add({ key, label: key, value, ...(unit ? { unit } : {}), source: "test", fetchedAt: "2026-11-10T10:00:00.000Z", official: true });
});
const refused = (answer: string): boolean => {
  const r = checkAnswer(dir, answer, { now: new Date("2026-11-11T10:00:00Z") });
  if ("error" in r) throw new Error(r.error);
  return r.problems.some((p) => !NOTE_KINDS.has(p.kind));
};

describe("a figure in the wrong unit is refused", () => {
  it.each([
    "NVDA closed at 141.44 EUR [E1].",
    "NVDA closed at €141.44 [E1].",
    "NVDA closed at 141,44 € [E1].",
    "NVDA closed at £141.44 [E1].",
    "Revenue reached 188.6 bn EUR [E7].",
    "Bitcoin trades at 45 446.82 EUR [E5].",
    "NVDA gained 141.44 % [E1].",
    "The spread is 14144 bps [E1].",
    "The correlation is 0.718 % [E3].",
    "The change was 4.4 USD [E2].",
    "Net debt is 5.2 EUR [E11].",
  ])("%s", (a) => expect(refused(a)).toBe(true));
});

describe("a figure with the wrong sign written on it is refused", () => {
  it.each(["NVDA moved +4.4 % [E2].", "NVDA moved +4.40% over the session [E2]."])("%s", (a) => expect(refused(a)).toBe(true));
});

describe("a figure that looks like a label is still read", () => {
  it.each([
    "The target is 2,050 [E1].",
    "The target is 1 950 [E1].",
    "The level at 450 re-tested twice [E1].",
    "Le cours est à 450 y compris les frais [E1].",
    "The level at 450 e [E1].",
    "Volume was 1.6e3 [E10].",
    "It costs 1.5e3 USD [E1].",
  ])("%s", (a) => expect(refused(a)).toBe(true));
});

describe("the units that say the same thing still pass", () => {
  it.each([
    "NVDA closed at 141.44 USD [E1].",
    "NVDA closed at $141.44 [E1].",
    "NVDA closed at 141.44 [E1].",
    "Bitcoin trades at 45 446.82 USD, or $45,447 [E5].",
    "NVDA moved -4.4 % [E2], a fall of 4.4 % [E2].",
    "The correlation is 0.718, or 71.8 % [E3].",
    "One euro buys 1.0707 USD; EUR/USD is 1.0707 and USD/EUR 1.0707, in USD per EUR 1.0707 [E4].",
    "The CAC 40 stands at 8 120.5 pts [E6].",
    "Revenue reached 188.6 bn USD [E7], or $188.6 billion [E7].",
    "The RSI is 62.1 [E8].",
    "The curve is at 26.6 bp [E9].",
    "Volume was 1.5e3 [E10].",
    "In 2050 and 1950, the 200-day, the 3rd and the 21st, 14 j and 52 weeks are labels, not figures [E1].",
    "The margin was 141.44 % [E12].",
    "Net debt is 5.2 bn USD [E11].",
  ])("%s", (a) => expect(refused(a)).toBe(false));
});

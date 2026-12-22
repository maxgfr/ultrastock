// "16.6 % above its 200-day average", cited to −16.6 %, has the right digits and
// says the opposite. It is refused only where the sentence names the reference
// the item measures from: everywhere else the direction depends on who is
// compared to whom, and a true sentence must never be refused.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer, NOTE_KINDS } from "../src/check.js";
import { EvidenceStore } from "../src/core/evidence.js";

const dir = mkdtempSync(join(tmpdir(), "check-direction-"));
EvidenceStore.update(dir, (s) => {
  const items: Array<[string, number, string, string?]> = [
    ["X close vs 200-day average", -16.6324, "%", "(close / sma200 − 1) × 100"], // E1
    ["X distance from 52-week high", -43.4816, "%", "(close / high52w − 1) × 100"], // E2
    ["X latest price", 369.8, "EUR"], // E3
    ["X 52-week low", 357.15, "EUR"], // E4
    ["X over its low", 3.5419, "%", "(E3 / E4 - 1) * 100"], // E5
    ["distance to the 52-week low", 3.4208, "%", "(E3 - E4) / E3 * 100"], // E6
    ["X 3m price return", -6.8279, "%", "(close / close[63 bars ago] − 1) × 100"], // E7
    ["X 200-day simple moving average", 443.5775, "EUR"], // E8
    ["SMA50 vs SMA200", -11.7, "%", "(SMA50 / SMA200 − 1) × 100"], // E9
    ["X close vs the 50-day SMA", 0.02, "%", "(close / SMA50 − 1) × 100"], // E10
    ["share of members", 16.63, "%"], // E11
    ["X over its low, the other form", 3.5419, "%", "(E3 - E4) / E4 * 100"], // E12
  ];
  for (const [label, value, unit, formula] of items)
    s.add({ key: label, label, value, unit, ...(formula ? { formula } : {}), source: "test", fetchedAt: "2026-12-22T10:00:00.000Z", official: true });
});
const problems = (answer: string) => {
  const r = checkAnswer(dir, answer, { now: new Date("2026-12-22T12:00:00Z") });
  if ("error" in r) throw new Error(r.error);
  return r.problems.filter((p) => !NOTE_KINDS.has(p.kind)).map((p) => p.message);
};

describe("a direction the evidence contradicts is refused", () => {
  it.each([
    "X trades 16.6 % above its 200-day average [E1].",
    "X trades 16.6% above the 200-day average of 443.58 € [E1] [E8].",
    "X is above its 200-day average by 16.6 % [E1].",
    "X holds above its 200-day average (16.6 % [E1]).",
    "Le titre est 16,6 % au-dessus de sa moyenne mobile à 200 jours [E1].",
    "Le titre est 16,6 % au-dessus de la MM200 [E1].",
    "X is 43.5 % above its 52-week high [E2].",
    "X sits 3.5 % below its 52-week low [E5].",
    "X sits 3.5 % under its 52-week low [E12].",
    "Le titre est 3,5 % sous son plus bas de 52 semaines [E5].",
    "The 50-day average is 11.7 % above the 200-day [E9].",
  ])("%s", (answer) => {
    expect(problems(answer).join(" ")).toMatch(/says (?:above|below).*(?:is|sits) (?:above|below)/);
  });
});

describe("a true sentence passes, whichever way it is turned", () => {
  it.each([
    "X trades 16.6 % below its 200-day average [E1].",
    "X trades −16.6 % below its 200-day average [E1].",
    "Le titre est 16,6 % sous sa MM200 [E1].",
    "Le titre est -16,6 % sous sa moyenne à 200 jours [E1].",
    "X is below its 200-day average by 16.6 % [E1].",
    "X is 43.5 % below its 52-week high [E2], and 3.5 % above its 52-week low [E5].",
    "Le titre est 43,5 % sous son plus haut de 52 semaines [E2] et 3,5 % au-dessus du plus bas de 52 semaines [E5].",
    // The other way round: the reference is the subject.
    "The 200-day average sits 16.6 % above the price [E1].",
    "Its 52-week low is 3.4 % below the price [E6].",
    "The 52-week low lies 3.4 % below [E6].",
    "The 200-day is 11.7 % above the 50-day average [E9].",
    // No reference named, or another one.
    "X trades 16.6 % above 443.58 € [E1] [E8].",
    "X lost 6.8 % in three months, above its 200-day average or not [E7].",
    "A recovery needs a close above the 200-day average, 16.6 % away [E1].",
    "Resistance: the 200-day average, 16.6 % above [E1].",
    // Another cited item holds the figure: which one the sentence means is not known.
    "16.6 % of members are above their 200-day average [E1] [E11].",
    // Not stated as a fact.
    "X is not 16.6 % above its 200-day average [E1].",
    "Le titre n'est plus 16,6 % au-dessus de sa MM200 [E1].",
    "If X were 16.6 % above its 200-day average, the trend would be up [E1].",
    // Rounds to nothing: neither side.
    "X is 0.0 % below its 50-day average [E10].",
  ])("%s", (answer) => {
    expect(problems(answer)).toEqual([]);
  });
});

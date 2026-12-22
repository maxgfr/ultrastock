// Sub-unit currencies: London prints prices in pence, Johannesburg in cents,
// Tel Aviv in agorot. No reference rate exists for them, and reading one as its
// currency is wrong by a hundred, so every amount is brought to the main unit
// where it enters.

export interface SubUnit {
  currency: string;
  per: number;
  name: string;
}

/** The codes sources write (case matters: GBp is pence, GBP is pounds). */
export const SUBUNITS: Readonly<Record<string, SubUnit>> = {
  GBp: { currency: "GBP", per: 100, name: "pence" },
  GBX: { currency: "GBP", per: 100, name: "pence" },
  ZAc: { currency: "ZAR", per: 100, name: "cents" },
  ILA: { currency: "ILS", per: 100, name: "agorot" },
};

/** The currency a user or a statement wrote: its ISO code, and the sub-unit it named when it was one. */
export function readCurrency(raw: string): { currency: string; sub?: SubUnit } {
  const code = raw.trim();
  const upper = code.toUpperCase();
  const sub = SUBUNITS[code] ?? (upper === "GBX" || upper === "ILA" ? SUBUNITS[upper] : upper === "ZAC" ? SUBUNITS.ZAc : undefined);
  return sub ? { currency: sub.currency, sub } : { currency: upper };
}

/** An amount brought out of its sub-unit, without the division's binary noise. */
export const toMainUnit = (x: number, sub: SubUnit): number => Number((x / sub.per).toPrecision(12));

// Daily bars resampled to weekly (ISO weeks, Monday start) and monthly bars,
// for the higher-timeframe context (PWH/PWL, PMH/PML, the HTF chart inset).
//
// Input is daily bars in date order; a bar's period comes from the first ten
// characters of its date (YYYY-MM-DD). Each period: open = first open, high =
// max high, low = min low, close = last close, volume = sum (undefined when no
// bar has volume), date = the first bar's date.
//
// The last period may still be in progress: `partialLast` says so. A market
// that trades on weekends (any Saturday/Sunday bar in the input) closes its
// week on Sunday and its month on the last calendar day; otherwise the week
// closes on Friday and the month on its last weekday. Holidays are unknown
// here, so a period whose last session is a holiday-shortened Thursday reads
// as partial — the conservative side.
import type { Bar } from "../providers/types.js";

export interface Resampled {
  bars: Bar[];
  /** The last period has not reached its last session yet. */
  partialLast: boolean;
}

const DAY = 86_400_000;
const dayOf = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
/** ISO weekday: Monday = 1 … Sunday = 7. */
const isoWeekday = (t: number) => ((new Date(t).getUTCDay() + 6) % 7) + 1;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

function aggregate(bars: readonly Bar[], keyOf: (t: number) => string): Bar[] {
  const out: Bar[] = [];
  let key: string | undefined;
  let cur: Bar | undefined;
  for (const b of bars) {
    const k = keyOf(dayOf(b.date));
    if (!cur || k !== key) {
      cur = { date: b.date, open: b.open, high: b.high, low: b.low, close: b.close };
      if (b.volume !== undefined) cur.volume = b.volume;
      out.push(cur);
      key = k;
      continue;
    }
    cur.high = Math.max(cur.high, b.high);
    cur.low = Math.min(cur.low, b.low);
    cur.close = b.close;
    if (b.volume !== undefined) cur.volume = (cur.volume ?? 0) + b.volume;
  }
  return out;
}

const tradesWeekends = (bars: readonly Bar[]) => bars.some((b) => isoWeekday(dayOf(b.date)) >= 6);

/** Monday of the ISO week containing day `t`. */
const weekKey = (t: number) => iso(t - (isoWeekday(t) - 1) * DAY);

export function resampleWeekly(bars: readonly Bar[]): Resampled {
  const out = aggregate(bars, weekKey);
  const last = bars[bars.length - 1];
  if (!last) return { bars: out, partialLast: false };
  const lastDay = tradesWeekends(bars) ? 7 : 5;
  return { bars: out, partialLast: isoWeekday(dayOf(last.date)) < lastDay };
}

export function resampleMonthly(bars: readonly Bar[]): Resampled {
  const out = aggregate(bars, (t) => iso(t).slice(0, 7));
  const last = bars[bars.length - 1];
  if (!last) return { bars: out, partialLast: false };
  const t = dayOf(last.date);
  const d = new Date(t);
  // the month's final session: its last calendar day, stepped back to a Friday for a weekday market
  let end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0);
  if (!tradesWeekends(bars)) while (isoWeekday(end) >= 6) end -= DAY;
  return { bars: out, partialLast: t < end };
}

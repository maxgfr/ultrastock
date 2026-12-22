// Share splits (and bonus issues) the ledger does not know about. A quote is
// per share of today's count; a ledger quantity bought before a 10-for-1
// split is not, unless the split was booked. Multiplying the two shows a tenth
// of the position with no sign that anything is wrong. The ledger alone cannot
// tell, and nothing is corrected here: the line is named, with the command that
// books the split.
import { cachedJson, TTL } from "../core/cache.js";
import { clockNow } from "../core/net.js";
import { mapLimit } from "../engine.js";
import { getSplitHistory, type SplitHistory } from "../providers/router.js";
import type { Instrument } from "../providers/types.js";
import { lineOpenedAt, type Transaction } from "./ledger.js";

const DAY = 86_400_000;
/** A split booked up to this long before its ex-date (announcement, record date) is that split. */
const EARLY_DAYS = 10;

export interface UnbookedSplit {
  account: string;
  symbol: string;
  /** Ex-date. */
  date: string;
  /** New shares per old one. */
  ratio: number;
}

/**
 * The splits of one listing that a held line went through and the ledger does
 * not hold. A line whose purchases before the split carry a price on the new
 * count (a broker restates its history) is already right, and left out. Pure.
 */
export function unbookedSplits(txs: readonly Transaction[], symbol: string, currency: string, history: SplitHistory): UnbookedSplit[] {
  const found: UnbookedSplit[] = [];
  const factorAfter = (day: string) => history.splits.filter((s) => s.date > day).reduce((f, s) => (f * s.numerator) / s.denominator, 1);
  /** The adjusted close of a day, or of the last session in the week before it. */
  const closeOn = (day: string) => {
    const bar = history.closes.filter((c) => c.date <= day).at(-1);
    return bar && Date.parse(day) - Date.parse(bar.date) <= 7 * DAY ? bar.close : undefined;
  };
  for (const [key, openedAt] of lineOpenedAt(txs)) {
    const cut = key.lastIndexOf("|");
    const account = key.slice(0, cut);
    if (key.slice(cut + 1) !== symbol) continue;
    const opened = openedAt.slice(0, 10);
    const line = txs.filter((t) => t.account === account && t.symbol === symbol);
    const booked = line.filter((t) => t.type === "split").map((t) => ({ day: t.date.slice(0, 10), ratio: t.quantity! }));
    for (const s of history.splits) {
      const ratio = s.numerator / s.denominator;
      if (s.date <= opened || !(ratio > 0) || ratio === 1) continue;
      const earliest = new Date(Date.parse(s.date) - EARLY_DAYS * DAY).toISOString().slice(0, 10);
      const match = booked.findIndex((b) => b.day >= earliest && Math.abs(b.ratio / ratio - 1) < 0.01);
      if (match >= 0) {
        booked.splice(match, 1);
        continue;
      }
      const restated = line
        .filter((t) => t.type === "buy" && t.price && t.currency === currency && t.date.slice(0, 10) >= opened && t.date.slice(0, 10) < s.date)
        .map((t) => {
          const day = t.date.slice(0, 10);
          const close = closeOn(day);
          if (!close) return undefined;
          // Nearer the adjusted close than the price printed that day: the units are on the new count.
          return Math.abs(Math.log(t.price! / close)) < Math.abs(Math.log(t.price! / (close * factorAfter(day))));
        });
      if (restated.length && restated.every((r) => r === true)) continue;
      found.push({ account, symbol, date: s.date, ratio });
    }
  }
  return found;
}

export interface SplitCheck {
  unbooked: UnbookedSplit[];
  /** Listings whose splits could not be read: whether one is missing is not known. */
  unread: string[];
  notes: string[];
}

/** The lines a missing split leaves on the old share count (`account|symbol`), and what is missing: `valueBook` leaves them out. */
export function wrongCounts(unbooked: readonly UnbookedSplit[]): Map<string, string> {
  return new Map(
    unbooked.map((s) => [`${s.account}|${s.symbol}`, `split of ${s.symbol} in ${s.account} (${Number(s.ratio.toPrecision(6))} for 1 on ${s.date})`]),
  );
}

/**
 * Check the held shares and funds of a ledger for splits it does not hold.
 * Never throws: a listing whose splits could not be read is named, because
 * its value is then only as good as the user's own bookkeeping. The command
 * that books a split names `book`, the one these transactions are from.
 */
export async function checkSplits(txs: readonly Transaction[], held: ReadonlyMap<string, Instrument>, book: string, now = clockNow()): Promise<SplitCheck> {
  const opened = lineOpenedAt(txs);
  const listings = [...held].filter(([, i]) => (i.kind === "equity" || i.kind === "etf") && i.market !== "crypto" && i.market !== "fund");
  const today = now.toISOString().slice(0, 10);
  const results = await mapLimit(listings, 4, async ([symbol, instrument]) => {
    const since = [...opened]
      .filter(([k]) => k.endsWith(`|${symbol}`))
      .map(([, d]) => d.slice(0, 10))
      .sort()[0];
    // Bought today: no split can have come since.
    if (!since || since >= today) return { symbol, unbooked: [] };
    try {
      const history = await cachedJson<SplitHistory>(`splits:${symbol}:${since}`, TTL.daily, () => getSplitHistory(instrument, since, now));
      if (!history) return { symbol, failed: "offline" };
      return { symbol, unbooked: unbookedSplits(txs, symbol, instrument.currency, history) };
    } catch (e) {
      return { symbol, failed: (e as Error).message.split("\n")[0]! };
    }
  });
  const unbooked = results.flatMap((r) => r.unbooked ?? []);
  const notes = unbooked.map(
    (s) =>
      `${s.symbol} in ${s.account}: ${Number(s.ratio.toPrecision(6))} new share(s) for each old one on ${s.date}, and the ledger books no such split — its quantity, value, gain and weight are wrong if the units were entered before it. ` +
      `Book it: \`ultrastock portfolio add split --account ${s.account} --symbol ${s.symbol} --quantity ${Number(s.ratio.toPrecision(12))} --date ${s.date} --book ${book}\``,
  );
  const failed = results.filter((r) => r.failed);
  if (failed.length)
    notes.push(
      `splits since the purchase not checked for ${failed.map((r) => r.symbol).join(", ")} (${failed[0]!.failed}): a split the ledger does not hold would put the position out by its ratio`,
    );
  return { unbooked, unread: failed.map((r) => r.symbol), notes };
}

/** Why no equity point is recorded for a book with a split missing. */
export const UNBOOKED_SPLIT_VALUATION = "a split is missing from the ledger: what the book is worth is not known, so the equity curve is not written";

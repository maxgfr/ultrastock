// What every statement parser shares: the result shape, a CSV reader that
// remembers the physical line each row started on (so a skipped row can be
// pointed at), date and number readers that never consult the local time
// zone, crypto pair and cash-asset rules, and a pre-check that mirrors the
// ledger's own validation — a parser hands back only transactions the ledger
// will accept, and reports the rest in `skipped` with a reason.
import { parseLooseNumber } from "../../core/csv.js";
import { setLegacyReadings, type Transaction, transactionId } from "../ledger.js";
import { correctedReadings } from "../pence.js";

export type ImportTx = Omit<Transaction, "id">;

export interface ImportResult {
  transactions: ImportTx[];
  /** Rows not imported: the 1-based physical line in the file and why. */
  skipped: Array<{ line: number; reason: string }>;
  warnings: string[];
}

export interface ImportOptions {
  /** Envelope / account id the transactions are booked to. */
  account: string;
  /**
   * Crypto only: the quote currency of the pair a coin movement that has no
   * trade pair (a deposit, a withdrawal, a staking reward) is booked against —
   * BTC deposited becomes a transfer-in of BTC<quote>. Defaults per venue.
   */
  quote?: string;
}

export const emptyResult = (): ImportResult => ({ transactions: [], skipped: [], warnings: [] });

export interface CsvRow {
  line: number;
  cells: string[];
}

/** RFC 4180 rows with the physical line each started on; blank rows dropped. */
export function csvRowsWithLines(text: string, delimiter?: string): CsvRow[] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const sep = delimiter ?? sniffSeparator(src);
  const rows: CsvRow[] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const flush = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) rows.push({ line: start, cells: row });
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      flush();
      line++;
      start = line;
    } else cell += ch;
  }
  if (cell !== "" || row.length) flush();
  return rows;
}

/** The separator of the line with the most of one: `;`, tab or `,` (disclaimer lines before the header carry none or few). */
export function sniffSeparator(text: string): string {
  let best: [string, number] = [",", 0];
  for (const line of text.split(/\r?\n/, 30)) {
    for (const d of [";", "\t", ","]) {
      const n = line.split(d).length - 1;
      if (n > best[1]) best = [d, n];
    }
  }
  return best[0];
}

/** A header key reduced to lowercase letters and digits: "Date(UTC)" → "dateutc", "Buy/Sell" → "buysell". */
export const normKey = (k: string): string =>
  k
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();

/** The rows after `header` as records keyed by normalised header names. */
export function recordsAfter(rows: readonly CsvRow[], headerIndex: number): Array<{ line: number; rec: Record<string, string> }> {
  const header = rows[headerIndex]?.cells.map(normKey) ?? [];
  return rows.slice(headerIndex + 1).map((r) => ({ line: r.line, rec: Object.fromEntries(header.map((h, i) => [h, (r.cells[i] ?? "").trim()])) }));
}

/** Index of the first row whose normalised cells include every `required` key. */
export function findHeader(rows: readonly CsvRow[], required: readonly string[], within = 40): number {
  for (let i = 0; i < Math.min(rows.length, within); i++) {
    const keys = new Set(rows[i]!.cells.map(normKey));
    if (required.every((k) => keys.has(k))) return i;
  }
  return -1;
}

/**
 * A statement date as "YYYY-MM-DD", or "YYYY-MM-DDTHH:MM:SS" when the cell
 * carries a time (kept so two identical fills on one day stay distinct).
 * Reads 2026-01-05, 20260105, "20260105;103000", "2026-01-05, 10:30:00",
 * 2026-01-05T10:30:00Z, "2026-01-05 10:30:00.123", and day-first (or, with
 * order "MDY", month-first) 05/01/2026, 05.01.2026, 05-01-2026. No time zone
 * arithmetic: statements give UTC or the venue's day, and the day is kept.
 */
export function statementDate(raw: string | undefined, order: "DMY" | "MDY" = "DMY"): string | undefined {
  return readStatementDate(raw, order).date;
}

/**
 * The date the release before the 12-hour clock was read (818a2ef) stored for this cell, when it differs from
 * `statementDate`'s: that reader ignored the AM/PM marker — "2:30 PM" was 02:30, "12:05 AM" 12:05, and a one-digit
 * hour after an ISO date dropped the time. A ledger imported then holds the row under the id of that date.
 */
export function legacyStatementDate(raw: string | undefined, order: "DMY" | "MDY" = "DMY"): string | undefined {
  const r = readStatementDate(raw, order);
  return r.legacy !== r.date ? r.legacy : undefined;
}

function readStatementDate(raw: string | undefined, order: "DMY" | "MDY"): { date?: string; legacy?: string } {
  const s = (raw ?? "").trim();
  let y: string;
  let mo: string;
  let d: string;
  let time: [string, string, string | undefined, string | undefined] | undefined;
  // A 12-hour clock ("2:30 PM", "12:05 am") is read too: without it a morning and an afternoon fill fell on one day.
  const ampm = String.raw`(?:\s*([AaPp])\.?[Mm]\.?)?`;
  const iso = new RegExp(String.raw`^(\d{4})-?(\d{2})-?(\d{2})(?:(?:[T ;]|,\s*)(\d{1,2}):?(\d{2})(?::?(\d{2}))?(?:\.\d+)?Z?${ampm})?`).exec(s);
  const dmy = new RegExp(String.raw`^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:(?:[T ]|,\s*)(\d{1,2}):(\d{2})(?::(\d{2}))?${ampm})?`).exec(s);
  if (iso) {
    [y, mo, d] = [iso[1]!, iso[2]!, iso[3]!];
    if (iso[4]) time = [iso[4], iso[5]!, iso[6], iso[7]];
  } else if (dmy) {
    y = dmy[3]!;
    [d, mo] = order === "DMY" ? [dmy[1]!, dmy[2]!] : [dmy[2]!, dmy[1]!];
    if (dmy[4]) time = [dmy[4], dmy[5]!, dmy[6], dmy[7]];
  } else return {};
  const M = Number(mo);
  const D = Number(d);
  // A day the calendar has: 2026-02-30 and 31/04 are not dates.
  if (M < 1 || M > 12 || D < 1 || D > new Date(Date.UTC(Number(y), M, 0)).getUTCDate()) return {};
  const day = `${y}-${String(M).padStart(2, "0")}-${String(D).padStart(2, "0")}`;
  if (!time) return { date: day };
  const [hh, mm, ss, half] = time;
  let h = Number(hh);
  // The earlier reader: the hour as written, and an ISO date followed by a one-digit hour had no time at all.
  const legacy = !half ? undefined : iso && hh.length < 2 ? day : `${day}T${hh.padStart(2, "0")}:${mm}:${(ss ?? "00").padStart(2, "0")}`;
  if (half) {
    if (h < 1 || h > 12) return {};
    h = (h % 12) + (half.toUpperCase() === "P" ? 12 : 0);
  }
  if (h > 23 || Number(mm) > 59) return {};
  return { date: `${day}T${String(h).padStart(2, "0")}:${mm}:${(ss ?? "00").padStart(2, "0")}`, legacy };
}

/**
 * A number in a statement cell. `decimal: ","` reads the French form
 * ("1 234,56", "0,125"), `"."` the English one ("1,234.56"); without a hint
 * the loose reader decides (and "0,125" would read as 125 — pass the hint).
 */
export function statementNumber(raw: string | undefined, decimal?: "," | "."): number | undefined {
  if (raw === undefined) return undefined;
  // An accounting negative "(12,50)" and a typographic minus (U+2212, dashes) are a minus sign, with a hint or without.
  let s = raw.trim().replace(/^[−‒–]/, "-");
  const paren = /^\((.*)\)$/.exec(s);
  if (paren) s = paren[1]!.trim();
  const sign = paren ? -1 : 1;
  if (!decimal) {
    const n = parseLooseNumber(s);
    return n === undefined ? undefined : sign * n;
  }
  s = s.replace(/[\s  $€£%]/g, "").replace(/^[−‒–]/, "-");
  if (!s || s === "-" || s === "—") return undefined;
  s = decimal === "," ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? sign * n : undefined;
}

/** Fiat currencies and dollar/euro stablecoins: balances in them are cash, not positions. */
export const CASH_ASSETS = new Set([
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "JPY",
  "CAD",
  "AUD",
  "TRY",
  "BRL",
  "PLN",
  "SEK",
  "NOK",
  "DKK",
  "USDT",
  "USDC",
  "FDUSD",
  "BUSD",
  "TUSD",
  "DAI",
  "EURC",
  "PYUSD",
]);

/** Quote assets a concatenated pair can end with, longest first so FDUSD wins over USD. */
const PAIR_QUOTES = [
  "FDUSD",
  "USDT",
  "USDC",
  "BUSD",
  "TUSD",
  "EURC",
  "EUR",
  "USD",
  "GBP",
  "TRY",
  "BRL",
  "JPY",
  "AUD",
  "CHF",
  "CAD",
  "PLN",
  "BTC",
  "ETH",
  "BNB",
  "DAI",
];

/** Split a pair: "BTCUSDT", "ETH-EUR", "SOL/USDC" → base and quote; undefined when no known quote ends it. */
export function splitPair(pair: string): { base: string; quote: string } | undefined {
  const s = pair.trim().toUpperCase();
  const sep = /^([A-Z0-9]{1,15})[-/_]([A-Z0-9]{2,6})$/.exec(s);
  if (sep) return { base: sep[1]!, quote: sep[2]! };
  const quote = PAIR_QUOTES.find((q) => s.endsWith(q) && s.length > q.length);
  return quote ? { base: s.slice(0, -quote.length), quote } : undefined;
}

/** ultrastock's form of a crypto pair: base and quote concatenated (ETH-EUR → ETHEUR); the quote is the currency. */
export const pairSymbol = (base: string, quote: string): string => `${base}${quote}`.toUpperCase();

/**
 * Why the ledger would refuse this transaction, or undefined when it would
 * accept it — the same rules as the ledger's own validation, applied before
 * the append so one bad row is skipped instead of failing the whole import.
 */
export function ledgerRefusal(t: ImportTx): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}/.test(t.date)) return `date "${t.date}" is not YYYY-MM-DD`;
  if (!/^[A-Z]{3,5}$/.test(t.currency)) return `currency "${t.currency}" is not a 3–5 letter code`;
  const trade = t.type === "buy" || t.type === "sell" || t.type === "transfer-in" || t.type === "transfer-out";
  if ((trade || t.type === "split") && !t.symbol) return `a ${t.type} needs a symbol`;
  if ((trade || t.type === "split") && !(typeof t.quantity === "number" && Number.isFinite(t.quantity) && t.quantity > 0))
    return `a ${t.type} needs a positive quantity`;
  if ((t.type === "buy" || t.type === "sell") && !(typeof t.price === "number" && Number.isFinite(t.price) && t.price >= 0)) return `a ${t.type} needs a price`;
  const cash = t.type === "deposit" || t.type === "withdrawal" || t.type === "dividend" || t.type === "interest" || t.type === "fee" || t.type === "tax";
  if (cash && !(typeof t.amount === "number" && Number.isFinite(t.amount))) return `a ${t.type} needs an amount`;
  return undefined;
}

/**
 * Push `t` when the ledger would take it, else record why on `line`. Drops undefined optional fields so ids stay stable.
 * `legacy`: the fields an earlier release of the importer read differently for this row — a ledger it wrote holds the
 * row under that reading's id, and the append recognises it there (`setLegacyReadings`). A row stored in pence may
 * have been corrected since (`fix-pence`): what that left is one of its readings too.
 */
export function accept(res: ImportResult, line: number, t: ImportTx, legacy: ReadonlyArray<Partial<ImportTx> | undefined> = []): void {
  const clean = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v !== "")) as unknown as ImportTx;
  const why = ledgerRefusal(clean);
  if (why) {
    res.skipped.push({ line, reason: why });
    return;
  }
  res.transactions.push(clean);
  const readings = legacy.filter((r): r is Partial<ImportTx> => r !== undefined);
  const inPence = readings.some((r) => r.currency !== undefined);
  // Without a price the correction touches only what is booked in the sub-unit itself: £10 and £1,000 are two deposits.
  const corrigible = inPence || clean.price !== undefined;
  setLegacyReadings(clean, [
    ...readings,
    // Of the row as it reads now only when it was not brought out of pence: its amounts are the printed ones then.
    ...(!corrigible ? [] : inPence ? readings : [{}, ...readings]).flatMap((r) => correctedReadings({ ...clean, ...r }).map((c) => ({ ...r, ...c }))),
  ]);
}

/**
 * Keep genuine identical fills apart. Parsers put the broker's trade id in `ref`; the transaction id ignores it unless
 * it is needed: two fills of the same second, quantity and price would share an id and the ledger would keep one. So
 * `ref` stays only on the rows of such a group, and not on the one with the lowest broker id — that row keeps the id
 * it always had, which a ledger imported before references were kept already holds (it collapsed the group into it):
 * re-importing adds the lost fills and nothing else. Rows of their own lose `ref`, so their ids do not change.
 */
export function keepDistinctFills(res: ImportResult): ImportResult {
  const groups = new Map<string, ImportTx[]>();
  for (const t of res.transactions) {
    if (!t.ref) continue;
    const { ref: _, ...plain } = t;
    const k = transactionId(plain);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  for (const g of groups.values()) {
    g.sort((a, b) => a.ref!.localeCompare(b.ref!, "en", { numeric: true }));
    // A row printed twice under one id is one transaction: both copies are the first.
    const lowest = g[0]!.ref;
    for (const t of g) if (t.ref === lowest) delete t.ref;
  }
  return res;
}

/** Round away binary noise (0.1 + 0.2) without losing satoshis. */
export const round = (n: number, dp = 10): number => Number(n.toFixed(dp));

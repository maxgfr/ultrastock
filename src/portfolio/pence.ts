// Trades booked in pence as pounds. Before 1.18.6 a price given in GBp (or
// ZAc, ILA) was stored as printed under the main currency: 2800 pence became
// 2800 GBP. The ledger alone cannot tell; the day's price can — such a trade
// sits about 100 times above it.
//
// Finding them writes nothing. Correcting them is the one rewrite the ledger
// knows: asked for by the user, on exactly the list they were shown, after a
// copy of every file touched. Both copies of a book are corrected (the JSONL
// file and the SQLite store), because `db init` and `db export` merge them by
// id and would bring the wrong row back.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readCurrency, SUBUNITS, type SubUnit, toMainUnit } from "../core/currency.js";
import { inTransaction, ledgerBackend, rewritingLedger, type SqlDatabase, storePath, withStore } from "../core/db.js";
import { withFileLock } from "../core/lock.js";
import { homeDir } from "../core/paths.js";
import { contentHash, mapLimit, writeFileAtomic } from "../engine.js";
import { getHistory, getSplits, resolveSymbol } from "../providers/router.js";
import { buildBook, ledgerPath, readJsonlLedger, readLedger, readSqliteLedger, type Transaction, transactionId } from "./ledger.js";

/** The currencies whose listings print prices in a hundredth of them. */
const SUB_OF: Readonly<Record<string, SubUnit>> = Object.fromEntries(Object.values(SUBUNITS).map((s) => [s.currency, s]));
const DAY = 86_400_000;
/** How far from 1 or from 100 times the day's close a price may sit: a day's range, not another unit. */
const NEAR = 1.25;
const near = (ratio: number, target: number) => ratio >= target / NEAR && ratio <= target * NEAR;

export type FeeUnit = "sub-unit" | "main-unit";

export interface PenceRow {
  booked: Transaction;
  corrected: Transaction;
  /** The day's close in the main currency, on the share count of that day. Absent when the row's own currency says pence. */
  close?: { date: string; price: number; ratio: number };
  /** The ledger also holds the trade booked right: this copy goes. */
  duplicate: boolean;
}

export interface PenceScan {
  book: string;
  rows: PenceRow[];
  /** A price near neither 1 nor 100 times the day's: something else is wrong, or the listing is another one. */
  odd: Array<{ booked: Transaction; close: number; ratio: number }>;
  unchecked: Array<{ booked: Transaction; reason: string }>;
  /** Dividends, deposits… in such a currency: an amount has no price of the day to be held to. */
  cash: Transaction[];
  /** Some row to correct carries a fee, and nobody said in which unit. */
  feesAsked: boolean;
  /** Names this list: a correction is applied to it, or not at all. */
  code: string;
}

function correct(t: Transaction, sub: SubUnit, fees: FeeUnit | undefined): Transaction {
  const { id: _, ...rest } = t;
  const c: Omit<Transaction, "id"> = { ...rest, currency: sub.currency };
  // A rate stored for the sub-unit is not the main unit's.
  if (t.currency !== sub.currency) delete c.fxToBase;
  if (t.price !== undefined) c.price = toMainUnit(t.price, sub);
  // The cash of a trade may already be in the main unit beside a price that is not.
  if (t.amount !== undefined && (t.price === undefined || !t.quantity || Math.abs(t.amount) > (t.quantity * t.price) / 10))
    c.amount = toMainUnit(t.amount, sub);
  if (t.fee && fees === "sub-unit") c.fee = toMainUnit(t.fee, sub);
  return { ...c, id: transactionId(c) } as Transaction;
}

/**
 * How `fix-pence` left a row that was stored with these amounts, the fee kept or divided: a ledger it corrected holds
 * the row under one of these ids, and the statement it came from, imported again, is recognised there. Empty for a
 * currency no listing prices in hundredths.
 */
export function correctedReadings(t: Omit<Transaction, "id">): Array<Pick<Transaction, "price" | "amount" | "fee" | "currency">> {
  const sub = readCurrency(t.currency).sub ?? SUB_OF[t.currency];
  if (!sub) return [];
  return (["main-unit", "sub-unit"] as const).map((fees) => {
    const { price, amount, fee, currency } = correct({ ...t, id: "" }, sub, fees);
    return { price, amount, fee, currency };
  });
}

/** The closes of a listing over the days of `txs`, each undone of the splits since: the price as it was printed. */
async function printedCloses(
  symbol: string,
  currency: string,
  txs: readonly Transaction[],
  now: Date,
): Promise<(day: string) => { date: string; price: number } | undefined> {
  const days = txs.map((t) => t.date.slice(0, 10)).sort();
  const r = await resolveSymbol(symbol);
  if (r.instrument.currency !== currency) throw new Error(`${symbol} is quoted in ${r.instrument.currency}, not ${currency}`);
  const to = new Date(Math.min(now.getTime(), Date.parse(days.at(-1)!) + 2 * DAY));
  const { bars } = await getHistory(r, { from: new Date(Date.parse(days[0]!) - 10 * DAY), to });
  const splits = await getSplits(r.instrument, days[0]!, now);
  return (day) => {
    const bar = bars.filter((b) => b.date <= day).at(-1);
    if (!bar || Date.parse(day) - Date.parse(bar.date) > 7 * DAY) return undefined;
    const factor = splits.filter((s) => s.date > day).reduce((f, s) => (f * s.numerator) / s.denominator, 1);
    return { date: bar.date, price: Number((bar.close * factor).toPrecision(8)) };
  };
}

/** The rows of a book stored 100 times too high. Reads quotes; writes nothing. */
export async function scanPence(book: string, opts: { fees?: FeeUnit; now: Date }): Promise<PenceScan> {
  const txs = readLedger(book);
  const ids = new Set(txs.map((t) => t.id));
  const scan: PenceScan = { book, rows: [], odd: [], unchecked: [], cash: [], feesAsked: false, code: "" };
  const add = (booked: Transaction, sub: SubUnit, close?: PenceRow["close"]) => {
    const corrected = correct(booked, sub, opts.fees);
    scan.rows.push({ booked, corrected, ...(close ? { close } : {}), duplicate: ids.has(corrected.id) });
  };
  const bySymbol = new Map<string, Transaction[]>();
  for (const t of txs) {
    // "GBX" kept as the currency of the row: it says itself what it is.
    const named = readCurrency(t.currency).sub;
    if (named) add(t, named);
    else if (SUB_OF[t.currency]) {
      if (t.symbol && t.price) bySymbol.set(`${t.symbol}|${t.currency}`, [...(bySymbol.get(`${t.symbol}|${t.currency}`) ?? []), t]);
      else if (t.amount !== undefined) scan.cash.push(t);
    }
  }
  await mapLimit([...bySymbol], 4, async ([key, rows]) => {
    const [symbol, currency] = key.split("|") as [string, string];
    let closeOf: Awaited<ReturnType<typeof printedCloses>>;
    try {
      closeOf = await printedCloses(symbol, currency, rows, opts.now);
    } catch (e) {
      for (const booked of rows) scan.unchecked.push({ booked, reason: (e as Error).message.split("\n")[0]! });
      return;
    }
    for (const booked of rows) {
      const day = booked.date.slice(0, 10);
      const close = closeOf(day);
      if (!close) {
        scan.unchecked.push({ booked, reason: `no close of ${symbol} in the week to ${day}` });
        continue;
      }
      const ratio = booked.price! / close.price;
      if (near(ratio, SUB_OF[currency]!.per)) add(booked, SUB_OF[currency]!, { ...close, ratio });
      else if (!near(ratio, 1)) scan.odd.push({ booked, close: close.price, ratio });
    }
  });
  const order = new Map(txs.map((t, i) => [t.id, i]));
  const at = (t: Transaction) => order.get(t.id)!;
  scan.rows.sort((a, b) => at(a.booked) - at(b.booked));
  scan.feesAsked = opts.fees === undefined && scan.rows.some((r) => r.booked.fee);
  scan.code = contentHash(JSON.stringify([book, scan.rows.map((r) => [r.booked.id, r.duplicate ? null : r.corrected])])).slice(0, 8);
  return scan;
}

/** The rows with each correction in its place; one the copy already holds right is dropped. */
function rewritten(txs: readonly Transaction[], fix: ReadonlyMap<string, Transaction>): Transaction[] {
  const kept = new Set(txs.map((t) => t.id));
  return txs.flatMap((t) => {
    const c = fix.get(t.id);
    if (!c) return [t];
    return kept.has(c.id) ? [] : [c];
  });
}

function rewriteStore(db: SqlDatabase, book: string, txs: readonly Transaction[], fix: ReadonlyMap<string, Transaction>): void {
  const kept = new Set(txs.map((t) => t.id));
  rewritingLedger(db, () => {
    const set = db.prepare("UPDATE transactions SET id = ?, price = ?, amount = ?, fee = ?, currency = ?, fx_to_base = ?, doc = ? WHERE book = ? AND id = ?");
    const drop = db.prepare("DELETE FROM transactions WHERE book = ? AND id = ?");
    for (const t of txs) {
      const c = fix.get(t.id);
      if (!c) continue;
      if (kept.has(c.id)) drop.run(book, t.id);
      else set.run(c.id, c.price ?? null, c.amount ?? null, c.fee ?? null, c.currency, c.fxToBase ?? null, JSON.stringify(c), book, t.id);
    }
  });
}

/** Correct the rows of a scan in every copy of the book, each copied to `ledger/backups/` first. Returns the backups. */
export async function correctPence(scan: PenceScan, now: Date): Promise<string[]> {
  const { book } = scan;
  const path = ledgerPath(book);
  const fix = new Map(scan.rows.map((r) => [r.booked.id, r.corrected]));
  return withFileLock(`${path}.lock`, () => {
    const file = existsSync(path) ? readJsonlLedger(book) : [];
    // A store this Node cannot open stops here, before anything is written: its copy would stay wrong.
    const store = existsSync(storePath()) ? withStore((db) => readSqliteLedger(db, book)) : [];
    const active = ledgerBackend() === "sqlite" ? store : file;
    const have = new Set(active.map((t) => t.id));
    if (![...fix.keys()].every((id) => have.has(id))) throw new Error("the ledger changed while it was read: run `ultrastock portfolio fix-pence` again");
    // The corrected book must still replay (a dropped copy takes its units with it).
    buildBook(rewritten(active, fix));

    const dir = join(homeDir(), "ledger", "backups");
    mkdirSync(dir, { recursive: true });
    const backups: string[] = [];
    const touched = (txs: readonly Transaction[]) => txs.some((t) => fix.has(t.id));
    const save = (name: string, txs: readonly Transaction[]) => {
      const to = join(dir, `${book}-${now.toISOString().replace(/[:.]/g, "-")}-${name}.jsonl`);
      // Never over an earlier copy.
      writeFileSync(to, txs.map((t) => `${JSON.stringify(t)}\n`).join(""), { mode: 0o600, flag: "wx" });
      backups.push(to);
    };
    if (touched(file)) save("jsonl", file);
    if (touched(store)) save("sqlite", store);

    // The copy the ledger is not read from goes first: cut short, the next run still finds the rows and finishes.
    const writes = [
      () =>
        touched(file) &&
        writeFileAtomic(
          path,
          rewritten(file, fix)
            .map((t) => `${JSON.stringify(t)}\n`)
            .join(""),
          0o600,
        ),
      () => touched(store) && withStore((db) => inTransaction(db, () => rewriteStore(db, book, store, fix))),
    ];
    for (const write of ledgerBackend() === "sqlite" ? writes : writes.reverse()) write();
    return backups;
  });
}

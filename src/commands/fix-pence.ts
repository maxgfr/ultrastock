// `portfolio fix-pence`: find the trades booked in pence as pounds, show them,
// and correct them when the user gives back the code of the list they saw.
import { clockNow } from "../core/net.js";
import { argValue, type CommandArgs, UsageError } from "../engine.js";
import type { Transaction } from "../portfolio/ledger.js";
import { correctPence, type FeeUnit, type PenceScan, scanPence } from "../portfolio/pence.js";
import { printResult as out } from "./emit.js";

const describe = (t: Transaction) => `${t.date.slice(0, 10)} ${t.type} ${t.quantity !== undefined ? `${t.quantity} ` : ""}${t.symbol ?? ""}`.trim();
const n = (x: number, digits = 6) => Number(x.toPrecision(digits));

function listing(s: PenceScan, command: string): string[] {
  const lines: string[] = [];
  if (!s.rows.length) lines.push(`${s.book} book: no trade is booked about 100 times its price of the day`);
  else {
    lines.push(`${s.book} book: ${s.rows.length} trade(s) or amount(s) booked in a hundredth of their currency, 100 times too high`);
    for (const { booked: b, corrected: c, close, duplicate } of s.rows) {
      const was = b.price ?? b.amount!;
      const why = close
        ? `the close of ${close.date} was ${close.price} ${c.currency}, ${n(close.ratio, 3)} times less`
        : `${b.currency} is itself a hundredth of ${c.currency}`;
      lines.push(`  ${describe(b)} in ${b.account}: booked ${was} ${b.currency}; ${why}`);
      const fee = b.fee ? `, fee ${b.fee} → ${s.feesAsked ? "?" : c.fee}` : "";
      lines.push(duplicate ? "    → already booked right on another row: this copy is removed" : `    → ${c.price ?? c.amount} ${c.currency}${fee}`);
    }
  }
  for (const { booked, close, ratio } of s.odd)
    lines.push(
      `  left alone: ${describe(booked)} in ${booked.account} is ${n(ratio, 3)} times the close (${close} ${booked.currency}), neither its price nor 100 times it`,
    );
  for (const { booked, reason } of s.unchecked) lines.push(`  not checked: ${describe(booked)} in ${booked.account} — ${reason}`);
  if (s.cash.length)
    lines.push(
      `  ${s.cash.length} cash row(s) have no price of the day to be held to; check them by eye:`,
      ...s.cash.map((t) => `    ${t.date.slice(0, 10)} ${t.type} ${t.amount} ${t.currency}${t.symbol ? ` ${t.symbol}` : ""} in ${t.account}`),
    );
  if (!s.rows.length) return lines;
  lines.push("nothing was written.");
  if (s.feesAsked)
    lines.push(
      "a row above carries a fee, and only you know in which unit it was typed: run this again with",
      "  --fees sub-unit   the fee was in pence (or cents, agorot) like the price: divided by 100 too",
      "  --fees main-unit  the fee was already in pounds (or rand, shekels): kept",
    );
  else lines.push(`to correct exactly these rows, after a backup: ${command} --apply ${s.code}`);
  return lines;
}

export async function fixPenceCommand(args: CommandArgs, asJson: boolean, book: string): Promise<void> {
  const fees = argValue(args, "fees");
  if (fees !== undefined && fees !== "sub-unit" && fees !== "main-unit") throw new UsageError("--fees is sub-unit or main-unit");
  const apply = argValue(args, "apply");
  const now = clockNow();
  const scan = await scanPence(book, { fees: fees as FeeUnit | undefined, now });
  const command = `ultrastock portfolio fix-pence --book ${book}${fees ? ` --fees ${fees}` : ""}`;
  if (apply === undefined) return out(asJson, scan.feesAsked || !scan.rows.length ? { ...scan, code: undefined } : scan, listing(scan, command).join("\n"));
  if (scan.feesAsked)
    throw new UsageError("a row to correct carries a fee: say in which unit with --fees sub-unit or --fees main-unit, and use the code that list prints");
  if (!scan.rows.length || apply !== scan.code)
    throw new UsageError(`nothing was written: the list has changed since that code, or was shown with other options — run \`${command}\` and read it again`);
  const backups = await correctPence(scan, now);
  return out(
    asJson,
    { book, corrected: scan.rows, backups },
    [
      `${book} book: ${scan.rows.length} trade(s) corrected`,
      ...backups.map((b) => `  the book as it was: ${b}`),
      "  the equity curve and the daily snapshots recorded before keep the old totals: a drawdown or a history read across today is off",
    ].join("\n"),
  );
}

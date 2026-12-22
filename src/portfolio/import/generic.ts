// Any broker's CSV, read through a column map the user supplies — the way in
// for brokers without a dedicated parser (French banks and brokers above all).
//
//   --map '{"date":"Date","type":"Type","symbol":"Ticker","quantity":"Qty","price":"Price","fee":"Fees","currency":"Ccy"}'
//
// Map keys (values are header names, matched without case or accents):
//   date (required), type, symbol, isin, quantity, price, amount, fee, currency, note
// and options:
//   defaultType      a ledger type for every row when the file has no type column
//   defaultCurrency  the currency when the file has no currency column (else EUR, with a warning)
//   dateOrder        "DMY" (default: 05/01/2026 is 5 January) or "MDY"
//   decimal          "," or "." — default "," when the delimiter is ";", else auto
//   delimiter        ";", "," or "\t" — default: sniffed
//   types            extra type words → ledger types, e.g. {"ACHAT COMPTANT":"buy"}
//
// Type words are recognised in English and French (accents ignored, inside a
// longer label too): achat/buy/souscription → buy; vente/sell/rachat → sell;
// dividende/dividend/coupon/distribution → dividend; dépôt/versement/deposit →
// deposit; retrait/withdrawal → withdrawal; intérêts/interest → interest;
// impôt/taxe/prélèvements/retenue/withholding/CSG → tax; frais/fee/commission/
// courtage/droits de garde → fee; split/division → split. Amount signs are
// normalised by type (deposits, dividends and interest +, withdrawals, fees and
// taxes −). Which sign of a fee or tax row is a charge is the FILE's convention:
// when every fee (or every tax) row has the same sign they are charges; when
// one type holds both signs the file must say which is the charge —
// `--fee-sign charge-negative` (a negative amount is paid, a positive one is a
// refund) or `--fee-sign charge-positive` (the reverse) — and without it the
// import is refused rather than guessed. A buy or sell without a price takes it from a net amount:
// buy price = (|amount| − fee) / quantity, sell price = (|amount| + fee) / quantity.
// A row without a symbol uses its ISIN (the router resolves EU ISINs).
//
// The broker maps (--map boursorama|fortuneo|trade-republic) are BEST-EFFORT:
// none of these brokers publishes the column layout of its export, so the
// column names below are the usual ones, not verified against a reference — a
// column a named map expects but the file lacks is reported, and an explicit
// JSON map overrides it. --map nautilus is the exception, verified: the fills
// export of the companion repo nautilus-trading, a format both repos own.
import { readCurrency, toMainUnit } from "../../core/currency.js";
import { deaccent, UsageError } from "../../engine.js";
import type { TxType } from "../ledger.js";
import {
  accept,
  csvRowsWithLines,
  emptyResult,
  type ImportOptions,
  type ImportResult,
  normKey,
  round,
  sniffSeparator,
  legacyStatementDate,
  statementDate,
  statementNumber,
} from "./shared.js";

const ORIGIN = "import:generic";

/** Which sign a fee or tax row writes a charge with; the other sign is a refund. */
export const FEE_SIGNS = ["charge-positive", "charge-negative"] as const;
export type FeeSign = (typeof FEE_SIGNS)[number];

export interface ColumnMap {
  date: string;
  type?: string;
  symbol?: string;
  isin?: string;
  quantity?: string;
  price?: string;
  amount?: string;
  fee?: string;
  currency?: string;
  note?: string;
  defaultType?: TxType;
  defaultCurrency?: string;
  dateOrder?: "DMY" | "MDY";
  decimal?: "," | ".";
  delimiter?: string;
  types?: Record<string, TxType>;
}

const COLUMN_KEYS = ["date", "type", "symbol", "isin", "quantity", "price", "amount", "fee", "currency", "note"] as const;
const OPTION_KEYS = ["defaultType", "defaultCurrency", "dateOrder", "decimal", "delimiter", "types"] as const;
const TX_TYPES: readonly TxType[] = ["deposit", "withdrawal", "buy", "sell", "dividend", "interest", "fee", "tax", "split", "transfer-in", "transfer-out"];

/** Ready-made maps: French brokers' exports, best-effort (see the module header), and nautilus-trading's, verified. */
export const GENERIC_PRESETS: Record<string, { map: ColumnMap; verified: boolean; source: string }> = {
  boursorama: {
    map: {
      date: "Date opération",
      type: "Opération",
      isin: "Code ISIN",
      quantity: "Quantité",
      price: "Cours",
      fee: "Frais",
      amount: "Montant net",
      currency: "Devise",
      decimal: ",",
      delimiter: ";",
    },
    verified: false,
    source: "Boursorama/BoursoBank documents how to export, not the columns of the securities-account export",
  },
  fortuneo: {
    map: {
      date: "Date",
      type: "Opération",
      isin: "Code ISIN",
      quantity: "Qté",
      price: "Cours",
      fee: "Courtage",
      amount: "Montant net",
      currency: "Devise",
      decimal: ",",
      delimiter: ";",
    },
    verified: false,
    source: "Fortuneo publishes no column reference for its order-history export",
  },
  "trade-republic": {
    map: { date: "Date", type: "Type", isin: "ISIN", quantity: "Shares", price: "Price", fee: "Fee", amount: "Amount", currency: "Currency", decimal: "." },
    verified: false,
    source: "Trade Republic's in-app transaction export (2025) has no published column reference",
  },
  // ISO dates read under the default DMY order; fee is a positive charge (commission + transaction taxes).
  nautilus: {
    map: {
      date: "date",
      type: "type",
      symbol: "symbol",
      isin: "isin",
      quantity: "quantity",
      price: "price",
      fee: "fee",
      currency: "currency",
      note: "note",
      decimal: ".",
      delimiter: ",",
    },
    verified: true,
    source: "nautilus-trading's own export (portfolio/export.py), a format both repos own",
  },
};

/** Validate a column map parsed from --map JSON; throws an Error naming what is wrong. */
export function checkColumnMap(raw: unknown): ColumnMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error('the column map is a JSON object such as {"date":"Date","type":"Type"}');
  const o = raw as Record<string, unknown>;
  const allowed = new Set<string>([...COLUMN_KEYS, ...OPTION_KEYS, "quote"]);
  const unknown = Object.keys(o).filter((k) => !allowed.has(k));
  if (unknown.length) throw new Error(`unknown column-map key(s) ${unknown.join(", ")} — use ${[...COLUMN_KEYS, ...OPTION_KEYS].join(", ")}`);
  for (const k of COLUMN_KEYS) if (o[k] !== undefined && typeof o[k] !== "string") throw new Error(`column-map "${k}" names a header, a string`);
  if (typeof o.date !== "string" || !o.date) throw new Error('the column map needs "date" (the header of the date column)');
  if (o.type === undefined && o.defaultType === undefined)
    throw new Error('the column map needs "type" (a column) or "defaultType" (one ledger type for every row)');
  if (o.defaultType !== undefined && !TX_TYPES.includes(o.defaultType as TxType)) throw new Error(`defaultType is one of ${TX_TYPES.join(", ")}`);
  if (o.dateOrder !== undefined && o.dateOrder !== "DMY" && o.dateOrder !== "MDY") throw new Error('dateOrder is "DMY" or "MDY"');
  if (o.decimal !== undefined && o.decimal !== "," && o.decimal !== ".") throw new Error('decimal is "," or "."');
  if (o.delimiter !== undefined && ![";", ",", "\t", "|"].includes(o.delimiter as string)) throw new Error('delimiter is ";", ",", "|" or a tab');
  if (o.defaultCurrency !== undefined && !/^[A-Za-z]{3,5}$/.test(String(o.defaultCurrency))) throw new Error("defaultCurrency is a currency code such as EUR");
  if (o.types !== undefined) {
    if (!o.types || typeof o.types !== "object") throw new Error('types maps words to ledger types, e.g. {"ACHAT COMPTANT":"buy"}');
    for (const [w, t] of Object.entries(o.types as Record<string, unknown>))
      if (!TX_TYPES.includes(t as TxType)) throw new Error(`types["${w}"] is "${String(t)}", not one of ${TX_TYPES.join(", ")}`);
  }
  return o as unknown as ColumnMap;
}

const fold = (s: string) => deaccent(s).toLowerCase().trim();
const headerKey = (s: string) => normKey(deaccent(s));

/** Ordered: the first rule that matches a label wins (a withholding on a dividend is a tax, not a dividend). */
const TYPE_WORDS: Array<[RegExp, TxType]> = [
  [/\b(retenue|withholding|prelevements?|impots?|taxes?|tax|csg)\b/, "tax"],
  [/\b(dividendes?|dividends?|coupons?|distributions?)\b/, "dividend"],
  [/\b(achats?|buy|bought|purchase|souscriptions?)\b/, "buy"],
  [/\b(ventes?|sell|sold|sale|rachats?)\b/, "sell"],
  [/\b(depots?|versements?|deposits?|apports?)\b/, "deposit"],
  [/\b(retraits?|withdrawals?|withdraw)\b/, "withdrawal"],
  [/\b(interets?|interest)\b/, "interest"],
  [/\b(frais|fees?|commissions?|courtage|droits de garde)\b/, "fee"],
  [/\b(split|division)\b/, "split"],
];

/** The ledger type a type cell names, in English or French; undefined when none matches. */
export function typeFromWord(raw: string, extra: Record<string, TxType> = {}): TxType | undefined {
  const w = fold(raw);
  for (const [k, t] of Object.entries(extra)) if (fold(k) === w) return t;
  if (TX_TYPES.includes(w as TxType)) return w as TxType;
  return TYPE_WORDS.find(([re]) => re.test(w))?.[1];
}

/** Parse a CSV through a column map. `presetName` relaxes missing optional columns to warnings. */
export function parseGeneric(text: string, opts: ImportOptions & { map: ColumnMap; presetName?: string; feeSign?: FeeSign }): ImportResult {
  const res = emptyResult();
  const map = opts.map;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const delimiter = map.delimiter ?? sniffSeparator(src);
  const decimal = map.decimal ?? (delimiter === ";" ? "," : undefined);
  const rows = csvRowsWithLines(src, delimiter);
  const want = headerKey(map.date);
  const h = rows.findIndex((r) => r.cells.some((c) => headerKey(c) === want));
  const preset = opts.presetName && Object.hasOwn(GENERIC_PRESETS, opts.presetName) ? GENERIC_PRESETS[opts.presetName] : undefined;
  const hint = opts.presetName && !preset?.verified ? ` (the "${opts.presetName}" map is best-effort: pass --map '{…}' with your file's headers)` : "";
  if (h < 0) throw new Error(`no header row with the date column "${map.date}" in the file${hint}`);
  const header = rows[h]!.cells.map(headerKey);
  const col: Partial<Record<(typeof COLUMN_KEYS)[number], number>> = {};
  const missing: string[] = [];
  for (const k of COLUMN_KEYS) {
    const name = map[k];
    if (name === undefined) continue;
    const i = header.indexOf(headerKey(name));
    if (i < 0) missing.push(`${k} → "${name}"`);
    else col[k] = i;
  }
  const available = rows[h]!.cells.map((c) => `"${c.trim()}"`).join(", ");
  if (missing.length) {
    const fatal = !opts.presetName || col.date === undefined || (map.type !== undefined && col.type === undefined);
    const msg = `column(s) not in the file: ${missing.join(", ")} — the header is ${available}`;
    if (fatal) throw new Error(`${msg}${hint}`);
    res.warnings.push(`${msg} — those fields are left empty`);
  }
  if (preset && !preset.verified) res.warnings.push(`the "${opts.presetName}" column map is best-effort (${preset.source}) — check the result with --dry-run`);
  const defaultCurrency = map.defaultCurrency ?? "EUR";
  if (col.currency === undefined && !map.defaultCurrency) res.warnings.push("no currency column: every row is booked in EUR (set defaultCurrency in the map)");
  let pricedFromAmount = 0;
  const inSubUnits = new Map<string, number>();
  let isinAsSymbol = 0;
  // Which sign a fee or tax row charges with is the file's convention, decided per type (a French export signs its
  // withholding but writes custody fees as positive charges). One sign throughout a type: those rows are charges.
  // Both signs within a type: a refund is the other sign — of which convention, the file alone knows, so it is asked.
  const typeOfRow = (r: (typeof rows)[number]) => {
    const w = col.type === undefined ? undefined : (r.cells[col.type] ?? "").trim() || undefined;
    return w !== undefined ? typeFromWord(w, map.types) : map.defaultType;
  };
  const signs = new Map<TxType, Set<number>>();
  if (col.amount !== undefined)
    for (const r of rows.slice(h + 1)) {
      const t = typeOfRow(r);
      const v = statementNumber(r.cells[col.amount]?.trim(), decimal);
      if ((t === "fee" || t === "tax") && v) signs.set(t, (signs.get(t) ?? new Set()).add(Math.sign(v)));
    }
  const mixed = [...signs].filter(([, s]) => s.size > 1).map(([t]) => t);
  if (mixed.length && !opts.feeSign)
    throw new UsageError(
      `the file writes ${mixed.map((t) => `${t} rows`).join(" and ")} with both signs: whether a negative amount is a charge and a positive one a refund, or the reverse, is the file's convention, not something to guess — pass --fee-sign charge-negative (a negative amount is paid, a positive one refunded) or --fee-sign charge-positive (a positive amount is paid, a negative one refunded)`,
    );
  if (opts.feeSign && !mixed.length)
    res.warnings.push(
      `--fee-sign ${opts.feeSign} is not used: no fee or tax type of the file is written with both signs (one sign throughout a type: those rows are charges)`,
    );
  /**
   * A fee or tax amount as the cash it moved: negative when paid, positive when refunded. `--fee-sign` reads only the
   * type(s) written with both signs; a type written with one sign throughout is charges, whatever the flag.
   */
  const charge = (amount: number, type: TxType): number => {
    if (mixed.includes(type) && opts.feeSign === "charge-negative") return amount;
    if (mixed.includes(type) && opts.feeSign === "charge-positive") return -amount;
    return -Math.abs(amount);
  };
  for (const r of rows.slice(h + 1)) {
    const cell = (k: (typeof COLUMN_KEYS)[number]) => {
      const i = col[k];
      return i === undefined ? undefined : (r.cells[i] ?? "").trim() || undefined;
    };
    const n = (k: (typeof COLUMN_KEYS)[number]) => statementNumber(cell(k), decimal);
    const date = statementDate(cell("date"), map.dateOrder ?? "DMY");
    // A 12-hour clock was read as 24-hour before 818a2ef: a ledger imported then holds the row at that time.
    const legacyDate = legacyStatementDate(cell("date"), map.dateOrder ?? "DMY");
    if (!date) {
      res.skipped.push({ line: r.line, reason: `unreadable date "${cell("date") ?? ""}"` });
      continue;
    }
    const word = cell("type");
    const type = word !== undefined ? typeFromWord(word, map.types) : map.defaultType;
    if (!type) {
      res.skipped.push({ line: r.line, reason: `type "${word ?? ""}" is not a known operation (add it to "types" in the map)` });
      continue;
    }
    const isin = cell("isin")?.toUpperCase();
    let symbol = cell("symbol")?.toUpperCase();
    if (!symbol && isin && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) && !["deposit", "withdrawal", "interest", "fee"].includes(type)) {
      symbol = isin;
      isinAsSymbol++;
    }
    const quantity = n("quantity");
    let price = n("price");
    let fee = n("fee");
    let amount = n("amount");
    const { currency, sub } = readCurrency(cell("currency") ?? defaultCurrency);
    const printed = { price, amount, fee, currency: (cell("currency") ?? defaultCurrency).toUpperCase() };
    if (sub) {
      // The currency column is the price's; the net amount and the fee beside it may already be in the main unit.
      const asPrinted = amount === undefined || price === undefined || !quantity || Math.abs(amount) > (Math.abs(quantity) * price) / 10;
      if (price !== undefined) price = toMainUnit(price, sub);
      if (asPrinted && amount !== undefined) amount = toMainUnit(amount, sub);
      if (asPrinted && fee !== undefined) fee = toMainUnit(fee, sub);
      inSubUnits.set(sub.name, (inSubUnits.get(sub.name) ?? 0) + 1);
    }
    const cashType = type === "deposit" || type === "withdrawal" || type === "dividend" || type === "interest" || type === "fee" || type === "tax";
    /** The amounts as the ledger stores them, whatever unit they are read in. */
    const stored = (m: { price?: number; amount?: number; fee?: number }) => {
      let { price, amount } = m;
      if ((type === "buy" || type === "sell") && price === undefined && amount !== undefined && quantity) {
        const f = Math.abs(m.fee ?? 0);
        price = round((type === "buy" ? Math.abs(amount) - f : Math.abs(amount) + f) / Math.abs(quantity));
      }
      if (cashType && amount === undefined && quantity !== undefined && price !== undefined) amount = round(quantity * price);
      if (cashType && amount !== undefined)
        amount =
          type === "deposit" || type === "dividend" || type === "interest"
            ? Math.abs(amount)
            : type === "fee" || type === "tax"
              ? charge(amount, type)
              : -Math.abs(amount);
      return { price: cashType ? undefined : price, amount: cashType ? amount : undefined, fee: !cashType && m.fee ? Math.abs(m.fee) : undefined };
    };
    if ((type === "buy" || type === "sell") && price === undefined && amount !== undefined && quantity) pricedFromAmount++;
    // Before 1.18.6 a row in pence was stored as printed: a ledger imported then holds it so.
    const asPence = sub ? { ...stored(printed), currency: printed.currency } : undefined;
    accept(
      res,
      r.line,
      {
        date,
        type,
        account: opts.account,
        symbol,
        isin: isin && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) ? isin : undefined,
        quantity: quantity !== undefined && !cashType ? Math.abs(quantity) : undefined,
        ...stored({ price, amount, fee }),
        currency,
        note: cell("note"),
        origin: ORIGIN,
      },
      [legacyDate ? { date: legacyDate } : undefined, asPence, legacyDate && asPence ? { ...asPence, date: legacyDate } : undefined],
    );
  }
  for (const [name, k] of inSubUnits) res.warnings.push(`${k} row(s) in ${name}: divided by 100 and booked in the main unit`);
  if (pricedFromAmount) res.warnings.push(`${pricedFromAmount} trade(s) had no price: taken from the net amount and the fee`);
  if (isinAsSymbol) res.warnings.push(`${isinAsSymbol} row(s) had no symbol: their ISIN stands in (the router resolves EU ISINs)`);
  return res;
}

// US stocks, ETFs and indices from the API behind nasdaq.com — keyless, not a
// documented public API (marked unofficial), and generous: ten years of
// split-adjusted daily bars in one call.
//
//   /api/quote/<SYM>/info?assetclass=stocks|etf|index
//   /api/quote/<SYM>/historical?assetclass=…&fromdate=…&todate=…&limit=9999
import { cachedJson, TTL } from "../core/cache.js";
import { localTimeToUtc } from "../core/calendar.js";
import { parseLooseNumber } from "../core/csv.js";
import { cacheMode } from "../engine.js";
import { fetchJson } from "../core/net.js";
import { isoDayOf as isoDay } from "./fundamentals/util.js";
import { type AssetKind, type Bar, type Instrument, type PriceSeries, ProviderError, type QuoteResult } from "./types.js";

const BASE = "https://api.nasdaq.com/api";
export const SOURCE = "nasdaq";
const ASSET_CLASSES = ["stocks", "etf", "index"] as const;
type AssetClass = (typeof ASSET_CLASSES)[number];

const KIND: Record<AssetClass, AssetKind> = { stocks: "equity", etf: "etf", index: "index" };

interface InfoData {
  symbol: string;
  companyName?: string;
  exchange?: string;
  stockType?: string;
  /** "Open", "Closed", "Pre-Market", "After-Hours", "Global Trading Session" (overnight). */
  marketStatus?: string;
  primaryData?: { lastSalePrice?: string; netChange?: string; percentageChange?: string; lastTradeTimestamp?: string; isRealTime?: boolean };
  /** Outside the regular session: the last regular close, stamped "Closed at Dec 21, 2026 4:00 PM ET". */
  secondaryData?: { lastSalePrice?: string; lastTradeTimestamp?: string } | null;
}

async function info(symbol: string, assetClass: AssetClass) {
  const url = `${BASE}/quote/${encodeURIComponent(symbol)}/info?assetclass=${assetClass}`;
  const res = await fetchJson<{ data: InfoData | null; status?: { rCode?: number } }>(url, { headers: { referer: "https://www.nasdaq.com/" } });
  return { res, data: res.data?.data ?? undefined };
}

/** The instrument for a US ticker, trying stock, then ETF, then index. */
export async function resolveNasdaq(symbol: string): Promise<Instrument> {
  const sym = symbol.toUpperCase().replace(/\.US$/, "");
  const found = await cachedJson(`nasdaq:resolve:${sym}`, TTL.reference, async () => {
    for (const ac of ASSET_CLASSES) {
      const { res, data } = await info(sym, ac);
      // An unknown ticker is a 200 with no data (or a 4xx): anything else says nothing about the listing.
      if (!data && (!res.status || res.status === 429 || res.status === 403 || res.status >= 500))
        throw new ProviderError(
          SOURCE,
          `${sym} could not be looked up (${res.status}${res.error ? `, ${res.error}` : ""}) — whether it is listed is unknown`,
          res.status,
        );
      if (data?.symbol) return { assetClass: ac, name: data.companyName, exchange: data.exchange };
    }
    return undefined;
  });
  if (!found && cacheMode().offline) throw new ProviderError(SOURCE, `${sym} was not looked up (offline and not cached)`, 0);
  if (!found) throw new ProviderError(SOURCE, `no US listing for ${sym}`);
  return {
    symbol: sym,
    market: "us",
    kind: KIND[found.assetClass],
    name: found.name,
    mic: found.exchange,
    currency: "USD",
    venueId: `${sym}|${found.assetClass}`,
  };
}

const assetClassOf = (i: Instrument) => (i.venueId.split("|")[1] ?? "stocks") as AssetClass;

/** "10/23/2026" → "2026-10-23". */
function usDate(s: string): string | undefined {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim());
  return m ? `${m[3]}-${m[1]}-${m[2]}` : undefined;
}

export function parseNasdaqHistory(rows: Array<Record<string, string>>): Bar[] {
  const bars: Bar[] = [];
  for (const r of rows) {
    const date = usDate(r.date ?? "");
    const close = parseLooseNumber(r.close);
    if (!date || close === undefined) continue;
    const open = parseLooseNumber(r.open) ?? close;
    const bar: Bar = { date, open, high: parseLooseNumber(r.high) ?? Math.max(open, close), low: parseLooseNumber(r.low) ?? Math.min(open, close), close };
    const volume = parseLooseNumber(r.volume);
    if (volume !== undefined) bar.volume = volume;
    bars.push(bar);
  }
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "Oct 22, 2026" (optionally followed by a time) → "2026-10-22", without going through the local time zone. */
export function monthDayYear(s: string): string | undefined {
  const m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})/.exec(s.trim());
  const month = m ? MONTHS.indexOf(m[1]!.toLowerCase()) : -1;
  return m && month >= 0 ? `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2]!.padStart(2, "0")}` : undefined;
}

/** "Dec 22, 2026 3:24 AM ET" → "2026-12-22T03:24:00-05:00", its New York offset kept so the day stays the session's; undefined without a time. */
export function easternInstant(s: string): string | undefined {
  const day = monthDayYear(s);
  const m = /\b(\d{1,2}):(\d{2})\s*([AP])M\s*ET\b/i.exec(s);
  if (!day || !m) return undefined;
  const hhmm = `${String((Number(m[1]) % 12) + (m[3]!.toUpperCase() === "P" ? 12 : 0)).padStart(2, "0")}:${m[2]}`;
  const behind = (localTimeToUtc(day, hhmm, "America/New_York").getTime() - Date.parse(`${day}T${hhmm}:00Z`)) / 3_600_000;
  return `${day}T${hhmm}:00-${String(behind).padStart(2, "0")}:00`;
}

export async function nasdaqHistory(instrument: Instrument, from: Date, to: Date): Promise<PriceSeries> {
  const sym = instrument.venueId.split("|")[0]!;
  const url = `${BASE}/quote/${encodeURIComponent(sym)}/historical?assetclass=${assetClassOf(instrument)}&fromdate=${isoDay(from)}&todate=${isoDay(to)}&limit=9999`;
  const res = await fetchJson<{ data: { tradesTable?: { rows?: Array<Record<string, string>> } } | null }>(url, {
    headers: { referer: "https://www.nasdaq.com/" },
  });
  const rows = res.data?.data?.tradesTable?.rows;
  if (!res.ok || !Array.isArray(rows))
    throw new ProviderError(SOURCE, `historical prices unavailable for ${sym} (${res.status}${res.error ? `, ${res.error}` : ""})`, res.status);
  const bars = parseNasdaqHistory(rows);
  if (!bars.length) throw new ProviderError(SOURCE, `no bars for ${sym} between ${isoDay(from)} and ${isoDay(to)}`);
  return {
    instrument,
    interval: "1d",
    bars,
    adjusted: true,
    provenance: { source: SOURCE, url: res.url, fetchedAt: res.fetchedAt, delay: "eod", official: false },
    notes: [],
  };
}

/** The price US options are quoted against: the last sale while the market is open, else the last regular close (`closed`), and its instant. */
export async function regularSessionPrice(instrument: Instrument): Promise<{ price: number; at: string; closed: boolean }> {
  const sym = instrument.venueId.split("|")[0]!;
  const { res, data } = await info(sym, assetClassOf(instrument));
  const open = data?.marketStatus === "Open";
  // Out of hours the close is the secondary price; with no trade since, it is the primary one, stamped "Closed at".
  for (const p of open ? [data.primaryData] : [data?.secondaryData, data?.primaryData]) {
    const stamp = p?.lastTradeTimestamp ?? "";
    if (!open && !/^closed at/i.test(stamp)) continue;
    const price = parseLooseNumber(p?.lastSalePrice);
    const at = easternInstant(stamp.replace(/^closed at\s*/i, ""));
    if (price !== undefined && at) return { price, at, closed: !open };
  }
  throw new ProviderError(SOURCE, `no regular-session price for ${sym} (${res.status}${res.error ? `, ${res.error}` : ""})`, res.status);
}

/** The last sale (Nasdaq Last Sale, or the delayed consolidated price when the API says it is not real time). */
export async function nasdaqQuote(instrument: Instrument): Promise<QuoteResult> {
  const sym = instrument.venueId.split("|")[0]!;
  const { res, data } = await info(sym, assetClassOf(instrument));
  const p = data?.primaryData;
  const price = parseLooseNumber(p?.lastSalePrice);
  if (!data || price === undefined) throw new ProviderError(SOURCE, `no quote for ${sym} (${res.status}${res.error ? `, ${res.error}` : ""})`, res.status);
  const change = parseLooseNumber(p?.netChange);
  const changePct = parseLooseNumber(p?.percentageChange);
  const stamp = p?.lastTradeTimestamp ?? "";
  // Trades go on overnight, before the open and after the close: such a price is no session's close, and is said so.
  const status = data.marketStatus ?? "";
  const notes: string[] = [];
  if (/pre-?market|after-?hours|global trading|overnight/i.test(status) && easternInstant(stamp)) {
    const close = parseLooseNumber(data.secondaryData?.lastSalePrice);
    const day = monthDayYear((data.secondaryData?.lastTradeTimestamp ?? "").replace(/^closed at\s*/i, ""));
    notes.push(
      `traded outside the regular session (${status}): thinner than the day's market, not an official close${close !== undefined ? ` — last regular close ${close} USD${day ? ` (${day})` : ""}` : ""}`,
    );
  }
  return {
    instrument,
    price,
    change,
    changePct,
    previousClose: change !== undefined ? Number((price - change).toFixed(6)) : undefined,
    at: easternInstant(stamp) ?? monthDayYear(stamp) ?? res.fetchedAt.slice(0, 10),
    provenance: { source: SOURCE, url: res.url, fetchedAt: res.fetchedAt, delay: p?.isRealTime ? "realtime-nls" : "delayed", official: false },
    notes,
  };
}

# The market: regime, macro, catalysts, events

## `regime --market us|eu|crypto`

A score from several signals, a zone, a **maximum exposure** and a stance on new entries, each an `[E#]`. It is a ceiling on risk, not a signal to buy one stock. Report the zone, the maximum exposure, the two or three signals that drive it and what would flip it. A missing signal renormalises the weights: say what is missing and the share of the weights left. `sectors --market us|eu` ranks sectors; two or more defensive ones in the top four reads as risk-off.

## Macro and rates

| Command | Reads |
|---|---|
| `macro us` | BLS, or FRED when BLS is down (index levels: compute the yearly change with `calc`) |
| `macro ea`, `macro fr` | ECB, Eurostat, INSEE |
| `macro <ISO>` | World Bank: yearly and late |
| `macro fred <ID>` | any FRED series |
| `rates [us\|ea]` | Treasury curve, ECB rates, euro AAA curve, sovereign spreads to the Bund (monthly averages, not today's price), credit spreads |
| `fx USD,GBP` | ECB reference rates |
| `cot <market>` | speculators' net position (Tuesday's, published Friday) and its 0–100 index: contrarian above 90 or below 10 only |
| `sentiment [cnn\|crypto\|vix\|putcall]` | contrarian at extremes, noise in between. When Cboe refuses its delayed quotes the VIX is a daily close: say so |
| `calendar econ\|earnings\|dividends [date]` | the day's releases (unofficial) |
| `calendar sessions\|holidays --market XPAR` | trading days; hours and one-off closures are researched facts (`facts research calendar`) |

## `catalysts <SYM> --days 30`

Next results, ex-dividend dates (a projected one is labelled), important 8-Ks, macro releases, the move the options price (US), and what the last twelve results did to the stock (US registrants).

- **TAKEOVER BID** (French issuers, from the AMF's offer filings): say it first. Open the linked filing for the price, the conditions and the dates, then compare: the gap to the offer pays for the wait and for the risk that it fails, and the fall back to the price before the bid is the loss at stake. No line means no filing in the last year, not that no bid is coming.
- An order held across results carries **gap risk**: a stop does not protect. Say so.
- Compare the implied move with the median past move before calling an option dear or cheap. Twelve results are few: quote the median and the worst.
- Outside the US, results dates come from TradingView, unofficial: confirm one that matters on the issuer's site (`research <SYM> --focus calendar`).

## `events --out <RUN>` → `EVENTS.md`

Elections, referendums, Fed and ECB decisions of the next 60 days and the last 7, with the book's exposure by country and currency, what the same kind of event did before, a stress move, and the book impact. `--all` covers markets not held; other central banks appear only in `calendar econ`.

- Election dates come from Wikipedia: they can move.
- Lead with the date and the size of the position, not with a guess of the outcome.
- Past events are few. Give the stress reference with the median. The book impact is a scenario, not a forecast.
- Trimming, hedging the currency, a put on the country's ETF or keeping the line are options to weigh; none is placed.

`watch add events --days 14 --min-weight 2` warns before each event that touches 2 % of the book.

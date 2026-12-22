# Companies: worth, accounts, who is trading

## What it is worth: `valuation <SYM> --out <RUN>` → `VALUATION.md`

- Scores (Piotroski F, Altman Z″, Beneish M): name the failing components. A Beneish M above −1.78 is a flag, not proof.
- The DCF is a range: give bear, base and bull and the assumption that moves it most (`--erp`, `--terminal`). The reverse DCF (the growth the price implies) is often the most telling line.
- **Banks and insurers**: a cash-flow DCF does not apply. Use P/B against ROE, and the dividend.
- A company that reports in another currency than its quote is valued in its accounts' currency, the price converted by a derived `[E#]`. Outside USD and EUR the discount rate is the euro 10-year: say it is indicative.

## Accounts: `fundamentals <SYM>`

| Listing | Source |
|---|---|
| US filers | SEC XBRL: years, quarters, trailing twelve months (official) |
| European issuers | ESEF annual reports, IFRS (official) |
| Fallback, or `--source crible` | crible, aggregated, unofficial |

`--asof <date>` keeps only what had been filed by then: use it for any comparison in the past. A figure absent from the filing stays absent. IFRS and US GAAP differ on leases and R&D. Free cash flow is before share-based pay: say when that flatters it.

`filings <US SYM> [--forms 8-K]` flags the important 8-Ks; 4.01 (auditor change) and 4.02 (past accounts not reliable) come first. `filings --search "<text>"` searches EDGAR.

## Who is trading

- `insiders <SYM>`: SEC Form 4, or AMF declarations for French issuers. Open-market purchases matter, above all a cluster (three insiders in 30 days); grants, option exercises, tax sales and 10b5-1 sales mostly do not.
- `holdings <manager>`: the latest 13F, up to 45 days after the quarter's end.
- `short <US SYM>`: short interest twice a month. Daily short **volume** is mostly market making, not interest. There is none for a non-US line; the figure of a US ADR is not that of the home line.
- `analyst <US SYM>`: consensus targets and estimates, unofficial. `dividends <US SYM>`: the record. Other listings: `research`.

## A public figure or a fund: `people`

`people search "<name>"` lists the references it may mean (`house:`, `oge:`, `sec:`); `people show "<ref>" [--positions]` gives the filings and trades, each an `[E#]`.

| Source | Known within | Precision |
|---|---|---|
| House PTR | 45 days, often later | value bands |
| OGE 278-T (President, confirmed officials) | 45 days | value bands, read by OCR: unread rows are counted, not guessed |
| Form 4 | 2 business days | exact |
| 13F | 45 days after the quarter | positions at the quarter's end |
| 13D / 13G | 5 business days / later | share of the class |

A PTR or a 278-T reports trades, not holdings: `--positions` nets the trades read. Senators' trades are only on eFD, which refuses automated clients: say so and point the user to efdsearch.senate.gov. `people research "<ref or name>" --out <RUN>` adds a web worklist (then as in [research](research.md)); cite a figure a filing gives from the filing. `people follow "<ref>"` alerts on each new filing.

## Statistics: `stats <SYM> [<SYM> …]`

One symbol: volatility, drawdowns, VaR, performance against a benchmark. Several (up to 10): correlations and cointegration. Quote the CVaR with the VaR, and the probabilistic Sharpe with the Sharpe: on one or two years a Sharpe is noise. Correlations rise in crises. A cointegrated pair on one window often breaks: test it out of sample.

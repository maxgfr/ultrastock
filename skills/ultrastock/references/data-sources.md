# Sources, symbols, failures

Each figure carries its source, URL, the time it was read, the date it is true at, its delay, and whether the source is **official** (exchange, regulator, central bank, statistics office, issuer). When a source fails the next one answers and the note says `fallback for …`. A definitive refusal is reported, not routed around.

## Prices

| Symbol | Source | Delay |
|---|---|---|
| `.PA .AS .BR .LS .MI .OL .IR`, an EU ISIN | Euronext (official), else Yahoo | end of day; about two years of history |
| `.DE .L .SW .MC .ST .HE .CO .VI .WA` | Yahoo | 15–20 min |
| `.SA .MX .TO .V .BA .SN .CL`; `.T .HK .KS .KQ .SS .SZ .TW .TWO .SI .KL .JK .BK .NS .BO`; `.AX .NZ`; `.JO .TA .IS .SR .QA` | Yahoo | varies by venue; two years. `.NE` has a quote only |
| `NVDA`, `BRK.B` | Nasdaq's API (unofficial), else Yahoo | last sale; 10 years |
| `NDX`, `SPX`, `DJI`, `RUT`, `VIX`, `GDAXI`, any `^` symbol; `CAC40` | Nasdaq or Yahoo; Euronext for the CAC | daily bars |
| `BTCUSDT`, `ETH-EUR` | Binance, else Kraken, Coinbase (official) | real time |
| an ISIN Euronext does not list (an assurance-vie fund) | FT fund pages (unofficial) | one NAV a day, published the next |

- **London pence, Johannesburg cents, Tel Aviv agorot are converted** to pounds, rand, shekels, and the notes say so. Other sites and files often quote the sub-unit.
- Lima (`.LM`) is refused: use the issuer's US line.
- Outside NYSE, Nasdaq and Euronext no holiday is known: sessions count weekdays, and may be off by a day.
- FX is the ECB's daily reference; TWD, SAR, QAR, ARS, CLP and COP come from Yahoo.
- `fund <ISIN> --wrapper-fee <pct>` gives a fund's charges and the yearly cost inside an assurance-vie; the KID is the reference. The fonds euros has no NAV: book it as cash.
- `resolve "<name>"` finds a listing. `snapshot <SYM>` is TradingView, unofficial.

## When something fails

Read the note first: it names the source and the reason. `doctor --probe` times a call to each source and shows which optional keys and tools are active.

| Note | Do |
|---|---|
| `no Euronext listing`, `no US listing` | check the suffix, or `resolve` the name |
| `Binance refuses requests from this location (HTTP 451)` | tell the user; do not get around it |
| `no provider covers the ".XX" market` | say it is not covered; do not take another market's line for it |
| a source unreachable | try once later; what it holds is unknown, not absent |

`--refresh` ignores the cache, `--offline` reads only it. `--record <dir>` saves the answers, `--fixture <dir>` replays them.

Optional: `ULTRASTOCK_HOME` (state, default `~/.ultrastock`), `ULTRASTOCK_CACHE_DIR`, `ULTRASTOCK_TIMEOUT_MS`, `ULTRASTOCK_SEC_CONTACT` (an e-mail the SEC asks of automated tools: the user's choice), and the keys `ULTRASTOCK_FRED_API_KEY`, `ULTRASTOCK_COINGECKO_API_KEY`, `ULTRASTOCK_SOLANA_RPC`.

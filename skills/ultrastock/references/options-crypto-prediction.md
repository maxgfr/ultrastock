# Options, crypto structure, prediction markets

## Options

`options <SYM>`: at-the-money volatility, put/call ratios and open interest per expiry. US listings from CBOE (15 minutes late) or, when it refuses, Nasdaq (stocks and ETFs, not indices); BTC and ETH from Deribit. Nasdaq sends no volatility and no greeks: they are computed from the bid and ask, for part of the contracts. Say so with the count the notes give.

`options-analysis <SYM> [--expiry <date>]` adds the expected move, max pain, skew, dealers' gamma and the volatility term structure. `--strategy bull-call:200/220` prices a structure (its `--help` lists them): maximum gain and loss, breakevens, a grid of results. Write moves with an equals sign: `--spot-moves=-30,0,30`.

- Compare a volatility with its own past, not in isolation. The rank needs 20 days stored.
- Dealer gamma rests on a convention (long calls, short puts), not a measurement: say so.
- Prices at mid flatter: a real fill pays part of the spread on each leg.
- ultrastock places no option order.

## Crypto

| Command | Reads |
|---|---|
| `crypto global\|top\|coin <id>` | capitalisation, dominance, supply (CoinGecko) |
| `crypto derivatives <coin>`, `crypto-analysis <coin>` | funding, basis, open interest, long/short; the second adds MVRV, volatility and a leverage reading |
| `crypto defi\|yields\|stables\|fees`, `crypto-analysis yields <SYM>` | DefiLlama. A yield made mostly of rewards is emissions, not income |
| `crypto onchain btc\|eth`, `dex <query>`, `holders <mint>` | on-chain figures; pair age and liquidity; concentration on Solana |

Funding above about 20 % a year is crowded leverage. `-USD` pairs read the USDT book: say USDT.

## Prediction markets

- `predict kalshi [<SERIES>|market:<ticker>|book:<ticker>]` (without a series, mostly thin sports lines: try `KXFED`, `KXCPI`), `predict manifold <terms>` (play money: opinion, not a market), `predict polymarket <slug>` (only where the researched rule reads "allowed").
- **A mid is a probability only on a tight, traded market.** On a spread wider than 0.20 USD it is labelled unreliable: do not quote it as odds. The strikes of one event must be monotonic, or the book is noise.
- Read the resolution rules (external text) before treating a price as a probability.
- `predict-analysis kalshi <SERIES|market:TICKER> [--my-probability <p>]` gives spread, imbalance, YES + NO arbitrage and a half-Kelly stake. No Kalshi fee is built in: without the researched one (`facts research venues`) or `--kalshi-fee`, an "arbitrage" may just be the fee. The edge is only as good as the probability given: write where it comes from.
- `predict order kalshi <TICKER> yes|no --contracts <n> --price <0-1>` creates a paper ticket, filled by `paper submit` once the fee is known. The whole stake counts as risk. A venue blocked in the user's country is refused even on paper.

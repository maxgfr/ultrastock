# From a view to an order: plan, risk gate, paper

The only way to an execution is `plan` → `ticket` → `ticket check` → `paper submit`, or for real money the chain of [live-execution](live-execution.md). The user decides at each step.

## `plan <SYM> --account <id>`

Purchases only: write a sale out for the user to enter at their broker. Needs a profile ([profile](profile.md)) and an account. It proposes the entry (last price, or `--entry`), a stop (below support or 2 ATR, or `--stop`), targets at 2R and 3R (or `--target a,b`) and the size, from the profile's risk per trade cut by every cap. The verdict is ready, ready with conditions, not ready or reject. `--ticket` creates the ticket; `--out <RUN>` registers the figures; `--venue binance|kraken|coinbase|kalshi` reads the venue's price and quantity steps.

## The risk gate

Deterministic. **Never argue an order past a block**: explain it and say what would have to change.

| Blocks | When |
|---|---|
| `KILL_SWITCH`, `BREAKER` | the kill switch is on; the daily, weekly or monthly loss limit tripped, or two losing trades in a row (24 hours' pause) |
| `STALE_QUOTE`, `PRICE_BAND` | the last price is too old; the order is more than 10 % from it |
| `BOOK_UNVERIFIED`, `SPLITS_UNREAD` | what the portfolio is worth is not known: a price, a rate or a split is missing (named in the reason); its splits could not be read (a warning on paper) |
| `NO_STOP`, `STOP_SIDE` | a new position has no stop, or on the wrong side |
| `RISK_PER_TRADE`, `POSITION_PCT`, `SECTOR_PCT`, `CRYPTO_PCT`, `MAX_POSITIONS`, `CASH_BUFFER`, `FREQUENCY` | a limit of the profile would be exceeded, pending orders included |
| `NO_CRYPTO`, `NO_OPTIONS`, `NO_PREDICTION`, `NO_SHORT`, `NO_LEVERAGE`, `EXCLUDED` | the profile forbids it |
| `PRIIPS`, `JURISDICTION` | the researched rule of the user's country does not allow the US ETF or the venue |

Warnings to pass on: `DELAYED_QUOTE`, `MARKET_ORDER`, `DRAWDOWN_SIZING`, `EVENT_RISK` (results or macro inside the window). Selling what is held is warned about, not blocked, except by the kill switch on a live order.

`ticket list|show|check|cancel`. A check lasts 15 minutes and holds for that exact order.

## Paper trading

- `paper submit <ticket>` fills at real prices with an assumed slippage. The fee comes from the user's own record or from researched fees (`facts research venues`); without one it refuses, except to sell what is held.
- `paper sweep` works the resting limit orders; `paper book` lists the positions.
- `paper readiness` asks for 20 trades over 30 days, a positive expectancy, a profit factor above 1.2 and a drawdown under 15 %, on paper tickets only. Until it passes, say plainly that no edge has been shown.

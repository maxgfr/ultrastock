# Real orders

Real money moves only through `broker submit`, one request per approval, with a code the **user** reads on a channel you cannot see. You prepare and explain. You never approve, never send again, never work around a refusal.

## What the user sets up, not you

- **Keys**: `broker setup <venue> --env test|live` prints the keychain commands. Trading permission only, no withdrawal. **Never ask for a key in the conversation.** `broker setup ntfy` does the same for a private channel for codes (on Linux it is that or their own terminal: no desktop notification).
- **IBKR**: the Client Portal Gateway, logged in, with `ULTRASTOCK_IBKR_CA_FILE`.
- **The venue**: `broker code limits --venues <v>` sends a code, then `broker limits set --venues <v> --code <code>` takes effect 24 hours later; the same with `--attest <v>` where the venue cannot say whether the key withdraws.
- **Live**: `broker code live`, `broker live on --code <code>`, and `ULTRASTOCK_LIVE=1` in their own shell. It also takes Node 22+ and a passing `paper readiness`. Never set these for the user.
- **An approval rule in the agent's host** on commands that contain `broker submit` or `broker limits set`: suggest it as a second gate.

`broker status` shows what is switched on. `--env test` (default) is a testnet or a dry run: Binance testnet, Kraken validate-only, Coinbase preview, IBKR paper, Kalshi demo. `--env live` is real.

## One order

1. `plan <SYM> --account <id> --venue <v> --ticket`, then `ticket check <id>` (valid 15 minutes, for that exact order).
2. `broker preview <id> --venue <v> --env <e>` lists every condition still unmet.
3. The **user** runs `broker code <id> --venue <v> --env <e>`, reads the 6-digit code (2 minutes, bound to that order, venue and environment), and runs `broker submit <id> --venue <v> --env <e> --code <code>` in their own terminal. Do not collect the code in chat, and do not submit for them.
4. An answer lost on the way makes the order **unknown**: nothing is sent again before `broker reconcile <id>`. **"Not found" is not "never placed"**: a venue's search can lag. Only the user can declare it not placed, after reading the venue's own history (`broker code <id> --not-placed`, then `broker reconcile <id> --code <code>`).

## Refusals

| Code | Meaning |
|---|---|
| `LIVE_OFF`, `NODE`, `NOT_READY`, `VENUE_OFF`, `VENUE_MISMATCH` | a switch above is off, Node is too old, the paper record is not ready, or the ticket is for another venue |
| `BLOCKED_JURISDICTION` | the researched rules do not let it go: `crypto-casp`, the venue on its register, `kalshi`, `stablecoin.<coin>`. The reason names what to research ([profile](profile.md)) |
| `KILL_SWITCH`, `BREAKER` | see [trading](trading.md) |
| `TICKET`, `CODE`, `PENDING` | not checked, expired or changed; code missing, wrong, expired or for another order; already sent: reconcile |
| `MARKET_ORDER`, `ASSET`, `NO_SHORT` | limit orders only, on shares, ETFs, spot crypto or Kalshi contracts, and only what is held can be sold |
| `ORDER_LIMIT`, `DAILY_LIMIT` | 250 per order and 500 a day at first, 1 000 / 2 500 after 20 live fills, 5 000 / 10 000 after 100 |
| `WITHDRAW_RIGHT`, `ATTEST`, `TRADE_RIGHT` | the key can withdraw, no attestation, or the key cannot trade |
| `PRICE_BAND`, `PEG` | more than 1 % beyond the venue's best price; a dollar stablecoin more than 0.5 % off its peg |
| `GRID_PRICE`, `GRID_QUANTITY`, `MIN_QUANTITY`, `MAX_QUANTITY`, `MIN_NOTIONAL`, `NOT_TRADING`, `RULES_UNREAD`, `GRID_UNKNOWN` | the venue's steps or minimums, or they could not be read. Nothing is rounded for you: plan again |

## Getting out

- Selling what is held is warned about, not refused, by a country rule; the other conditions hold. Pass the warning on.
- `broker cancel <id>` cancels an order. `broker panic` sets the kill switch and cancels ultrastock's working orders. It sells nothing, and no live order goes, a sale included, until the user removes `<home>/KILL`.
- Withdrawals, transfers, margin, shorting, futures, options and Polymarket orders do not exist here.

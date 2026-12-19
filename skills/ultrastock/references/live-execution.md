# Live execution: guarded, approved by the human, one request at a time

Real money moves only through `broker submit`. It sends one request, after
every condition below is met, with a code the **user** reads from a channel
the agent cannot see. As the agent, you prepare and explain. You never
approve, never retry, and never work around a refusal.

## Environments

| `--env` | Binance | Kraken | Coinbase | IBKR | Kalshi |
|---|---|---|---|---|---|
| `test` (default) | testnet | `validate=true` (nothing placed) | preview only | paper account (`DU…`) | demo exchange |
| `live` | real | real | real | real (`U…`) | real — where the researched jurisdiction rule allows it |

**Live needs** two switches, both the user's: the live switch, turned on with
an out-of-band code (`broker code live`, then `broker live on --code <code>`;
`broker live off` needs none), and `ULTRASTOCK_LIVE=1` in their own shell —
plus Node ≥ 22 and a paper record that passes `paper readiness`. Never set
either switch for the user.

## One-time setup (by the user)

1. **Store a key.** `broker setup <venue> --env test|live` prints the keychain
   commands: macOS `security`, Linux `secret-tool`.
   - The key gets **trading permission only**: no withdrawal, no transfer, no
     margin, restricted to the user's IP when the venue allows it.
   - **Never ask for a key in the conversation.**
   - **Optional: a private ntfy topic for the codes.** `broker setup ntfy`
     prints the keychain commands for its https URL and its token. Codes are
     never sent to `ULTRASTOCK_NTFY_URL`: an environment variable can be set
     by whoever writes the command, so it could redirect the code. Those
     variables still carry alerts.
2. **IBKR.** Run the Client Portal Gateway and log in in the browser, then set
   `ULTRASTOCK_IBKR_CA_FILE` (the gateway's certificate, which pins TLS) and
   optionally `ULTRASTOCK_IBKR_CERT_SHA256`.
3. **Switch the venue on.** `broker code limits --venues kraken` sends a code,
   then `broker limits set --venues kraken --code <code>` takes effect **24
   hours later**. Do the same with `--attest kraken` for venues that cannot be
   asked whether the key can withdraw (Kraken). The code's message lists what
   changes from the limits in force, the attestation included ("you attest
   that the kraken key cannot withdraw"): the user reads what they approve.
4. **Add a harness approval rule.** It is a second human gate on top of the
   code. For Claude Code, in `.claude/settings.json`:
   ```json
   { "permissions": { "ask": ["Bash(*ultrastock.mjs broker submit*)", "Bash(*ultrastock.mjs broker limits set*)"] } }
   ```
   For Codex or Gemini CLI, keep approvals on for commands that contain
   `broker submit`.

## The chain for one order

1. `plan <symbol> --account <id> --venue <venue> --ticket` creates the ticket.
2. `ticket check <id>` runs the risk gate. The check stays valid for 15
   minutes, and only for that exact order.
3. `broker preview <id> --venue <v> --env <e>` runs the venue's own dry run
   and lists every ultrastock condition still unmet.
4. `broker code <id> --venue <v> --env <e>` sends a 6-digit code, valid 2
   minutes, bound to this order's fingerprint **and to that venue, that
   environment and the venue's symbol**: a code read for `--env test` opens
   nothing live. The message names where the order goes. It reaches a desktop
   notification, the private ntfy topic stored in the keychain (with a
   token) or the user's terminal.
   **It is never printed to the output you read.** (`--conid` names an IBKR
   contract and is refused on every other venue.)
5. The **user** runs `broker submit <id> --venue <v> --env <e> --code <code>`
   in their own terminal. Leave the approval code with them. Do not collect it in chat or run the submission for them.
6. If the answer is lost, the order is **unknown**. Nothing is resent until
   `broker reconcile <id>` has asked the venue (it follows the order where it
   went: no `--venue`, no `--env`). A fill is booked in the ledger: the `real`
   book live, the `live-test` book in test.
7. **"Not found" is not "never placed".** A venue's lookup covers a window,
   and its index can lag a send. When `reconcile` finds nothing, the ticket
   stays unknown and nothing is resent. Only the user can free it, ten minutes
   after the send at the earliest and after reading the venue's own order
   history: `broker code <id> --not-placed` sends them a code, and they run
   `broker reconcile <id> --code <code>`. Never tell the user an order "was
   not placed" on the strength of a missing lookup.

## Refusal codes

| Code | Meaning |
|---|---|
| `LIVE_OFF`, `NODE`, `NOT_READY` | live is not switched on, Node is too old, or the paper record is not ready |
| `VENUE_OFF`, `VENUE_MISMATCH` | the venue is not switched on, or the ticket was planned for another venue |
| `BLOCKED_JURISDICTION` | live: the researched rules of the profile's country do not let the order go — crypto: `crypto-casp` blocked or unknown, the venue researched as blocked or restricted (`cryptoVenue.<venue>`), or the venue not found on the register `crypto-register` names (ESMA's MiCA register is read at order time and matched on the venue's researched LEI, `cryptoVenue.<venue>.lei`; an ended authorisation or a listing among the non-compliant entities refuses; another register needs the venue's own `cryptoVenue.<venue>` fact); Kalshi: `kalshi` not "allowed"; a dollar stablecoin on either side of the pair (bought, sold or quoted in): `stablecoin.<coin>` (e.g. `stablecoin.usdt`) not "allowed" — a live plan quoted in one says what the research concluded. A rule never researched or stale reads as unknown: the reason names the `facts research jurisdiction` command. On a sell of what is held it is a warning, not a refusal (below) |
| `KILL_SWITCH`, `BREAKER` | `<home>/KILL` exists, or a loss limit tripped |
| `TICKET` | not checked, older than 15 minutes, or changed since the check |
| `MARKET_ORDER`, `ASSET`, `NO_SHORT` | live orders are limit orders only, on spot shares, ETFs, crypto or Kalshi contracts; no selling what is not held |
| `ORDER_LIMIT`, `DAILY_LIMIT` | the per-order or per-day limit of the experience tier: 250 / 500 at first, then 1 000 / 2 500 after 20 live fills, 5 000 / 10 000 after 100. The day counts every live order sent, but one the venue refused, one never sent and one the user declared never placed |
| `WITHDRAW_RIGHT`, `ATTEST`, `TRADE_RIGHT` | the key can withdraw, or no attestation was given for a venue that cannot be asked, or the key cannot trade |
| `PRICE_BAND` | the limit is more than 1 % beyond the venue's best price right now |
| `GRID_PRICE`, `GRID_QUANTITY` | the limit is not a multiple of the venue's price tick, or the quantity of its lot step — read live from the venue (Binance `exchangeInfo`, Kraken `AssetPairs`, Coinbase product, IBKR contract rules, Kalshi market). ultrastock never rounds an approved order: plan it again |
| `MIN_QUANTITY`, `MAX_QUANTITY`, `MIN_NOTIONAL`, `NOT_TRADING` | under the venue's minimum size or order value, above its maximum, or the instrument takes no limit order now (halted, cancel-only) |
| `PEG` | the order is priced in a dollar stablecoin (USDT, USDC, FDUSD) whose live USD price (Kraken, else Coinbase) is more than 0.5 % off its peg — a threshold that is an assumption — or could not be read. Elsewhere a stablecoin is converted at that live rate, never at one dollar; an unread one at its peg, said in the notes |
| `RULES_UNREAD`, `GRID_UNKNOWN` | the venue's price and quantity rules could not be read, or give no price tick or no quantity step: the order is not sent unchecked |
| `CODE` | no code, an expired code, a wrong code, or a code issued for a different order |
| `PENDING` | this ticket already went out: reconcile it first |

## The jurisdiction: research → set → guard

ultrastock holds no rule about any country: the guards read the conclusions
you researched (see `onboarding-profile.md`, "The jurisdiction"). Before the
user's first live order on a venue, check `ultrastock jurisdiction show`: a
rule marked unknown refuses the order. Research it with
`ultrastock facts research jurisdiction --key <rule> --out <run>`, read the
documents, conclude, store it with `facts set jurisdiction --file …`, and
`jurisdiction verify --venues <venue>` shows the check a live order will run.
Never store a conclusion the sources do not support to unblock an order: a
refusal is the user's law until an official source says otherwise.

## Always allowed

- Getting out: a sell of what is held (risk-reducing at `ticket check`, and
  on the venue's balance) is not refused by a jurisdiction rule. Where the
  research is unknown, stale, or even says blocked — the crypto regime, the
  venue, a stablecoin, Kalshi, a US-domiciled ETF — `ticket check` and
  `broker preview` show it as a warning and the sell may go; every other
  condition (limits, the venue's grid, the code…) still holds. Buys stay
  fail-closed. Tell the user what the warning says: the rule may have
  changed since the position was opened.
- Cancelling: `broker cancel <id>`.
- `broker panic`: sets the kill switch and cancels ultrastock's working orders.
  It sells nothing; closing positions is a decision. While the switch is on,
  no live order goes, a sell included: remove `<home>/KILL` first.

## Never

- Withdrawals or transfers: no endpoint exists in the code.
- Margin, shorting, futures or options.
- Polymarket orders.
- Getting around a jurisdiction block.

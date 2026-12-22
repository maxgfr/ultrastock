# Decisions, lessons, alerts

## Decisions

- `decide <RUN> <RUN>/decision.json` records a call (format in the run's `RUNBOOK.md`). It refuses an `[E#]` the run does not hold, a missing falsifier or a plan without a stop. The date is the clock's.
- `journal settle` scores each call at +5, +20 and +60 sessions against its benchmark. A buy is right with a positive alpha, a sell with a negative one, a hold when it stays within 2 % a month. A settled horizon is final; one whose prices are not there yet waits.
- `journal hits` gives the hit rate by rating and horizon. **Quote it before asking the user to trust a new call.**

## Theses and lessons

- `journal thesis add --symbol <SYM> --thesis "…" --invalidation "…" --review-by <date>`, then `journal thesis move <id> idea|entry-ready|active|closed|dropped`.
- `journal review` reads each closed trade of the ledger: result in R, stop present and respected, what it gave back. `journal digest` sums them up.
- `journal lesson "<what to do differently>"` keeps one; `journal lessons` reads them back. `analyze` shows past decisions and lessons in `BRIEF.md`.
- `knowledge import <file> --title "…"` keeps a document as external text.

## Alerts: `watch`

| Rule | Fires when |
|---|---|
| `watch add <SYM> "close < sma200 and rsi14 < 30"` | the condition becomes true on the last closed bar |
| `watch add 8k <US SYM>` | an important 8-K is filed |
| `watch add stops` | an open line trades at or below the stop of its last buy ticket |
| `watch add events --days 14` | an election or a rate decision nears |
| `people follow "<ref>"` | a public figure files |

Variables: `close open high low volume change_pct ret5d ret20d rsi14 sma20 sma50 sma200 ema21 atr14 macd macd_signal macd_hist high52w low52w volume_ratio`.

`watch run` fires each rule once, when it turns true, so it can run every few minutes: `*/15 9-18 * * 1-5 node <skill-dir>/scripts/ultrastock.mjs watch run --notify`. Give the user the line; scheduling is theirs.

`--notify` also sends to an ntfy topic (`ULTRASTOCK_NTFY_URL` with `ULTRASTOCK_NTFY_TOKEN`: a public topic would leak positions, so it is not used without a token) or to https webhooks (`ULTRASTOCK_WEBHOOK_URLS`) on `ULTRASTOCK_WEBHOOK_ALLOWLIST`.

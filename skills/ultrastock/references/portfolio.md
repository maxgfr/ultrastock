# The portfolio

The ledger is a list of movements per book: `real` (what the user holds) and `paper` (simulation). Positions, cash, average cost and lots are recomputed from it each time. `--book paper` picks the second; the first is the default.

## Recording

- By hand: `portfolio deposit|withdraw <account> <amount>`, `portfolio add buy|sell|dividend|fee|interest|tax|split --account <id> …`. The account is an envelope of the profile (`pea`, `cto-ibkr`). A mistake is fixed by a corrective movement.
- From a statement: `portfolio import <file> --format ibkr-flex|binance|kraken|coinbase|generic --account <id>`. **Run it with `--dry-run` first and show the user what would be added.** Importing the same file again adds nothing; a sale beyond the holdings refuses the whole file.
- Any other CSV: `--format generic --map '{"date":"Date","type":"Side","symbol":"Ticker","quantity":"Qty","price":"Price","fee":"Commission","currency":"Ccy"}'`, naming the file's columns. Ready maps: `boursorama`, `fortuneo`, `trade-republic` (unverified layouts), `nautilus` (the fills of nautilus-trading, a companion repo).
- When fee or tax rows carry both signs the import asks for `--fee-sign charge-negative|charge-positive`: read the broker's statement or ask, never guess.

## Pence, cents, agorot

London quotes in pence, Johannesburg in cents, Tel Aviv in agorot. ultrastock stores and shows pounds, rand and shekels. A file that writes `GBP` beside a price in pence is booked 100 times too high, and nothing in the file shows it.

- Before importing a line in London, Johannesburg or Tel Aviv, compare its price with `history <SYM> --from <day> --to <day>`. If it is in the sub-unit, import a copy with the prices divided by 100 and tell the user. (`GBX`, `ZAC` or `ILA` in the currency column also works, but divides the fee too.)
- `portfolio fix-pence` compares each booked trade with its price of the day, names the wrong ones and writes nothing. Show the list. **Only once the user agrees**, run the command it prints (`--apply <code>`): it corrects exactly that list and keeps the former book in `ledger/backups/`. When a row has a fee, ask in which unit it was typed (`--fees sub-unit|main-unit`). The statement those trades came from can be imported again: the corrected rows are recognised and not added twice.

## Splits

A quote is per share of today's count. A note such as "10 new share(s) for each old one on …, and the ledger books no such split" means the line, the total and every weight are not known until it is booked: they are left out, `rebalance` and `goals` refuse, and the risk gate blocks new risk in that book. Compare the quantity with the broker's, then, **once the user agrees**, run the `portfolio add split` the note prints, in the book it names (`--quantity` is new shares per old one).

The same holds for a price or an exchange rate that could not be read: the total is given as not known, with what is missing. Say so; never add up the rest and call it the portfolio.

## Reading

| Command | Gives |
|---|---|
| `portfolio show` | positions at market, in the base currency (ECB rates) |
| `portfolio perf` | money-weighted return (XIRR), realised results, the loss breaker |
| `portfolio risk` | exposures, concentration, volatility, VaR, drawdown, breaches of the profile's limits |
| `portfolio stress` | today's lines through past crises and set shocks |
| `portfolio optimize [--max-weight <%>]` | minimum-variance, risk-parity, HRP and max-Sharpe weights |
| `portfolio rebalance --targets <json>` | whole-share orders to reach targets; `--contribution` uses new cash first |
| `portfolio location` | which envelope for which line (French residents, from the researched tax facts) |
| `portfolio lookthrough`, `income`, `goals --target <n> --years <n>` | what the ETFs hold; dividends; the odds of reaching a sum |
| `portfolio track`, `history`, `news`, `db` | a daily record: [local-store](local-store.md) |

- Lead with concentration: five lines over 60 % of the book, or fewer than five effective positions, matters more than the VaR.
- A stress is a scenario, not a forecast. Foreign currency is a risk too.
- Max-Sharpe rests on weak return estimates. The risk-based methods pile into money-market and bond funds: they do not weigh the user's goal. The profile's cap per position forces equal weights on a book of a few funds: `--max-weight 40` lifts it for that run.
- `income` and XIRR say in their notes what they leave out: repeat it.
- None of these places an order. A purchase goes through `plan` and `ticket`, a sale through the user's broker; the user approves each one.

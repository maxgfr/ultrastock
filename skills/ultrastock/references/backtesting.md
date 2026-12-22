# Testing a rule on history

A backtest says how a rule **would have** behaved, not that it will work. **Lead with the verdict of `backtest review` and its failing checks**, then the figures.

- `strategy list`, `strategy show <name>`; the user's own: `strategy new <name> --like sma-cross` writes a JSON file to edit, `strategy validate <file>` names each error. Entries, exits and stops are expressions, never code.
- `backtest run <strategy> <SYM> --fee <percent per side>` (5 years by default). **Without a fee it refuses**: ask the user's, or for crypto use the researched schedule (`facts research venues`). Slippage of 0.05 % is an assumption, said in the notes.
- `backtest run 60-40 CW8.PA,IEAC.AS --rebalance quarterly`: allocation rules `buy-and-hold`, `60-40`, `equal-weight`, `dual-momentum`, `risk-parity`.
- Signals fill at the next open; a stop the market gaps through fills at the open; when stop and target fall in one bar, the stop counts.

| Command | Guards against |
|---|---|
| `backtest walkforward --grid …` | parameters fitted to the past |
| `backtest sweep --grid …` | the best of many tries: deflated Sharpe, probability of overfitting |
| `backtest montecarlo` | the luck of the order of trades |
| `backtest review` | all of these, plus sample size, doubled costs, one trade making the profit, look-ahead: PASS, REVISE or REJECT |
| `backtest compare <s1,s2> <SYM>` | |

- A rule that fails the deflated Sharpe or the overfitting test **has not shown an edge**: say it in those words, however good its return looks.
- Symbols taken from today's index members carry survivorship bias: declare them with `--universe <INDEX>` and repeat the warning.
- A PASS goes to paper trading before real money (`paper readiness`).

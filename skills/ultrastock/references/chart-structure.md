# Charts, levels, stops, technicals

`chart <SYM> --out <RUN>` reads the chart and writes `CHART.md` (the read, with a price ladder), `chart.png` (needs an installed Chrome, Brave, Chromium or Edge), `chart.html` (interactive) and the data files. Look at `chart.png` and read the ladder before answering. Without a picture, the ladder says the same. `technicals <SYM>` adds the indicator panel in `TECHNICALS.md`.

Stocks, ETFs and indices have daily bars; weekly ones are resampled, the week still open left out. `--interval 4h|1h|15m` works for crypto only. `DAX` alone is a US ETF: the index is `GDAXI` or `DAX40`.

## Answer with

1. The timeframe, the trend and the last break of structure, with its date.
2. The level that answers the question, **always with what invalidates it**. No buy zone without its stop. For a position held, give the loss or gain at the stop, and remember that a stop does not protect against a gap (`catalysts <SYM>` gives the next results).
3. Whether the weekly read agrees: a daily long in a weekly downtrend is a counter-trend trade.
4. Targets with their R. Under 1 R is a poor trade.
5. The absolute paths of `chart.html` and `chart.png`.

The structural stop follows the trend: in a downtrend it protects a **short** and sits above the price. For someone who holds shares, take the last low (or the nearest demand zone) and place the stop below it with `calc`, for example 0.3 ATR lower; say it is your choice.

## The words

| Word | Computed as |
|---|---|
| Swing; HH, HL, LH, LL | a high or low with three bars on each side, at least half an ATR; labelled against the previous one. It counts from the bar that confirms it |
| BOS / CHoCH | a close beyond the last swing with the trend / against it |
| Invalidation | the close that would print a CHoCH |
| Structural stop | 0.3 ATR beyond the last protective swing |
| Reload zone (zone de rechargement) | where two or more of these overlap on the trend's side: last higher low ± 0.5 ATR, former resistance, 0.382–0.786 retracement, EMA20/SMA50 band, fresh demand zone, open FVG in the discount |
| Demand / supply zone | the base before an impulse that broke structure: fresh, tested, or mitigated (no longer a zone) |
| FVG | a three-candle gap: open, partly filled, filled (done) |
| Liquidity, sweep | stops above equal or prior highs, below lows; a wick through that closes back inside |
| Premium / discount | above or below half of the last impulse |
| PO3 | consolidation, sweep out of it, expansion |

The volume profile is drawn, not registered: describe it without a figure. In `TECHNICALS.md`, quote the reasons of the bullish score, not the score alone. A level is a zone about one ATR wide.

Evidence keys: `<SYM>.chart.<field>` (daily), `<SYM>.chart.1w.<field>` (weekly).

`technicals` compares with `--benchmark`, else the profile's benchmark, else SPY (US), the CAC 40 (Paris) or CW8.PA (elsewhere); the notes say which. `--indicators "rsi:period=7,keltner:period=20;mult=1.5"` adds any registered indicator.

## A chartist's video

1. `analyst <video url> --symbol <SYM> --out <RUN>` writes `ANALYST.md`: the passages that state levels, each an `[E#]`, and the frames near them. Sponsored segments are skipped. When no chapter names the symbol, check which instrument each passage is about.
2. Write `<RUN>/analyst-levels.json`: `[{kind, low, high?, label, evidence: "E#", stamp, seenOn: "speech"|"frame", instrument?}]`, then `analyst --out <RUN> --levels <RUN>/analyst-levels.json`. A level heard must be a number of its passage. A level read on a frame is kept as unverified: say so. Captions mangle numbers ("7002 7004"): compare with the frame.
3. `chart <SYM> --analyst <RUN> --out <RUN2>` draws them and says which levels both see, and which only one sees.

Cite them as an opinion ("<channel> says… [E#]"), never as a price. Chartists often draw futures (NQ1!, ES1!): those levels differ from the index; set `instrument`.

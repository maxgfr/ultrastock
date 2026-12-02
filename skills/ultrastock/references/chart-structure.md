# Chart structure

`chart <symbol> --out <dir>` reads a chart the way a discretionary chartist
does, and registers every figure as an `[E#]`. It writes `CHART.md` (the read),
`chart.png` (the chart as a picture you can look at), `chart.html` (an
interactive chart: zoom, layers, a tooltip giving each level's `[E#]`),
`chart.svg` (the same chart, static), `chart.json`, `overlays.json` and
`bars.json`. `report` draws the chart from `chart.json`. `technicals` and
`analyze` also register the key structure points and write `chart.json`.

`chart.png` is the focus view at 1400×800, light theme, drawn in a headless
Chrome, Brave, Chromium or Edge when one is installed (`--no-png` skips it).
Without a browser there is no picture, and `CHART.md` says so: read the price
ladder instead. The MCP `chart` tool returns `CHART.md` and the picture as an
image. `chart --json` prints one JSON line for a program: the close, the ATR,
the daily and weekly reads with the `[E#]` of each field (`structure`,
`context`), the ladder rows with their `[E#]`, the glance, the analyst
comparisons, the file paths and the notes.

`CHART.md` opens with two sections written for a reader who cannot see:

- **Price ladder (top → bottom).** The essential levels sorted by price, with a
  `◀ close` row where the close sits. Each row gives the price (or the low–high
  of a zone), what it is (Stop, Invalidation, Supply, Reload zone, FVG, T1 at its
  R, Demand, HL, an analyst's level), its signed distance from the close in %
  and in ATR, its timeframe, and its `[E#]`. Levels at the same price share a
  row. The distances are evidence of their own, so you can cite them.
- **Read in one glance.** One templated paragraph: the trend and its swing
  count, the last break, the nearest engine levels above and below the close,
  the invalidation, and whether the weekly read agrees. Every figure is cited.

## How to interpret

After `chart`, look at `chart.png` (Read the file) and read the ladder before
you answer. Then answer in this order:

1. **Timeframe and trend.** Say the timeframe, the trend and the swing count:
   "daily uptrend [E3], 4 higher lows in a row [E4]".
2. **The last break and the invalidation.** The last BOS or CHoCH, with its
   level and date, then the close that would end the structure.
3. **Where the close sits.** Use the ladder: the nearest zone or level above
   and below, with their distances from the close.
4. **The plan.** The reload or buy zone, the structural stop, the targets with
   their R. Skip a target under 1 R, or say it is a poor trade. Say what would
   change the view.
5. **The weekly context.** Say whether the weekly read agrees with the daily
   one. A daily long in a weekly downtrend is a counter-trend trade.
6. **Analysts.** When `--analyst` was given, say where the analyst agrees or
   disagrees with the engine.

Always give the user the absolute paths of `chart.html`, and of `chart.png`
when it was drawn.

Both charts open on the last ~130 bars and the essential drawings only (the
recent swings, the last BOS / CHoCH, the invalidation, the stop, the targets,
the best reload zone, the nearest demand and supply, the nearest FVGs, the
analysts' levels); the page's "All" switch adds the rest, the weekly context
drawn faint. On the chart a level carries a short tag ("Stop", "Inv.", "T1",
"RLZ ×4", "CLT Target"); its full text is in the tooltip.

```bash
ultrastock chart NDX --out <dir>                       # daily, one year shown, weekly context
ultrastock chart MC.PA --interval 1w --lookback 3y --out <dir>
ultrastock chart BTCUSDT --interval 4h --out <dir>     # intraday: crypto pairs only
ultrastock chart SPX --analyst <analyst run> --out <dir>
```

Indices: `NDX` (Nasdaq), `SPX`/`SP500` (^GSPC), `DJI`, `RUT`, `VIX`, `GDAXI`/`DAX40`
(^GDAXI), `FCHI`, `CAC40`/`CAC` (Euronext's own CAC 40, by ISIN), or any Yahoo `^`
symbol. `DAX` alone is a US ETF, not the index.

Stocks, ETFs and indices have daily bars only. Their weekly and monthly bars are
resampled from the daily ones. A week or a month that has not closed is left out
of the read, and a note says so.

## How the read is made

- **Swings.** A swing high or low is a fractal pivot with three bars on either
  side. A pivot counts only from the bar that confirms it, so there is no
  look-ahead. A swing smaller than half an ATR is noise and is ignored.
- **Labels.** Each swing is labelled HH, HL, LH or LL against the previous swing
  of the same type.
- **Break of structure (BOS).** A close beyond the last swing in the trend's
  direction. The "nouveau sommet" after "creux, creux, creux" is a BOS.
- **Change of character (CHoCH).** A close beyond the last swing against the
  trend. Until the first break, the structure is a range.
- **Invalidation.** The close that would print a CHoCH: the last higher low in
  an uptrend, the last lower high in a downtrend.

## What to cite, and how

Every level in an answer comes with its `[E#]` and with what invalidates it.
Never give a buy zone without the stop.

- **Trend and count.** "An uptrend [E3] with 3 higher lows in a row [E4]". The
  count is the analyst's "creux ascendants". Say which timeframe it is.
- **The last BOS and CHoCH.** Give the level and the date of each. A CHoCH
  against a long view is the first warning.
- **Invalidation.** Always state it: "the up structure holds while price closes
  above 512.40 [E13]". It is the level that would change the view.
- **Structural stop.** It sits 0.3 ATR beyond the last swing on the protective
  side, and comes with its distance from the close in %. Cite the price and the
  distance. When there is none (no swing on the right side), say so.
- **Targets.** Each target has its R multiple against the structural stop. A
  target under 1 R is a poor trade, whatever the chart looks like. Targets are
  at least half an ATR apart: a closer level merges into the nearer target, and
  the ladder lists the merged kinds ("T1 (swing-high + resistance)").
- **Reload zone (zone de rechargement).** The price band where two or more
  confluences overlap on the trend's side. The confluences are: the last HL
  ± 0.5 ATR, a former resistance now below price (polarity flip), the
  0.382–0.786 retracement of the last impulse, the EMA20/SMA50 band, a fresh
  demand zone, and an open FVG in the discount. A short reload sits in the
  premium of a down leg; the analyst reloads shorts at the 38.2 %. Give the
  band, the score and the confluences.
- **Buy and sell zones.** Demand is the base of down candles before an impulse
  that broke structure upward; supply is the mirror. Each zone is fresh, tested
  (touched) or mitigated (traded through). A mitigated zone is no longer a zone.
- **Fair value gaps (FVG).** A three-candle imbalance, either unfilled, partly
  filled or filled. An unfilled weekly or monthly FVG is a magnet. Once filled
  ("comblé"), it has done its job.
- **Liquidity.** Buy-side liquidity sits above prior highs (equal highs, the
  previous week's or month's high); sell-side liquidity is the mirror. A
  **sweep** ("prise de liquidité") is a wick through a pool that closes back
  inside. A sweep of the lows inside an uptrend is often the higher low itself.
- **Premium and discount.** Above or below 50 % of the last impulse. Buying in
  the discount of an up leg is the textbook entry; buying in the premium needs
  a reason. A close beyond the impulse (over 100 % or under 0 % of its range)
  is above or below it, neither premium nor discount.
- **PO3 (power of three).** Consolidation, then manipulation (a sweep out of the
  range), then expansion (displacement). A deviation (out and back in) is not a
  breakout.
- **Double bottom and top.** Read the neckline and its status: forming,
  confirmed (closed through) or failed.
- **SMA 200.** Above or below it, as long-term context only.
- **Volume profile.** It is in the drawing (POC, value area, thin areas), not
  in the evidence: say "the chart shows…", never cite a figure from it.

## The weekly context

The weekly read (monthly for a weekly chart) is the frame for the daily one.
A daily long in a weekly downtrend is a counter-trend trade: say so, and give
the weekly invalidation too. Weekly keys are `<SYM>.chart.1w.<field>`; daily
keys are `<SYM>.chart.<field>`.

## Analysts from videos

`analyst <video url> --symbol <SYM> --out <run>` reads a chartist's YouTube video
(see [news-and-external-text](news-and-external-text.md)). You transcribe the
levels into `analyst-levels.json`, then run `analyst --out <run> --levels <file>`.
After that, `chart <SYM> --analyst <run>` draws the analyst's levels as a
separate layer and compares them with the engine's:

- **Agreed**: an analyst level within 1 ATR of an engine level of a compatible
  kind (a reload long next to a demand zone or an HL, a target next to a
  resistance or a liquidity pool).
- **Analyst only**: no engine level nearby. This is the analyst's own view; it
  is not confirmed.
- **Engine only**: the engine's cited levels that the analyst did not mention.

Cite an analyst as an opinion: "Crypto Le Trone says the next objective would be
the 2026 low, 23500 points [E97]". The `[E#]` is the transcript passage, which
`chart` re-registers in its own run. It is never evidence of a price. A level
read from a frame is unverified, so `check` cannot confirm its number: say
"shown on the chart, unverified".

Mind the instrument. Chartists often draw on futures (NQ1!, ES1!, FDAX1!). A
futures level differs from the index by the basis, and `CHART.md` says when
that is the case.

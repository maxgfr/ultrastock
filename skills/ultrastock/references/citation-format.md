# What `check` reads, accepts and refuses

## Citing

`[E3]`, `[E3] [E7]`, `[E3, E7]`. The ids are those `BRIEF.md`, `evidence` or `calc` printed; they never change within a run.

Each paragraph, list item, table row, blockquote, heading and table header is one claim. A claim that states a figure cites, **inside itself**, the `[E#]` that holds it: a lead-in sentence grounds nothing in the list below it, a column nothing in its header. `## Buy, target 450 €` without an `[E#]` is refused.

A **figure** is any number written as a quantity, whatever its form (`383,00 €`, `−1.24 %`, `188,6 Md€`, `31.4x`, `25 bp`, `3,5 pp`, `RSI 85`, `the Nasdaq 21000 level`). Not figures: dates and times, a year alone, `FY25/26`, `Q3`, `J+5`, spans (`52 weeks`), indicator settings (`RSI(14)`, `SMA 200`), index names (`CAC 40`), form names (`10-K`), splits summing to 100 (`60/40`), whole numbers under ten, section numbers of headings, horizons in a header row (`| 1M | 1Y |`).

A **date** in a claim with evidence must be one the cited `[E#]` holds (its value, label, as-of day, or the text of a cited document), in any usual form. A date **ahead** always needs an `[E#]`; a past day alone is context.

## Accepted

- The value at the precision you write: `383` for 383.00, `12.3 %` for 12.34 %, `188.6 bn` for 188 576 644 501, `27.3 %` for a ratio of 0.2733. Nothing closer than the evidence: `450.45` is not 450. French and English separators both read.
- The sign may be in words (`41.5 % below`); a sign written on the figure is checked.
- A headline or a document holds the figures it writes. They remain its publisher's claim.
- In a closing section titled exactly `Sources`, `References`, `Evidence` or `Annexe`, list items and rows that name an `[E#]` or a link are not read as claims. Prose there is.

## Refused

| Problem | Meaning |
|---|---|
| `uncited` | a figure, or a date ahead, with no `[E#]` |
| `dangling` | the `[E#]` is not in the run |
| `unsupported` | the figure or date is in none of the cited `[E#]`; or its unit is another one (`$383` for 383 EUR, a percentage for an amount, pence for pounds); or the side stated contradicts the item |
| `stale` | with `--max-age`, the figure was read longer ago than allowed |
| `empty` | nothing to check |

A side in words is judged only when the sentence names what the item measures from: `16.6 % above its 200-day average` against a "close vs 200-day average" of −16.6 %, or a 52-week high or low. Any other turn ("above 443 €", "the average sits above the price") is not judged: reread those.

Notes do not fail: `inert` (an id only in code or in the sources list), `unsourced` (a long claim with neither figure nor citation), `distant` (found in the document far from your words: check it is the same thing).

## Derived figures

```bash
ultrastock calc <RUN> "(E1 / E6 - 1) * 100" --label "MC.PA above its 52-week low" --unit %
ultrastock calc <RUN> --from E12 "4,2 Md€" --label "revenue 2026, as published"
```

`+ - * / ^ %`, comparisons, and `abs min max round pct share cagr`, with at least one `E` id. The result takes the oldest date and the least official source of its inputs. `--from` registers a figure a document states, and refuses one it does not.

The currency is part of the figure. The result is in the currency of its inputs, `--unit` cannot change it, and two currencies are added or compared only through a rate of the run (`E2 * E4`, where E4 is `EUR.fx.USD` from `fx --out <RUN>`). A document that says euros supports no figure in dollars, and one that names no currency supports none: write the figure without it.

Never give a constant an `[E#]` by neutralising the evidence (`E1 / E1 * 352`, `E1 * 0 + 352`): the item would carry the source and date of a figure it has nothing to do with. `check` does not read text in code, so a figure in code is unverified. Keep that for what the user or a forwarded text said, or for a document's line that `--from` could not read, and say which.

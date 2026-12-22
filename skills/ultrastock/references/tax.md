# Taxes

**ultrastock contains no tax law**: no rate, threshold, ceiling or period. You research the rules of the user's tax residence for that year; `tax` refuses to compute without them. Say once that the rules are your research, with their sources, that the figures are a preparation aid and not tax advice, and that a professional should confirm them. The broker's IFU or 1099 and the official notices decide.

1. `ultrastock tax rules template --country <CC> --year <Y>` prints every key to research, with a query and the kind of official source.
2. Research each key **for that year** on official texts (FR: service-public.fr, impots.gouv.fr, BOFiP, Légifrance; US: irs.gov; elsewhere the tax administration). A secondary source only leads to the official one, or means a lower confidence.
3. Fill `value` (30 % is `0.3`), `sources`, `verifiedAt`, `confidence`, `note` for what is subtle, and `researchedAt`. Remove a key you could not settle: the engine then names it.
4. `ultrastock tax rules set --file <file>`. Keys already stored and not in the file are kept. `tax verify` lists what is missing or stale. A year's file never serves another year.
5. `ultrastock tax report --year <Y>`.

## France and the United States

The engines apply your stored values.

- **France**: average cost, flat tax against the scale with `--tmi`, losses (`--carryforward 2024=1200`), PEA and assurance-vie withdrawals (`--envelope-value pea:2026-03-02=52000`), crypto as one portfolio (art. 150 VH bis), foreign withholding, reporting duties. `tax export --format 2074|2086`.
- **United States**: lots (`--lot-method fifo|hifo|lifo`), short and long term, wash sales, brackets with `--income` and `--filing`, NIIT, FBAR, PFIC. `tax export --format 8949`. Replacement shares bought in the window but sold before the loss sale are counted, with a warning: no authority settles the case, so tell the user.
- `--format koinly` (crypto transactions) needs no rule and works anywhere.

## Any other country

`tax report --country <CC>` (or `--neutral`) computes **no tax**. It lists each disposal with its cost under FIFO and under the weighted average, the holding periods, the income, the withholding and the fees, at each date's ECB rate, beside the rules you researched. You apply them with `calc`, citing the facts and the sources. `tax export --format neutral` writes it.

## Losses to sell before the year ends: `tax harvest` (FR, US)

Lines under water, what selling would save this year, and the US wash-sale dates. Selling is the user's decision, at their broker.

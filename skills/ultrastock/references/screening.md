# Finding candidates

A screen gives **candidates**, not purchases: run `analyze` or `valuation` on a name before calling it a buy, and say what the screen could not judge.

## Cheap companies: `value --out <RUN>` → `VALUE.md`

Screens crible's fundamentals (SEC, ESEF, registers), sets aside what is cheap for a reason, ranks inside each sector and values the `--top` names.

| `--style` | Cheap means |
|---|---|
| `quality-value` (default) | high earnings yield, with ROIC, Piotroski, Altman, debt |
| `deep-value` | net current assets, Graham number, P/E × P/B under 22.5 |
| `dividend` | yield (capped near 12 %: above is a trap or a data error), with its cover |
| `garp` | PEG, with 3-year growth |
| `magic-formula` | Greenblatt's two ranks; no financials nor utilities |
| `all` | each style, one ranking each |

`--region world|europe|us|pea` or ISO codes (`FR,DE`). `pea` means an EU/EEA country and ISIN: eligibility is confirmed security by security with the broker.

- A gate answers pass, fail, **unknown** (the field is missing, never a pass) or skipped. Name the unknowns.
- A margin of safety beyond ±100 % usually means the DCF inputs are off, not the price.
- Cheap against its sector is not cheap against its own past: say which.
- A low multiple usually has a story the screen cannot see. The runbook in `VALUE.md` gives the `research` command that asks why, name by name. `--research-with claude|codex` does it in the run, **billed to the user's plan** (about six queries a name): only when asked.

## Other screens: `screen <preset|query>`

`screen --list` prints each preset with its rules and source: read them before presenting results.

| `--engine` | Universe |
|---|---|
| `tradingview` (default) | a whole `--market` (`america`, `france`, `europe`, `crypto`…); unofficial, its fundamentals lag |
| `builtin` | technical presets on `--universe CAC40\|SBF120\|SPX\|…` or a list, 120 symbols at most |
| `crible` | crible presets or a query: `"piotroski_f >= 7 AND country IN ('FR','DE')"`; one line per issuer, `--all-listings` keeps the others |

`universe <index>` gives **today's** members: a test on history over them has survivorship bias.

## crible's dataset

It is a local copy: the first use needs `screen --engine crible --bootstrap` (about a minute). Commands warn when it is over 7 days old and a newer one exists; say it, or refresh with the same command. Nothing is downloaded unasked.

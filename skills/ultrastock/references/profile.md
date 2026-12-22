# The profile and what the user's country allows

## First use

1. Ask for the country of residence and the currency they count in, then `ultrastock profile init --jurisdiction <CC> [--currency <CCY>]`. Two-letter ISO codes: `GB`, not UK; `GR` for Greece. No country is assumed.
2. `profile suitability` prints a questionnaire. Ask each question with the choices as written; **never answer for the user**. Save the answers as JSON (`{ "horizon": "gt10", "drop": "hold", … }`) and run `profile suitability --answers <file>`: it scores the risk from 1 to 7 and sets the limits the risk gate enforces. Read the reasons back; an emergency fund under three months comes first.
3. `profile envelope <id> --type PEA|PEA-PME|CTO|AV|PER|CRYPTO --broker <name>` for each account.

`profile set <field> <value>` changes one field; without a value it lists them. **Loosening a limit is the user's decision**: say what it changes, then ask. Once live trading has been switched on, loosening also takes a code sent to the user (`profile code <field> <value>`) and 24 hours.

## Rules of the country: `facts` and `jurisdiction`

No rule about any country is built in. A rule not researched, past its age limit (90 days for prediction markets, 180 or more for the others) or concluded "unknown" blocks: Polymarket is not read, a US ETF is not proposed, no live crypto or Kalshi order goes.

1. `ultrastock facts research jurisdiction --out <RUN>` (`--country <CC>`, `--key polymarket,kalshi` to narrow) gathers official documents as `[E#]`, then writes `FACTS.jurisdiction.<CC>.md` (what to read) and `.json` (what to fill). A rule with no document: run its query with your own web search and pass the hits with `--web-results <file>`, one list per rule, `"angle": "<rule>"`.
2. Read `sources/E#.md` and fill, per rule: `value` (`allowed`, `restricted`, `blocked`, `unknown`), `note`, `sources`, `verifiedAt`, `confidence`. Leave out a rule the sources do not settle. **Never store a conclusion the sources do not support, above all to unblock an order.**
3. `ultrastock facts set jurisdiction --file <file>` with that JSON. The other rules keep their earlier conclusions.
4. `jurisdiction show` lists each rule with its status, sources and date.

Crypto platforms take `crypto-casp` (is an authorisation needed), `crypto-register` (which register: `esma-mica` is read live before each order) and, per venue, `cryptoVenue.<venue>.lei`, or `cryptoVenue.<venue>` with another register. `jurisdiction verify --venues binance,kraken` runs the check a live order will run.

The other domains work the same way: `funds` (withholding by fund domicile), `venues` (broker and exchange fees), `calendar` (hours, closures), `geo` (EU and EEA members), `tax` ([tax](tax.md)).

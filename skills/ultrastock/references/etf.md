# ETFs

```bash
ultrastock analyze CW8.PA --out <RUN>                         # ETF.md
ultrastock etf compare CW8.PA,EWLD.PA,IWDA.AS --out <RUN>     # 2 to 6 funds
ultrastock etf overlap IWDA.AS,EMIM.AS --out <RUN>
ultrastock etf find "MSCI World" --pea --acc --out <RUN>      # an index or a theme
ultrastock etf find --asset bond --currency EUR --sort ter --out <RUN>
ultrastock etf propose --envelope pea --risk 5 --amount 10000 --out <RUN>   # PROPOSAL.md, TARGETS.json
```

Funds on one index differ by cost, replication, domicile, distribution and tracking: compare those, not the price.

## Reading the figures

- **PEA and replication** are the issuer's statement or a hint in the name, else **unknown**: the KID or the broker settles it. Neither is deduced from the domicile. A PEA holds no bond nor commodity fund.
- **Swap ETF**: its basket is a substitute, not its exposure. No sector, country or overlap is read from it.
- **AUM, NAV and flows** are in the fund's reporting currency, often USD for a EUR listing: say which.
- **Tracking** compares funds on the same index and the same fund currency, read on listings in the same quote currency; otherwise the gap is the exchange rate.
- **Overlap** matched by ticker or name (no ISIN in the file) reads low: say so.
- **Withholding by domicile**: a researched sentence (`facts research funds --country IE`), else "not researched".
- **US-domiciled ETF**: proposed, and let through by the risk gate, only when the researched rule `us-domiciled-etf` reads "allowed" for the user's country. Otherwise `ETF.md` lists UCITS twins.

## `etf propose`: a stated convention, not advice

It needs `--risk 1-7` or the profile's score; it refuses without one, and you do not guess it. Equity share by risk for `core` and `income`: 10, 25, 40, 55, 70, 85, 100 %; `defensive` takes 15 points off, `growth` adds 10. `PROPOSAL.md` states the split by sleeve, the fund filters and the score. Present it as that convention, with its weights, costs and alternatives.

- What the envelope cannot hold (bonds in a PEA) is placed outside, and said.
- For an assurance-vie, the insurer's list decides: "check your contract's list".
- Read each pick's `ETF.md` and KID (`research <ETF> --kind etf`) before recommending it.
- `portfolio rebalance --targets <RUN>/TARGETS.json` turns it into whole-share lines; nothing is ordered.

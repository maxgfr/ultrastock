# Changelog

All notable changes to this project are documented here, generated automatically from the [Conventional Commits](https://www.conventionalcommits.org/) by [semantic-release](https://github.com/semantic-release/semantic-release).

## [1.21.7](https://github.com/maxgfr/ultrastock/compare/v1.21.6...v1.21.7) (2026-12-28)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([a290ae9](https://github.com/maxgfr/ultrastock/commit/a290ae9b75b0442619eed28110afdc7d739a963d))

## [1.21.6](https://github.com/maxgfr/ultrastock/compare/v1.21.5...v1.21.6) (2026-12-24)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([12bf902](https://github.com/maxgfr/ultrastock/commit/12bf902f12b6208e64a664918f42684ffb856edc))

## [1.21.5](https://github.com/maxgfr/ultrastock/compare/v1.21.4...v1.21.5) (2026-12-24)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([68bddaf](https://github.com/maxgfr/ultrastock/commit/68bddafced5dd27b9e4311ce71525f688a653e76))

## [1.21.4](https://github.com/maxgfr/ultrastock/compare/v1.21.3...v1.21.4) (2026-12-24)

### Bug Fixes

* **catalysts:** do not take a bidder for the target of its own offer ([47b90d2](https://github.com/maxgfr/ultrastock/commit/47b90d2f9a287a376cf51f1255510e538ade5ddc))
* **etf:** hold the total returns of a fund scan to the NAV performance ([3fe89ba](https://github.com/maxgfr/ultrastock/commit/3fe89ba6ff5a948cdde80047f210a77d0d8bf2d9))
* **gate:** count the sales made since a missing reverse split in new shares ([f840639](https://github.com/maxgfr/ultrastock/commit/f84063989aafa9ad0f4d2c282dfd086a96e2a4cc))
* **import:** add a pound deposit a hundred times another of its day ([3767bc8](https://github.com/maxgfr/ultrastock/commit/3767bc8e8f8b29d77f137ae4eefa60a10e25ea81))
* **import:** book a commission IBKR pays back as a gain ([f3c112a](https://github.com/maxgfr/ultrastock/commit/f3c112a9d2089cbc653252e4c2ca743a12fb683f))
* **import:** keep identical IBKR cash rows apart ([ef779a1](https://github.com/maxgfr/ultrastock/commit/ef779a19b046972af2ee0493bdaefa5ca620d318))
* **portfolio:** apply a split before the trades of its day ([e8ab176](https://github.com/maxgfr/ultrastock/commit/e8ab176169f4d8d47e54b9a3ce8baad7178eac8f))
* **portfolio:** drop a position sold since the day's first snapshot ([8ceaa83](https://github.com/maxgfr/ultrastock/commit/8ceaa8361d48dcb39ea11317f2758d199565e06a))
* **portfolio:** find a missing split whatever the order of the ledger ([cc974c3](https://github.com/maxgfr/ultrastock/commit/cc974c393adcd9fbcbfd0d6d5f2efece3ec17851))
* **tax:** write the fees booked on their own in the Koinly export ([6be09c3](https://github.com/maxgfr/ultrastock/commit/6be09c33a45ffc877527ac48a6bb0976b1da77bd))

## [1.21.3](https://github.com/maxgfr/ultrastock/compare/v1.21.2...v1.21.3) (2026-12-24)

### Bug Fixes

* do not take a takeover bid on a company with a similar name ([373e39b](https://github.com/maxgfr/ultrastock/commit/373e39b7a8f0d7889c53c2518e670415befcd2ec))

## [1.21.2](https://github.com/maxgfr/ultrastock/compare/v1.21.1...v1.21.2) (2026-12-23)

### Bug Fixes

* **check:** read no currency on a percentage ([170cb80](https://github.com/maxgfr/ultrastock/commit/170cb80a71e33c12f4663fd311d1ef215a289217))

## [1.21.1](https://github.com/maxgfr/ultrastock/compare/v1.21.0...v1.21.1) (2026-12-23)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([245350e](https://github.com/maxgfr/ultrastock/commit/245350eda481b28fa84435a31d2faabebd1abac7))

# [1.21.0](https://github.com/maxgfr/ultrastock/compare/v1.20.2...v1.21.0) (2026-12-23)

### Bug Fixes

* **etf:** leave out a NAV total return its own performance contradicts ([2fcec46](https://github.com/maxgfr/ultrastock/commit/2fcec46a409ffc8c286e30463492821adb56ba7c))

### Features

* **catalysts:** flag a takeover bid on a French issuer ([7fad951](https://github.com/maxgfr/ultrastock/commit/7fad951b0207b42396187d13ee0817439a2f5a2a))

## [1.20.2](https://github.com/maxgfr/ultrastock/compare/v1.20.1...v1.20.2) (2026-12-23)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([113cd05](https://github.com/maxgfr/ultrastock/commit/113cd052ca98c8badaea220836b8300df5cc3884))

## [1.20.1](https://github.com/maxgfr/ultrastock/compare/v1.20.0...v1.20.1) (2026-12-22)

### Bug Fixes

* block new risk and give no total when the book's value is not known ([738834d](https://github.com/maxgfr/ultrastock/commit/738834d8ec867100436b604488b7848010805a19))
* hold a figure to its currency and an option chain to its completeness ([2dc5961](https://github.com/maxgfr/ultrastock/commit/2dc5961a98c9abb3d3f5222295d3564e7b8797ed))
* keep approval codes out of process arguments ([bd3832d](https://github.com/maxgfr/ultrastock/commit/bd3832d66347d09d4af54ff8d340d2c5a40e9045))
* recognise a statement imported again after fix-pence corrected its rows ([e14db63](https://github.com/maxgfr/ultrastock/commit/e14db630de096bc2e1e3ae5ea8248d3d49480bcd))
* refuse an option the action does not take before anything is written ([295071b](https://github.com/maxgfr/ultrastock/commit/295071b0630bd5c81832bdbcd20c3bac7c41bbc0))

# [1.20.0](https://github.com/maxgfr/ultrastock/compare/v1.19.1...v1.20.0) (2026-12-22)

### Bug Fixes

* **portfolio:** say when a held line went through a split the ledger does not hold ([3a7f2aa](https://github.com/maxgfr/ultrastock/commit/3a7f2aa6cd9ad1da7639735cecc0caceadc3bc4c))
* **report:** keep the chart browser away from the system keychain ([da7f58b](https://github.com/maxgfr/ultrastock/commit/da7f58bbb2f25ab9fbfc188176153da6f43e1555))
* **skill:** shorten SKILL.md and merge its references ([738d8a9](https://github.com/maxgfr/ultrastock/commit/738d8a9dc84839ee1b2172d0e5712974204d1afa))
* **valuation:** name the missing figures counted as zero ([e1e5f05](https://github.com/maxgfr/ultrastock/commit/e1e5f0579e514614a62a31bfdaaac2d8abb400f4))

### Features

* **cli:** print one command's help with <command> --help ([7236ac3](https://github.com/maxgfr/ultrastock/commit/7236ac3abcb6a0d24a02a7dbbb5630727d471876))

## [1.19.1](https://github.com/maxgfr/ultrastock/compare/v1.19.0...v1.19.1) (2026-12-22)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([64d516a](https://github.com/maxgfr/ultrastock/commit/64d516a34de1bd8cc3dcf04b3b713e044b027610))

# [1.19.0](https://github.com/maxgfr/ultrastock/compare/v1.18.6...v1.19.0) (2026-12-22)

### Bug Fixes

* **check:** refuse a side the evidence contradicts ([98a3ecb](https://github.com/maxgfr/ultrastock/commit/98a3ecb2c498ca4b60198397c19f4a5d78572436))
* **options,sentiment:** read what is still served when Cboe refuses its quotes ([3a0bb56](https://github.com/maxgfr/ultrastock/commit/3a0bb56caaaec057f75d4006a25391fda391bc95))

### Features

* **portfolio:** find and correct trades booked in pence as pounds ([e75dd5e](https://github.com/maxgfr/ultrastock/commit/e75dd5e347fd8242c66b59018651754e2b209abd))

## [1.18.6](https://github.com/maxgfr/ultrastock/compare/v1.18.5...v1.18.6) (2026-12-22)

### Bug Fixes

* **check:** hold a figure to its currency, unit and sign ([473181a](https://github.com/maxgfr/ultrastock/commit/473181a0ec1cc8c9d58cab0ffdfc6e8cdddb5678))
* **portfolio:** book pence, cents and agorot in the main currency ([1904434](https://github.com/maxgfr/ultrastock/commit/1904434297ef98cbc7e5173c7148c3074addc97c))
* **prices:** give each quote its own currency, session and outcome ([c76c663](https://github.com/maxgfr/ultrastock/commit/c76c66345419830c99d18566cbb21e370053472f))
* **sources:** report a failed source as unknown, never as empty ([ea785ae](https://github.com/maxgfr/ultrastock/commit/ea785aeace4acec73c80f3ae8bce1e8025ceeec5))
* **valuation:** name the fiscal year and refuse mismatched share counts ([26d359f](https://github.com/maxgfr/ultrastock/commit/26d359f5d4427516bebb6d159752fa8560293169))

## [1.18.5](https://github.com/maxgfr/ultrastock/compare/v1.18.4...v1.18.5) (2026-12-21)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([cf3d783](https://github.com/maxgfr/ultrastock/commit/cf3d7837609422c1777b88ef906af61e8d0fff98))

## [1.18.4](https://github.com/maxgfr/ultrastock/compare/v1.18.3...v1.18.4) (2026-12-19)

### Bug Fixes

* preserve routing table columns and clarify evidence and broker handoffs ([3055547](https://github.com/maxgfr/ultrastock/commit/305554710614c0424e445bc165de610d1230ac4c))

## [1.18.3](https://github.com/maxgfr/ultrastock/compare/v1.18.2...v1.18.3) (2026-12-15)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([9e29245](https://github.com/maxgfr/ultrastock/commit/9e292457de3667663a8905289e1eedfdf7b4231e))

## [1.18.2](https://github.com/maxgfr/ultrastock/compare/v1.18.1...v1.18.2) (2026-12-07)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([b9e202c](https://github.com/maxgfr/ultrastock/commit/b9e202c18b57162bca0a353f63f76222798aec52))

## [1.18.1](https://github.com/maxgfr/ultrastock/compare/v1.18.0...v1.18.1) (2026-12-04)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([8f99033](https://github.com/maxgfr/ultrastock/commit/8f99033c7a3888869032a02b445b29aae073dffd))

# [1.18.0](https://github.com/maxgfr/ultrastock/compare/v1.17.4...v1.18.0) (2026-12-02)

### Features

* **chart:** read and draw chart structure, with YouTube analysts as sources ([#80](https://github.com/maxgfr/ultrastock/issues/80)) ([1cdb988](https://github.com/maxgfr/ultrastock/commit/1cdb988d68cc61403ee0397a12424584d167c132)), closes [#79](https://github.com/maxgfr/ultrastock/issues/79)

## [1.17.4](https://github.com/maxgfr/ultrastock/compare/v1.17.3...v1.17.4) (2026-12-02)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([d20d0d5](https://github.com/maxgfr/ultrastock/commit/d20d0d50a1103b5535ce1206af47bbcbfe1486b5))

## [1.17.3](https://github.com/maxgfr/ultrastock/compare/v1.17.2...v1.17.3) (2026-12-01)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([2cc9a54](https://github.com/maxgfr/ultrastock/commit/2cc9a54c839308714ddc6b8d4338c9a1df60a0ea))

## [1.17.2](https://github.com/maxgfr/ultrastock/compare/v1.17.1...v1.17.2) (2026-11-30)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([b2ec7a8](https://github.com/maxgfr/ultrastock/commit/b2ec7a8419d2117035f41720095bdebd8c3d8844))

## [1.17.1](https://github.com/maxgfr/ultrastock/compare/v1.17.0...v1.17.1) (2026-11-27)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([44d2dfe](https://github.com/maxgfr/ultrastock/commit/44d2dfe59d4bffcd4411f82645127fb94d93f2cf))

# [1.17.0](https://github.com/maxgfr/ultrastock/compare/v1.16.0...v1.17.0) (2026-11-23)


### Features

* **research:** source a strategy from the scientific literature ([#74](https://github.com/maxgfr/ultrastock/issues/74)) ([7cad6cd](https://github.com/maxgfr/ultrastock/commit/7cad6cd27ba6d2b163a4da9402810d75c41156aa)), closes [#73](https://github.com/maxgfr/ultrastock/issues/73)

# [1.16.0](https://github.com/maxgfr/ultrastock/compare/v1.15.0...v1.16.0) (2026-11-13)


### Features

* **import:** named column map for nautilus-trading's CSV export ([#69](https://github.com/maxgfr/ultrastock/issues/69)) ([12ab2bb](https://github.com/maxgfr/ultrastock/commit/12ab2bbdac5040b11cb988894c9038eba9befabc)), closes [#68](https://github.com/maxgfr/ultrastock/issues/68)

# [1.15.0](https://github.com/maxgfr/ultrastock/compare/v1.14.1...v1.15.0) (2026-11-12)


### Features

* **people:** find funds by EDGAR's 13F filer list and research people on the web ([2fcce10](https://github.com/maxgfr/ultrastock/commit/2fcce1029a2ddc25ec5fb8d3d2859682f0b6806b))
* **people:** track public figures' disclosed trades and positions ([08015a8](https://github.com/maxgfr/ultrastock/commit/08015a8230a966d521e35a912a2973d7d76ef35b))

## [1.14.1](https://github.com/maxgfr/ultrastock/compare/v1.14.0...v1.14.1) (2026-11-12)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([849ae35](https://github.com/maxgfr/ultrastock/commit/849ae3595f699f40917c81fc10bf6ef34ca9b153))

# [1.14.0](https://github.com/maxgfr/ultrastock/compare/v1.13.53...v1.14.0) (2026-11-12)


### Bug Fixes

* **calendar:** close a researched closure's own day when it is stored under another year ([23cd6b9](https://github.com/maxgfr/ultrastock/commit/23cd6b981b8a179c7217aee016dd69e1baf2ab15))
* **calendar:** keep a researched closure once its day has passed, however old the list ([dd748af](https://github.com/maxgfr/ultrastock/commit/dd748af6fd7afd1c769bca681a1ab358eb6f1435))
* **calendar:** say a session count may miss closures announced after the list was verified ([ec04d67](https://github.com/maxgfr/ultrastock/commit/ec04d67d9dd909e9b25186f191b083774720daf9))
* **catalysts:** count a US option's time to expiry to the New York close ([bc65e85](https://github.com/maxgfr/ultrastock/commit/bc65e8537bff0a5a81a05f36797a7482efbcf1b8))
* **etf:** read the PFIC rule for the profile's tax residence ([633d64d](https://github.com/maxgfr/ultrastock/commit/633d64dee2cbb0b52db0d78cf91a841b34629627))
* **etf:** say why France's rules are read when no profile names a country ([74c9783](https://github.com/maxgfr/ultrastock/commit/74c978315cd52c2a9048f3636f0eb9b23b299f4d))
* **facts:** honour --key and --currency for tax, export Koinly without rules ([cd555ae](https://github.com/maxgfr/ultrastock/commit/cd555ae72dc717ce83e9512266b7c6880748e405))
* **facts:** keep a period's other keys when a one-key research is stored ([86c9333](https://github.com/maxgfr/ultrastock/commit/86c93335e5ab3c6559eab20be3adbb53ace7e0f5))
* **facts:** never let a facts file dated ahead outrank later research ([6d92b44](https://github.com/maxgfr/ultrastock/commit/6d92b44530b880fe6f845166cecc91873b06fe3f))
* **facts:** refuse a placeholder source, an empty value, a fractional count ([baaadd8](https://github.com/maxgfr/ultrastock/commit/baaadd8b20faf3bc3250bab6dab64c8f61068893))
* **fees:** age, shape-check and product-match the fee schedules a paper fill pays ([51baa0a](https://github.com/maxgfr/ultrastock/commit/51baa0a1bce88bc9261ef185762e057f8017239d))
* **fees:** apply a per-unit commission and a minimum in their stated currency only ([800f7d5](https://github.com/maxgfr/ultrastock/commit/800f7d570350572bc05e7f6b89ba182e3da70d90))
* **geo:** let the built-in membership win over an older stored list, and say so in profile init ([8387607](https://github.com/maxgfr/ultrastock/commit/8387607612dc8092e139dbe1970a915f82a931af))
* **import:** apply --fee-sign to the type written with both signs only ([79e9352](https://github.com/maxgfr/ultrastock/commit/79e93520d021b75625d983118634a6750420f646))
* **journal:** judge a call on the benchmark itself on its raw return ([d306fa2](https://github.com/maxgfr/ultrastock/commit/d306fa2c11bcd7d249be099fd4674f133156587c))
* **journal:** settle on the raw return when the benchmark symbol itself cannot be resolved ([6646589](https://github.com/maxgfr/ultrastock/commit/6646589437ebf0d690ccb77ac8b8441317caad46))
* **jurisdiction:** do not count a MiCA authorisation that has ended ([6afb543](https://github.com/maxgfr/ultrastock/commit/6afb543c75c5346f9d056694fb4b607596110585))
* **jurisdiction:** match ESMA's register on the venue's LEI only ([8d701b5](https://github.com/maxgfr/ultrastock/commit/8d701b541b700f97904be4e6bddade7b732bc9f9))
* **jurisdiction:** read ESMA's current MiCA register, by LEI, passports as listed ([6380d1d](https://github.com/maxgfr/ultrastock/commit/6380d1d8ea06bb6da20ab53829897b41ec9bb66e))
* **jurisdiction:** read Greece's MiCA passports whether the register writes EL or GR ([a0fddc9](https://github.com/maxgfr/ultrastock/commit/a0fddc98522eb494e80140938d2f4d7626c81404))
* **jurisdiction:** record a name-only MiCA match as unverified in jurisdiction verify ([78fe59b](https://github.com/maxgfr/ultrastock/commit/78fe59b59f7b5e392b75899f918142501dc16bc7))
* **jurisdiction:** refuse a live crypto order when the venue's researched LEI is stale ([0f164b6](https://github.com/maxgfr/ultrastock/commit/0f164b6ec9f221ee08f3fdb82014dd32bfb4236c))
* **jurisdiction:** refuse a venue ESMA lists as non-compliant, and keep the fallback note ([526c898](https://github.com/maxgfr/ultrastock/commit/526c8989e9420c5e9f6708a59037a3f266a5d005))
* **jurisdiction:** refuse a venue the research concluded is blocked, whatever the register ([35a341e](https://github.com/maxgfr/ultrastock/commit/35a341e0f518f5d933366c8e5884aeeed553ae64))
* **jurisdiction:** show a researched register or LEI as its value, not UNKNOWN ([28c0e91](https://github.com/maxgfr/ultrastock/commit/28c0e9134c26b11399e7f18b1683b7c29859f769))
* **live:** check a blocked stablecoin on both legs of the pair ([a0af739](https://github.com/maxgfr/ultrastock/commit/a0af739d52efa86cc25b750677d38281166f060f))
* **location:** read US-ETF access and accounts abroad from the jurisdiction research ([5662d07](https://github.com/maxgfr/ultrastock/commit/5662d076604ce7d4c845a6b976b904d42f2eb951))
* **options:** say when a US option's time to expiry counts to built-in hours ([27dd386](https://github.com/maxgfr/ultrastock/commit/27dd386443a2bca057bbbc61b775ffa0fb4aafe0))
* **paper:** fill a paper exit when no fee is known, and keep it out of the record ([d7ad647](https://github.com/maxgfr/ultrastock/commit/d7ad6479a3a89ce0cb2b746d7b3551395a50a3dd))
* **plan:** say a live plan's stablecoin quote is not checked against the user's country ([bce4764](https://github.com/maxgfr/ultrastock/commit/bce47649d06028e7348f035d6522cbdf4ac0cd59))
* **plan:** say in a paper plan which fee its fill will pay, or that none is known ([94eabac](https://github.com/maxgfr/ultrastock/commit/94eabaca4a33dda45addf31aedf4858f18d0f581))
* **profile:** refuse a jurisdiction that is not an ISO 3166 country code, naming the one meant ([bd592ab](https://github.com/maxgfr/ultrastock/commit/bd592abe6a96e04f26fdc50771ed66c49f56cc3b))
* **rebalance:** state no French wrapper or crypto tax rule of its own in a sell's note ([9d0abcb](https://github.com/maxgfr/ultrastock/commit/9d0abcba4a91906851da850c43f9df40342b5987))
* **stats:** measure against the profile's benchmark and say which one ([a7e35f6](https://github.com/maxgfr/ultrastock/commit/a7e35f642b394fea67b388eac991f054478f588e))
* **tax:** count wash-sale replacement shares sold before the loss sale ([4b068a6](https://github.com/maxgfr/ultrastock/commit/4b068a68a1934cc358f15bb440e21d6a1579f2b4))
* **tax:** mark a neutral cost method only when the research names it plainly ([7108cc9](https://github.com/maxgfr/ultrastock/commit/7108cc941526df3f79f46acf820a593879f3ac23))
* **tax:** match US and neutral lots by the account's ticker, link accounts by ISIN ([8210dd1](https://github.com/maxgfr/ultrastock/commit/8210dd14359766979ac38d4b1544d212d73aff02))
* **tax:** never count used, same-purchase or loss-sale shares as sold replacements ([0c60195](https://github.com/maxgfr/ultrastock/commit/0c60195d51298c73dceafe55d4ec66bec2f35ebd))
* **trading:** let a sell of what is held through a jurisdiction rule, with a warning ([d31f76f](https://github.com/maxgfr/ultrastock/commit/d31f76f6a9292cd00b6303f5a6df52215b577b34))
* **trading:** refuse an order whose venue answer gives no quantity step ([c013f07](https://github.com/maxgfr/ultrastock/commit/c013f07278c205932d3428d25b6a161be21b4483))


### Features

* **benchmark:** let the profile set the benchmark, and say which one is used ([3d45b9a](https://github.com/maxgfr/ultrastock/commit/3d45b9a69dea2e7a13903f738e5b58711d333965))
* **calendar:** research trading hours and one-off closures, follow daylight saving ([97bb8ec](https://github.com/maxgfr/ultrastock/commit/97bb8ec3b5f2c61f70a0b411434b10a65f42c3f0))
* **core:** researched facts with enumerated values, per-venue keys, newest per key ([7078afa](https://github.com/maxgfr/ultrastock/commit/7078afab9ee4b5d973a6c64ebae37ab9a0ee60fb))
* **core:** store researched facts with their sources ([8e85a20](https://github.com/maxgfr/ultrastock/commit/8e85a20133e774e00b49db4cf04b60e106a38151))
* **etf:** let the issuer's PEA flag decide, not a rule built into the buckets ([f27cc57](https://github.com/maxgfr/ultrastock/commit/f27cc570b8874007b64db42da0bf237c8a2a3607))
* **etf:** propose a US-domiciled fund only where the research allows it ([82924ed](https://github.com/maxgfr/ultrastock/commit/82924edca1412631ccecc4c64a0e229a4322b3db))
* **facts:** one registry of the researched-facts domains, and commands that exist ([406dc1b](https://github.com/maxgfr/ultrastock/commit/406dc1b6e60793efbdc64ead4c267587b5162ab0))
* **funds:** a fund domicile's withholding comes from research, not from code ([7f76bcf](https://github.com/maxgfr/ultrastock/commit/7f76bcf000baa463179dc7173781d45026a1786b))
* **geo:** read EU, EEA and euro-area membership from one researched source ([7d95a86](https://github.com/maxgfr/ultrastock/commit/7d95a869f623b89f039631ce9c0777e9ddaac674))
* **import:** ask which sign a generic CSV charges fees with ([d99dc14](https://github.com/maxgfr/ultrastock/commit/d99dc14d6c0cb84e7e2df8f485a7ed43d9df1ec1))
* **jurisdiction:** research each country's rules, and refuse until they are ([b5060e4](https://github.com/maxgfr/ultrastock/commit/b5060e4edc5252af52a33f4dda5a6731ea506c50))
* **location:** write envelope advice from the researched tax facts ([b3bba3a](https://github.com/maxgfr/ultrastock/commit/b3bba3a16b49f2fb923e3c9cc60faf350eaf90bb))
* **options:** read the Black–Scholes rate from the live 3-month Treasury yield ([ea09764](https://github.com/maxgfr/ultrastock/commit/ea097640b8b960a773f80484a54d29fcb5dd4b8d))
* **paper:** charge fills the user's own or the researched fees, never a built-in schedule ([62d367c](https://github.com/maxgfr/ultrastock/commit/62d367c079abdfe15973ca9b97d8b855c638117e))
* **prediction:** take Kalshi's fee from the researched schedule and the series API ([7dae198](https://github.com/maxgfr/ultrastock/commit/7dae19841b2feb84ef60aad37aeab1c67fb4b0f0))
* **profile:** stop assuming a French resident ([f7d41ab](https://github.com/maxgfr/ultrastock/commit/f7d41ab8e5c32dbc21742397a2f9a12f6f677697))
* **regime:** leave out stablecoins by CoinGecko's live stablecoins category ([6832793](https://github.com/maxgfr/ultrastock/commit/68327932250b102ced29ffb01c88d515768f1b08))
* **tax:** carry a transferred cost by asset, not by symbol ([864455c](https://github.com/maxgfr/ultrastock/commit/864455c89046989b2fcae57efca523f5051ee3b7))
* **tax:** compute only with the rules the agent researched ([3c04550](https://github.com/maxgfr/ultrastock/commit/3c04550c55f627a17cacd824f9362d65a882d26a))
* **tax:** neutral facts report for any country ([07f7aec](https://github.com/maxgfr/ultrastock/commit/07f7aec103c3791dc177955110b5db32817e6953))
* **trading:** check a stablecoin quote against the user's country research ([8a526a4](https://github.com/maxgfr/ultrastock/commit/8a526a48cfcb71a192eaf16bb651f72bffc39436))
* **trading:** price dollar stablecoins at their live USD rate and block a live order off its peg ([2deb403](https://github.com/maxgfr/ultrastock/commit/2deb40336b894e29fab34f8b7226da6995c069a5))
* **trading:** read each venue's tick and lot rules live and refuse off-grid orders ([d1c0721](https://github.com/maxgfr/ultrastock/commit/d1c07217f1457747d257977618b68d52a671638e))

## [1.13.53](https://github.com/maxgfr/ultrastock/compare/v1.13.52...v1.13.53) (2026-11-11)


### Bug Fixes

* **mcp:** declare that plan appends the equity reading on every call ([9af14e1](https://github.com/maxgfr/ultrastock/commit/9af14e141b021006022b1239b9c4a1985b92096f))

## [1.13.52](https://github.com/maxgfr/ultrastock/compare/v1.13.51...v1.13.52) (2026-11-11)


### Bug Fixes

* **journal:** record a horizon with nothing to measure as unresolved ([23e39b9](https://github.com/maxgfr/ultrastock/commit/23e39b954b74ea603cc90af20733e2686b7543b9))

## [1.13.51](https://github.com/maxgfr/ultrastock/compare/v1.13.50...v1.13.51) (2026-11-11)


### Bug Fixes

* **serve:** leave today's point off the breaker curve when a position has no price ([6f4202e](https://github.com/maxgfr/ultrastock/commit/6f4202e09e639772fcd55da33f1cf505536eebed))

## [1.13.50](https://github.com/maxgfr/ultrastock/compare/v1.13.49...v1.13.50) (2026-11-11)


### Bug Fixes

* **breaker:** count transfers from and to another broker as money moved ([4ea9fb9](https://github.com/maxgfr/ultrastock/commit/4ea9fb9fd83789cb3867d33e4c48dc5364bfb92b))
* **breaker:** record no equity point when a position could not be priced ([ad310ae](https://github.com/maxgfr/ultrastock/commit/ad310ae24c637b96a26fae07c4845b2a86e80366))
* **broker:** name what a limits code approves, an attestation included ([9b7bf38](https://github.com/maxgfr/ultrastock/commit/9b7bf3833c9d7ad0695f9e5e6cd94863ba53a660))
* **broker:** say what the kill switch lets through when panic sets it ([69f26b4](https://github.com/maxgfr/ultrastock/commit/69f26b41f3db202c041281b7823f212519d4cb49))
* **gate:** count the day's orders per attempt, by the environment it went to ([696b5c1](https://github.com/maxgfr/ultrastock/commit/696b5c19225996a52f8ce2574da278799ec667ff))
* **gate:** do not pass the sector limit when another share's sector is unknown ([ac6baa3](https://github.com/maxgfr/ultrastock/commit/ac6baa3844ef91cc4b611b524e65501f30891b54))
* **gate:** let a sell of what is held pass the profile's exclusions ([669db39](https://github.com/maxgfr/ultrastock/commit/669db3932dfdfb57eff71a790d36bea071d70fcc))
* **ledger:** keep the fills of two tickets apart in the same second ([4675bee](https://github.com/maxgfr/ultrastock/commit/4675bee46ebf083e407ea8148a3ef6da1500c8ab))
* **limits:** keep a waiting venue approval through a code-free tightening ([c7d99b6](https://github.com/maxgfr/ultrastock/commit/c7d99b698237bb14011f65cb7d46f43f15bc5325))
* **live:** an attempt that placed nothing uses up no daily limit ([474a8c1](https://github.com/maxgfr/ultrastock/commit/474a8c17e71a0d4e9d5eac66fe27e9eaa1b50112))
* **morning:** read the stop of a buy filled in part, as the stops alert does ([bbc76c6](https://github.com/maxgfr/ultrastock/commit/bbc76c6d382e0b08aa28b6adfc12eb3f2c8f281f))
* **otp:** read the approval codes' ntfy topic from the keychain, never the environment ([0a051df](https://github.com/maxgfr/ultrastock/commit/0a051dfb8dae6c3083e7e98e3dc025e0d61311fb))
* **paper:** measure the paper record on paper tickets' fills only ([d1fb71c](https://github.com/maxgfr/ultrastock/commit/d1fb71c1341ba254a24dbe26aee41a3dc60c6149))
* **trading:** never drop a fill the ledger refuses as a duplicate in silence ([bc8c633](https://github.com/maxgfr/ultrastock/commit/bc8c63300a04b55c3080e3ece449944b4af872eb))

## [1.13.49](https://github.com/maxgfr/ultrastock/compare/v1.13.48...v1.13.49) (2026-11-11)


### Bug Fixes

* **alerts:** hit a stop only on bars after the fill, and check every line ([e8568d0](https://github.com/maxgfr/ultrastock/commit/e8568d0649077bbaa88730da32cf0e9c1fdb65a7))
* **check:** refuse figures the reader dropped and accept the dates it misread ([947e968](https://github.com/maxgfr/ultrastock/commit/947e96826de13677c71c21c9a8ef9655ce8bbd11))
* **evidence:** refresh a figure read again instead of keeping its first read ([2e74150](https://github.com/maxgfr/ultrastock/commit/2e741501028108733c8779877e7c5ad20b497cab))
* **journal:** pair round trips by the ledger's rules and settle each horizon once ([f44a6ed](https://github.com/maxgfr/ultrastock/commit/f44a6edbf8ac3113fca09d427c59f0f9972e26d5))
* **mcp:** keep read-only tools from migrating the local store ([2c9c5ce](https://github.com/maxgfr/ultrastock/commit/2c9c5cee8bdc3991b9648e0c10940449c9cf461b))
* **mcp:** read a check answer only when it is an answer of a run ([a3ed099](https://github.com/maxgfr/ultrastock/commit/a3ed099681be7ba5453fc4f251aa6be9f8c1ac85))

## [1.13.48](https://github.com/maxgfr/ultrastock/compare/v1.13.47...v1.13.48) (2026-11-11)


### Bug Fixes

* **import:** recognise a 12-hour-clock row a ledger holds under its old time ([9fc4b65](https://github.com/maxgfr/ultrastock/commit/9fc4b6549a667b3ee697856db5a2044a845c4e19))
* **import:** recognise a Kraken trade a ledger holds under the symbol misread before c2fdfc7 ([cf9226a](https://github.com/maxgfr/ultrastock/commit/cf9226afbfd0ae9fb6e40c76bfe5ea7ee4a2458e))
* **ledger:** replay an IBKR split dated by its report date before that day's trades ([8473698](https://github.com/maxgfr/ultrastock/commit/84736982fd232d1d3012a643c99bda8e1ba45525))
* **tax:** carry the French cost through a move listed arrival first ([e632071](https://github.com/maxgfr/ultrastock/commit/e632071d67cb51c2863bc6e9b040f74961b5b506))
* **tax:** count a holding period from the last day of February by calendar months ([0363e15](https://github.com/maxgfr/ultrastock/commit/0363e15e675008224245130c3a1813c08d9aea0b))
* **tax:** count the shares a loss sale leaves of a recent purchase as wash-sale replacements ([69be045](https://github.com/maxgfr/ultrastock/commit/69be045fccb409b323ac96bb14a86eb931b6fb74))
* **tax:** keep a listed bitcoin trust a security in an account the profile does not list ([f945011](https://github.com/maxgfr/ultrastock/commit/f945011212a0b040a83921427469f498cc972044))
* **tax:** keep the French average cost across an ISIN change under the same ticker ([87bf528](https://github.com/maxgfr/ultrastock/commit/87bf528e76b94e05ba0c53478c31d7e56e6c1475))
* **tax:** never match a crypto reward to coins moved from another account ([42a368b](https://github.com/maxgfr/ultrastock/commit/42a368b26381d689e75688c35aa0991f6c8fbd7b))
* **tax:** read fiat sold for a stablecoin as a currency exchange in the US regime ([0c93616](https://github.com/maxgfr/ultrastock/commit/0c93616e4daf725ce55b6fc77fd0c2b874093209))
* **tax:** read the 30 days after the year end for a December wash sale ([0f16fe0](https://github.com/maxgfr/ultrastock/commit/0f16fe0b9d4cfec04ad12bc39e4e20965332373c))
* **tax:** split the French household pool once per security and date ([4c1e942](https://github.com/maxgfr/ultrastock/commit/4c1e94245f4a720ebe95497cd295e5ff22e55bde))
* **tax:** value every French crypto disposal of the replay, not only the report year's ([34d8e73](https://github.com/maxgfr/ultrastock/commit/34d8e73d6f4c68458dd0305c2b205c83807c365a))
* **tax:** value the IRA part of a mixed transfer-in as a distribution ([e750287](https://github.com/maxgfr/ultrastock/commit/e7502874e7a5c728f7a42d87d2c19dd37d0c8951))

## [1.13.47](https://github.com/maxgfr/ultrastock/compare/v1.13.46...v1.13.47) (2026-11-11)


### Bug Fixes

* **backtest:** label a crypto backtest with the book that answered ([8cda5c9](https://github.com/maxgfr/ultrastock/commit/8cda5c9038b828884c118e583d1c53b812697c4c))
* **backtest:** let declared trials deflate a sweep whatever the grid's spread ([20b7cfa](https://github.com/maxgfr/ultrastock/commit/20b7cfa59c2e03130391dd72e78b7554954023c5))
* **cache:** never sweep a pre-freshness entry before the longest kind's cap ([3c8b3bd](https://github.com/maxgfr/ultrastock/commit/3c8b3bd0a72b776aaaa51a7c6aea2a071e5e483c))
* **insiders:** order same-day amendments by each filing agent's own sequence ([b534562](https://github.com/maxgfr/ultrastock/commit/b5345621e002fe67b00c8ba79a0eaa3d7591faf0))
* **morning:** stop looking up a held prediction-market contract as a listing ([12ca50a](https://github.com/maxgfr/ultrastock/commit/12ca50a23d30eb5a554cb3146bace91f590b3f81))
* **net:** sweep the pacing files of hosts no one reserved lately ([da5dae4](https://github.com/maxgfr/ultrastock/commit/da5dae40bbc992302fe9f29f6c38b1cb091bc486))
* **options:** price an American option at zero volatility instead of NaN ([832eafe](https://github.com/maxgfr/ultrastock/commit/832eafe8e54b41b983f79ea693c70c959ddce48e))
* **portfolio:** keep prediction-market contracts out of the stress proxies and the fund rows ([ce5ed6c](https://github.com/maxgfr/ultrastock/commit/ce5ed6cca9afa5a0d5ccdbb56259c50622f3a730))

## [1.13.46](https://github.com/maxgfr/ultrastock/compare/v1.13.45...v1.13.46) (2026-11-11)


### Bug Fixes

* **serve:** never migrate the store, and read the breaker net of deposits; document the live switch ([9de7971](https://github.com/maxgfr/ultrastock/commit/9de79719f787f6d75a884474433a9412d33df196))

## [1.13.45](https://github.com/maxgfr/ultrastock/compare/v1.13.44...v1.13.45) (2026-11-11)


### Bug Fixes

* **journal:** read the decision journal past a line a crash cut short ([dca46c6](https://github.com/maxgfr/ultrastock/commit/dca46c67fb3477d2fcb35f2fd63e5763e3474aac))

## [1.13.44](https://github.com/maxgfr/ultrastock/compare/v1.13.43...v1.13.44) (2026-11-11)


### Bug Fixes

* **alerts:** alert on a stop once per protecting ticket and line opening ([eae8c3e](https://github.com/maxgfr/ultrastock/commit/eae8c3e74cb09bbf73545829326630f52f80023a))
* **alerts:** read a line's stop from its own book's tickets, the one filled last ([dde958b](https://github.com/maxgfr/ultrastock/commit/dde958bea7d0417cce1bb9bd28b241f7e797165a))
* **check:** a header row's whole number is a label only in a row of labels; its dates label columns ([d85f6f5](https://github.com/maxgfr/ultrastock/commit/d85f6f5e9e3f9cc81322eda4f557284d15b97d31))
* **check:** a horizon or period label heading a column or a section is no figure ([f7eaabb](https://github.com/maxgfr/ultrastock/commit/f7eaabb28424fcc8028cbef833c4d66d178267a8))
* **check:** a value after an indicator or index name is a figure; filing forms are labels ([9155c07](https://github.com/maxgfr/ultrastock/commit/9155c07460c78a0a011f66450ab8e11aa7e83ca9))
* **check:** blank a number as a date only when it is a valid date ([6126d05](https://github.com/maxgfr/ultrastock/commit/6126d052057d004d9ef5d746602810cffefcff4f))
* **check:** know a heading's section number by its form, not by the figure reader ([f053cae](https://github.com/maxgfr/ultrastock/commit/f053caeceac4ba6436cec759bd4245215ee1e63e))
* **check:** read a bracketed number or date, in one pass over the brackets ([ebeaa2b](https://github.com/maxgfr/ultrastock/commit/ebeaa2b4c94031bb23efc4cb925427c6cada8881))
* **check:** read figures behind emphasis, entities and non-ASCII digits ([e35c30e](https://github.com/maxgfr/ultrastock/commit/e35c30ea272777963c0bd2a284e51d552c863135)), closes [#x34](https://github.com/maxgfr/ultrastock/issues/x34) [#x35](https://github.com/maxgfr/ultrastock/issues/x35)
* **check:** set aside only a list of ids or links under an exact sources title ([d562cb8](https://github.com/maxgfr/ultrastock/commit/d562cb84bbf743d65675fc053eb4ad82dca8042d))
* **datasets:** clean a dataset's title and a point's as-of day before printing them ([b34b5d6](https://github.com/maxgfr/ultrastock/commit/b34b5d66640318096225420303f5461418da5a3f))
* **decide:** say "already recorded" only of the same decision ([5c74127](https://github.com/maxgfr/ultrastock/commit/5c74127e50c937bd1c64ab0c79a51cad129392a6))
* **journal:** say a short history settles partial, not that it stays pending ([13e9763](https://github.com/maxgfr/ultrastock/commit/13e976384b2c27d9914d154599676a878b956dc4))

## [1.13.43](https://github.com/maxgfr/ultrastock/compare/v1.13.42...v1.13.43) (2026-11-11)


### Bug Fixes

* **import:** read a Kraken pair whose ticker ends in X before XBT ([c2fdfc7](https://github.com/maxgfr/ultrastock/commit/c2fdfc70e68875733e1195c17051f6672cfe3616))
* **import:** read refunds, 12-hour times, real dates and accounting negatives ([818a2ef](https://github.com/maxgfr/ultrastock/commit/818a2efae619f9dc581fc4db282618d0782ee692))
* **journal:** pair and review short round trips ([20b6969](https://github.com/maxgfr/ultrastock/commit/20b69692a5cbdc0322a8ef149dc5885b0bc9ed59))
* **markets:** build the gate's context before ticketing a contract order ([0293d88](https://github.com/maxgfr/ultrastock/commit/0293d88499b96e0787db95557076be8c9e7fb657))
* **portfolio:** count a transfer from outside in the XIRR, and an internal one as nothing ([2dbbc46](https://github.com/maxgfr/ultrastock/commit/2dbbc46c8334cf2f3bc37ced9efa9d79d2457a74))
* **portfolio:** give no XIRR when no time separates the flows ([51d8724](https://github.com/maxgfr/ultrastock/commit/51d8724aa61be4102a2530f92999272d192ac74c))
* **portfolio:** price prediction-market contracts in the portfolio analyses ([b9404ac](https://github.com/maxgfr/ultrastock/commit/b9404ac8df8ba0e7e435a2705c064f53a37b1257))
* **portfolio:** read a JSONL file whose last append a crash cut short ([df66488](https://github.com/maxgfr/ultrastock/commit/df664888980b0faca6e8af6467cd98bcdb7ad415))
* **portfolio:** read a SQLite ledger on a read-only handle ([e8b7f11](https://github.com/maxgfr/ultrastock/commit/e8b7f11a17fe4b494355f5be4a8eda14f1160f42))
* **tax:** refuse an unreadable --income, an unknown --household and an empty --book ([068f348](https://github.com/maxgfr/ultrastock/commit/068f348983b705ed7a4ac022d1a33b583c7894e6))
* **trading:** apply the exclusion list to the sector the gate looked up ([f3aa0bd](https://github.com/maxgfr/ultrastock/commit/f3aa0bd86f5686f04df353654fa6caa53f39ab73))
* **trading:** book a live order's fill once, whatever the venue reports later ([76da583](https://github.com/maxgfr/ultrastock/commit/76da583b03e348f451085ab003e099706c092d19))
* **trading:** build a limits change from the limits read under their lock ([48ca67b](https://github.com/maxgfr/ultrastock/commit/48ca67b0a9bbf3ca7e637e254a9a0a2189ff4a57))
* **trading:** count orders per day once each, in the order's book ([0701c74](https://github.com/maxgfr/ultrastock/commit/0701c7454bf42951ea1ab5e0a707c51bfe2a121f))
* **trading:** count the pending buys of the order's own share in its sector ([ed422da](https://github.com/maxgfr/ultrastock/commit/ed422da2d8a6006a1633aa714527d4eefe1011a9))
* **trading:** let a reconcile book what a cancel could not read ([7e34cf5](https://github.com/maxgfr/ultrastock/commit/7e34cf54445a42077bcff1fcdf35723df37da78f))
* **trading:** mark a check run under --record as not the market's ([64a1319](https://github.com/maxgfr/ultrastock/commit/64a13199b5775b95201dcb6123d8c0b33a720d15))
* **trading:** match a transfer's two rows in either order, and once ([b94cf2c](https://github.com/maxgfr/ultrastock/commit/b94cf2c5e57ed393e37e05d68aba48570eed9713))
* **trading:** measure the breaker's losses net of deposits and withdrawals ([311c028](https://github.com/maxgfr/ultrastock/commit/311c028e767bc65e6bcf223fa0d68c5baeab15e3))
* **trading:** move a ticket only from the state the caller read ([a52e1c9](https://github.com/maxgfr/ultrastock/commit/a52e1c98853a3c9fd0df455ea9285f8fec789ce5))
* **trading:** never drop an emergency cancel behind another ticket's live call ([8794c43](https://github.com/maxgfr/ultrastock/commit/8794c43224512128872e644f73cb640bdf0c9762))
* **trading:** read the kill switch again right before a live order is sent ([927247b](https://github.com/maxgfr/ultrastock/commit/927247b23771bca076b6ea4b7a485f24c50c506e))
* **trading:** record an unchecked sector limit in the risk check ([8b619c6](https://github.com/maxgfr/ultrastock/commit/8b619c69330b1a0163d4f0d6d059333ce573b727))
* **trading:** switch live trading on with an out-of-band code, not a variable ([baeb957](https://github.com/maxgfr/ultrastock/commit/baeb957cece58bdc553967d8ad3c168b6d22a354))
* **trading:** write the equity curve on the wall clock only ([ee78404](https://github.com/maxgfr/ultrastock/commit/ee78404d4a680135cb6a9ecaf668bbc8c604e68d))

## [1.13.42](https://github.com/maxgfr/ultrastock/compare/v1.13.41...v1.13.42) (2026-11-11)


### Bug Fixes

* **backtest:** count trials that deflate, and sweep the grid's own stop ([7711935](https://github.com/maxgfr/ultrastock/commit/7711935faba52916e9732032a1d9a632b69adee6))
* **cache:** bound the dataset cache by age and total size ([e3f4490](https://github.com/maxgfr/ultrastock/commit/e3f4490063e452886456d5c4bdfc1004845ecab0))
* **catalysts:** count a closed `from` day as the next session, like the days after it ([bb4c5e3](https://github.com/maxgfr/ultrastock/commit/bb4c5e3c54e1e500d8c38d7ee53a87ab0098eb09))
* **etf:** make the overlap of two funds independent of line order and direction ([51cac4c](https://github.com/maxgfr/ultrastock/commit/51cac4c10f2f6fe2ac48050d2a50c817c24d058f))
* **etf:** never list a fund among its own peers; quote crible values by its rule ([4a7c29f](https://github.com/maxgfr/ultrastock/commit/4a7c29ff3111af89e8a458c7b28f1a8c9eed276f))
* **insiders:** a 4/A replaces the line it corrects, not the first of its day ([a14f9bd](https://github.com/maxgfr/ultrastock/commit/a14f9bdb5faa7915dfa39eae720c2ecdf6cc2c4a))
* **insiders:** apply two amendments filed the same day in accession order ([63f32e4](https://github.com/maxgfr/ultrastock/commit/63f32e422a31dc981d5a6b940566e9d1e8ce0015))
* **journal:** settle a horizon whose history never reaches its end ([e596b9f](https://github.com/maxgfr/ultrastock/commit/e596b9f8586f3316e51d3c9dfbc46e4ff934a396))
* **morning:** count a release once across calendars, and drop a same-day stale stop ([a45605f](https://github.com/maxgfr/ultrastock/commit/a45605fc31692cae33d8908e20cf8545f7988d56)), closes [hi#impact](https://github.com/hi/issues/impact) [hi#impact](https://github.com/hi/issues/impact)
* **morning:** read a line's stop from its own book's tickets, the one filled last ([6a74cb0](https://github.com/maxgfr/ultrastock/commit/6a74cb0a5294c0b5cbefcc4c5a13a5c842a4593a))
* **net:** keep a host's published pace across processes ([e501be6](https://github.com/maxgfr/ultrastock/commit/e501be68fb035ab5ac7f56e517e2896f8e213241))
* **options:** discount the zero-volatility price, and price an expired American option ([cc9d5f9](https://github.com/maxgfr/ultrastock/commit/cc9d5f9d5c19d783a49ca5fcf58a7f52e9a6b1d4))
* **regime:** wait until 17:00 UTC before reading today's European bar as final ([1c22372](https://github.com/maxgfr/ultrastock/commit/1c2237237f441c9de85b501561f290a6c2a7933e))
* **research:** remember the URL a redirected page was asked by ([d835736](https://github.com/maxgfr/ultrastock/commit/d835736104448c867800c6b1676b106288feb362))
* **router:** label a crypto figure with the book that answered it ([e7c3733](https://github.com/maxgfr/ultrastock/commit/e7c373344bbaf05e425a3df9f8914b2cec9d635a))
* **screen:** use the one closed-bar rule in builtin screens ([31e6fa2](https://github.com/maxgfr/ultrastock/commit/31e6fa20b31921bc7b96503d2bf73cc45cca8d70))
* **store:** refuse a recursive query in portfolio db query ([ae56cc5](https://github.com/maxgfr/ultrastock/commit/ae56cc50567e4137646a3767546d731c451a8c4f))
* **valuation:** pass the third fiscal year to Piotroski for beginning-of-year assets ([44be95e](https://github.com/maxgfr/ultrastock/commit/44be95e8c10319b12208fcd9d8754f864933d977))

## [1.13.41](https://github.com/maxgfr/ultrastock/compare/v1.13.40...v1.13.41) (2026-11-11)


### Bug Fixes

* **tax/us:** a transfer-in takes only lots that left another account in the 30 days before, and says when none did ([022e607](https://github.com/maxgfr/ultrastock/commit/022e60779c4812029df65fc31569e2de69be8fc5))

## [1.13.40](https://github.com/maxgfr/ultrastock/compare/v1.13.39...v1.13.40) (2026-11-11)


### Bug Fixes

* **tax/us:** shares taken out of an IRA do not carry the IRA's basis into a taxable account ([7fc7a4c](https://github.com/maxgfr/ultrastock/commit/7fc7a4ceff88a15bdad1a3d4c18c50400d1824e5))

## [1.13.39](https://github.com/maxgfr/ultrastock/compare/v1.13.38...v1.13.39) (2026-11-11)


### Bug Fixes

* **tax/fr:** a fiat-base cash-out puts its fee on line 214, not into the price ([bb3fa5d](https://github.com/maxgfr/ultrastock/commit/bb3fa5dc4513c8e62c6af2f7c36adbde818957f2))

## [1.13.38](https://github.com/maxgfr/ultrastock/compare/v1.13.37...v1.13.38) (2026-11-11)


### Bug Fixes

* **tax:** ask the ECB for the fiat base of a pair such as GBPUSDT ([48b551d](https://github.com/maxgfr/ultrastock/commit/48b551d1af2d408e5988f787fff4de843d09f8fd))

## [1.13.37](https://github.com/maxgfr/ultrastock/compare/v1.13.36...v1.13.37) (2026-11-11)


### Bug Fixes

* **tax/us:** price harvest candidates in dollars, whatever the symbol is quoted in ([8c640a5](https://github.com/maxgfr/ultrastock/commit/8c640a514296f1a0e942254db381c419442d0779))

## [1.13.36](https://github.com/maxgfr/ultrastock/compare/v1.13.35...v1.13.36) (2026-11-11)


### Bug Fixes

* **tax/us:** a trade quoted in a crypto-asset disposes of the coin given and acquires the coin received ([b6a588e](https://github.com/maxgfr/ultrastock/commit/b6a588e90e1fc46cb6f039e5e44d9219e3ab3cce))

## [1.13.35](https://github.com/maxgfr/ultrastock/compare/v1.13.34...v1.13.35) (2026-11-11)


### Bug Fixes

* **tax/us:** a crypto transfer between platforms matches on the asset, not the pair ([a59e961](https://github.com/maxgfr/ultrastock/commit/a59e9618adfce1299590612027ab682134f40e74))

## [1.13.34](https://github.com/maxgfr/ultrastock/compare/v1.13.33...v1.13.34) (2026-11-11)


### Bug Fixes

* **tax/us:** a wash sale disallows only the loss the replacement shares still held can take ([0e5baf9](https://github.com/maxgfr/ultrastock/commit/0e5baf92a7d555d096a8527f97b3b1267e4e747d))

## [1.13.33](https://github.com/maxgfr/ultrastock/compare/v1.13.32...v1.13.33) (2026-11-11)


### Bug Fixes

* **tax/us:** a wash adjustment follows the replacement shares into the account that holds them ([946f38b](https://github.com/maxgfr/ultrastock/commit/946f38b0719d16112a1e8a852c7c7b0221772916))

## [1.13.32](https://github.com/maxgfr/ultrastock/compare/v1.13.31...v1.13.32) (2026-11-11)


### Bug Fixes

* **tax/us:** a transfer-in is never a wash-sale replacement purchase ([3aa0bf9](https://github.com/maxgfr/ultrastock/commit/3aa0bf965fa6633daf9f855fb7eea38252e73ac7))

## [1.13.31](https://github.com/maxgfr/ultrastock/compare/v1.13.30...v1.13.31) (2026-11-11)


### Bug Fixes

* **serve:** answer an unparseable request target with a 400 ([1c278a3](https://github.com/maxgfr/ultrastock/commit/1c278a34c22438596aae609bd1198a2403d71434))
* **serve:** escape every value from the state, whatever its declared type ([29554d9](https://github.com/maxgfr/ultrastock/commit/29554d97c89947b8c98c7be174c7d3d69480b3b7))
* **serve:** keep the home directory's absolute path out of error messages ([b4b893d](https://github.com/maxgfr/ultrastock/commit/b4b893dddad260cba13def7e7859a753c0d52a3c))
* **serve:** show the ticket and the reason of a live order's audit line ([d0df876](https://github.com/maxgfr/ultrastock/commit/d0df8767d26a88e0b3ed283ec31779b2832302ff))

## [1.13.30](https://github.com/maxgfr/ultrastock/compare/v1.13.29...v1.13.30) (2026-11-11)


### Bug Fixes

* **csv:** read "+0,123" as 0.123, and say which MCP tools write ([6400d24](https://github.com/maxgfr/ultrastock/commit/6400d24d618404783ae871d458289f0d0ce183d0))

## [1.13.29](https://github.com/maxgfr/ultrastock/compare/v1.13.28...v1.13.29) (2026-11-11)


### Bug Fixes

* **mcp:** declare what each tool writes, and confine the files a call reads ([f9cf840](https://github.com/maxgfr/ultrastock/commit/f9cf840b76b6ddd017ce5ce5bee21174f909d3bd))

## [1.13.28](https://github.com/maxgfr/ultrastock/compare/v1.13.27...v1.13.28) (2026-11-11)


### Bug Fixes

* **evidence:** merge on save and reserve ids, so a long run keeps others' figures ([414d139](https://github.com/maxgfr/ultrastock/commit/414d13956dba73b6be26c83875459310070915e3))

## [1.13.27](https://github.com/maxgfr/ultrastock/compare/v1.13.26...v1.13.27) (2026-11-11)


### Bug Fixes

* **evidence:** date a derived figure by its stalest input ([d1d9f62](https://github.com/maxgfr/ultrastock/commit/d1d9f6241397c6b226136b824dc2123539e86f88))

## [1.13.26](https://github.com/maxgfr/ultrastock/compare/v1.13.25...v1.13.26) (2026-11-11)


### Performance Improvements

* **check:** tokenise a cited document once per check, not once per figure ([ff418fa](https://github.com/maxgfr/ultrastock/commit/ff418fa630503b0298047a65cb7a842b4a7622f7))

## [1.13.25](https://github.com/maxgfr/ultrastock/compare/v1.13.24...v1.13.25) (2026-11-11)


### Bug Fixes

* **check:** read timeframes, week numbers and splits as labels, and no date from fetchedAt ([548ecc9](https://github.com/maxgfr/ultrastock/commit/548ecc9ad5733709bf3648c50c6d2356d67e254a))

## [1.13.24](https://github.com/maxgfr/ultrastock/compare/v1.13.23...v1.13.24) (2026-11-11)


### Bug Fixes

* **check:** read a percentage as a fraction only for a unitless or ratio item ([7272738](https://github.com/maxgfr/ultrastock/commit/72727382787210392e117e2fda9fcef401b3b27d))

## [1.13.23](https://github.com/maxgfr/ultrastock/compare/v1.13.22...v1.13.23) (2026-11-11)


### Bug Fixes

* **profile:** the ratchet holds from the first venue approval, and guards the base currency ([ce27cbd](https://github.com/maxgfr/ultrastock/commit/ce27cbd8463a0c54285600dc3ebe7f4cff9df3ee))

## [1.13.22](https://github.com/maxgfr/ultrastock/compare/v1.13.21...v1.13.22) (2026-11-11)


### Bug Fixes

* **fallback:** name a crashed reader when the source after it refuses ([a9f1332](https://github.com/maxgfr/ultrastock/commit/a9f1332f1b86f32bc4aa28e22de4bccd365d17dc))

## [1.13.21](https://github.com/maxgfr/ultrastock/compare/v1.13.20...v1.13.21) (2026-11-11)


### Bug Fixes

* **ledger:** a transfer-in without a price keeps the cost it left with ([fd0a8d7](https://github.com/maxgfr/ultrastock/commit/fd0a8d7bb892d6af99b117ceb384975f56107a48))

## [1.13.20](https://github.com/maxgfr/ultrastock/compare/v1.13.19...v1.13.20) (2026-11-11)


### Bug Fixes

* **ledger:** keep two genuine identical fills apart by the broker's trade id ([9504f30](https://github.com/maxgfr/ultrastock/commit/9504f30442aa7653f486cc13870967860dfb7e82))

## [1.13.19](https://github.com/maxgfr/ultrastock/compare/v1.13.18...v1.13.19) (2026-11-11)


### Bug Fixes

* **ledger:** replay an IBKR split after the trades of the day it is posted ([ef4a49e](https://github.com/maxgfr/ultrastock/commit/ef4a49e4b30ac0ace37159bd504aac76de59aa3a))

## [1.13.18](https://github.com/maxgfr/ultrastock/compare/v1.13.17...v1.13.18) (2026-11-11)


### Bug Fixes

* **tax:** state the French 305 EUR crypto exemption on prices net of fees ([089caf2](https://github.com/maxgfr/ultrastock/commit/089caf2b0c884ee44d58bdc89b496174693e29ea))

## [1.13.17](https://github.com/maxgfr/ultrastock/compare/v1.13.16...v1.13.17) (2026-11-11)


### Bug Fixes

* **tax:** pool the French average cost by security, not by ticker ([aa30b15](https://github.com/maxgfr/ultrastock/commit/aa30b15459c45d3afa98456305fd3ce90e4b3083))

## [1.13.16](https://github.com/maxgfr/ultrastock/compare/v1.13.15...v1.13.16) (2026-11-11)


### Bug Fixes

* **tax:** apply the crypto rules to crypto held at a stockbroker ([49dd58f](https://github.com/maxgfr/ultrastock/commit/49dd58f518956ec65f4ef691e1fb29518e7ffa15))

## [1.13.15](https://github.com/maxgfr/ultrastock/compare/v1.13.14...v1.13.15) (2026-11-11)


### Bug Fixes

* **tax:** convert a US trade quoted in a crypto-asset at that asset's daily close ([5b06b80](https://github.com/maxgfr/ultrastock/commit/5b06b807fc887454c8cdd73b5fb719b843d82ab2))

## [1.13.14](https://github.com/maxgfr/ultrastock/compare/v1.13.13...v1.13.14) (2026-11-11)


### Bug Fixes

* **tax:** a US wash sale adjusts only the replacement shares ([c2ac463](https://github.com/maxgfr/ultrastock/commit/c2ac463980539813847ecfccb2db1a2186cac614))

## [1.13.13](https://github.com/maxgfr/ultrastock/compare/v1.13.12...v1.13.13) (2026-11-11)


### Bug Fixes

* **tax:** keep basis and holding period across a US transfer between own accounts ([be8b3d6](https://github.com/maxgfr/ultrastock/commit/be8b3d6d92ebd6de7b67620be95d81b8997a489e))

## [1.13.12](https://github.com/maxgfr/ultrastock/compare/v1.13.11...v1.13.12) (2026-11-11)


### Bug Fixes

* **tax:** read a fiat-base crypto pair (EURUSDT) from its fiat side in France ([049f890](https://github.com/maxgfr/ultrastock/commit/049f89090639823be00cf5f41996f2334dcbe453))

## [1.13.11](https://github.com/maxgfr/ultrastock/compare/v1.13.10...v1.13.11) (2026-11-11)


### Performance Improvements

* **indicators:** percentRank and Aroon without rescanning each window ([8a31622](https://github.com/maxgfr/ultrastock/commit/8a31622e6d9bd3f541b9643b5d979ea4059e3fdb))

## [1.13.10](https://github.com/maxgfr/ultrastock/compare/v1.13.9...v1.13.10) (2026-11-11)


### Bug Fixes

* **piotroski:** compare ROA and asset turnover on one asset convention ([32be326](https://github.com/maxgfr/ultrastock/commit/32be32635fac96dce24bc8bac8c6a05da78eeda4))

## [1.13.9](https://github.com/maxgfr/ultrastock/compare/v1.13.8...v1.13.9) (2026-11-11)


### Bug Fixes

* **alerts:** fire a stop only from a ticket filled since the line was opened ([62a1eae](https://github.com/maxgfr/ultrastock/commit/62a1eae70ee7bb35b77bf3ecf2ca242f9b37ed78))

## [1.13.8](https://github.com/maxgfr/ultrastock/compare/v1.13.7...v1.13.8) (2026-11-11)


### Bug Fixes

* **csv:** read "(12.50)" and a Unicode minus as negative numbers ([45033db](https://github.com/maxgfr/ultrastock/commit/45033dbeeb65f1b19487128e6c706aed0b08eefc))

## [1.13.7](https://github.com/maxgfr/ultrastock/compare/v1.13.6...v1.13.7) (2026-11-11)


### Bug Fixes

* **check:** a figure in a heading or a table's header row is checked like any other ([955ed45](https://github.com/maxgfr/ultrastock/commit/955ed45a2734d5f919021be5282fd519e57c2392))
* **etf:** refuse --max-funds below the sleeves the risk profile needs ([a57b5d3](https://github.com/maxgfr/ultrastock/commit/a57b5d3ff529dd76b18f3988dc20879d1e962b49))
* **journal:** a decision is dated by the clock, never by its decision.json ([be3241d](https://github.com/maxgfr/ultrastock/commit/be3241d85da8aa2668569cb0442093d1bf07b78e))
* **journal:** settle a horizon only once the price history reaches its end ([c666c2d](https://github.com/maxgfr/ultrastock/commit/c666c2dde2d3b41f2f43534c2a63625945ac875e))
* **morning:** show only the stop of a ticket filled since the line was opened ([a685590](https://github.com/maxgfr/ultrastock/commit/a68559045b353b3c1074552fbf6d24dedb6b8cfa))
* **portfolio:** convert each deposit at its own date's rate before the XIRR ([6385124](https://github.com/maxgfr/ultrastock/commit/638512451cf1b3e11e08efc06bfbb1514f7be834))

## [1.13.6](https://github.com/maxgfr/ultrastock/compare/v1.13.5...v1.13.6) (2026-11-11)


### Bug Fixes

* **crible:** one string-literal helper for every value a query compares against ([6adb37f](https://github.com/maxgfr/ultrastock/commit/6adb37fe6283979ad3ea19d70ae00640628e810a))

## [1.13.5](https://github.com/maxgfr/ultrastock/compare/v1.13.4...v1.13.5) (2026-11-11)


### Bug Fixes

* **quant:** one closed-bar rule shared with the market-context analyses ([1c43f31](https://github.com/maxgfr/ultrastock/commit/1c43f31c5b289796911be11fc2f44534eb3029f4))

## [1.13.4](https://github.com/maxgfr/ultrastock/compare/v1.13.3...v1.13.4) (2026-11-11)


### Bug Fixes

* **breaker:** carry cost across transfers and splits in realised results ([95b908d](https://github.com/maxgfr/ultrastock/commit/95b908d7e55a5db69e44af2c3f528c54680e9335))

## [1.13.3](https://github.com/maxgfr/ultrastock/compare/v1.13.2...v1.13.3) (2026-11-11)


### Bug Fixes

* **gate:** a replayed fixture writes no equity point and checks no live order ([c8d3b3c](https://github.com/maxgfr/ultrastock/commit/c8d3b3c053dbcb8602b89f903e3ba262e278b722))

## [1.13.2](https://github.com/maxgfr/ultrastock/compare/v1.13.1...v1.13.2) (2026-11-11)


### Bug Fixes

* **gate:** enforce the sector limit ([a330396](https://github.com/maxgfr/ultrastock/commit/a330396086983fae50040fa1dc4cbca5f6f156a5))

## [1.13.1](https://github.com/maxgfr/ultrastock/compare/v1.13.0...v1.13.1) (2026-11-11)


### Bug Fixes

* **live:** end a ticket the venue only validated, instead of leaving it submitted ([e186011](https://github.com/maxgfr/ultrastock/commit/e1860116789335a136ae082b525c2effbc1e6286))

# [1.13.0](https://github.com/maxgfr/ultrastock/compare/v1.12.48...v1.13.0) (2026-11-11)


### Features

* **serve:** a local, read-only dashboard of the book and the user's state ([5e9a59e](https://github.com/maxgfr/ultrastock/commit/5e9a59e6732de5a120e8d0629b69e63b9a09fc88))
* **serve:** only the dashboard's own origin may ask, and the cookie is named after the port ([9b76a5e](https://github.com/maxgfr/ultrastock/commit/9b76a5e8af98758c3d51dfbcc6418b50eac0a7f4))

## [1.12.48](https://github.com/maxgfr/ultrastock/compare/v1.12.47...v1.12.48) (2026-11-11)


### Bug Fixes

* **profile:** once live trading is on, lowering a guard takes a code and 24 hours ([b625d19](https://github.com/maxgfr/ultrastock/commit/b625d1900c5d4a625989a0ba6fc147405a0701c7))

## [1.12.47](https://github.com/maxgfr/ultrastock/compare/v1.12.46...v1.12.47) (2026-11-11)


### Performance Improvements

* **finra:** keep the daily short-volume file of a day that is over ([65f18ee](https://github.com/maxgfr/ultrastock/commit/65f18ee97c9d7af8c6e08cc400f05e95a8ce0242))
* **news:** split each headline into words once when deduplicating ([4af6472](https://github.com/maxgfr/ultrastock/commit/4af6472eb36cf5dab2d754a228825a8146865f79))

## [1.12.46](https://github.com/maxgfr/ultrastock/compare/v1.12.45...v1.12.46) (2026-11-11)


### Bug Fixes

* **alerts:** a watch add or rm made during watch run is no longer undone ([bdefcd3](https://github.com/maxgfr/ultrastock/commit/bdefcd37e0be4db89e8eb91305b370d670111298))
* **brokers:** cap the size of a venue answer ([c25aae9](https://github.com/maxgfr/ultrastock/commit/c25aae983caa01bf859be1eeaf9212caa8af0724))
* **check:** a figure written as a link's text is checked like any other ([e543806](https://github.com/maxgfr/ultrastock/commit/e543806ea26973a877ee28bca44109a39ec3de93))
* **check:** a word that starts like a month no longer hides the figure after it ([7be6d35](https://github.com/maxgfr/ultrastock/commit/7be6d358cab276e3422acf5f5cae0426d8aa718c))
* **csv:** "0,123" is read as 0.123, not 123 ([d2fb93b](https://github.com/maxgfr/ultrastock/commit/d2fb93be40dbdcbd5347d36348d8dfcb81d7a267))
* **db:** a store opened by two processes at once no longer fails to migrate ([3802a44](https://github.com/maxgfr/ultrastock/commit/3802a44d6ebb6b4783eb71b89f6e8947c66ccbd9))
* **etf:** match every line of a company listed under one name twice ([919a554](https://github.com/maxgfr/ultrastock/commit/919a5548b45697dc445f92b532b7d13a9f6b8f5a))
* **import:** Binance amounts in a coin whose ticker starts with a digit ([a4d3863](https://github.com/maxgfr/ultrastock/commit/a4d3863f5303950008fc39456c0a6d33e394d0df))
* **import:** Kraken's Tezos pairs read as XTZ, not XT ([b68c799](https://github.com/maxgfr/ultrastock/commit/b68c79985487dd68756073ccabc0fb8c84732c4c))
* **journal:** keep an imported source inside its untrusted fence ([f1d5ed8](https://github.com/maxgfr/ultrastock/commit/f1d5ed818543fad078e6628883ab3d5248fb2fb8))
* **limits:** one change of the live limits at a time, so none is lost ([df4326a](https://github.com/maxgfr/ultrastock/commit/df4326a0ff88595a7b323d57a16e538a6e710808))
* **live:** a failed read of the open orders is not an absence ([3960818](https://github.com/maxgfr/ultrastock/commit/396081895ed2557a8aedb21fc2a3b3f84c5dac0c))
* **live:** one live operation at a time, so an order cannot be booked twice ([f7f29ea](https://github.com/maxgfr/ultrastock/commit/f7f29ea436bf6b3eee37d936ac8b0a0d1abf22d8))
* **morning:** a results date is never confirmed by the feed it came from ([3c03d76](https://github.com/maxgfr/ultrastock/commit/3c03d765015dc5b136c86cafb53022231d2183b0))
* **morning:** count sessions from a closed day from the next session ([906ab7b](https://github.com/maxgfr/ultrastock/commit/906ab7b170bec8eddf615235bda7b94481314a85))
* **otp:** count every wrong guess when processes verify a code at once ([ec44f8e](https://github.com/maxgfr/ultrastock/commit/ec44f8ef581c98f22b036e77d965f67af1499f91))
* **profile:** one profile write at a time, so a concurrent change is not lost ([b2b8886](https://github.com/maxgfr/ultrastock/commit/b2b888655194649c7c5ee8e41812b9d07b8f8508))
* **research:** never rewrite the text of a registered document ([dc7913e](https://github.com/maxgfr/ultrastock/commit/dc7913e88c7c8ab6ac2f1531d0c4424dff96721c))
* **research:** write a dropped hit's URL and reason as one line of data ([c600c95](https://github.com/maxgfr/ultrastock/commit/c600c9590d4909b42569baf5fa943a56c98e2b02))

## [1.12.45](https://github.com/maxgfr/ultrastock/compare/v1.12.44...v1.12.45) (2026-11-11)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([e753bb3](https://github.com/maxgfr/ultrastock/commit/e753bb3464b6f0020b57b6c879fd1ed4e5b590f5))

## [1.12.44](https://github.com/maxgfr/ultrastock/compare/v1.12.43...v1.12.44) (2026-11-11)


### Bug Fixes

* **tax:** a Coinbase convert is not a taxable disposal in France ([fb60a34](https://github.com/maxgfr/ultrastock/commit/fb60a34cc9283ec056dd488deda63a4a1d441527))

## [1.12.43](https://github.com/maxgfr/ultrastock/compare/v1.12.42...v1.12.43) (2026-11-11)


### Bug Fixes

* **router:** ask Kraken and Coinbase for the USD pair the user wrote ([bbf0fb9](https://github.com/maxgfr/ultrastock/commit/bbf0fb922024a1d5e288d0e1c142ea2f68a13082))

## [1.12.42](https://github.com/maxgfr/ultrastock/compare/v1.12.41...v1.12.42) (2026-11-11)


### Bug Fixes

* **valuation:** bring the price to the filing's currency before any ratio ([2e2ff5a](https://github.com/maxgfr/ultrastock/commit/2e2ff5a511ffe14fe542aa9ed7fc6551d8f2d4a8))

## [1.12.41](https://github.com/maxgfr/ultrastock/compare/v1.12.40...v1.12.41) (2026-11-11)


### Bug Fixes

* **sec:** count an amended Form 4 once and joint filers as one buyer ([c9678eb](https://github.com/maxgfr/ultrastock/commit/c9678eb18014516deb495501af46406fc04f0195))

## [1.12.40](https://github.com/maxgfr/ultrastock/compare/v1.12.39...v1.12.40) (2026-11-11)


### Bug Fixes

* **fallback:** report a crashed reader as a defect, not as an outage ([c0abf51](https://github.com/maxgfr/ultrastock/commit/c0abf51b4c83e8fcdea71d8502813e5cc91ed880))

## [1.12.39](https://github.com/maxgfr/ultrastock/compare/v1.12.38...v1.12.39) (2026-11-10)


### Bug Fixes

* **live:** "not found at the venue" no longer frees a ticket on its own ([45bca79](https://github.com/maxgfr/ultrastock/commit/45bca7959e9534f197caa98495216347ee88cd1b))

## [1.12.38](https://github.com/maxgfr/ultrastock/compare/v1.12.37...v1.12.38) (2026-11-10)


### Bug Fixes

* **live:** bind an approval code to the venue, the environment and the venue symbol ([ba0195a](https://github.com/maxgfr/ultrastock/commit/ba0195a426bcb2c225cfeeb7bc0891160c1984da))

## [1.12.37](https://github.com/maxgfr/ultrastock/compare/v1.12.36...v1.12.37) (2026-11-10)


### Performance Improvements

* **macro:** ask for independent pages together, read them in the same order ([c990463](https://github.com/maxgfr/ultrastock/commit/c99046310fbef8bc0c03678ef80a2af98ec3d69c))

## [1.12.36](https://github.com/maxgfr/ultrastock/compare/v1.12.35...v1.12.36) (2026-11-10)


### Performance Improvements

* **events:** keep the electoral calendar of a year that is over ([71ecc59](https://github.com/maxgfr/ultrastock/commit/71ecc59f6571317f6cd2a7cf0b515b7ccc50d8c4))

## [1.12.35](https://github.com/maxgfr/ultrastock/compare/v1.12.34...v1.12.35) (2026-11-10)


### Performance Improvements

* **tax:** read the ledger once for the crypto portfolio values of a report ([11ebea3](https://github.com/maxgfr/ultrastock/commit/11ebea3a84c39596eb5952b490dfb16e906e003f))

## [1.12.34](https://github.com/maxgfr/ultrastock/compare/v1.12.33...v1.12.34) (2026-11-10)


### Performance Improvements

* **calendar:** work out a market's holidays once per year, not once per day asked ([d1e009e](https://github.com/maxgfr/ultrastock/commit/d1e009e3c23136d11c7aa88b850806042734deba))

## [1.12.33](https://github.com/maxgfr/ultrastock/compare/v1.12.32...v1.12.33) (2026-11-10)


### Performance Improvements

* **backtest:** compute each indicator once per series across a sweep's variants ([48f7ff0](https://github.com/maxgfr/ultrastock/commit/48f7ff0b517fbcac6057578bdd691e420fff6535))

## [1.12.32](https://github.com/maxgfr/ultrastock/compare/v1.12.31...v1.12.32) (2026-11-10)


### Performance Improvements

* **net:** send the same GET once per command ([ce42157](https://github.com/maxgfr/ultrastock/commit/ce421575d085ce934dbd5551bdae20868ee61495))

## [1.12.31](https://github.com/maxgfr/ultrastock/compare/v1.12.30...v1.12.31) (2026-11-10)


### Bug Fixes

* **evidence:** give each of several commands writing one run an id of its own ([50d9db7](https://github.com/maxgfr/ultrastock/commit/50d9db749cbba24a512af756d8ea83ee71567050))

## [1.12.30](https://github.com/maxgfr/ultrastock/compare/v1.12.29...v1.12.30) (2026-11-10)


### Bug Fixes

* **crypto:** keep the funding when a Binance statistics endpoint refuses ([c995c9c](https://github.com/maxgfr/ultrastock/commit/c995c9c7b7ab096f702edad242756c9dcf5b606a))

## [1.12.29](https://github.com/maxgfr/ultrastock/compare/v1.12.28...v1.12.29) (2026-11-10)


### Bug Fixes

* **crible:** a misbehaving crible server ends in an error, not a crash or a two-minute wait ([d563909](https://github.com/maxgfr/ultrastock/commit/d563909b6bafbd3fa4c9f80299cb19d8ede6cf0a))

## [1.12.28](https://github.com/maxgfr/ultrastock/compare/v1.12.27...v1.12.28) (2026-11-10)


### Bug Fixes

* **lock:** recover a lock when the recovery itself was interrupted ([00b3491](https://github.com/maxgfr/ultrastock/commit/00b3491d04ecac597c90d8b643119348f12f6423))

## [1.12.27](https://github.com/maxgfr/ultrastock/compare/v1.12.26...v1.12.27) (2026-11-10)


### Bug Fixes

* **events:** end an election span that crosses New Year in the next year ([de6ef98](https://github.com/maxgfr/ultrastock/commit/de6ef981f8b7e5785d354a647b4ed1f5f7493e76))

## [1.12.26](https://github.com/maxgfr/ultrastock/compare/v1.12.25...v1.12.26) (2026-11-10)


### Bug Fixes

* **quote:** leave out a change that cannot be computed, instead of losing the quote ([da3ddb4](https://github.com/maxgfr/ultrastock/commit/da3ddb4f27292f07b76ad746ad42b31c79ffed2c))

## [1.12.25](https://github.com/maxgfr/ultrastock/compare/v1.12.24...v1.12.25) (2026-11-10)


### Bug Fixes

* **tax:** flag French crypto gains computed after a disposal of unknown portfolio value ([3f24e98](https://github.com/maxgfr/ultrastock/commit/3f24e98b98cc5380afc65292be061d5bcc916de5))

## [1.12.24](https://github.com/maxgfr/ultrastock/compare/v1.12.23...v1.12.24) (2026-11-10)


### Bug Fixes

* **tax:** do not stop the French report on a row quoted in another crypto-asset ([3620834](https://github.com/maxgfr/ultrastock/commit/36208341148ff3e3ff657bce41c0bbb50a1b5218))

## [1.12.23](https://github.com/maxgfr/ultrastock/compare/v1.12.22...v1.12.23) (2026-11-10)


### Bug Fixes

* **tax:** judge a US dividend's holding period on the shares still held ([a0cab4e](https://github.com/maxgfr/ultrastock/commit/a0cab4e776bc70a1de2a971d3e99004558c3ef7e))

## [1.12.22](https://github.com/maxgfr/ultrastock/compare/v1.12.21...v1.12.22) (2026-11-10)


### Bug Fixes

* **tax:** a refund of tax withheld comes off the withholding, it is not added to it ([f5916ed](https://github.com/maxgfr/ultrastock/commit/f5916ed6d471cf7bac79656d1ee226ebc81ad3d1))

## [1.12.21](https://github.com/maxgfr/ultrastock/compare/v1.12.20...v1.12.21) (2026-11-10)


### Bug Fixes

* **tax:** replay a day's trades in the order of their time ([3888ec5](https://github.com/maxgfr/ultrastock/commit/3888ec5cf8ca549eeeb328e0ea99769bd4074118))

## [1.12.20](https://github.com/maxgfr/ultrastock/compare/v1.12.19...v1.12.20) (2026-11-10)


### Bug Fixes

* **journal:** settle a decision once its last session is over, not on the day it ends ([58098d2](https://github.com/maxgfr/ultrastock/commit/58098d205f7afe92858376c032bf6e93268909a3))

## [1.12.19](https://github.com/maxgfr/ultrastock/compare/v1.12.18...v1.12.19) (2026-11-10)


### Bug Fixes

* **backtest:** look back whole calendar months in dual momentum ([9d36f0c](https://github.com/maxgfr/ultrastock/commit/9d36f0cd222ffa96087c49999ef0552ccd3e1dba))

## [1.12.18](https://github.com/maxgfr/ultrastock/compare/v1.12.17...v1.12.18) (2026-11-10)


### Bug Fixes

* **backtest:** count the exit itself in a trade's adverse and favourable excursions ([90836d5](https://github.com/maxgfr/ultrastock/commit/90836d588730b45e68bff0668e123ae665f5bd68))

## [1.12.17](https://github.com/maxgfr/ultrastock/compare/v1.12.16...v1.12.17) (2026-11-10)


### Bug Fixes

* **backtest:** annualise intraday bars of a listed security by the bars in a session ([5d9d6d7](https://github.com/maxgfr/ultrastock/commit/5d9d6d7f9b301f3f3abec3a031d1641e170f7e83))

## [1.12.16](https://github.com/maxgfr/ultrastock/compare/v1.12.15...v1.12.16) (2026-11-10)


### Bug Fixes

* **sizing:** do not drop a lot the limits allow to a binary rounding error ([727fed6](https://github.com/maxgfr/ultrastock/commit/727fed6b5d2ab4a41996cfe4af8517b8c3700c35))

## [1.12.15](https://github.com/maxgfr/ultrastock/compare/v1.12.14...v1.12.15) (2026-11-10)


### Bug Fixes

* **crypto:** say when a history stops at the page cap, short of the window ([37bfb24](https://github.com/maxgfr/ultrastock/commit/37bfb2484a8cbacac8cae92c9ca7533739fe47a2))

## [1.12.14](https://github.com/maxgfr/ultrastock/compare/v1.12.13...v1.12.14) (2026-11-10)


### Bug Fixes

* **net:** a response cut at the size cap is a failed read, not an answer ([d962113](https://github.com/maxgfr/ultrastock/commit/d962113d4c71c3c19f5428bea5df377bf587db1c))

## [1.12.13](https://github.com/maxgfr/ultrastock/compare/v1.12.12...v1.12.13) (2026-11-10)


### Bug Fixes

* **analyze:** keep the instrument's own statistics and its benchmark when it has peers ([4184d36](https://github.com/maxgfr/ultrastock/commit/4184d36d42f992ba6b732bbab6fcd5326c6f187e))

## [1.12.12](https://github.com/maxgfr/ultrastock/compare/v1.12.11...v1.12.12) (2026-11-10)


### Bug Fixes

* **research:** read a PDF served from a URL that does not look like one ([d35e535](https://github.com/maxgfr/ultrastock/commit/d35e535df4c068323f3aeb4cede4286d80bb283f))

## [1.12.11](https://github.com/maxgfr/ultrastock/compare/v1.12.10...v1.12.11) (2026-11-10)


### Bug Fixes

* **check:** refuse a minus sign written on a figure the evidence holds as positive ([52e2fdd](https://github.com/maxgfr/ultrastock/commit/52e2fddfcc56733134e227592c1ded0376e7544d))

## [1.12.10](https://github.com/maxgfr/ultrastock/compare/v1.12.9...v1.12.10) (2026-11-10)


### Bug Fixes

* **untrusted:** keep a headline's link and label inside the external-text fence ([23b681e](https://github.com/maxgfr/ultrastock/commit/23b681e4baef0a7c6052e7f9aaeab1b3939beba8))

## [1.12.9](https://github.com/maxgfr/ultrastock/compare/v1.12.8...v1.12.9) (2026-11-10)


### Bug Fixes

* **report:** link an evidence source only to an http(s) address ([30327a2](https://github.com/maxgfr/ultrastock/commit/30327a20a1f8d00a371daa3ba9672709b758d139))

## [1.12.8](https://github.com/maxgfr/ultrastock/compare/v1.12.7...v1.12.8) (2026-11-10)


### Bug Fixes

* **record:** keep API keys out of recorded fixtures ([e6fd1d7](https://github.com/maxgfr/ultrastock/commit/e6fd1d7e1556bc7a3f02cccbc023ab8eb748e9d6))

## [1.12.7](https://github.com/maxgfr/ultrastock/compare/v1.12.6...v1.12.7) (2026-11-10)


### Bug Fixes

* **research:** never follow a link into a private network ([94407f5](https://github.com/maxgfr/ultrastock/commit/94407f54c7cc0c7c7f92b8cd70707502c7634ffb))

## [1.12.6](https://github.com/maxgfr/ultrastock/compare/v1.12.5...v1.12.6) (2026-11-10)


### Bug Fixes

* **alerts:** match a webhook to its allowlist entry by origin and path ([8b15d73](https://github.com/maxgfr/ultrastock/commit/8b15d73f6ab995708b5a32e2ab8eb4e7eae0e92f))

## [1.12.5](https://github.com/maxgfr/ultrastock/compare/v1.12.4...v1.12.5) (2026-11-10)


### Bug Fixes

* **breaker:** read a venue fill's date as UTC, and keep realised results finite ([8026289](https://github.com/maxgfr/ultrastock/commit/8026289dc9baa5f1ffc3ba96f16d4fba167ab11a))

## [1.12.4](https://github.com/maxgfr/ultrastock/compare/v1.12.3...v1.12.4) (2026-11-10)


### Bug Fixes

* **gate:** count orders working at a venue, and at other venues, as pending ([69957f6](https://github.com/maxgfr/ultrastock/commit/69957f6617d2b5f8a9173699f68583911980e52c))

## [1.12.3](https://github.com/maxgfr/ultrastock/compare/v1.12.2...v1.12.3) (2026-11-10)


### Bug Fixes

* **paper:** one paper execution at a time, so a ticket cannot fill twice ([d7fb944](https://github.com/maxgfr/ultrastock/commit/d7fb94491f20cddeb0b8d181bf086aa0a236c679))

## [1.12.2](https://github.com/maxgfr/ultrastock/compare/v1.12.1...v1.12.2) (2026-11-10)


### Bug Fixes

* **live:** follow an order where it went, and let only the venue free a ticket ([baebd49](https://github.com/maxgfr/ultrastock/commit/baebd49d4459055c30ee4daa9239e50d399053cc))

## [1.12.1](https://github.com/maxgfr/ultrastock/compare/v1.12.0...v1.12.1) (2026-11-06)


### Bug Fixes

* **kalshi:** flag a mid that rests on an empty book ([e661b84](https://github.com/maxgfr/ultrastock/commit/e661b8414508b05bb028a49c383ae0ca044c725b))

# [1.12.0](https://github.com/maxgfr/ultrastock/compare/v1.11.0...v1.12.0) (2026-11-06)


### Features

* **funds:** price unlisted funds at their NAV and read their charges (FT) ([3b382d4](https://github.com/maxgfr/ultrastock/commit/3b382d431b88bd7d2f7b77bac952869a08174e84))
* **portfolio:** --max-weight caps a position for one optimize run ([4934d19](https://github.com/maxgfr/ultrastock/commit/4934d1967c8c690d4da82b0cf4987ed3e69b068b))
* **rates:** add euro-area 10-year sovereign yields and their spreads over the Bund ([74b9b51](https://github.com/maxgfr/ultrastock/commit/74b9b51051cead0385b485d03aa45bceaa9f0c0f))

# [1.11.0](https://github.com/maxgfr/ultrastock/compare/v1.10.0...v1.11.0) (2026-11-04)


### Features

* **crible:** run a Homebrew crible of the pinned version instead of uvx ([45e0eea](https://github.com/maxgfr/ultrastock/commit/45e0eea2aff13ef5217ce6ab36aa2ac6ed40a845)), closes [#62](https://github.com/maxgfr/ultrastock/issues/62)

# [1.10.0](https://github.com/maxgfr/ultrastock/compare/v1.9.2...v1.10.0) (2026-11-04)


### Features

* **catalysts:** what past results did to the stock, beside the implied move ([e200d45](https://github.com/maxgfr/ultrastock/commit/e200d4584bf902c6cd5645b07eaebd7b155d8939))
* **peers:** place the company in its whole peer group through crible stats ([3d9f751](https://github.com/maxgfr/ultrastock/commit/3d9f7516a202e42770729e39bba28de163efca00))
* **regime:** the high-yield and investment-grade spreads as context in the US regime ([1a2f192](https://github.com/maxgfr/ultrastock/commit/1a2f192fce937a88fca38b4bd431386a44001a10)), closes [hi#yield](https://github.com/hi/issues/yield)
* **social:** retail attention per name, and a news pulse of coverage and tone ([5b0fc71](https://github.com/maxgfr/ultrastock/commit/5b0fc71c1e49dcdb0222665d1ca81286bc265fa8))

## [1.9.2](https://github.com/maxgfr/ultrastock/compare/v1.9.1...v1.9.2) (2026-11-03)


### Bug Fixes

* **check:** read decimals longer than three digits whole ([06e953f](https://github.com/maxgfr/ultrastock/commit/06e953fc307012c118e36cf47e893d813df05f4e))

## [1.9.1](https://github.com/maxgfr/ultrastock/compare/v1.9.0...v1.9.1) (2026-10-30)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([1f40a10](https://github.com/maxgfr/ultrastock/commit/1f40a1003c8bcb64be93cdde2746e256b5e64e2a))

# [1.9.0](https://github.com/maxgfr/ultrastock/compare/v1.8.0...v1.9.0) (2026-10-28)


### Features

* **morning:** confirm results dates on the web, check dates, headlines in the brief ([07a45d8](https://github.com/maxgfr/ultrastock/commit/07a45d8765bc6cfe765675a89284e325d4760699)), closes [#54](https://github.com/maxgfr/ultrastock/issues/54)

# [1.8.0](https://github.com/maxgfr/ultrastock/compare/v1.7.0...v1.8.0) (2026-10-28)


### Features

* **morning:** the brief that starts the day, and a watchlist ([faf7aa6](https://github.com/maxgfr/ultrastock/commit/faf7aa675f35bde9c6fdd94ba48b16a29fed74ce)), closes [hi#impact](https://github.com/hi/issues/impact) [#52](https://github.com/maxgfr/ultrastock/issues/52)

# [1.7.0](https://github.com/maxgfr/ultrastock/compare/v1.6.0...v1.7.0) (2026-10-27)


### Bug Fixes

* **events:** a line with no close since the event has an unknown move, not zero ([2757aec](https://github.com/maxgfr/ultrastock/commit/2757aec41d3948895c3d186dd6dd1ed7dc0ecf3c))
* **research:** the question's key terms leave out the subject's name, which leads every query already ([43791fc](https://github.com/maxgfr/ultrastock/commit/43791fc83a5a3b05fc400569d91c84fd8d1dcf7f))


### Features

* **crible:** warn when the local dataset is stale, never download unasked ([7cc9fef](https://github.com/maxgfr/ultrastock/commit/7cc9fef30e962aaea23b6022fcdb0353fd7f718c))
* **prices:** price the rest of the world through Yahoo ([946abce](https://github.com/maxgfr/ultrastock/commit/946abcea649b7979b6c21fdf743eb1d25ef09c27))
* **research:** an angle-driven second round, and tagged subjects in one run ([5386205](https://github.com/maxgfr/ultrastock/commit/5386205f74e88c26c457fac73da36d202bc82d2a))
* **value:** --research-with claude|codex researches the top names in the run ([913c05c](https://github.com/maxgfr/ultrastock/commit/913c05c9ca8ca8f5793aea464a87a8a3501d1e88))

# [1.6.0](https://github.com/maxgfr/ultrastock/compare/v1.5.0...v1.6.0) (2026-10-27)


### Features

* research --search-with ccs — the delegated search on the user's API key ([ec47bf6](https://github.com/maxgfr/ultrastock/commit/ec47bf6107cd4f138e102f155c5bd20a969fc582)), closes [#49](https://github.com/maxgfr/ultrastock/issues/49)

# [1.5.0](https://github.com/maxgfr/ultrastock/compare/v1.4.0...v1.5.0) (2026-10-27)


### Features

* **portfolio:** opt-in local SQLite store — ledger backend, daily snapshots, holdings news ([1a05ff3](https://github.com/maxgfr/ultrastock/commit/1a05ff3a6a83501d96e571a2db5ceece30ec5283)), closes [#45](https://github.com/maxgfr/ultrastock/issues/45)

# [1.4.0](https://github.com/maxgfr/ultrastock/compare/v1.3.0...v1.4.0) (2026-10-27)


### Features

* market-moving events ahead of time and their impact on the book ([9dcb546](https://github.com/maxgfr/ultrastock/commit/9dcb546909002e6cacaf13ed33fda7b0749a63fe)), closes [#46](https://github.com/maxgfr/ultrastock/issues/46)

# [1.3.0](https://github.com/maxgfr/ultrastock/compare/v1.2.0...v1.3.0) (2026-10-26)


### Bug Fixes

* etf propose keeps funds launched a year ago, and a stale fixture fails loudly ([a44408f](https://github.com/maxgfr/ultrastock/commit/a44408fa0674131f63837e56fdeb5ffeb06290f6))


### Features

* ETF catalogue browsing and etf propose ([dd8ff78](https://github.com/maxgfr/ultrastock/commit/dd8ff782bfe48d25e577ec18ef1d3806df284478)), closes [#41](https://github.com/maxgfr/ultrastock/issues/41)

# [1.2.0](https://github.com/maxgfr/ultrastock/compare/v1.1.0...v1.2.0) (2026-10-26)


### Features

* research search lanes — delegated claude/codex web search, engine cascade, page rescue, linked reports ([ec32331](https://github.com/maxgfr/ultrastock/commit/ec32331345f947542aa29f8c429590fd677382a5)), closes [#40](https://github.com/maxgfr/ultrastock/issues/40)

# [1.1.0](https://github.com/maxgfr/ultrastock/compare/v1.0.3...v1.1.0) (2026-10-26)


### Bug Fixes

* consult crible for an ETF's top holdings while replaying a fixture ([2a4f604](https://github.com/maxgfr/ultrastock/commit/2a4f604ee12b22bf85df955dd8d31e4a25a345dc))
* crible counts as available while replaying a fixture ([b769238](https://github.com/maxgfr/ultrastock/commit/b76923839a2615bc798547a6411926acbb830f9d))


### Features

* analyze --depth full ([63a652d](https://github.com/maxgfr/ultrastock/commit/63a652d2fd0dcafd043e57e743486c775a00ffb5)), closes [#31](https://github.com/maxgfr/ultrastock/issues/31)
* ETFs — ETF.md slice, etf compare/overlap/find, PRIIPs domicile ([9476b87](https://github.com/maxgfr/ultrastock/commit/9476b87a341d1aab45187f9bb8363e57effc4959)), closes [#29](https://github.com/maxgfr/ultrastock/issues/29)
* research layer — web sources compiled into document evidence, checked figure by figure ([17789ab](https://github.com/maxgfr/ultrastock/commit/17789ab341645a2ab51c70f6ec1088927a299346)), closes [#28](https://github.com/maxgfr/ultrastock/issues/28)
* skill routing, MCP tools and evals for research, value, ETF and full depth ([c1c11a1](https://github.com/maxgfr/ultrastock/commit/c1c11a1d7fe7c63636dc11e0b0cfbac05b615329)), closes [#32](https://github.com/maxgfr/ultrastock/issues/32)
* value search — styles, anti-trap gates, sector percentiles, VALUE.md ([646a5d6](https://github.com/maxgfr/ultrastock/commit/646a5d600e88d57c3cfbc82e3c313143a01781e4))

## [1.0.3](https://github.com/maxgfr/ultrastock/compare/v1.0.2...v1.0.3) (2026-10-26)


### Bug Fixes

* repin webindex 1.36.0 and crible 0.16.0 ([#33](https://github.com/maxgfr/ultrastock/issues/33)) ([fa4a8d2](https://github.com/maxgfr/ultrastock/commit/fa4a8d2a809c8d1150730b3e94ce39221a9f21c0)), closes [#27](https://github.com/maxgfr/ultrastock/issues/27)

## [1.0.2](https://github.com/maxgfr/ultrastock/compare/v1.0.1...v1.0.2) (2026-10-26)


### Bug Fixes

* issuers not listings in crible screens, ticket re-checks, tax FX range, US-only refusals ([e4ca76d](https://github.com/maxgfr/ultrastock/commit/e4ca76df8236242b4f023c01332f3d2116f47b28)), closes [#24](https://github.com/maxgfr/ultrastock/issues/24)

## [1.0.1](https://github.com/maxgfr/ultrastock/compare/v1.0.0...v1.0.1) (2026-10-25)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([032bba8](https://github.com/maxgfr/ultrastock/commit/032bba80f34536bf94c574026e38407b912b12d3))

# [1.0.0](https://github.com/maxgfr/ultrastock/compare/v0.10.0...v1.0.0) (2026-10-24)


* feat!: ultrastock 1.0 — the stable command, evidence and safety contract ([2a2bdd2](https://github.com/maxgfr/ultrastock/commit/2a2bdd25c667373fceed996822128e18dc1f6f59))


### BREAKING CHANGES

* from 1.0 the public surface follows semantic versioning — the commands and flags of `ultrastock --help`, the exit codes (0 done, 1 failed or refused, 2 bad invocation), the evidence register (`evidence.json`: ids, keys, provenance), the decision schema, the ledger and ticket formats under ULTRASTOCK_HOME, and the MCP tool names. A change to any of them is a major release.

# [0.10.0](https://github.com/maxgfr/ultrastock/compare/v0.9.0...v0.10.0) (2026-10-24)


### Features

* **mcp:** the commands as MCP tools (read-only plus ticket creation; HTTP on 127.0.0.1 with a mandatory bearer); command maturity in doctor; guard evals; README and DOCUMENTATION for v1 ([e3a4a10](https://github.com/maxgfr/ultrastock/commit/e3a4a10fb2e6b6f0341188ef9530a8ebd4c76de8))

# [0.9.0](https://github.com/maxgfr/ultrastock/compare/v0.8.0...v0.9.0) (2026-10-24)


### Bug Fixes

* **secrets:** do not shadow the engine's envName ([5c20bb5](https://github.com/maxgfr/ultrastock/commit/5c20bb50612f7a6b0dd44c3c928d19f778d92ac0))


### Features

* **brokers:** Binance, Kraken, Coinbase and IBKR live adapters — one signed request per order, unknown on timeout, credentials scrubbed, pinned TLS for the IBKR gateway ([6300d88](https://github.com/maxgfr/ultrastock/commit/6300d88597803cf9f68fbff7e622d7b942599cea))
* **broker:** the broker command — status, setup, balances, preview, approval codes, submit, reconcile, cancel, ratcheted limits and panic; Kalshi live on the V2 order API, refused where the jurisdiction does not allow it; UUID client order ids; the live-execution reference ([b7653f2](https://github.com/maxgfr/ultrastock/commit/b7653f2e819ea6b60ac4d40a7111668cc8f0f4ca))
* **live:** the live safety core — keychain credentials, out-of-band approval codes bound to the order, ratcheted limits by experience tier, every precondition named, one request per approval with unknown → reconcile ([078988b](https://github.com/maxgfr/ultrastock/commit/078988b2056c364de6d2d6181b352ba72d404f3b))
* **predict:** paper tickets for Kalshi contracts — book walk with the taker fee, the stake as the risk, venues blocked for the jurisdiction refused even on paper and unverified ones paper only ([b5d604e](https://github.com/maxgfr/ultrastock/commit/b5d604e6220dbf2c460f523c1d7022ed3a0fe6bd))

# [0.8.0](https://github.com/maxgfr/ultrastock/compare/v0.7.0...v0.8.0) (2026-10-24)


### Features

* **tax:** parameterised tax engine with French and US regimes ([42a6a9a](https://github.com/maxgfr/ultrastock/commit/42a6a9a0c01a1b9ee527de350fe218df03f61207))

# [0.7.0](https://github.com/maxgfr/ultrastock/compare/v0.6.0...v0.7.0) (2026-10-24)


### Features

* **backtest:** declarative strategies ported from ai-strategy-backtester with next-open fills, gapped stops and taker/maker fees; walk-forward, CPCV, PBO, Monte Carlo, sweeps, cost stress and a PASS/REVISE/REJECT review; allocation backtests; decision-quality replay; backtest and strategy commands ([29ce69c](https://github.com/maxgfr/ultrastock/commit/29ce69c88b9cbdb60d047a90af437291990de18b))
* **backtest:** wire backtest and strategy into the CLI; skill routing and the backtesting reference ([cc08ba1](https://github.com/maxgfr/ultrastock/commit/cc08ba1da17d0e89e6088e1e3599a9d6ded949c2))

# [0.6.0](https://github.com/maxgfr/ultrastock/compare/v0.5.0...v0.6.0) (2026-10-24)


### Features

* **journal:** decisions settled at +5/+20/+60 sessions with alpha and hit rates, theses with a life cycle and review dates, post-trade reviews in R (plan first, then outcome), digest, lessons and source imports; edge-triggered alerts (expressions, 8-Ks, stops) with safe notification channels; decide, journal, knowledge and watch commands ([5e4ef82](https://github.com/maxgfr/ultrastock/commit/5e4ef82caddbbabc908216340683318f336869e2)), closes [#6](https://github.com/maxgfr/ultrastock/issues/6)
* **journal:** lessons and open theses in the analysis brief; skill docs for decide, journal, theses, knowledge and alerts ([dce9e87](https://github.com/maxgfr/ultrastock/commit/dce9e87230a0c44d4498cae50e67f156edce6efd))

# [0.5.0](https://github.com/maxgfr/ultrastock/compare/v0.4.0...v0.5.0) (2026-10-24)


### Features

* **analyze:** multi-perspective analyze — slices, portfolio context, profile and jurisdiction, past decisions, delta and the debate runbook; ESEF issuer-extension capex and weighted share counts; skill docs for portfolio, plan, tickets and paper ([322f29c](https://github.com/maxgfr/ultrastock/commit/322f29c29dd6bc2c257212d3ddcb1af6afd39e58))
* **portfolio:** import broker statements into the ledger — IBKR Flex (XML, CSV, header/trailer, Activity Statement), Binance, Kraken, Coinbase and a column-mapped generic CSV with FR/EN formats; dry run, dedupe by content id, replay check ([2b9ba79](https://github.com/maxgfr/ultrastock/commit/2b9ba79932a188fedaef1fa02e652df9295e8040))
* **portfolio:** risk, stress, optimize, rebalance, location, look-through, income and goals analytics on the ledger's books ([0697809](https://github.com/maxgfr/ultrastock/commit/0697809800ae74cc8386352c2739f8bf501c77f5))
* **portfolio:** wire portfolio import into the CLI ([edb83a0](https://github.com/maxgfr/ultrastock/commit/edb83a0e842cc18765c9efdc86bf096ff9b8eb87))
* **portfolio:** wire risk, stress, optimize, rebalance, location, lookthrough, income and goals ([3a29b15](https://github.com/maxgfr/ultrastock/commit/3a29b1533bcc80f30b1a4afb13d0f09a3aa0eb29))
* **trading:** append-only ledger (PMP and FIFO cost bases, splits, dividends, cash, valuation, XIRR), deterministic risk gate with codes and fingerprints, circuit breaker with graduated drawdown sizing and cooling-off ([273c6f1](https://github.com/maxgfr/ultrastock/commit/273c6f1da7e4cab474d757f9422084ece4de507e)), closes [#5](https://github.com/maxgfr/ultrastock/issues/5)
* **trading:** tickets with fingerprints and an fsync'd audit trail, paper engine (order-book walk for crypto, slippage and fees, working limits swept against later bars), gate context from ledger, quotes and ECB rates, plan → trade context, readiness; portfolio, plan, ticket and paper commands ([1d0bbd8](https://github.com/maxgfr/ultrastock/commit/1d0bbd89bac1a64ab26e0c2c1b3bedd5b6b1a1db)), closes [#5](https://github.com/maxgfr/ultrastock/issues/5)

# [0.4.0](https://github.com/maxgfr/ultrastock/compare/v0.3.0...v0.4.0) (2026-10-24)


### Features

* **analyze:** typed decision schema with validation and journal entry, run-to-run delta, self-contained HTML report with linked evidence and an SVG price chart ([686bceb](https://github.com/maxgfr/ultrastock/commit/686bcebec69fda0ffee992ee322bbc675d37a421)), closes [#4](https://github.com/maxgfr/ultrastock/issues/4)
* **report:** report command — the checked answer, the decision, the debate notes and a price chart as one page; analyze keeps the year of bars for it ([4201f8d](https://github.com/maxgfr/ultrastock/commit/4201f8d8eac08f578b01143afd35ad624189b1c5))

# [0.3.0](https://github.com/maxgfr/ultrastock/compare/v0.2.0...v0.3.0) (2026-10-24)


### Features

* **analytics:** chart patterns — pivots, support/resistance, trend template, VCP, Darvas, gaps, breakouts ([bd2db3e](https://github.com/maxgfr/ultrastock/commit/bd2db3e04c635082f1af5fc54f309503e6ae0f6a))
* **analytics:** fundamental scores and valuation — Piotroski, Altman Z/Z'', Beneish M with reasons; quality metrics (ROIC, FCF after SBC, accruals, dividend cover); multiples (Graham, magic formula, PEG); DCF, reverse DCF, Gordon, residual income, CAPM, WACC, scenarios ([cec3424](https://github.com/maxgfr/ultrastock/commit/cec34248b5c88991c6a65ddb922ccfa2fbaef96b)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* **analytics:** indicator library with a by-name registry ([7c21c76](https://github.com/maxgfr/ultrastock/commit/7c21c7639f233a3629cd728203587765f2acb66a))
* **analytics:** market regime — intermarket ratio and trend signals, O'Neil distribution days and follow-through state machine, VIX term structure, contrarian sentiment, exposure coach and crypto regime scores with open weights ([9a6e911](https://github.com/maxgfr/ultrastock/commit/9a6e911794baa1971ebd3a00ff0e1887b0e12ec2)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* **analytics:** market regime, sector rotation and catalyst timeline commands ([99c8c70](https://github.com/maxgfr/ultrastock/commit/99c8c70594cd8d643a431808b8a9a27c6980846a)), closes [hi#impact](https://github.com/hi/issues/impact)
* **analytics:** option mathematics — Black-Scholes-Merton Greeks, implied volatility, American binomial, multi-leg payoffs and P&L matrix, expected move, max pain, gamma exposure, skew, IV rank, unusual activity ([1ae35b8](https://github.com/maxgfr/ultrastock/commit/1ae35b8e70275acba3e9460b4737038f7f5f4b72)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* **analytics:** portfolio construction (sample and Ledoit-Wolf covariance, minimum variance, max Sharpe, risk parity, HRP, Black-Litterman, band rebalancing with cash-flow steering) and position sizing (risk-based with caps, liquidity, lots; Kelly and binary Kelly, vol targeting, expectancy) ([be635da](https://github.com/maxgfr/ultrastock/commit/be635da5a57e65c8a52dd56a4c1cbf6950048c82)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* **analytics:** quant commands — options-analysis, stats, crypto-analysis, predict-analysis ([d463a80](https://github.com/maxgfr/ultrastock/commit/d463a80b3dc35e0fc4d07709763cab91f6acf069))
* **analytics:** screen — TradingView presets over one market or merged Europe, crible presets and DSL, builtin technical screens on index universes ([ae07182](https://github.com/maxgfr/ultrastock/commit/ae07182f9e884fde048dc782b02972b560327a3c))
* **analytics:** statistics and performance library — moments, OLS with Newey-West, GARCH(1,1), range volatility, ADF, Hurst, half-life, Engle-Granger, two-state HMM, CUSUM, VaR/CVaR/Cornish-Fisher, probabilistic and deflated Sharpe ([7ddd624](https://github.com/maxgfr/ultrastock/commit/7ddd6247a99375f8ff7e43956a65256786f93313)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* **analytics:** valuation — scores with components, quality, multiples, CAPM cost of equity, three-scenario DCF, reverse DCF, margin of safety; statements from filings with crible gap-filling ([5623a83](https://github.com/maxgfr/ultrastock/commit/5623a839d84386fa24e3eae92da2b6624ef3aa39)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* options-analysis, stats, crypto-analysis and predict-analysis commands; Kalshi taker fee modelled by default ([d17f0ae](https://github.com/maxgfr/ultrastock/commit/d17f0ae674dd987233a76fbd2655b77a471bc02d)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)
* **regime:** wire regime, sectors and catalysts; read Nasdaq economic times as New York time ([ef1383c](https://github.com/maxgfr/ultrastock/commit/ef1383c75d9c587407618ec6b586090dcb220212))
* **screen:** wire the screen command into the CLI ([f3155f7](https://github.com/maxgfr/ultrastock/commit/f3155f7bbc1edb31f7bf70076faaf645ff63ba36))
* technicals command — full indicator panel, relative strength, Minervini trend template, VCP, support/resistance, gaps, breakouts, candlesticks and a reasoned bullish score ([3d76186](https://github.com/maxgfr/ultrastock/commit/3d761863f849932fb86755cd02a70b73fd211f02)), closes [#3](https://github.com/maxgfr/ultrastock/issues/3)

# [0.2.0](https://github.com/maxgfr/ultrastock/compare/v0.1.0...v0.2.0) (2026-10-24)


### Features

* company data commands — resolve, fundamentals (SEC point-in-time, ESEF, crible), filings, insiders (Form 4, AMF), 13F holdings, analyst, short, dividends, congress; doctor checks the SEC contact ([fe09dd7](https://github.com/maxgfr/ultrastock/commit/fe09dd7a9ef1c6f82d975f2312b60cc25916a6f0)), closes [#2](https://github.com/maxgfr/ultrastock/issues/2)
* crible (uvx, MCP company) and binance-historical adapters; doctor reports profile, crible dataset and regulator DNS blocks ([56de407](https://github.com/maxgfr/ultrastock/commit/56de40746793c0307da3e3d5c2d5eef36d17e83e)), closes [#2](https://github.com/maxgfr/ultrastock/issues/2)
* data-layer framework — datasets, fallback chains, profile, suitability, jurisdiction, calendars ([db2af65](https://github.com/maxgfr/ultrastock/commit/db2af653787bbd9fc0eb515bd2c0bf0705db2178)), closes [#2](https://github.com/maxgfr/ultrastock/issues/2)
* macro, rates, fx, cot, sentiment, news and universe commands; calendar econ/earnings/dividends ([228810f](https://github.com/maxgfr/ultrastock/commit/228810f6e62f35bf7b5db963e8742442e7555780)), closes [#2](https://github.com/maxgfr/ultrastock/issues/2)
* price fallback chains (Euronext/Nasdaq → Yahoo, Binance → Kraken → Coinbase), European venues via Yahoo, and options, crypto, predict (jurisdiction-gated) and snapshot commands ([b9b60bb](https://github.com/maxgfr/ultrastock/commit/b9b60bb3c69eacba0a63387c1f9d8485e4813ba9)), closes [#2](https://github.com/maxgfr/ultrastock/issues/2)
* profile, suitability questionnaire, jurisdiction verify (MiCA register, ANJ DNS block) and exchange calendars commands ([efcac81](https://github.com/maxgfr/ultrastock/commit/efcac811b068ea354578ad0f2ca5d2c695e7a917)), closes [#2](https://github.com/maxgfr/ultrastock/issues/2)
* **providers:** CBOE and Deribit option chains ([d028fb2](https://github.com/maxgfr/ultrastock/commit/d028fb2cc46d70725927b333e69c6d1e9c6c0630))
* **providers:** crypto derivatives, market, DeFi and on-chain data ([1a9245b](https://github.com/maxgfr/ultrastock/commit/1a9245bfe5912a021dbd2509b1b085f9d9a8c300))
* **providers:** fundamentals data batch — SEC EDGAR, ESEF/GLEIF, AMF, OpenFIGI, Nasdaq analyst, FINRA, House PTRs ([2e3ff01](https://github.com/maxgfr/ultrastock/commit/2e3ff0147c9679cf09f0aab6c20fe088f8bfdc73))
* **providers:** Kalshi, Manifold and Polymarket prediction markets ([5a95802](https://github.com/maxgfr/ultrastock/commit/5a95802a4e5eff919ac1f35fd9e959c24f9ea12e))
* **providers:** macro, rates, positioning, calendars, sentiment, news and index-universe providers ([540808f](https://github.com/maxgfr/ultrastock/commit/540808f7f243467a1dcb9633f0bb4708f143edd4))
* **providers:** Yahoo, TradingView, Coinbase and Kraken price fallbacks ([076260f](https://github.com/maxgfr/ultrastock/commit/076260f518601edf186e141eb332ec560388b691))

# [0.1.0](https://github.com/maxgfr/ultrastock/compare/v0.0.0...v0.1.0) (2026-10-24)


### Features

* scaffold and vertical slice — cited evidence for Euronext, US and crypto ([#13](https://github.com/maxgfr/ultrastock/issues/13)) ([0b6d517](https://github.com/maxgfr/ultrastock/commit/0b6d517f54d0cebbd65e0ce23c78e7f7826ed1d2)), closes [#1](https://github.com/maxgfr/ultrastock/issues/1)

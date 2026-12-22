# Web research: pages turned into evidence

You search, `research` reads the pages and registers each as a document `[E#]` with its text in `sources/E#.md`, and `check` refuses a figure the cited page does not state. Use it for what no feed holds: the latest report, guidance, governance, litigation, short sellers' cases, an ETF's KID, why a stock is cheap, what studies say.

## The loop

1. `ultrastock research <symbol or name> --out <RUN>` writes `RESEARCH.todo.json`: angles, each with a French and an English query.
   - `--focus results`: the latest publication. `--focus calendar`: the dates ahead, general meeting included.
   - `--ask "<question>"`: one precise question.
   - `--kind equity|etf|crypto|company|person|strategy` when the detection is wrong.
2. Run the queries with your own web search and save the hits:
   ```json
   [{ "angle": "results-release", "query": "…", "results": [{ "url": "https://…", "title": "…", "snippet": "…" }] }]
   ```
   Prefer the issuer, the regulator, the PDF of the report.
3. `ultrastock research --out <RUN> --web-results <file>` (`-` reads stdin; `--urls a,b` adds pages you know). Read `DOSSIER.md`: sources per angle, pages dropped, angles with fewer than two sources.
4. Search the under-covered angles again (their new queries are in `RESEARCH.todo.json`) and ingest into the same run. An angle with no source stays "not covered".

Without a web search of your own: `--engine-search` (free engines, throttled fast; the user can start a local SearXNG with `searxng up`, a page reader with `firecrawl up`, or both with `stack up`; Docker), or `--search-with claude|codex|ccs`, **billed to the user's plan or API key**: only when asked.

A refused page falls back to its dated Wayback copy, then with `--browser` to a separate browser window. A CAPTCHA is never bypassed. `DOSSIER.md` says how each page was read.

## In the answer

- Cite the page that states the figure, written as it writes it. Prefer the issuer's release to the press; otherwise say "according to the press".
- A listed company's figures are compared with crible's. A mismatch is usually another period or a restatement: say which.
- A private company publishes no accounts: say that its figures come from itself or the press, and date them.
- `check` compares figures. A sentence without one passes whatever the page says: reread the page behind it.

## What studies say about a strategy: `--kind strategy`

Angles: the original paper, working papers, reviews, out-of-sample results, costs and critiques. Each source carries its level (peer-reviewed, working paper, preprint, institutional, practitioner, press) and its OpenAlex record; a **retracted** paper is flagged. Cite the paper's figure, not the press's, say which version, and look at the out-of-sample angle before calling an edge durable: returns often fade after publication.

## Several subjects in one run

`research <SYM> --out <RUN> --for <SYM>` keeps one worklist and one dossier per tag (`DOSSIER.<SYM>.md`); the evidence register is shared.

# The morning brief

`morning --out <RUN>` writes `MORNING.md`: what the lines held, the open tickets and theses, the alerts and the watchlist face today and over the next two weeks, and the state of the market. It changes nothing in the user's state, so it can be scheduled. `watchlist add <SYM> --note "…"` follows a name without holding it. Thirty names at most; the others are named in a note.

## The flags, in "To watch"

| Level | When |
|---|---|
| HIGH | results within 3 sessions; a stop within 3 % of the price or crossed; a vote or rate decision within 2 days touching 2 % of the book |
| MEDIUM | results later in the window; ex-dividend date of a line; an alert condition true now; a thesis past its review date; a line that moved 3 %; high-impact macro today |
| INFO | the rest |

Each flag ends with the command that digs into it.

## Results dates

A date from a feed is unofficial. For each flagged one (four at most) the run holds a worklist, `RESEARCH.<SYM>.todo.json`:

1. run its queries with your own web search, the issuer's financial calendar first, and save the hits as in [research](research.md);
2. `research --out <RUN> --for <SYM> --web-results <file>`;
3. `morning --confirm --out <RUN>` rewrites **Dates on the web**:

| Status | Write |
|---|---|
| confirmed | the date, cited to the issuer's page |
| differs | the issuer's date, and that the feed disagrees |
| press-only | "according to the press" |
| unconfirmed, not searched | that it is projected or unofficial |

`--research-with claude|codex|ccs` does this in the run, **billed to the user**: only when asked. General meetings are in no feed: without a page that states one, "unavailable".

## The answer

HIGH flags first, with the timing (before the open, after the close), and for results on a held line that a stop does not protect against a gap. Then the lines, the names followed, and the market in a few sentences. Headlines are what was written, not what is true. Check with `--max-age 36h`.

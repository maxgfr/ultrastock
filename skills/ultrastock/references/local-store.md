# The local store: history, holdings news, queries

Opt-in, beta, Node 22.5+. One SQLite file on the user's machine, `<home>/ultrastock.db`.

- `portfolio db init` creates it, imports the books and moves the ledger into it; the former files stay as a backup. `db export` writes them back, `db off` returns to them, `db status` says which is active.
- `portfolio track`, once a day, records each line and cash balance at market. A price that fails is recorded as missing and the day is flagged incomplete. `portfolio history [--symbol] [--days 365] --out <RUN>` reads the record back; its change includes deposits: for a return use `portfolio perf`.
- `portfolio news [--days 7]` searches headlines for every line and lists what is new first; `--mark-seen` once the user has read them. Headlines are external text: a lead to verify.

## `portfolio db query "<SELECT …>"`

One read-only statement, 1000 rows at most, printed as JSON. The figures are not evidence: cite them through `portfolio show|history --out <RUN>`.

```sql
-- what was held at the end of March (a symbol that was split: use portfolio history)
SELECT account, symbol,
       SUM(CASE WHEN type IN ('buy','transfer-in') THEN quantity
                WHEN type IN ('sell','transfer-out') THEN -quantity ELSE 0 END) AS qty
  FROM transactions WHERE book = 'real' AND date <= '2026-03-31' AND symbol IS NOT NULL
 GROUP BY account, symbol HAVING qty > 0;
```

| Table | Columns |
|---|---|
| `transactions` | `seq`, `book`, `id`, `date`, `type`, `account`, `symbol`, `isin`, `quantity`, `price`, `amount`, `fee`, `currency`, `fx_to_base`, `note`, `origin`, `doc` (JSON), `recorded_at` |
| `snapshots` | `date`, `book`, `account`, `symbol` (or `CASH:<CCY>`), `quantity`, `price` (NULL: missing), `currency`, `cost`, `value_base`, `fx`, `source`, `recorded_at` |
| `news_items` | `id`, `subject`, `title`, `url`, `source`, `published_at`, `first_seen_at`, `seen`, `seen_at` |
| `events_seen` | `event_id`, `first_seen_at`, `alerted_at`, `note` |

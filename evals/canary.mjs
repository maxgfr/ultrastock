// What a failed network case means, decided from what the command said.
//
//   drift        the source answered, twice, and no longer in the shape this skill reads
//   refused      401 or 403: a wall went up, or this address is blocked
//   unreachable  no answer: a timeout, a refused connection, 408, 425, 429, 5xx
//   barred       451: the source may not serve this location by law (Binance, from GitHub's US runners)
//
// Drift is a defect to fix here, and it is red at once. Refused and unreachable
// are printed every time and turn red once they have lasted: a source that moved
// behind a wall must not stay green for ever. Barred says something of where the
// canary runs, not of the source: it is printed, and never red.

/** Runs in a row a source may go without answering. The schedule is weekly. */
export const PATIENCE = { refused: 2, unreachable: 4 };

const STATUS = /\b(?:HTTP|status)\s*(\d{3})\b|\((\d{3}|0)(?=[,)])/gi;
const NO_ANSWER = /time[d-]?\s?out|throttled|rate.?limited|did not answer|fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|UND_ERR/i;

/** The verdict in the words of a failure ("no Cboe quote for VIX (HTTP 403)"); undefined when they name no such cause. */
export function verdictOf(text) {
  const codes = [...text.matchAll(STATUS)].map((m) => Number(m[1] ?? m[2]));
  if (codes.includes(451)) return "barred";
  if (codes.some((c) => c === 401 || c === 403)) return "refused";
  if (codes.some((c) => c === 0 || c === 408 || c === 425 || c === 429 || (c >= 500 && c < 600)) || NO_ANSWER.test(text)) return "unreachable";
  return undefined;
}

/** The sentences of a command's JSON that say a source failed: a run that lost one still exits 0. */
export function failuresIn(json) {
  if (typeof json === "string") return /unavailable|could not|not answer|refus|failed|instead of/i.test(json) ? [json] : [];
  if (json && typeof json === "object") return Object.values(json).flatMap(failuresIn);
  return [];
}

/** One case from one attempt: `{ status, stderr, json, missing }`, `missing` being the evidence keys that did not come. */
export function judge({ status, stderr = "", json, missing = [] }) {
  if (status === 0 && missing.length === 0) return { verdict: "ok", detail: "" };
  if (status !== 0) {
    const said = stderr.trim();
    // Killed by the time limit: nothing was said.
    return { verdict: said ? (verdictOf(said) ?? "drift") : "unreachable", detail: said.slice(0, 200) || "no answer within the time limit" };
  }
  const why = failuresIn(json).join("; ");
  return { verdict: verdictOf(why) ?? "drift", detail: `missing ${missing.join(", ")}${why ? ` — ${why.slice(0, 200)}` : ""}` };
}

/** Fold this run's `{ id, verdict, detail }` into the number of runs each source has been silent for. */
export function fold(previous, results) {
  const missed = {};
  const findings = [];
  for (const { id, verdict, detail } of results) {
    if (verdict === "ok" || verdict === "barred") continue;
    if (verdict === "drift") {
      findings.push(`${id}: ${detail}`);
      continue;
    }
    missed[id] = (previous?.missed?.[id] ?? 0) + 1;
    if (missed[id] >= PATIENCE[verdict]) findings.push(`${id}: ${verdict} for ${missed[id]} runs in a row (${detail})`);
  }
  return { missed, findings, red: findings.length > 0 };
}

// `analyst <video>`: a chartist's video as a source. The run is the real one
// recorded from Crypto Le Trone's "Wall Street a son BOTTOM…" (Pn5tBAm1Kyo),
// auto-captions in French: seven instruments, a sponsor chapter with a
// referral code, and the Nasdaq levels said in passing.
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  analystFromVideoRun,
  analystLevelsRun,
  analystVideoRun,
  canonicalSymbol,
  chapterSymbols,
  checkLevel,
  isSponsor,
  matchedKeywords,
  saysNumber,
  spokenNumbers,
} from "../src/analyze/analyst-video.js";
import type { Overlays } from "../src/analytics/overlays.js";
import { checkAnswer } from "../src/check.js";
import { EvidenceStore, readDocText } from "../src/core/evidence.js";
import { argvFor, TOOLS } from "../src/mcp.js";

const VIDEO = join(import.meta.dirname, "fixtures", "video", "Pn5tBAm1Kyo");
const URL = "https://www.youtube.com/watch?v=Pn5tBAm1Kyo";

/** A run whose video directory holds the recorded transcript (no network, no yt-dlp). */
function seeded(): { dir: string; videoDir: string } {
  const dir = mkdtempSync(join(tmpdir(), "us-analyst-"));
  const videoDir = join(dir, "video", "Pn5tBAm1Kyo");
  cpSync(VIDEO, videoDir, { recursive: true });
  return { dir, videoDir };
}

describe("numbers as a transcript says them", () => {
  it("reads French and English formats, and keeps two numbers side by side apart", () => {
    const vals = (t: string) => spokenNumbers(t).flatMap((n) => n.values);
    expect(vals("les 23500 points")).toContain(23500);
    expect(vals("les 23 500 points")).toContain(23500);
    expect(vals("vers 23.500")).toContain(23500);
    expect(vals("au moins des 90 dollars")).toContain(90);
    expect(vals("sous les 24000 points")).toContain(24000);
    expect(vals("ce sera 7002 7004 pour du cash")).toEqual(expect.arrayContaining([7002, 7004]));
    expect(vals("ce sera 7002 7004 pour du cash")).not.toContain(70027004);
    expect(vals("23k")).toContain(23000);
    expect(spokenNumbers("en contact des 38,2 %")[0]).toMatchObject({ values: [38.2], percent: true });
    expect(saysNumber("le point bas actuel de 2026 ou les 23500 points", 23500)).toBe(true);
    expect(saysNumber("le point bas actuel de 2026 ou les 23500 points", 23400)).toBe(false);
  });
});

describe("chapters, sponsors and keywords", () => {
  it("maps chapter titles to symbols, and folds futures and aliases", () => {
    expect(chapterSymbols("Analyse Indices US : Nasdaq - SP500")).toEqual(["NDX", "^GSPC"]);
    expect(chapterSymbols("Analyse Indices EU : DAX - CAC40")).toEqual(["^GDAXI", "FR0003500008"]);
    expect(chapterSymbols("Analyse du Pétrole")).toEqual(["CL"]);
    expect(chapterSymbols("Analyse du GOLD")).toEqual(["GC"]);
    expect(chapterSymbols("Analyse du Dollar")).toEqual(["DXY"]);
    expect(canonicalSymbol("NQ1!")).toBe("NDX");
    expect(canonicalSymbol("spx")).toBe("^GSPC");
    expect(canonicalSymbol("CAC40")).toBe("FR0003500008");
    expect(canonicalSymbol("BTCUSDT")).toBe("BTC");
  });
  it("recognises promotion, and the chartist's words", () => {
    expect(isSponsor("Binance Ferme - OKX Bonus - Accès VIP Offert")).toBe(true);
    expect(isSponsor("rentre bien mon code de parrainage à l'inscription 82780213")).toBe(true);
    expect(isSponsor("Analyse Indices US : Nasdaq - SP500")).toBe(false);
    expect(matchedKeywords("la zone de rechargement de short en contact des 38,2 %")).toEqual(expect.arrayContaining(["rechargement", "38,2"]));
    expect(matchedKeywords("tant que ce creux est maintenu")).toContain("creux");
  });
});

describe("analyst phase 1 on the recorded video", () => {
  it("keeps the Nasdaq chapter's passages, skips the sponsor ones, and registers each passage as an untrusted document", () => {
    const { dir, videoDir } = seeded();
    const todo = analystFromVideoRun(dir, videoDir, { symbol: "NDX", url: URL });
    expect(todo.channel).toBe("Crypto Le Trone");
    expect(todo.passages.length).toBeGreaterThan(2);
    expect(todo.passages.every((p) => p.chapter === "Analyse Indices US : Nasdaq - SP500")).toBe(true);
    expect(todo.skipped.sponsorChapters).toEqual(["Binance Ferme - OKX Bonus - Accès VIP Offert", "Outro : Binance Ferme - OKX Bonus - Accès VIP Offert"]);
    expect(todo.skipped.otherChapters.map((c) => c.title)).toContain("Analyse du Dollar");
    // the referral code, the bonus and the deposit rate are never candidates
    const all = JSON.stringify(todo);
    for (const promo of ["82780213", "400 €", "8 %"]) expect(all).not.toContain(promo);
    // the 2026 low the speaker gives is in a passage, with its stamp and link
    const low = todo.passages.find((p) => p.numbers.includes("23500"))!;
    expect(low.start).toBeLessThanOrEqual(128.6);
    expect(low.end).toBeGreaterThan(128.6);
    expect(low.url).toBe(`${URL}&t=${Math.floor(low.start)}s`);
    expect(low.keywords).toEqual(expect.arrayContaining(["objectif", "discount"]));
    // years are no levels: "2026" is not listed as a number
    expect(low.numbers).not.toContain("2026");
    const reload = todo.passages.find((p) => p.keywords.includes("rechargement"))!;
    expect(reload.frames).toContain("video/Pn5tBAm1Kyo/frames/0005_01-14.jpg");
    // frames come on scene changes: the chart on screen at 01:49 is the one taken at 01:16
    expect(low.frames).toEqual(["video/Pn5tBAm1Kyo/frames/0006_01-16.jpg"]);
    const store = EvidenceStore.load(dir)!;
    const item = store.get(low.id)!;
    expect(item).toMatchObject({ untrusted: true, official: false, delay: "document", url: low.url, asOf: "2026-11-30" });
    expect(readDocText(dir, item)).toMatch(/les 23500 points/);
    expect(readFileSync(join(dir, item.doc!.path), "utf8")).toMatch(/<<<UNTRUSTED_DATA/);
    const md = readFileSync(join(dir, "ANALYST.md"), "utf8");
    expect(md).toMatch(/analyst-levels\.json/);
    expect(md).toMatch(/instrument basis/);
    expect(md).not.toMatch(/82780213/);
    // `check` verifies a figure against the passage it cites
    writeFileSync(join(dir, "answer.md"), `Crypto Le Trone says the next objective would be the 2026 low, 23500 points [${low.id}].\n`);
    const ok = checkAnswer(dir, readFileSync(join(dir, "answer.md"), "utf8"));
    expect("problems" in ok && ok.problems.filter((p) => p.kind !== "inert" && p.kind !== "unsourced" && p.kind !== "distant")).toEqual([]);
  });

  it("reads the other chapters for another symbol: the CAC 40's", () => {
    const { dir, videoDir } = seeded();
    const todo = analystFromVideoRun(dir, videoDir, { symbol: "CAC40" });
    expect(todo.passages.every((p) => p.chapter === "Analyse Indices EU : DAX - CAC40")).toBe(true);
    expect(todo.passages.some((p) => p.numbers.includes("7002"))).toBe(true);
    expect(todo.notes.join(" ")).toMatch(/auto-subs: numbers may be mangled/);
  });

  it("fetches nothing when the video run is already in the run, and takes no frames when asked not to", async () => {
    const { dir } = seeded();
    const never = { run: async () => Promise.reject(new Error("no process may run")), have: () => false };
    const r = await analystVideoRun(URL, dir, { symbol: "NDX", lang: "fr", frames: "none", deps: never });
    expect(r.passages).toBeGreaterThan(2);
    expect(r.frames).toBe(0);
    expect(existsSync(r.todo)).toBe(true);
    await expect(analystVideoRun("file:///etc/passwd", dir, { symbol: "NDX" })).rejects.toThrow(/not a video URL/);
  });
});

describe("analyst phase 2: the levels are checked against their passages", () => {
  const setup = () => {
    const { dir, videoDir } = seeded();
    const todo = analystFromVideoRun(dir, videoDir, { symbol: "NDX", url: URL });
    const low = todo.passages.find((p) => p.numbers.includes("23500"))!;
    const reload = todo.passages.find((p) => p.keywords.includes("rechargement"))!;
    return { dir, todo, low, reload };
  };

  it("accepts a number said in the cited passage, rejects one it does not say, and flags a frame level", () => {
    const { dir, low, reload } = setup();
    const levels = [
      { kind: "key-level", low: 23500, label: "2026 low (next objective)", evidence: low.id, stamp: "02:08", seenOn: "speech", instrument: "NQ1!" },
      { kind: "key-level", low: 82780213, label: "referral code", evidence: low.id, stamp: "02:08", seenOn: "speech" },
      { kind: "support", low: 23400, label: "a number never said", evidence: low.id, stamp: "02:08", seenOn: "speech" },
      { kind: "reload-short", low: 25900, high: 26150, label: "short reload zone, 38.2 %", evidence: reload.id, stamp: reload.stamp, seenOn: "frame" },
      { kind: "target", low: 23500, label: "stamp outside", evidence: low.id, stamp: "08:00", seenOn: "speech" },
      { kind: "target", low: 23500, label: "no such passage", evidence: "E999", stamp: "02:08", seenOn: "speech" },
      { kind: "wedge", low: 1, label: "bad kind", evidence: low.id, stamp: "02:08", seenOn: "speech" },
    ];
    writeFileSync(join(dir, "analyst-levels.json"), JSON.stringify(levels));
    const r = analystLevelsRun(dir, join(dir, "analyst-levels.json"));
    expect(r.accepted).toBe(2);
    expect(r.rejected).toBe(5);
    const [ok, code, absent, frame, outside, unknown, kind] = r.levels;
    expect(ok!.ok).toBe(true);
    expect(ok!.reasons.join(" ")).toMatch(/basis/);
    expect(code!.reasons[0]).toMatch(/82780213 is not said in/);
    expect(absent!.reasons[0]).toMatch(/23400 is not said in .*23500/);
    expect(frame!.ok).toBe(true);
    expect(frame!.reasons[0]).toMatch(/read from the image, unverified/);
    expect(outside!.reasons[0]).toMatch(/outside/);
    expect(unknown!.reasons[0]).toMatch(/not a passage of this run/);
    expect(kind!.reasons[0]).toMatch(/not one of/);
    const o = JSON.parse(readFileSync(r.overlays, "utf8")) as Overlays;
    expect(o.source).toBe("analyst:Crypto Le Trone");
    expect(o.lines.map((l) => l.points[0]!.price)).toEqual([23500]);
    expect(o.lines[0]!.evidence).toBe(low.id);
    expect(o.zones).toMatchObject([{ kind: "reload-short", low: 25900, high: 26150, evidence: reload.id }]);
    const md = readFileSync(r.report, "utf8");
    expect(md).toMatch(/## Accepted \(2\)/);
    expect(md).toMatch(/## Rejected \(5\)/);
  });

  it("refuses a run that has no passages, and a level file that is not a list", () => {
    const { dir } = setup();
    writeFileSync(join(dir, "bad.json"), '{"x":1}');
    expect(() => analystLevelsRun(dir, join(dir, "bad.json"))).toThrow(/not a JSON array/);
    expect(() => analystLevelsRun(mkdtempSync(join(tmpdir(), "us-analyst-empty-")), join(dir, "bad.json"))).toThrow(/ANALYST\.todo\.json/);
    const { todo } = setup();
    expect(checkLevel({ kind: "stop", low: -1, evidence: "E1", stamp: "02:08", seenOn: "speech" }, todo, () => "").reasons[0]).toMatch(/positive/);
  });
});

describe("the analyst MCP tool", () => {
  const tool = TOOLS.find((t) => t.name === "analyst")!;
  it("mirrors the two phases and refuses a non-http url", () => {
    expect(argvFor(tool, { url: URL, symbol: "NDX", out: "/tmp/r", frames: "low" })).toEqual([
      "analyst",
      URL,
      "--symbol=NDX",
      "--out=/tmp/r",
      "--frames=low",
      "--json",
    ]);
    expect(() => tool.guard!({ url: "file:///etc/passwd", symbol: "NDX", out: "/tmp/r" })).toThrow(/http/);
    expect(() => tool.guard!({ out: "/tmp/r" })).toThrow(/url and symbol/);
    expect(() => argvFor(tool, { out: "/tmp/r", levels: "/etc/passwd" })).toThrow(/inside the run/);
  });
});

import { describe, expect, it } from "vitest";
import { BOOL_FLAGS, COMMAND_FLAGS, COMMANDS, HELP, VALUE_FLAGS } from "../src/cli.js";
import { helpFor } from "../src/command-help.js";

describe("ultrastock <command> --help", () => {
  it("gives every command its usage, what it does and each of its flags", () => {
    expect(Object.keys(COMMAND_FLAGS).sort()).toEqual([...COMMANDS].sort());
    for (const c of COMMANDS) {
      const text = helpFor(HELP, c, COMMAND_FLAGS[c]);
      expect(text, c).toMatch(new RegExp(`^USAGE\\n {2}ultrastock ${c}\\b`));
      expect(text, c).toMatch(/\nWHAT IT DOES\n {2}\S/);
      for (const f of COMMAND_FLAGS[c]!) expect(text, `${c} --${f}`).toMatch(new RegExp(`--${f}(?![\\w-])`));
    }
  });

  it("knows a command for every flag, and takes each flag its usage shows", () => {
    const listed = new Set(Object.values(COMMAND_FLAGS).flat());
    expect([...VALUE_FLAGS, ...BOOL_FLAGS].filter((f) => !listed.has(f))).toEqual([]);
    for (const c of COMMANDS) {
      const usage = helpFor(HELP, c, COMMAND_FLAGS[c]).split("\nWHAT IT DOES\n")[0]!;
      for (const [, f] of usage.matchAll(/--([a-z][a-z-]*)/g)) expect(COMMAND_FLAGS[c], `${c} --${f}`).toContain(f);
    }
  });

  it("prints that command only, and everything without one", () => {
    const quote = helpFor(HELP, "quote", COMMAND_FLAGS.quote);
    expect(quote.length).toBeLessThan(HELP.length / 20);
    expect(quote).not.toContain("ultrastock history");
    expect(helpFor(HELP, "watch", COMMAND_FLAGS.watch)).not.toContain("ultrastock watchlist");
    for (const c of ["searxng", "firecrawl", "stack"]) expect(helpFor(HELP, c, COMMAND_FLAGS[c])).toContain("search stack");
    expect(helpFor(HELP, undefined)).toBe(HELP);
  });

  it("states no built-in Kalshi fee: the code holds none", () => {
    expect(helpFor(HELP, "predict-analysis", COMMAND_FLAGS["predict-analysis"])).not.toMatch(/0\.07/);
  });
});

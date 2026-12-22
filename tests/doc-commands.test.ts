// The commands the documentation shows are ones the CLI takes: an example copied from the README must not end in a
// usage error.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMMANDS, HELP, parseCommandLine } from "../src/cli.js";

const REFERENCES = "skills/ultrastock/references";
const DOCS = ["README.md", "DOCUMENTATION.md", "skills/ultrastock/SKILL.md", ...readdirSync(REFERENCES).map((f) => join(REFERENCES, f))];

/** Words as a shell splits them. */
const words = (line: string) => [...line.matchAll(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)].map((m) => m[0].replace(/"([^"]*)"|'([^']*)'/g, "$1$2"));

/** The complete command lines of a document: a span naming a command and an option, no synopsis ("[--x]", "a|b", "…"). */
function examples(text: string): string[][] {
  const spans = [...text.replace(/\\\n\s*/g, " ").matchAll(/`([^`]+)`/g)].map((m) => m[1]!.replace(/\s+/g, " "));
  const blocks = [...text.matchAll(/```(?:bash|sh|text)?\n([\s\S]*?)```/g)].flatMap((m) => m[1]!.replace(/\\\n\s*/g, " ").split("\n"));
  return (
    [...spans, ...blocks]
      .map((s) =>
        s
          .trim()
          .replace(/^(?:\$ )?(?:ultrastock )?/, "")
          .replace(/\s+#.*$/, ""),
      )
      .filter((s) => /\s--[a-z]/.test(s) && !/[[\]|…]|--[a-z-]+\/|\.\.\.|\s·\s/.test(s))
      // A placeholder stands for one word.
      .map((s) => words(s.replace(/<[^<>]*url[^<>]*>/gi, "https://example.com/x").replace(/<[^<>]*>/g, "x")))
      .filter(([command]) => COMMANDS.includes(command!))
  );
}

describe("the documented commands", () => {
  it.each(DOCS)("%s shows only commands the CLI takes", (file) => {
    for (const argv of examples(readFileSync(file, "utf8"))) expect(() => parseCommandLine(argv), argv.join(" ")).not.toThrow();
  });

  it("gives every calc the label it cannot run without", () => {
    const calcs = DOCS.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/(?<![\w-])calc <[^`]*`/g)].map((m) => `${f}: ${m[0]}`));
    expect(calcs.length).toBeGreaterThan(2);
    for (const c of calcs) expect(c).toMatch(/--label/);
  });

  it("finds examples to hold", () => {
    expect(DOCS.flatMap((f) => examples(readFileSync(f, "utf8"))).length).toBeGreaterThan(40);
    expect(HELP).toContain("--label");
  });
});

// `ultrastock <command> --help`: one command's part of the full help, selected
// from the same text so the two cannot disagree.

const between = (help: string, from: string, to: string): string[] => {
  const start = help.indexOf(`\n${from}\n`);
  const end = help.indexOf(`\n${to}`, start + 1);
  return start < 0 ? [] : help.slice(start + from.length + 2, end < 0 ? undefined : end).split("\n");
};

/** The help of one command, with the flags its usage leaves out; the whole help without a command. */
export function helpFor(help: string, command: string | undefined, flags: readonly string[] = []): string {
  if (!command) return help;
  const own = new RegExp(`^ultrastock ${command}(?![\\w-])`);
  const usage = between(help, "USAGE", "  Any command that reads the network")
    .flatMap((line) => (line.includes(" · ultrastock ") ? line.trim().split(" · ") : [line.trim()]))
    .filter((line) => own.test(line));

  const lines = between(help, "COMMANDS", "Runs live under");
  // A command's description starts at two spaces and its text at column 12; the lines after it are indented.
  const at = lines.findIndex((l) => new RegExp(`^ {2}${command}(?![\\w-])`).test(l));
  let first = at;
  let last = at + 1;
  // searxng, firecrawl and stack share one description, their names stacked in its margin.
  if (/^(searxng|firecrawl|stack)$/.test(command)) {
    first = lines.findIndex((l) => l.startsWith("  searxng"));
    last = first + 3;
  }
  while (last < lines.length && /^ {3}/.test(lines[last]!)) last++;
  const does = at < 0 ? [] : lines.slice(first, last).map((l) => `  ${(l.startsWith("   ") ? l : l.replace(/^ {2}[\w-]+/, "")).trim()}`);

  const shown = `${usage.join("\n")}\n${does.join("\n")}`;
  const rest = flags.filter((f) => !NETWORK.has(f) && !new RegExp(`--${f}(?![\\w-])`).test(shown));
  const out = ["USAGE", ...usage.map((l) => `  ${l}`), "", "WHAT IT DOES", ...does];
  if (rest.length) out.push("", `ALSO TAKES  ${rest.map((f) => `--${f}`).join(" ")}`);
  if (flags.includes("record"))
    out.push("", "NETWORK", "  --record <dir> saves the answers read, --fixture <dir> replays them; --refresh ignores the cache, --offline reads only it");
  return out.join("\n");
}

const NETWORK = new Set(["record", "fixture", "refresh", "offline"]);

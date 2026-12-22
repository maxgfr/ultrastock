// The approval code is the one thing an agent must not read. A program's arguments are readable by every process of
// the machine (`ps`), so no channel hands the code to a program there.
import { afterEach, describe, expect, it, vi } from "vitest";

const ran = vi.hoisted(() => ({ calls: [] as Array<{ file: string; args: string[]; input?: string }> }));
vi.mock("node:child_process", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:child_process")>();
  const execFileSync = (file: string, args: string[] = [], opts: { input?: string } = {}) => {
    ran.calls.push({ file, args, input: opts.input });
    return "";
  };
  return { ...real, execFileSync, default: { ...real, execFileSync } };
});
const { desktopChannel } = await import("../src/trading/otp.js");

const platform = process.platform;
const on = (p: string) => Object.defineProperty(process, "platform", { value: p });
afterEach(() => {
  on(platform);
  ran.calls.length = 0;
});

describe("the desktop notification of an approval code", () => {
  it("gives macOS the text on the program's input, never as an argument", async () => {
    on("darwin");
    expect(await desktopChannel('482913 — buy 10 "AIR.PA" \\ at 150')).toBe(true);
    expect(ran.calls).toHaveLength(1);
    const [call] = ran.calls;
    expect(call!.file).toBe("/usr/bin/osascript");
    expect(JSON.stringify(call!.args)).not.toContain("482913");
    // One statement, its quotes escaped: the order's text cannot end the string and add a command.
    expect(call!.input).toBe('display notification "482913 — buy 10 \\"AIR.PA\\" \\\\ at 150" with title "ultrastock — approval code"\n');
  });
  it("is not used on Linux, whose tool takes the text as an argument only", async () => {
    on("linux");
    expect(await desktopChannel("482913 — buy 10 AIR.PA")).toBe(false);
    expect(ran.calls.flatMap((c) => c.args).join(" ")).not.toContain("482913");
  });
});

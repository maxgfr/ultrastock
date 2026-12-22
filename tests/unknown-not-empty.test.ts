// A source that did not answer was not searched: the answer is "unknown", never "nothing found".
import { afterEach, describe, expect, it, vi } from "vitest";
import { universeSymbols } from "../src/analyze/screen/builtin.js";
import { fundamentalsCommand, resolveCommand } from "../src/commands/fundamentals.js";
import { nasdaqDividends } from "../src/providers/fundamentals/nasdaq-analyst.js";
import { stubHttp } from "./helpers/http.js";

vi.mock("../src/providers/macro/universe.js", async (original) => ({
  ...(await original<object>()),
  fetchConstituents: async () => ({ constituents: ["Alpha", "Beta", "Gamma"].map((name) => ({ name })), notes: [] }),
}));

afterEach(() => vi.unstubAllGlobals());

async function resolveText(q: string): Promise<string> {
  let out = "";
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((c: string | Uint8Array) => {
    out += String(c);
    return true;
  });
  await resolveCommand({ command: "resolve", positional: [q], values: {}, bools: new Set() }, false).finally(() => spy.mockRestore());
  return out;
}
const euronext = (symbol: string) => ({
  isin: "FR0000000001",
  mic: "XPAR",
  link: "/en/product/equities/FR0000000001-XPAR",
  label: `<span class='name'>${symbol}</span><span class='symbol'>${symbol}</span>`,
});

describe("resolve", () => {
  it("says a source did not answer when nothing else matched", async () => {
    stubHttp({
      "searchJSON?q=Nowhere%20One": { status: 503, body: "down" },
      "sec.gov": { body: {} },
      "gleif.org": { body: { data: [] } },
    });
    await expect(resolveText("Nowhere One")).rejects.toThrow(/did not answer, so it may exist: euronext/);
  });
  it("still says nothing matches when every source searched", async () => {
    stubHttp({ searchJSON: { body: [] }, "sec.gov": { body: {} }, "gleif.org": { body: { data: [] } } });
    await expect(resolveText("Nowhere Two")).rejects.toThrow(/nothing matches "Nowhere Two"/);
  });
  it("keeps what was found and names what was not searched", async () => {
    stubHttp({ searchJSON: { body: [euronext("NOWA")] }, "sec.gov": { body: {} }, "gleif.org": { status: 503, body: "down" } });
    const out = await resolveText("Nowhere Three");
    expect(out).toMatch(/NOWA/);
    expect(out).toMatch(/not searched, the source did not answer: gleif/);
  });
});

describe("a screen over names", () => {
  it("counts a failed lookup as a failure, not as a name that does not exist", async () => {
    stubHttp({
      "q=Alpha": { body: [euronext("ALP")] },
      "q=Beta": { status: 503, body: "down" },
      "q=Gamma": { body: [] },
    });
    const u = await universeSymbols({ universe: "SBF120" });
    expect(u.symbols).toEqual(["FR0000000001"]);
    expect(u.notes.join("\n")).toMatch(/1 of 3 SBF 120 names not found/);
    expect(u.notes.join("\n")).toMatch(/1 of 3 SBF 120 names could not be looked up .*partial/);
  });
});

describe("fundamentals", () => {
  it("names both sources when the filing and its stand-in fail", async () => {
    stubHttp({ "q=TWIN": { body: [euronext("TWIN")] }, "xbrl.org": { status: 404, body: "gone" } });
    await expect(fundamentalsCommand({ command: "fundamentals", positional: ["TWIN.PA"], values: {}, bools: new Set() }, true)).rejects.toThrow(
      /ESEF unavailable \(gleif: .*crible, the stand-in, too \(crible/,
    );
  });
});

describe("dividends", () => {
  it("does not read a listing the source does not cover as one that pays nothing", async () => {
    stubHttp({ "/dividends": { body: { data: null, status: { rCode: 200 } } } });
    await expect(nasdaqDividends("KOTEST")).rejects.toThrow(/covers Nasdaq-listed shares only.*unknown/);
  });
});

// A stubbed network for provider tests: each route answers the URLs it matches,
// and a URL no route matches fails the test instead of reaching the internet.
import { vi } from "vitest";

export interface StubAnswer {
  status?: number;
  body: unknown;
}

/** Stub `fetch`: the first route whose key is in the URL answers. Returns the URLs asked, in order. */
export function stubHttp(routes: Record<string, StubAnswer>): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    asked.push(url);
    const hit = Object.entries(routes).find(([part]) => url.includes(part))?.[1];
    if (!hit) throw new Error(`no stubbed answer for ${url}`);
    return new Response(typeof hit.body === "string" ? hit.body : JSON.stringify(hit.body), { status: hit.status ?? 200 });
  });
  return asked;
}

import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { serviceWorkerSource } from "../scripts/lib/service-worker.mjs";

const track = "0123456789";
const hash = createHash("sha256").update(track).digest("hex").slice(0, 12);

/** Run the generated worker against an in-memory cache. */
function worker(cached: boolean) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const scope = "https://arena.test/";
  const file = () => new Response(track, { headers: { "Content-Type": "audio/ogg" } });
  let saved = cached ? file() : undefined;
  const cache = {
    match: async () => saved?.clone(),
    put: async (_: string, response: Response) => { saved = response; },
  };
  new Function("self", "caches", "fetch", serviceWorkerSource({
    base: "/", version: "abc", files: { "/battle.ogg": hash },
  }))({
    location: { href: `${scope}sw.js`, origin: "https://arena.test" },
    registration: { scope },
    addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener; },
  }, { open: async () => cache }, async () => file());
  return async (range?: string) => {
    let response!: Promise<Response>;
    listeners.fetch({
      request: new Request(`${scope}battle.ogg`, range ? { headers: { range } } : {}),
      respondWith: (value: Promise<Response>) => { response = value; },
    });
    const result = await response;
    return {
      status: result.status,
      range: result.headers.get("Content-Range"),
      type: result.headers.get("Content-Type"),
      body: await result.text(),
    };
  };
}

it.each([true, false])("serves the parts of a track that a player seeks to (cached: %s)", async (cached) => {
  const request = worker(cached);
  const part = (range: string, body: string) =>
    ({ status: 206, range: `bytes ${range}/10`, type: "audio/ogg", body });
  expect(await request("bytes=4-")).toEqual(part("4-9", "456789"));
  expect(await request("bytes=0-1")).toEqual(part("0-1", "01"));
  expect(await request("bytes=8-99")).toEqual(part("8-9", "89"));
  expect(await request("bytes=-3")).toEqual(part("7-9", "789"));
  expect(await request("bytes=10-")).toMatchObject({ status: 416, range: "bytes */10", body: "" });
  // Requests without a usable range still receive the whole file.
  for (const range of [undefined, "bytes=-", "bytes=0-1,4-5"])
    expect(await request(range)).toEqual({ status: 200, range: null, type: "audio/ogg", body: track });
});

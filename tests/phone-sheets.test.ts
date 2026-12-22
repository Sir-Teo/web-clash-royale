import { afterEach, expect, it, vi } from "vitest";
import { Texture, TextureLoader } from "three";
import { serviceWorkerSource } from "../scripts/lib/service-worker.mjs";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

const page = (coarse: boolean, scriptURL?: string) => {
  vi.stubGlobal("matchMedia", () => ({ matches: coarse }));
  vi.stubGlobal("navigator", {
    serviceWorker: { controller: scriptURL ? { scriptURL } : null },
  });
};

it.each([
  [true, undefined, true],
  [false, undefined, false],
  // An installed release decides which resolution is available offline.
  [true, "https://arena.test/sw.js", false],
  [false, "https://arena.test/sw.js?phone", true],
])("coarse %s with worker %s uses phone sheets: %s", async (coarse, worker, expected) => {
  page(coarse, worker);
  const { usesPhoneSheets, sheetPath } = await import("../src/render/phone-sheets");
  expect(usesPhoneSheets()).toBe(expected);
  // Development has no resized copies.
  expect(sheetPath("animations/knight-0.webp")).toBe("animations/knight-0.webp");
});

it("installs one resolution per release", () => {
  const source = serviceWorkerSource({
    base: "/", version: "abc",
    files: { "/a.js": "1", "/assets/animations/x.webp": "2", "/assets/phone/animations/x.webp": "3" },
    phoneOnly: ["/assets/phone/animations/x.webp"],
    fullOnly: ["/assets/animations/x.webp"],
  });
  const install = (href: string) => new Function("self",
    source + "\nreturn { CACHE, files: Object.keys(FILES) };",
  )({ location: { href }, addEventListener() {} });
  expect(install("https://arena.test/sw.js")).toEqual({
    CACHE: "browser-royale-/-abc", files: ["/a.js", "/assets/animations/x.webp"],
  });
  expect(install("https://arena.test/sw.js?phone")).toEqual({
    CACHE: "browser-royale-/-abc-phone", files: ["/a.js", "/assets/phone/animations/x.webp"],
  });
});

class FakeBitmap {
  closed = false;
  width = 64;
  height = 32;
  close() { this.closed = true; this.width = this.height = 0; }
}
const fakeRenderer = (pixels: number[], initTexture = vi.fn()) => ({
  initTexture, getContext: () => fakeGl(pixels),
});
const fakeGl = (pixels: number[]) => new Proxy({}, {
  get: (_, name) => name === "readPixels"
    ? (...args: unknown[]) => (args[6] as Uint8Array).set(pixels)
    : () => null,
}) as WebGL2RenderingContext;

it("frees decoded sheets after upload and rebuilds them for a new context", async () => {
  const bitmaps: FakeBitmap[] = [];
  vi.stubGlobal("ImageBitmap", FakeBitmap);
  vi.stubGlobal("createImageBitmap", async () => {
    bitmaps.push(new FakeBitmap());
    return bitmaps.at(-1);
  });
  vi.stubGlobal("fetch", async () => new Response("sheet"));
  const { enableBitmaps, loadTexture, prepareAtlas, restoreTextures } = await import("../src/render/texture");
  const initTexture = vi.fn((texture: Texture) => texture.onUpdate!(texture));
  enableBitmaps(fakeRenderer([0, 0, 255, 255, 200, 100, 50, 128], initTexture));
  const texture = await loadTexture("sheet.webp");
  const [, decoded] = bitmaps;
  expect(texture.flipY).toBe(false);
  expect(texture.image).toBe(decoded);
  const version = texture.version;
  prepareAtlas(texture, 1024);
  expect(initTexture).toHaveBeenCalledExactlyOnceWith(texture);
  expect(decoded.closed).toBe(true);
  expect(texture.image).toMatchObject({ width: 64, height: 32 });
  expect(texture.version).toBe(version);

  await restoreTextures();
  // The new context receives the sheet at once, so its pixels are freed again.
  expect(initTexture).toHaveBeenCalledTimes(2);
  expect(texture.version).toBe(version + 1);
  expect(bitmaps[2].closed).toBe(true);
  expect(texture.image).toMatchObject({ width: 64, height: 32 });
  texture.dispose();
  await restoreTextures();
  expect(bitmaps).toHaveLength(3);
});

it.each([
  ["ignored orientation", [200, 100, 50, 128, 0, 0, 255, 255]],
  ["premultiplied alpha", [0, 0, 255, 255, 100, 50, 25, 128]],
])("keeps image elements in browsers with %s", async (_, pixels) => {
  vi.stubGlobal("createImageBitmap", async () => new FakeBitmap());
  const legacy = new Texture();
  const load = vi.spyOn(TextureLoader.prototype, "loadAsync").mockResolvedValue(legacy);
  const { enableBitmaps, loadTexture } = await import("../src/render/texture");
  enableBitmaps(fakeRenderer(pixels));
  expect(await loadTexture("sheet.webp")).toBe(legacy);
  expect(load).toHaveBeenCalledWith("sheet.webp");
});

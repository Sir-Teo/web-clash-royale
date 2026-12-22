import { afterEach, expect, it, vi } from "vitest";
import type { WebGLRenderer } from "three";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A graphics context whose probe upload reads back the expected colors. */
const context = new Proxy({} as Record<string, unknown>, {
  get: (_, name) =>
    name === "readPixels"
      ? (...args: unknown[]) =>
          (args.at(-1) as Uint8Array).set([0, 0, 255, 255, 200, 100, 50, 128])
      : () => null,
});
const renderer = {
  getContext: () => context,
  initTexture: () => {},
} as unknown as WebGLRenderer;

async function setup(phone: boolean) {
  const finish: { resolve: () => void; reject: (error: Error) => void }[] = [];
  let probed = false;
  vi.stubGlobal("ImageBitmap", class {});
  vi.stubGlobal("fetch", async () => new Response(new Blob(["sheet"])));
  vi.stubGlobal("createImageBitmap", () => {
    const bitmap = { width: 1, height: 1, close() {} };
    if (!probed) {
      probed = true;
      return Promise.resolve(bitmap);
    }
    return new Promise((resolve, reject) =>
      finish.push({ resolve: () => resolve(bitmap), reject }),
    );
  });
  const { enableBitmaps, loadTexture, setArtworkPaused } = await import("../src/render/texture");
  enableBitmaps(renderer, phone);
  const loads = [1, 2, 3, 4].map((id) => loadTexture(`/${id}.webp`));
  return { finish, loads, setArtworkPaused };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

it("decodes two sheets at a time on phones and continues after a failure", async () => {
  const { finish, loads } = await setup(true);
  const results = Promise.allSettled(loads);
  await vi.waitFor(() => expect(finish).toHaveLength(2));
  await settle();
  expect(finish).toHaveLength(2);
  finish[0].reject(new Error("damaged sheet"));
  await vi.waitFor(() => expect(finish).toHaveLength(3));
  finish[1].resolve();
  await vi.waitFor(() => expect(finish).toHaveLength(4));
  finish[2].resolve();
  finish[3].resolve();
  const statuses = (await results).map((result) => result.status);
  expect(statuses.filter((status) => status === "fulfilled")).toHaveLength(3);
  expect(statuses.filter((status) => status === "rejected")).toHaveLength(1);
});

it("decodes every arriving sheet at once on desktops", async () => {
  const { finish, loads } = await setup(false);
  await vi.waitFor(() => expect(finish).toHaveLength(4));
  for (const { resolve } of finish) resolve();
  expect(await Promise.all(loads)).toHaveLength(4);
});

it("finishes downloaded sheets on a phone while the page is hidden", async () => {
  const { finish, loads, setArtworkPaused } = await setup(true);
  setArtworkPaused(true);
  await vi.waitFor(() => expect(finish).toHaveLength(2));
  finish[0].resolve();
  finish[1].resolve();
  await vi.waitFor(() => expect(finish).toHaveLength(4));
  finish[2].resolve();
  finish[3].resolve();
  expect(await Promise.all(loads)).toHaveLength(4);
});

it("restores a phone's lost sheets two at a time and releases each after its upload", async () => {
  const uploads = vi.spyOn(renderer, "initTexture").mockImplementation((texture) => {
    texture.onUpdate?.(texture);
  });
  const { finish, loads } = await setup(true);
  for (let i = 0; i < 4; i++) {
    await vi.waitFor(() => expect(finish.length).toBeGreaterThan(i));
    finish[i].resolve();
  }
  const textures = await Promise.all(loads);
  // A real upload closes the bitmap and leaves only its size.
  for (const texture of textures) texture.image = { width: 1, height: 1, complete: false };
  const { restoreTextures } = await import("../src/render/texture");
  // A second loss can start another restore before the first one ends.
  const restored = Promise.all([restoreTextures(), restoreTextures()]);
  for (let i = 4; i < 12; i++) {
    await vi.waitFor(() => expect(finish.length).toBeGreaterThan(i));
    expect(finish.length - i).toBeLessThanOrEqual(2);
    finish[i].resolve();
    await settle();
  }
  await restored;
  expect(uploads.mock.calls.length).toBeGreaterThanOrEqual(4);
  for (const texture of textures) expect(texture.image).toBeTruthy();
  uploads.mockRestore();
});

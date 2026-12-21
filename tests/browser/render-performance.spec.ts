import { waitForOpening } from "./battle-ready";
import { test, expect } from "@playwright/test";
import { expectedAnimations, expectedEffects } from "./native-assets";
import sharp from "sharp";

test("cold production startup requests the renderer before main finishes loading", async ({
  page,
}) => {
  test.skip(!process.env.ARENA_PRODUCTION, "Checks production chunk loading");
  const main = Promise.withResolvers<void>();
  const seen = new Set<string>();
  page.on("request", (request) => seen.add(new URL(request.url()).pathname));
  await page.route(/\/assets\/main-[^/]+\.js$/, async (route) => {
    await main.promise;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => [...seen].some((p) => /\/assets\/main-[^/]+\.js$/.test(p)))
      .toBe(true);
    await expect.poll(() => [...seen].some((p) => /\/assets\/three-[^/]+\.js$/.test(p)))
      .toBe(true);
  } finally {
    main.resolve();
  }
  await expect(page.locator("#battle-button")).toBeVisible({ timeout: 60000 });
});

test("skips the original stadium while a battlefield covers it", async ({ page }) => {
  const seen: string[] = [];
  page.on("request", (request) => seen.push(new URL(request.url()).pathname));
  await page.goto("/");
  await expect(page.locator("#arena-canvas canvas"))
    .toHaveAttribute("data-battlefield", /\d+/, { timeout: 60000 });
  await expect(page.locator("#battle-button")).toBeVisible({ timeout: 60000 });
  expect(seen.some((path) => path.startsWith("/assets/fields/"))).toBe(true);
  expect(seen.filter((path) => /\/scenery\/(goblin|deco)/.test(path))).toEqual([]);
});

test("loads scenery while unrelated fallback art is pending", async ({ page }) => {
  await page.route("**/assets/fields/*.webp", (route) => route.abort());
  const fallback = Promise.withResolvers<void>();
  const seen = new Set<string>();
  page.on("request", (request) => seen.add(new URL(request.url()).pathname));
  await page.route("**/assets/scenery/king-blue.png", async (route) => {
    await fallback.promise;
    await route.continue();
  });
  try {
    await page.goto("/tests/fixtures/performance.html?swarms=0", {
      waitUntil: "domcontentloaded",
    });
    await expect.poll(() => [
      seen.has("/assets/scenery/king-blue.png"),
      seen.has("/assets/scenery/goblin-field.png"),
      seen.has("/assets/scenery/goblin-layout.json"),
      seen.has("/assets/scenery/deco-goblin_sidestand_left.png"),
    ]).toEqual([true, true, true, true]);
  } finally {
    fallback.resolve();
  }
});

test("scenery atlas stays compact without copying itself for padding", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const selfCopies = new WeakSet<HTMLCanvasElement>();
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      image: CanvasImageSource,
      ...coords: number[]
    ) {
      if (image === this.canvas) selfCopies.add(this.canvas);
      Reflect.apply(drawImage, this, [image, ...coords]);
    };
    Object.defineProperty(window, "__atlasCopiesItself", {
      value: (canvas: HTMLCanvasElement) => selfCopies.has(canvas),
    });
  });
  await page.route("**/assets/fields/*.webp", (route) => route.abort());
  await page.goto("/tests/fixtures/performance.html?swarms=0");
  const stats = () => page.evaluate(() => {
    const probe = window as Window & {
      __arenaProfile?: { sceneryAtlas?: HTMLCanvasElement };
      __atlasCopiesItself?: (canvas: HTMLCanvasElement) => boolean;
    };
    const canvas = probe.__arenaProfile?.sceneryAtlas;
    return canvas ? {
      pixels: canvas.width * canvas.height,
      selfCopies: probe.__atlasCopiesItself!(canvas),
    } : null;
  });
  await expect.poll(stats, { timeout: 30_000 }).toMatchObject({
    selfCopies: false,
  });
  const atlas = await stats();
  expect(atlas?.pixels).toBeLessThan(
    info.project.name === "desktop" ? 6_100_000 : 1024 ** 2 + 1,
  );
});

test("battle scenery stays batched after native assets load", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        sound: false,
        music: false,
        seenTutorial: true,
      }),
    );
  });
  await page.goto("/");
  await expect(page.locator("#battle-button")).toBeVisible({ timeout: 60000 });
  await expect.poll(async () => {
    const state = await page.evaluate(() => (window as any).__arena.state);
    return [state.matchArt.missingAnimations.length, state.matchArt.missingBuildings.length, state.loadedEffects];
  }, { timeout: 120000 }).toEqual([
    0,
    0,
    expectedEffects,
  ]);
  await page.locator("#battle-button").click();
  await waitForOpening(page, 30000);
  await expect.poll(
    () => page.evaluate(() => (window as any).__arena.state.drawCalls),
    { timeout: 10000 },
  ).toBeLessThan(160);
  const state = await page.evaluate(() => (window as any).__arena.state);
  expect(state.renderPixelRatio).toBeGreaterThanOrEqual(
    state.renderTargetFps === 30 ? 0.65 : 0.625,
  );
  expect(state.renderPixelRatio).toBeLessThanOrEqual(2);
});

test("swarm sprites batch within one color level of the original frame", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/performance.html?swarms=8&fixedTime=3");
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile?.state.loadedAnimations),
    { timeout: 120000 }).toBe(expectedAnimations);
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile.state.ready),
    { timeout: 120000 }).toBe(true);
  const state = await page.evaluate(() => (window as any).__arenaProfile.state);
  expect(state.entities).toBe(126);
  expect(state.drawCalls).toBeLessThan(520);
  expect(state.instanceMatrixVersions.every((versions: number[]) =>
    versions.some((version) => version > 0),
  )).toBe(true);
  await expect.poll(async () => page.evaluate(() =>
    (window as any).__arenaProfile.state.renderedFrames,
  )).toBeGreaterThan(state.renderedFrames + 2);
  expect(await page.evaluate(() =>
    (window as any).__arenaProfile.state.instanceMatrixVersions,
  )).toEqual(state.instanceMatrixVersions);
  const batched = await page.screenshot();
  await info.attach("batched", { body: batched, contentType: "image/png" });
  await page.evaluate(() => (window as any).__arenaProfile.setBatch(false));
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile.state.drawCalls))
    .toBeGreaterThan(state.drawCalls + 60);
  const unbatched = await page.screenshot();
  await info.attach("unbatched", { body: unbatched, contentType: "image/png" });
  if (info.project.name === "desktop") expect(batched.equals(unbatched)).toBe(true);
  const { data: a, info: image } = await sharp(batched).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(unbatched).ensureAlpha().raw().toBuffer();
  expect(b.length).toBe(a.length);
  let changed = 0, maximum = 0;
  for (let i = 0; i < a.length; i += 4) {
    const delta = Math.max(...[0, 1, 2, 3].map((channel) => Math.abs(a[i + channel] - b[i + channel])));
    if (delta) changed++;
    maximum = Math.max(maximum, delta);
  }
  // WebKit's instanced vertex path can round isolated edge pixels by one
  // channel level. The measured phone frame differs at 13 of 258,960 pixels.
  expect(maximum).toBeLessThanOrEqual(1);
  expect(changed / (image.width * image.height)).toBeLessThan(0.0001);
  expect(errors).toEqual([]);
});

test("swarm shadows and rings batch with confined overlap differences", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/performance.html?swarms=8&fixedTime=3");
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile?.state.loadedAnimations),
    { timeout: 120000 }).toBe(expectedAnimations);
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile.state.ready),
    { timeout: 120000 }).toBe(true);
  const state = await page.evaluate(() => (window as any).__arenaProfile.state);
  expect(state.entities).toBe(126);
  expect(state.drawCalls).toBeLessThan(130);
  expect(state.geometries).toBeLessThan(90);
  const batched = await page.screenshot();
  await page.evaluate(() => (window as any).__arenaProfile.setGroundBatch(false));
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile.state.drawCalls))
    .toBeGreaterThan(state.drawCalls + 180);
  const unbatched = await page.screenshot();
  const { data: a, info } = await sharp(batched).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(unbatched).removeAlpha().raw().toBuffer();
  let changed = 0;
  for (let i = 0; i < a.length; i += 3)
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]),
      Math.abs(a[i + 2] - b[i + 2])) > 1) changed++;
  // Transparent overlapping markers can blend in a different order inside a
  // shared draw. The change should remain confined to their footprint.
  expect(changed / (info.width * info.height)).toBeLessThan(0.03);
  expect(errors).toEqual([]);
});

test("simultaneous crown sparks use one GPU draw", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/performance.html?swarms=0&crowns=3&fixedTime=3");
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile?.state.loadedAnimations),
    { timeout: 120000 }).toBe(expectedAnimations);
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile.state.ready),
    { timeout: 120000 }).toBe(true);
  await page.evaluate(() => (window as any).__arenaProfile.burstCrowns());
  await expect.poll(async () => page.evaluate(() => (window as any).__arenaProfile.state.particles))
    .toBe(72);
  const state = await page.evaluate(() => (window as any).__arenaProfile.state);
  expect(state.drawCalls).toBeLessThan(110);
  expect(state.geometries).toBeLessThan(70);
  expect(errors).toEqual([]);
});

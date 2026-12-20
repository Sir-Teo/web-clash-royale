import { test, expect, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });
test.skip(
  !process.env.ARENA_PRODUCTION,
  "Requires production chunk and atlas URLs",
);
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena?.state);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        gold: 1000,
        trophies: 321,
        best: 321,
      }),
    );
    performance.setResourceTimingBufferSize(2000);
  });
});
test("streams a fresh lobby, starts a match and releases unused art", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForFunction(
    () => (window as any).__arena?.state.renderPending === false,
  );
  await page.waitForLoadState("networkidle");
  const sample = await state(page);
  expect(sample.loadedAnimations).toBe(1);
  expect(sample.loadedBuildings).toBe(1);
  expect(sample.loadedEffects).toBe(0);
  await expect(page.locator(".next-arena")).toContainText("Barbarian Bowl");
  const bytes = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .reduce(
        (n, r) => n + (r as PerformanceResourceTiming).encodedBodySize,
        0,
      ),
  );
  const chunks = await page.evaluate(() =>
    (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .filter(r => /\/assets\/(game|rules-data)-[^/]+\.js$/.test(r.name))
      .map(r => r.decodedBodySize),
  );
  expect(chunks).toHaveLength(2);
  for (const size of chunks) {
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThanOrEqual(500_000);
  }
  if (info.project.name === "mobile") {
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(10_000_000);
  }
  console.log("Lobby response bytes", bytes);
  await page.screenshot({ path: info.outputPath("stream-lobby.png") });
  await page.locator("#battle-button").click();
  await page.waitForFunction(() => {
    const s = (window as any).__arena.state;
    return !s.intro.blocking && !s.renderPending && s.time > 0;
  });
  const battle = await state(page);
  console.log("Combat atlas bytes", battle.atlasBytes);
  expect(battle.atlasBytes).toBeGreaterThan(0);
  expect(battle.atlasBytes).toBeLessThan(
    (info.project.name === "desktop" ? 220 : 85) * 1024 * 1024,
  );
  expect(battle.loadedEffects).toBeGreaterThan(0);
  expect(battle.loadedAnimations).toBeGreaterThan(1);
  expect(battle.loadedAnimations).toBeLessThan(30);
  await page.screenshot({ path: info.outputPath("stream-battle.png") });
  await page.locator("#pause-button").click();
  await page.locator("#surrender-button").click();
  await page
    .getByRole("button", { name: "Watch replay", exact: true })
    .click({ timeout: 30000 });
  await page.getByRole("slider", { name: "Replay timeline" }).fill("100");
  await page.waitForFunction(() => {
    const s = (window as any).__arena.state;
    return s.paused && s.winner && !s.frameLoopRunning && !s.renderPending;
  });
  const count = (await state(page)).renderedFrames;
  await page.waitForTimeout(3000);
  expect((await state(page)).renderedFrames).toBe(count);
  await page.locator("#replay-exit").click();
  await expect.poll(async () => (await state(page)).loadedAnimations).toBe(1);
  await expect.poll(async () => (await state(page)).loadedEffects).toBe(0);
  expect((await state(page)).effectWarmups).toBe(0);
  expect((await state(page)).atlasBytes).toBe(sample.atlasBytes);
  expect(errors).toEqual([]);
});
test("a failed AI chunk cannot start a solo match and retry starts once", async ({
  page,
}) => {
  const pattern = /\/assets\/ai-[^/]+\.js$/;
  await page.route(pattern, (r) => r.abort());
  await page.goto("/");
  await page.locator("#battle-button").click();
  await expect(page.locator("#retry-ai")).toBeVisible({ timeout: 15000 });
  expect((await state(page)).screen).toBe("lobby");
  expect((await state(page)).time).toBe(0);
  await page.unroute(pattern);
  await page.locator("#retry-ai").click();
  await expect
    .poll(async () => (await state(page)).screen, { timeout: 10000 })
    .toBe("battle");
  await page.waitForFunction(
    () => (window as any).__arena.state.actions > 0,
    null,
    { timeout: 40000 },
  );
});

test("closing preparation discards a delayed opponent without starting a game", async ({
  page,
}) => {
  let resume!: () => void;
  const permit = new Promise<void>((resolve) => (resume = resolve));
  const chunk = /\/assets\/ai-[^/]+\.js$/;
  await page.route(chunk, async (route) => {
    await permit;
    await route.continue();
  });
  const loaded = page.waitForResponse(chunk);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator("#battle-button").click();
  await page.locator("#cancel-ai").click();
  resume();
  await loaded;
  await page.waitForLoadState("networkidle");
  expect(await state(page)).toMatchObject({
    screen: "lobby",
    time: 0,
    actions: 0,
  });
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("browser-royale.profile.v1")!),
  );
  expect(stored.trophies).toBe(321);
  expect(stored.battles ?? 0).toBe(0);
});

test("reports storage failure and never claims an unsaved upgrade", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "browser-royale.profile.v1" &&
        JSON.parse(value).expandedHistory
      )
        throw new DOMException("Full", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("#expand-history").click();
  await page.locator("#confirm-history").click();
  await expect(page.locator(".local-save b")).toHaveText("SESSION ONLY");
  await expect(page.locator("#gold")).toHaveText("1,000");
  await expect(page.locator("#expand-history")).toBeDisabled();
});

test("graphics settings persist and take effect on reload", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Battle settings", exact: true })
    .click();
  await page.locator(".display-settings summary").click();
  await page.locator("#smooth-edges").uncheck({ force: true });
  await page.locator("#preload-art").check({ force: true });
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.reload();
  await page.waitForFunction(
    () => (window as any).__arena?.state.loadedAnimations > 30,
  );
  expect(
    await page.evaluate(
      () =>
        document
          .querySelector<HTMLCanvasElement>("#arena-canvas canvas")!
          .getContext("webgl2")!
          .getContextAttributes()?.antialias,
    ),
  ).toBe(false);
});

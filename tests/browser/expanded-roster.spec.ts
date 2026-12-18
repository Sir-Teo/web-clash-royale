import { waitForOpening } from "./battle-ready";
import { test, expect } from "@playwright/test";
import { EXTRA_CARDS } from "../../src/game/extra-card-ids";

test("additional APK cards have portraits and can enter practice", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
      }),
    ),
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await expect(page.locator("#collection-grid .native-card-ready")).toHaveCount(
    124,
    { timeout: 30000 },
  );
  for (const id of EXTRA_CARDS) {
    const card = page.locator(`[data-collection="${id}"]`);
    expect(await card.innerHTML()).toContain(`portrait-${id}.webp`);
  }
  await page.locator("#card-search").fill("Goblin");
  await page
    .locator('[data-collection="goblin-cage"]')
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("collection.jpg") });
  await page.locator('[data-collection="goblin-cage"]').click();
  await page.locator("#try-card-practice").click();
  await page.locator("[data-trial-slot]").first().click();
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#start-practice").click();
  await expect(
    page.getByRole("button", { name: "Pause battle", exact: true }),
  ).toBeVisible();
  await waitForOpening(page);
  await page
    .locator('#hand [data-native-card="goblin-cage"]')
    .click({ timeout: 5000 });
  const point = await page.evaluate(() =>
    (window as any).__arena.project(9, 22),
  );
  await page.mouse.click(point.x, point.y);
  await page.waitForFunction(
    () =>
      (window as any).__arena.state.units.some(
        (u: any) => u.card === "goblin-cage",
      ),
    null,
    { timeout: 5000 },
  );
  await page.waitForFunction(() =>
    (window as any).__arena.state.units.some(
      (u: any) => u.card === "goblin-cage" && u.hp < 780,
    ),
  );
  await page.screenshot({ path: test.info().outputPath("practice.jpg") });
  expect(errors).toEqual([]);
});

test("a Champion ability spends elixir without replacing a hand slot", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        deck: [
          "monk",
          "archer-queen",
          "skeleton-king",
          "little-prince",
          "barbarian-king",
          "mighty-miner",
          "golden-knight",
          "boss-bandit",
        ],
      }),
    ),
  );
  await page.goto("/");
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const state = () => page.evaluate(() => (window as any).__arena.state);
  const hand: string[] = (await state()).hand;
  const slot = hand.findIndex((x) =>
    [
      "monk",
      "archer-queen",
      "skeleton-king",
      "little-prince",
      "mighty-miner",
    ].includes(x),
  );
  expect(slot).toBeGreaterThanOrEqual(0);
  await page.locator(`#hand [data-slot="${slot}"]`).click();
  const point = await page.evaluate(() =>
    (window as any).__arena.project(9, 22),
  );
  await page.mouse.click(point.x, point.y);
  const activate = page.locator(`[data-ability="${hand[slot]}"]`);
  await expect(activate.locator("img")).toHaveAttribute("src", new RegExp("abilities/" + hand[slot] + "[.]png$"));
  await activate.locator("img").evaluate((img: HTMLImageElement) => img.decode());
  await expect(activate).toBeEnabled({ timeout: 12000 });
  await page.screenshot({ path: test.info().outputPath("ability.jpg") });
  const initial = page.viewportSize()!;
  for (const size of [
    initial,
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size);
    for (const control of [
      activate,
      page.locator("#pause-button"),
      page.locator("#emote-button"),
      page.locator("#battle-sound-button"),
    ]) {
      // WebKit rounds intersection ratios for fractional CSS widths. Check all four edges directly.
      await expect(control).toBeVisible();
      expect(
        await control.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.left >= 0 &&
            r.top >= 0 &&
            r.right <= innerWidth &&
            r.bottom <= innerHeight &&
            r.width >= 44 &&
            r.height >= 44 &&
            el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            )
          );
        }),
      ).toBe(true);
    }
  }
  await page.setViewportSize(initial);
  const before = await state();
  await activate.click();
  await expect(activate).toHaveCount(0);
  const after = await state();
  expect(after.hand).toEqual(before.hand);
  expect(after.elixir).toBeLessThan(before.elixir);
});

test("package rigs and stationary subjects load and deploy during a live battle", async ({
  page,
}, info) => {
  const cards = [
    "ronin",
    "minion-giant",
    "goblin-cage",
    "goblin-drill",
    "barbarian-king",
    "phoenix",
    "cannon-cart",
    "archers",
  ];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.text().includes("Using fallback model")) errors.push(m.text());
  });
  await page.addInitScript(
    (deck) =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          deck,
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
        }),
      ),
    cards,
  );
  await page.goto("/");
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const hand: string[] = await page.evaluate(
    () => (window as any).__arena.state.hand,
  );
  const slot = hand.findIndex((id) =>
    ["ronin", "minion-giant", "goblin-cage", "goblin-drill"].includes(id),
  );
  expect(slot).toBeGreaterThanOrEqual(0);
  await page.locator(`#hand [data-slot="${slot}"]`).click();
  const point = await page.evaluate(() =>
    (window as any).__arena.project(9, 22),
  );
  await page.mouse.click(point.x, point.y);
  await page.waitForFunction(
    (id) =>
      !(window as any).__arena.state.hand.includes(id) &&
      (window as any).__arena.state.time > 2.3,
    hand[slot],
  );
  await page.screenshot({ path: info.outputPath(hand[slot] + ".jpg") });
  expect(errors).toEqual([]);
});

test("Explosive Escape carries the deployed Mighty Miner across the arena in practice", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1",
    JSON.stringify({ version: 1, seenTutorial: true, music: false, sound: false })));
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await page.locator('[data-collection="mighty-miner"]').click();
  await expect(page.locator('[data-card-stat="Bomb damage"] b')).toHaveText("332");
  await expect(page.locator('[data-card-stat="Tunnel speed"] b')).toContainText("10.83");
  await page.locator("#try-card-practice").click();
  await page.locator("[data-trial-slot]").first().click();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator("#start-practice").click();
  await waitForOpening(page);
  await page.locator('#hand [data-native-card="mighty-miner"]').click();
  const point = await page.evaluate(() => (window as any).__arena.project(2.5, 22));
  await page.mouse.click(point.x, point.y);
  const ability = page.locator('[data-ability="mighty-miner"]');
  await expect(ability).toBeEnabled({ timeout: 12000 });
  const id = await page.evaluate(() => (window as any).__arena.state.units.find(
    (u: any) => u.card === "mighty-miner" && u.team === "blue").id);
  await ability.click();
  await page.waitForFunction(id => {
    const s = (window as any).__arena.state;
    return s.minerTrails.length && s.units.some((u: any) => u.id === id && u.x > 4 && u.x < 14);
  }, id, { timeout: 10000 });
  await page.screenshot({ path: test.info().outputPath("escape.png") });
  await page.waitForFunction(id => {
    const s = (window as any).__arena.state;
    return !s.minerTrails.length && s.units.some((u: any) => u.id === id && u.x > 14);
  }, id, { timeout: 10000 });
});

import { soloOpponent } from "../../src/game/opponents";
import { waitForOpening } from "./battle-ready";
import { expect, test } from "@playwright/test";
import { waitForMatchArt } from "./native-assets";

test.use({ serviceWorkers: "block" });

test("a cold lobby fetches just the towers, then streams both decks for combat", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", req => {
    const file = new URL(req.url()).pathname.split("/assets/").at(-1)!;
    if (/^(animations|buildings|effects)\//.test(file)) requests.push(file);
  });
  await page.addInitScript(() => {
    localStorage.removeItem("browser-royale.artwork");
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, sound: false, music: false, seenTutorial: true,
    }));
  });
  const bodies = () => requests.filter(file => /^(animations|buildings)\/.+\.json$/.test(file)).sort();
  await page.goto("/");
  await waitForMatchArt(page);
  const starter = [
    "animations/archers.json", "animations/giant.json", "animations/goblins.json",
    "animations/knight.json", "animations/mini-pekka.json", "animations/musketeer.json",
    "animations/tower-princess.json", "buildings/king.json",
  ];
  expect(bodies()).toEqual(["animations/tower-princess.json", "buildings/king.json"]);
  expect(requests.filter(file => /^(animations|buildings)\//.test(file))).toHaveLength(4);
  // Cold launches choose the seed after the opponent module finishes loading.
  // Exercise the shared Sparky atlas even when the opponent pool grows.
  const seed = Array.from({length: 1024}, (_, i) => i + 1)
    .find(n => soloOpponent(n, "classic").name === "Spark Commander")!;
  expect(seed).toBeDefined();
  const random = await page.evaluateHandle(() => Math.random);
  try {
    await page.evaluate(n => { Math.random = () => (n - 0.5) / 2147483646; }, seed);
    await page.locator("#battle-button").click();
    await expect.poll(() => page.evaluate(() => (window as any).__arena.state.seed)).toBe(seed);
  } finally {
    await page.evaluate(original => { Math.random = original; }, random);
    await random.dispose();
  }
  await waitForMatchArt(page);
  await expect.poll(() => page.evaluate(() => (window as any).__arena.state.matchArt.coreReady)).toBe(true);
  expect(bodies()).toEqual([...starter, "animations/bats.json", "animations/electro-wizard.json",
    "animations/mega-minion.json", "animations/sparky.json", "animations/spear-goblins.json"].sort());
  expect(requests.filter(file => file === "effects/chr_zap_machine-0.webp")).toHaveLength(1);
  expect(requests).not.toContain("animations/sparky-0.webp");
  expect(new Set(requests).size).toBe(requests.length);
});

test("a held placement upgrades in place when its troop arrives late", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/assets/animations/knight.json", async route => {
    await gate;
    await route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false,
    }));
  });
  const state = () => page.evaluate(() => (window as any).__arena.state);
  try {
    await page.goto("/");
    await page.evaluate(() => { Math.random = () => 0; });
    await page.locator("#battle-button").click();
    await waitForOpening(page, 5000);
    const slot = (await state()).hand.indexOf("knight");
    expect(slot).toBeGreaterThanOrEqual(0);
    await page.keyboard.press(String(slot + 1));
    await expect.poll(async () => (await state()).placement?.nativeCount).toBe(0);
    release();
    await expect.poll(async () => (await state()).placement?.nativeCount).toBe(1);
    expect((await state()).selected).toBe(slot);
  } finally {
    release();
  }
});

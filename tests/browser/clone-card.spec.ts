import { waitForOpening } from "./battle-ready";
import { test, expect } from "@playwright/test";
import { CARDS } from "../../src/game/cards";
import type { Replay } from "../../src/game/engine";
import { replaySeekValue } from "./audio-helpers";

test("cloned Bandit deals dash damage only after its own startup", async ({ page }) => {
  const deck: Replay["deck"] = ["bandit", "clone", "knight", "goblins", "giant", "golem", "musketeer", "archers"];
  const replay: Replay = {
    version: 65,
    rulesFamily: "origin",
    mode: "classic",
    seed: 52,
    deck,
    enemyDeck: deck,
    duration: 540,
    actions: [
      { tick: 420, team: "blue", card: "bandit", x: 4, y: 18 },
      { tick: 420, team: "red", card: "giant", x: 4, y: 12 },
      { tick: 466, team: "blue", card: "clone", x: 4, y: 18 },
    ],
  };
  await page.addInitScript((recording) => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1,
      seenTutorial: true,
      sound: false,
      history: [65, 64].map((version) => ({
        id: version,
        date: "2026-10-22T12:00:00Z",
        mode: "classic",
        winner: "draw",
        crowns: [0, 0],
        replay: { ...recording, version },
      })),
    }));
  }, replay);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const state = () => page.evaluate(() => {
    const { state } = (window as Window & { __arena?: { state: {
      time: number;
      rulesVersion: number;
      units: { card: string; hp: number }[];
    } } }).__arena!;
    return {
      tick: Math.round(state.time * 30),
      version: state.rulesVersion,
      giantHp: state.units.find((unit) => unit.card === "giant")?.hp,
      copies: state.units.filter((unit) => unit.card === "bandit" && unit.hp === 1).length,
    };
  });
  for (const [index, version] of [65, 64].entries()) {
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator(`[data-replay="${index}"]`).click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    const seek = page.getByRole("slider", { name: "Replay timeline" });
    for (const [tick, giantHp] of [[489, 3704], [512, version === 65 ? 3704 : 3317], [527, 3123]]) {
      await seek.fill(replaySeekValue((tick + 0.25) * 100 / replay.duration));
      await expect.poll(state, { timeout: 30000 }).toEqual({ tick, version, giantHp, copies: 1 });
    }
    await page.locator("#replay-exit").click();
  }
  expect(errors).toEqual([]);
});

test("Clone duplicates a friendly troop from the real desktop and phone hand", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        sound: false,
        seenTutorial: true,
        deck: [
          "clone",
          "skeletons",
          "goblins",
          "spear-goblins",
          "knight",
          "archers",
          "cannon",
          "zap",
        ],
      }),
    ),
  );
  await page.goto("/");
  const state = () => page.evaluate(() => (window as any).__arena?.state);
  await expect
    .poll(async () => (await state())?.loadedCards, { timeout: 60000 })
    .toBe(CARDS.length);
  await page.locator('#deck-preview [data-card-info="clone"]').click();
  await expect(page.locator(".detail-art.native-card-ready text")).toHaveText([
    "3",
    "Clone",
    "Level 11",
  ]);
  await expect(page.locator('[data-card-stat="Deploy delay"] b')).toHaveText("0.5 s");
  await expect(page.locator(".card-rule-note")).toContainText(
    "Intact shields and troops spawned by copies also have one hitpoint.",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  // Open with Skeletons and Clone together, without cycling a random deck
  // or relying on the opponent's contribution to the match action count.
  await page.evaluate((seed) => {
    Math.random = () => (seed - 1) / 2147483646;
  }, 48);
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const tap = async (x: number, y: number) => {
    const point = await page.evaluate(
      ({ x, y }) => (window as any).__arena.project(x, y),
      { x, y },
    );
    if (await page.evaluate(() => navigator.maxTouchPoints > 0))
      await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
  };
  const opening = await state();
  const troopSlot = opening.hand.indexOf("skeletons");
  const cloneSlot = opening.hand.indexOf("clone");
  expect(troopSlot).toBeGreaterThanOrEqual(0);
  expect(cloneSlot).toBeGreaterThanOrEqual(0);
  await page.locator(`#hand [data-slot="${troopSlot}"]`).click();
  await tap(4, 22);
  await expect.poll(async () => (await state()).lastPlayed).toBe("skeletons");
  await page.locator(`#hand [data-slot="${cloneSlot}"]`).click();
  await tap(4, 21.5);
  await expect.poll(async () => (await state()).lastPlayed).toBe("clone");
  await expect
    .poll(async () => (await state()).cloneFilter.length, { timeout: 15000 })
    .toBe(3);
  await page.screenshot({
    path: info.outputPath("clone-real-battle.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

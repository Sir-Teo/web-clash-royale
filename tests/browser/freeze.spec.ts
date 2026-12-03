import { test, expect } from "@playwright/test";
import { expectedEffects } from "./native-assets";
import { replaySeekValue } from "./audio-helpers";
import { waitForCombatScene } from "./combat-ready";
import type { Replay } from "../../src/game/engine";

test("replay Freeze preserves cast-time targets and the versioned lifetime", async ({ page }) => {
  const deck: Replay["deck"] = ["freeze", "tornado", "knight", "clone", "giant", "goblins", "musketeer", "archers"];
  const replay: Replay = {
    version: 66,
    rulesFamily: "origin",
    mode: "classic",
    seed: 80,
    deck,
    enemyDeck: deck,
    duration: 365,
    actions: [
      { tick: 174, team: "red", card: "knight", x: 4, y: 11 },
      { tick: 174, team: "blue", card: "freeze", x: 4, y: 11 },
      { tick: 255, team: "red", card: "goblins", x: 5, y: 11 },
    ],
  };
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    (recording) => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1,
      seenTutorial: true,
      sound: false,
      history: [66, 63, 62].map((version) => ({
        id: version,
        date: "2026-10-22T12:00:00Z",
        mode: "classic",
        winner: "draw",
        crowns: [0, 0],
        replay: { ...recording, version },
      })),
    })),
    replay,
  );
  await page.goto("/");
  const state = () => page.evaluate(() => {
    const state = (window as any).__arena.state;
    const coldIds = new Set<number>(state.coldFilter
      .filter((actor: { applied: boolean }) => actor.applied)
      .map((actor: { id: number }) => actor.id));
    const units = state.units as { card: string; id: number }[];
    return {
      version: state.rulesVersion,
      areaCount: state.freezeAreas.length,
      coldCards: units.filter((unit) => coldIds.has(unit.id)).map((unit) => unit.card).sort(),
      recruits: units.filter((unit) => unit.card === "goblins").length,
    };
  });
  for (const [index, version] of [66, 63, 62].entries()) {
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator(`[data-replay="${index}"]`).click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    const seek = page.getByRole("slider", { name: "Replay timeline" });
    const at = (tick: number) => seek.fill(replaySeekValue((tick + 0.25) * 100 / replay.duration));
    await at(289);
    await expect.poll(state, { timeout: 30000 }).toEqual({
      version,
      areaCount: 1,
      coldCards: version >= 63 ? ["knight"] : ["goblins", "goblins", "goblins", "knight"],
      recruits: 3,
    });
    await at(298);
    await expect.poll(state).toMatchObject(version === 66
      ? { areaCount: 1, coldCards: ["knight"] }
      : { areaCount: 0, coldCards: [] });
    await at(341);
    await expect.poll(state).toMatchObject({ areaCount: 0, coldCards: [] });
    await page.locator("#replay-exit").click();
  }
  expect(errors).toEqual([]);
});

test("native Freeze covers both teams, holds on pause and clears with the area", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/combat.html");
  await waitForCombatScene(page);
  await page.locator("#scenario").selectOption("freeze");
  await expect(page.locator("#status")).toContainText(
    `${expectedEffects} effects`,
    { timeout: 60000 },
  );
  const status = page.locator("#destruction");
  const areas = async () =>
    JSON.parse((await status.getAttribute("data-freeze-areas"))!);
  const state = async () =>
    JSON.parse((await status.getAttribute("data-state"))!);
  const cold = async () =>
    JSON.parse((await status.getAttribute("data-cold-filter"))!);
  const structures = async () =>
    JSON.parse((await status.getAttribute("data-cold-structures"))!);
  await page.locator("#freeze-cast").click();
  await expect.poll(async () => (await areas()).length).toBe(2);
  expect((await areas()).map((area: { team: string }) => area.team)).toEqual([
    "blue",
    "red",
  ]);
  expect((await state()).particles).toBe(220);
  expect((await state()).clips.snowflake_anim).toBeGreaterThan(0);
  await page.screenshot({
    path: info.outputPath("native-freeze-start.png"),
    fullPage: true,
  });
  await page.locator("#second").click();
  await expect
    .poll(async () =>
      (await areas()).map((area: { frame: number }) => area.frame),
    )
    .toEqual([30, 30]);
  await expect.poll(async () => (await cold()).length).toBe(2);
  await expect.poll(async () => (await structures()).length).toBe(2);
  expect(
    (await structures()).map((actor: { parts: number }) => actor.parts),
  ).toEqual([1, 1]);
  expect((await cold()).map((actor: { frame: number }) => actor.frame)).toEqual(
    [0, 0],
  );
  await page.locator("#step").click();
  await expect
    .poll(async () =>
      (await cold()).map((actor: { frame: number }) => actor.frame),
    )
    .toEqual([6, 6]);
  const heldAreas = await areas();
  const heldParticles = await state();
  const heldCold = await cold();
  await page.waitForTimeout(180);
  expect(await areas()).toEqual(heldAreas);
  expect(await state()).toEqual(heldParticles);
  expect(await cold()).toEqual(heldCold);
  await page.screenshot({
    path: info.outputPath("native-freeze-active.png"),
    fullPage: true,
  });
  for (let i = 0; i < 4; i++) await page.locator("#second").click();
  await expect.poll(async () => (await areas()).length).toBe(2);
  await page.locator("#second").click();
  await expect.poll(async () => (await areas()).length).toBe(0);
  for (let i = 0; i < 5; i++) await page.locator("#second").click();
  expect((await state()).particles).toBe(0);
  expect(await cold()).toEqual([]);
  expect(await structures()).toEqual([]);
  await page.locator("#freeze-towers").click();
  await page.locator("#step").click();
  await expect.poll(async () => (await structures()).length).toBe(2);
  expect(
    (await structures()).every((actor: { parts: number }) => actor.parts >= 3),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("native-freeze-towers.png"),
    fullPage: true,
  });
  await page.locator("#reset").click();
  await expect.poll(async () => (await areas()).length).toBe(0);
  await expect.poll(async () => (await structures()).length).toBe(0);
  expect(errors).toEqual([]);
});

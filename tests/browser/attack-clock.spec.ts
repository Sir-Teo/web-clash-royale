import { test, expect } from "@playwright/test";
import { expectedEffects } from "./native-assets";
import { replaySeekValue } from "./audio-helpers";
import type { Replay } from "../../src/game/engine";

test("replay visibly resumes a stunned attack and hits the new target under rules 64", async ({ page }) => {
  const deck: Replay["deck"] = ["musketeer", "knight", "goblins", "archers", "giant", "golem", "zap", "freeze"];
  const replay: Replay = {
    version: 64,
    rulesFamily: "origin",
    mode: "classic",
    seed: 26,
    deck,
    enemyDeck: deck,
    duration: 540,
    actions: [
      { tick: 420, team: "blue", card: "musketeer", x: 4, y: 18 },
      { tick: 420, team: "red", card: "giant", x: 4, y: 12 },
      { tick: 459, team: "red", card: "zap", x: 4, y: 18 },
      { tick: 465, team: "red", card: "knight", x: 4, y: 14 },
    ],
  };
  await page.addInitScript((recording) => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1,
      seenTutorial: true,
      sound: false,
      history: [64, 63].map((version) => ({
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
      projectileArtwork: { visible: boolean }[];
      units: { card: string; hp: number }[];
    } } }).__arena!;
    return {
      tick: Math.round(state.time * 30),
      version: state.rulesVersion,
      shots: state.projectileArtwork.filter((shot) => shot.visible).length,
      knightHp: state.units.find((unit) => unit.card === "knight")?.hp,
    };
  });
  for (const [index, version] of [64, 63].entries()) {
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator(`[data-replay="${index}"]`).click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    const seek = page.getByRole("slider", { name: "Replay timeline" });
    for (const [tick, shots] of [[481, 0], [482, version === 64 ? 1 : 0], [495, version === 63 ? 1 : 0]]) {
      await seek.fill(replaySeekValue((tick + 0.25) * 100 / replay.duration));
      await expect.poll(state, { timeout: 30000 }).toEqual({
        tick,
        version,
        shots,
        knightHp: version === 64 && tick === 495 ? 1448 : 1666,
      });
    }
    await page.locator("#replay-exit").click();
  }
  expect(errors).toEqual([]);
});

test("native attack clocks release real Mortar projectiles at the predicted steps on both teams", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const state = async () =>
    JSON.parse(
      (await page.locator("#destruction").getAttribute("data-attack-clock"))!,
    );
  const traces = [];
  for (const version of [27, 28]) {
    await page.goto(
      `/tests/fixtures/combat.html?scene=attack-clock&rules=${version}`,
    );
    await expect(page.locator("#status")).toContainText(
      `${expectedEffects} effects`,
      { timeout: 60000 },
    );
    await expect
      .poll(async () => {
        const current = await state();
        return (
          current.bodies.length === 8 &&
          current.bodies.every((body: any) => body.native)
        );
      })
      .toBe(true);
    const initial = await state();
    expect(initial.version).toBe(version);
    expect(initial.tick).toBe(0);
    for (const body of initial.bodies) expect(body.policy).toBe(version === 28);
    await page.locator("#second").click();
    await expect.poll(async () => (await state()).tick).toBe(30);
    const active = await state();
    for (const body of active.bodies) {
      const rate =
        version === 28
          ? { normal: 1, rage: 1.34, slow: 0.64, both: 0.86 }[
              body.mode as "normal"
            ]
          : { normal: 1, rage: 1.35, slow: 0.65, both: 1.35 * 0.65 }[
              body.mode as "normal"
            ];
      expect(body.cooldown).toBeCloseTo(100 - rate, 9);
      if (body.mode === "slow" || body.mode === "both")
        expect(body.remaining).toBeCloseTo(0.9 - rate, 9);
    }
    await page
      .locator("main")
      .screenshot({
        path: info.outputPath(`attack-clock-rules-${version}.png`),
      });
    await page.locator("#rebuild").click();
    await expect
      .poll(async () =>
        (await state()).bodies.every((body: any) => body.native),
      )
      .toBe(true);
    expect((await state()).bodies).toEqual(active.bodies);
    await page.locator("#second").click();
    await expect.poll(async () => (await state()).tick).toBe(60);
    const fired = await state();
    for (const body of fired.bodies) {
      const expected =
        version === 28
          ? { normal: 27, rage: 21, slow: 43, both: 32 }[body.mode as "normal"]
          : { normal: 27, rage: 20, slow: 42, both: 31 }[body.mode as "normal"];
      expect(body.releaseTick).toBe(expected);
      expect(body.remaining).toBeUndefined();
    }
    await page.locator("#second").click();
    await expect.poll(async () => (await state()).tick).toBe(90);
    const landed = await state();
    for (const body of landed.bodies)
      expect(body.targetHp).toBe(1e6 - body.damage);
    traces.push({ version, initial, active, fired, landed });
  }
  await info.attach("attack-clock-traces", {
    body: JSON.stringify(traces, null, 2),
    contentType: "application/json",
  });
  expect(errors).toEqual([]);
});

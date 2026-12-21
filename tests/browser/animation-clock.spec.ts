import { test, expect } from "@playwright/test";
import knight from "../../public/assets/animations/knight.json" with { type: "json" };
import minion from "../../public/assets/animations/mega-minion.json" with { type: "json" };
import bottle from "../../src/game/apk-rage-settings.json" with { type: "json" };
import wizards from "../../src/game/apk-wizard-settings.json" with { type: "json" };
import { leveledAreaDuration } from "../../src/game/combat";
import { expectedEffects } from "./native-assets";

type Body = {
  id: number;
  card: "knight" | "mega-minion";
  team: "blue" | "red";
  mode: "normal" | "rage" | "slow" | "both";
  clock?: number;
  frame: number;
  height: number;
  native: boolean;
  stun: number;
};
const rage = bottle.speedMultiplier, slow = wizards.slowMultiplier;
const rates = { normal: 1, rage, slow, both: rage * slow };
test("movement buffs and Freeze drive native troop loops through pause, rebuild and recovery", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/combat.html?scene=animation-clock");
  await expect(page.locator("#status")).toContainText(
    `${expectedEffects} effects`,
    { timeout: 60000 },
  );
  const state = async () =>
    JSON.parse(
      (await page
        .locator("#destruction")
        .getAttribute("data-animation-clock"))!,
    ) as { time: number; bodies: Body[] };
  await expect
    .poll(
      async () => (await state()).bodies.filter((body) => body.native).length,
    )
    .toBe(16);
  const check = (
    current: Awaited<ReturnType<typeof state>>,
    buffedTime: number,
    stoppedTime = 0,
  ) => {
    expect(current.bodies).toHaveLength(16);
    for (const body of current.bodies) {
      const clock =
        current.time - stoppedTime + buffedTime * (rates[body.mode] - 1);
      if (body.mode === "normal" && stoppedTime === 0)
        expect(body.clock).toBeUndefined();
      else
        expect(
          body.clock,
          `${body.team} ${body.card} ${body.mode}, stun ${body.stun}`,
        ).toBeCloseTo(clock, 8);
      const source = body.card === "knight" ? knight : minion;
      const clips = source.clips as Record<
        string,
        { fps: number; frames: number[] }
      >;
      const clip = clips[`${body.team}-idle-${body.team === "blue" ? 1 : 9}`];
      const index =
        Math.floor((clock + body.id * 0.13) * clip.fps + 1e-6) %
        clip.frames.length;
      expect(body.frame).toBe(clip.frames[index]);
      if (body.card === "mega-minion")
        expect(body.height).toBeCloseTo(
          1.5 + Math.sin(clock * 4 + body.id) * 0.12,
          8,
        );
    }
  };
  await page.locator("#second").click();
  await expect.poll(async () => (await state()).time).toBe(1);
  check(await state(), 1);
  const paused = await state();
  await page.waitForTimeout(180);
  expect(await state()).toEqual(paused);
  await page.locator("#rebuild").click();
  await expect
    .poll(
      async () => (await state()).bodies.filter((body) => body.native).length,
    )
    .toBe(16);
  check(await state(), 1);
  await page.locator("#second").click();
  await expect.poll(async () => (await state()).time).toBe(2);
  check(await state(), 2);
  await page.screenshot({
    path: info.outputPath("buffed-native-loops.png"),
    fullPage: true,
  });
  const freezeDuration = leveledAreaDuration("freeze");
  await page.locator("#clock-freeze").click();
  for (let frozen = 1; frozen <= Math.floor(freezeDuration); frozen++) {
    await page.locator("#second").click();
    await expect.poll(async () => (await state()).time).toBe(2 + frozen);
    check(await state(), 2, frozen);
    expect((await state()).bodies.every((body) => body.stun > 0)).toBe(true);
    if (frozen === 2) {
      const held = await state();
      await page.locator("#rebuild").click();
      await expect
        .poll(
          async () =>
            (await state()).bodies.filter((body) => body.native).length,
        )
        .toBe(16);
      expect(await state()).toEqual(held);
    }
  }
  let frozen = Math.floor(freezeDuration);
  while (frozen + 1e-8 < freezeDuration) {
    await page.locator("#step").click();
    frozen = Math.min(freezeDuration, frozen + 0.1);
    await expect
      .poll(async () => (await state()).time)
      .toBeCloseTo(2 + frozen, 8);
    check(await state(), 2, frozen);
    expect((await state()).bodies.every((body) => body.stun > 0)).toBe(true);
  }
  await page.screenshot({
    path: info.outputPath("stopped-native-loops.png"),
    fullPage: true,
  });
  await page.locator("#step").click();
  await expect
    .poll(async () => (await state()).time)
    .toBeCloseTo(2 + freezeDuration + 0.1, 8);
  check(await state(), 2.1, freezeDuration);
  expect((await state()).bodies.every((body) => body.stun === 0)).toBe(true);
  await page.locator("#clock-clear").click();
  await page.locator("#second").click();
  await expect
    .poll(async () => (await state()).time)
    .toBeCloseTo(3.1 + freezeDuration, 8);
  check(await state(), 2.1, freezeDuration);
  expect(errors).toEqual([]);
});

import { test, expect } from "@playwright/test";
import { expectedEffects } from "./native-assets";

for (const scenario of ["hog-jump", "prince-jump"])
  test(scenario + " clears the river and lands with native dust on desktop and phone", async ({
    page,
  }, info) => {
    test.setTimeout(240000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/tests/fixtures/combat.html");
    await page.locator("#scenario").selectOption(scenario);
    await expect(page.locator("#status")).toContainText(
      `${expectedEffects} effects`,
      { timeout: 60000 },
    );
    const state = async () =>
      JSON.parse(
        (await page.locator("#destruction").getAttribute("data-state"))!,
      );
    const riders = async () =>
      JSON.parse(
        (await page.locator("#destruction").getAttribute("data-hog-jump"))!,
      );
    const step = async () => {
      const before = (await state()).time;
      await page.locator("#step").click();
      await expect
        .poll(async () => (await state()).time)
        .toBeGreaterThan(before + 0.099);
    };
    for (
      let i = 0;
      i < 80 &&
      !(await riders()).every(
        (h: any) => h.height > 1.5 && h.y > 14.8 && h.y < 17.2,
      );
      i++
    )
      await step();
    const airborne = await riders();
    expect(airborne.map((h: any) => h.card).sort()).toEqual(scenario === "hog-jump"
      ? ["hog-rider", "hog-rider"] : ["dark-prince", "prince"]);
    expect(
      airborne.every((h: any) => h.height > 1.5 && h.y > 14.8 && h.y < 17.2),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(scenario + "-airborne.png"),
      fullPage: true,
    });
    const landed = (rider: any) => rider.height === 0 &&
      (rider.team === "blue" ? rider.y <= 14.8 : rider.y >= 17.2);
    for (let i = 0; i < 40 && !(await riders()).every(landed); i++) await step();
    expect((await riders()).every(landed)).toBe(true);
    const landing = await state();
    expect(landing.particles).toBeGreaterThanOrEqual(50);
    expect(landing.ground).toBeGreaterThan(0);
    await page.screenshot({
      path: info.outputPath(scenario + "-landing.png"),
      fullPage: true,
    });
    await page.waitForTimeout(180);
    expect(await state()).toEqual(landing);
    for (let i = 0; i < 12; i++) await step();
    expect((await riders()).every(landed)).toBe(true);
    expect(errors).toEqual([]);
  });

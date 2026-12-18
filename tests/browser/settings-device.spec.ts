import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test.use({ hasTouch: true, serviceWorkers: "block" });

test("More Settings keeps changes pending and applies the frame target and touch feedback on save", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false,
      deck: ["archers", "goblins", "spear-goblins", "skeletons", "knight", "minions", "bomber", "bats"],
    }));
    (window as any).pulses = [];
    Object.defineProperty(navigator, "vibrate", { value: (ms: number) => {
      (window as any).pulses.push(ms);
      return true;
    } });
  });
  const target = () => page.evaluate(() => (window as any).__arena?.state.renderTargetFps);
  const pulses = () => page.evaluate(() => (window as any).pulses);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.locator("#arena-settings").click();
  const current = await target();
  const more = page.getByRole("button", { name: "More Settings" });
  const high = page.getByRole("checkbox", { name: "High Frame Rate" });
  const haptics = page.getByRole("checkbox", { name: "Haptic Feedback" });
  await more.tap();
  await expect(haptics).not.toBeChecked();
  await high.tap();
  await haptics.tap();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await more.tap();
  expect(await high.isChecked()).toBe(current === 60);
  await expect(haptics).not.toBeChecked();
  await high.tap();
  await haptics.tap();
  await page.setViewportSize({ width: 568, height: 320 });
  for (const control of [high, haptics, page.locator("#device-done")]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await page.locator("#device-done").tap();
  expect(await target()).toBe(current);
  await page.getByRole("button", { name: "Save settings" }).tap();
  const next = current === 60 ? 30 : 60;
  expect(await target()).toBe(next);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator("#battle-button").tap();
  await waitForOpening(page);
  expect(await target()).toBe(next);
  await page.locator("#hand [data-native-card]").first().tap();
  for (const y of [7, 22]) {
    const p = await page.evaluate(y => (window as any).__arena.project(9, y), y);
    await page.touchscreen.tap(p.x, p.y);
    expect(await pulses()).toEqual(y === 7 ? [] : [12]);
  }
});

test("unavailable haptics stay disabled", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "vibrate", { value: undefined });
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({ version: 1, seenTutorial: true, sound: false }));
  });
  await page.goto("/");
  await page.locator("#arena-settings").click();
  await page.locator("#open-more-settings").click();
  await expect(page.locator("#haptic-feedback")).toBeDisabled();
  await expect(page.locator("#haptics-note")).toContainText("not supported");
});

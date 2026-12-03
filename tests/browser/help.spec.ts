import { test, expect, type Page } from "@playwright/test";
import { expectedCards } from "./native-assets";

test.use({ serviceWorkers: "block" });
const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena?.state);

test.beforeEach(async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        name: "Learning King",
        sound: false,
        music: false,
        seenTutorial: true,
      }),
    );
  }, key);
  await page.goto("/");
  await expect
    .poll(async () => (await state(page))?.loadedCards, { timeout: 60000 })
    .toBe(expectedCards);
});

test("keeps lobby Help and About readable and returns to their openers", async ({
  page,
}, info) => {
  const before = await saved(page);
  const dialog = page.getByRole("dialog");
  const close = page.getByRole("button", { name: "Close dialog" });
  const open = async (id: string) => {
    const opener = page.locator(id);
    expect((await opener.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (info.project.use.hasTouch) await opener.tap();
    else await opener.click();
    return opener;
  };
  const fit = async () => {
    await expect(close).toBeInViewport({ ratio: 1 });
    expect(
      await dialog.evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
    ).toBe(true);
    const bounds = (await close.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
  };

  await page.setViewportSize({ width: 844, height: 390 });
  const help = await open("#how-to-play");
  await expect(dialog).toHaveAccessibleName("Your first crown starts here.");
  for (const viewport of [
    { width: 844, height: 390 },
    { width: 320, height: 300 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await fit();
    const instructions = dialog.locator(".help-steps p").first();
    expect(
      await instructions.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
    ).toBeGreaterThanOrEqual(13);
    expect(
      await dialog.locator(".keyboard-help").evaluate((e) =>
        parseFloat(getComputedStyle(e).fontSize),
      ),
    ).toBeGreaterThanOrEqual(11);
  }
  const done = dialog.getByRole("button", { name: "Ready for the arena" });
  expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await close.press("Tab");
  await expect(done).toBeFocused();
  await expect(done).toBeInViewport({ ratio: 1 });
  await done.press("Enter");
  await expect(help).toBeFocused();

  await page.setViewportSize({ width: 320, height: 300 });
  const about = await open("#about-button");
  await expect(dialog).toHaveAccessibleName("Made for the love of the game.");
  await fit();
  await dialog.screenshot({
    path: info.outputPath("compact-about.png"),
    animations: "disabled",
  });
  expect(
    await dialog.locator(".about-content p").first().evaluate((e) =>
      parseFloat(getComputedStyle(e).fontSize),
    ),
  ).toBeGreaterThanOrEqual(13);
  expect(
    await dialog.locator(".about-content small").evaluate((e) =>
      parseFloat(getComputedStyle(e).fontSize),
    ),
  ).toBeGreaterThanOrEqual(11);
  const attribution = dialog.getByRole("link", { name: /RoyaleAPI/ });
  await close.press("Tab");
  await expect(attribution).toBeFocused();
  await expect(attribution).toBeInViewport({ ratio: 1 });
  await attribution.press("Escape");
  await expect(about).toBeFocused();
  expect(await saved(page)).toBe(before);
});

test("opens help from phone settings and restores unsaved controls and focus", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const before = await saved(page);
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  await page
    .getByRole("button", { name: "Battle settings", exact: true })
    .click();
  await page.locator("#player-name").fill("New Learner");
  await page.locator("#sound-setting").check();
  await page.locator("#music-setting").check();
  const help = page.locator("#settings-help");
  await help.scrollIntoViewIfNeeded();
  expect((await help.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const scroll = await page
    .getByRole("dialog")
    .evaluate((dialog) => dialog.scrollTop);
  await help.click();
  await expect(
    page.getByRole("heading", {
      name: "Your first crown starts here.",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText(
    "The Log starts on your side",
  );
  await expect(page.getByRole("dialog")).toContainText(
    "Miner can tunnel across the river",
  );
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await page
        .getByRole("dialog")
        .evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page
      .locator(".help-steps p")
      .first()
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
  ).toBeGreaterThanOrEqual(13);
  expect(
    await page
      .locator(".keyboard-help")
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
  ).toBeGreaterThanOrEqual(11);
  await page.getByRole("dialog").evaluate((dialog) => (dialog.scrollTop = 0));
  await page.screenshot({
    path: info.outputPath("phone-help.png"),
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Back to settings", exact: true })
    .click();
  await expect(help).toBeFocused();
  await expect(page.locator("#player-name")).toHaveValue("New Learner");
  await expect(page.locator("#sound-setting")).toBeChecked();
  await expect(page.locator("#music-setting")).toBeChecked();
  // Compare scroll at the same phone size used when Settings was left.
  if (info.project.name !== "desktop")
    expect(
      await page.getByRole("dialog").evaluate((dialog) => dialog.scrollTop),
    ).toBeCloseTo(scroll, 0);
  expect(await saved(page)).toBe(before);
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Battle settings", exact: true }),
  ).toBeFocused();
  expect(JSON.parse((await saved(page))!)).toMatchObject({
    name: "New Learner",
    sound: true,
    music: true,
  });
  expect(errors).toEqual([]);
});

test("keeps a solo battle paused through help and resumes after closing settings", async ({
  page,
}) => {
  const before = await saved(page);
  await page.locator("#battle-button").click();
  await expect
    .poll(async () => (await state(page)).intro.blocking, { timeout: 30000 })
    .toBe(false);
  await expect
    .poll(async () => (await state(page)).time, { timeout: 10000 })
    .toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "Battle settings", exact: true })
    .click();
  await expect.poll(async () => (await state(page)).paused).toBe(true);
  const pausedTime = (await state(page)).time;
  await page.locator("#settings-help").click();
  await expect(
    page.getByRole("heading", {
      name: "Your first crown starts here.",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to settings", exact: true })
    .click();
  expect((await state(page)).time).toBe(pausedTime);
  expect((await state(page)).paused).toBe(true);
  expect(await saved(page)).toBe(before);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  await expect
    .poll(async () => (await state(page)).time)
    .toBeGreaterThan(pausedTime);
  await expect(page.locator("#arena-canvas canvas")).toBeFocused();
});

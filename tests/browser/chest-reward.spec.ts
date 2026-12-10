import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { visuallySamePixels } from "./pixel-equality";

const key = "browser-royale.profile.v1";
const short = { width: 320, height: 300 };

async function openLobby(page: Page) {
  await page.setViewportSize(short);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    ({ key }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            gold: 4200,
            seenTutorial: true,
            sound: false,
            music: false,
            chests: ["silver", "gold", "magical"],
          }),
        );
    },
    { key },
  );
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
}

const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);

const visibleBox = async (control: Locator) =>
  control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const container = element.closest(".modal")?.getBoundingClientRect();
    const nav = document.querySelector(".primary-nav")!;
    const bottom =
      container?.bottom ??
      (getComputedStyle(nav).position === "fixed"
        ? nav.getBoundingClientRect().top
        : innerHeight);
    return {
      top: box.top - (container?.top ?? 0),
      bottom: bottom - box.bottom,
      left: box.left - (container?.left ?? 0),
      right: (container?.right ?? innerWidth) - box.right,
    };
  });

test("chest artwork clears the slot labels and the full reward fits after rotation", async ({
  page,
}, info) => {
  const portrait = { width: 320, height: 568 };
  const resize = async (size: { width: number; height: number }) => {
    await page.setViewportSize(size);
    await page.waitForFunction(
      ({ width, height }) => innerWidth === width && innerHeight === height,
      size,
    );
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  };
  await openLobby(page);
  const slots = page.locator("#chest-slots");
  const slot = page.locator('[data-chest="1"]');
  await slot.scrollIntoViewIfNeeded();
  await slots.evaluate((node) => node.scrollIntoView({ block: "center" }));
  const artGaps = await slots.locator("button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const slot = button.getBoundingClientRect();
      const art = button.querySelector("img")!.getBoundingClientRect();
      const action = button.querySelector("span")!.getBoundingClientRect();
      return {
        artToLabel: action.top - art.bottom,
        artToSlotTop: art.top - slot.top,
        artToSlotLeft: art.left - slot.left,
        artToSlotRight: slot.right - art.right,
      };
    }),
  );
  expect(artGaps).toHaveLength(3);
  for (const [index, gaps] of artGaps.entries())
    expect(
      Math.min(...Object.values(gaps)),
      `chest slot ${index + 1} artwork clearance`,
    ).toBeGreaterThanOrEqual(3);
  await page.screenshot({
    path: info.outputPath("compact-chest-tray.png"),
    animations: "disabled",
  });

  await slot.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Close dialog" });
  const done = dialog.locator("#claim-done");
  const art = dialog.locator(".reward-chest");
  const decodeArt = () =>
    art.evaluate((image: HTMLImageElement) => image.decode());
  await expect(close).toBeFocused();
  await expect(dialog.getByRole("heading", { name: "Gold chest" })).toBeVisible();
  await expect(dialog.locator(".reward-items")).toContainText("+350");
  await decodeArt();
  const afterGold = await saved(page);
  expect(afterGold).toMatchObject({ gold: 4550, chests: ["silver", "magical"] });

  const captureReward = async (label: string) => {
    const png = await dialog.screenshot({
      path: info.outputPath(`chest-reward-${label}.png`),
      animations: "disabled",
      style: ".modal-backdrop { background: #0b1522; backdrop-filter: none; }",
    });
    return sharp(png).ensureAlpha().raw().toBuffer();
  };
  const checkRewardLayout = async (size: { width: number; height: number }) => {
    await resize(size);
    const layout = await dialog.evaluate((element) => ({
      width: element.scrollWidth - element.clientWidth,
      height: element.scrollHeight - element.clientHeight,
      scroll: element.scrollTop,
    }));
    expect(layout, `${size.width}×${size.height} reward dialog`).toEqual({
      width: 0,
      height: 0,
      scroll: 0,
    });
    for (const control of [close, done]) {
      const { width, height } = (await control.boundingBox())!;
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
      expect(
        Math.min(...Object.values(await visibleBox(control))),
      ).toBeGreaterThanOrEqual(8);
    }
  };
  await checkRewardLayout(short);
  const before = await captureReward("320x300");
  for (const size of [
    portrait,
    { width: 844, height: 390 },
    { width: 568, height: 320 },
    { width: 1440, height: 481 },
    { width: 1440, height: 581 },
    { width: 320, height: 561 },
  ]) {
    await checkRewardLayout(size);
    if (size === portrait || size.height === 390)
      await captureReward(`${size.width}x${size.height}`);
  }
  await checkRewardLayout(short);
  expect(
    visuallySamePixels(before, await captureReward("320x300-return")),
  ).toBe(true);

  await checkRewardLayout(portrait);
  await page.keyboard.press("Tab");
  await expect(done).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(slot).toBeFocused();
  await expect(slot).toContainText("magical");
  const returned = await visibleBox(slot);
  expect(Math.min(...Object.values(returned))).toBeGreaterThanOrEqual(7);
  expect(await saved(page)).toEqual(afterGold);

  await slot.click();
  await expect(dialog.getByRole("heading", { name: "Magical chest" })).toBeVisible();
  await expect(dialog.locator(".reward-items")).toContainText("+750");
  await decodeArt();
  await checkRewardLayout(short);
  await captureReward("magical-320x300");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Open silver chest" }),
  ).toBeFocused();
  await page.locator('[data-chest="0"]').click();
  await expect(dialog.getByRole("heading", { name: "Silver chest" })).toBeVisible();
  await expect(dialog.locator(".reward-items")).toContainText("+150");
  await decodeArt();
  await checkRewardLayout(short);
  await captureReward("silver-320x300");
  await done.click();
  const heading = page.getByRole("heading", { name: "Victory chests" });
  await expect(heading).toBeFocused();
  expect(
    Math.min(...Object.values(await visibleBox(heading))),
  ).toBeGreaterThanOrEqual(7);
  await expect(page.locator("[data-chest]")).toHaveCount(0);
  expect(await saved(page)).toMatchObject({ gold: 5450, chests: [] });
  await page.reload();
  await expect(page.locator("#chest-count")).toHaveText("0 / 4");
  await expect(page.locator("#gold")).toHaveText("5,450");
});

test("closing a chest receipt returns to a current slot after another tab claims one", async ({
  page,
  context,
}) => {
  await openLobby(page);
  await page.getByRole("button", { name: "Open magical chest" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Magical chest" }),
  ).toBeVisible();
  await expect(page.locator("#chest-count")).toHaveText("2 / 4");

  const other = await context.newPage();
  await openLobby(other);
  await other.getByRole("button", { name: "Open gold chest" }).click();
  await other.locator(".modal-backdrop").click({ position: { x: 4, y: 4 } });
  await expect(other.getByRole("dialog")).toHaveCount(0);
  const afterGold = await saved(other);
  expect(afterGold).toMatchObject({ gold: 5300, chests: ["silver"] });
  await other.close();

  await expect(page.locator("#chest-count")).toHaveText("2 / 4");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(dialog).toHaveCount(0);
  const remaining = page.getByRole("button", { name: "Open silver chest" });
  await expect(remaining).toBeFocused();
  expect(
    Math.min(...Object.values(await visibleBox(remaining))),
  ).toBeGreaterThanOrEqual(7);
  await expect(page.locator("#chest-count")).toHaveText("1 / 4");
  expect(await saved(page)).toEqual(afterGold);
});

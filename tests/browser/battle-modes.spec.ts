import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { visuallySamePixels } from "./pixel-equality";

const short = { width: 320, height: 300 };
const portrait = { width: 320, height: 568 };
const landscape = { width: 844, height: 390 };
const key = "browser-royale.profile.v1";
const dialog = (page: Page) => page.getByRole("dialog");
const opener = (page: Page) => page.locator(".mode-select");
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
async function resize(page: Page, size: { width: number; height: number }) {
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
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(short);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
      }),
    );
  }, key);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
});

test("all battle options and draft shortcuts fit with readable copy and full tap targets", async ({
  page,
}, info) => {
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toHaveAccessibleName("Choose your battle");
  for (const size of [
    short,
    { width: 360, height: 360 },
    portrait,
    { width: 320, height: 401 },
    { width: 320, height: 741 },
    { width: 320, height: 841 },
    { width: 568, height: 320 },
    landscape,
    { width: 844, height: 300 },
    { width: 420, height: 480 },
    { width: 421, height: 480 },
    { width: 320, height: 501 },
    { width: 721, height: 501 },
    { width: 721, height: 551 },
    { width: 1440, height: 900 },
  ]) {
    await resize(page, size);
    const layout = await dialog(page).evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      const button = (element: Element) => {
        const box = element.getBoundingClientRect();
        return {
          target: Math.min(box.width, box.height),
          clearance: Math.min(
            box.top - bounds.top,
            bounds.bottom - box.bottom,
            box.left - bounds.left,
            bounds.right - box.right,
          ),
        };
      };
      const modeButton = document.querySelector(".mode-select")!;
      const modeBox = modeButton.getBoundingClientRect();
      return {
        overflow: [
          panel.scrollWidth - panel.clientWidth,
          panel.scrollHeight - panel.clientHeight,
          panel.scrollTop,
        ],
        close: button(panel.querySelector(".close-modal")!),
        drafts: [...panel.querySelectorAll("[data-format]")].map(button),
        opener: {
          target: Math.min(modeBox.width, modeBox.height),
          label: parseFloat(getComputedStyle(modeButton).fontSize),
          gap: Math.min(
            modeBox.left -
              document.querySelector(".arena-heading h1")!.getBoundingClientRect().right,
            document.querySelector("#arena-settings")!.getBoundingClientRect().left -
              modeBox.right,
          ),
        },
        entries: [...panel.querySelectorAll(".mode-option")].map((element) => {
          const title = element.querySelector(".mode-option-title")!;
          const copy = element.querySelector(".mode-option-copy")!;
          const tile = element.getBoundingClientRect();
          const text = document.createRange();
          const textFits = [title, copy].every((label) => {
            text.selectNodeContents(label);
            return [...text.getClientRects()].every(
              (line) =>
                line.left >= tile.left + 4 && line.right <= tile.right - 4,
            );
          });
          return {
            ...button(element),
            title: parseFloat(getComputedStyle(title).fontSize),
            copy: parseFloat(getComputedStyle(copy).fontSize),
            textGap:
              copy.getBoundingClientRect().top -
              title.getBoundingClientRect().bottom,
            textFits,
          };
        }),
      };
    });
    const label = `${size.width}×${size.height}`;
    if ([short, portrait, landscape].includes(size)) {
      await dialog(page).screenshot({
        path: info.outputPath(`modes-${label}.png`),
        animations: "disabled",
      });
    }
    expect.soft(layout.overflow, label).toEqual([0, 0, 0]);
    expect.soft(layout.close.target, label).toBeGreaterThanOrEqual(44);
    expect.soft(layout.close.clearance, label).toBeGreaterThanOrEqual(8);
    expect(layout.entries).toHaveLength(8);
    expect(layout.drafts).toHaveLength(3);
    for (const entry of layout.drafts) {
      expect.soft(entry.target, label).toBeGreaterThanOrEqual(44);
      expect.soft(entry.clearance, label).toBeGreaterThanOrEqual(8);
    }
    for (const [index, entry] of layout.entries.entries()) {
      const choice = `${label}, choice ${index + 1}`;
      expect.soft(entry.target, choice).toBeGreaterThanOrEqual(44);
      expect.soft(entry.clearance, choice).toBeGreaterThanOrEqual(8);
      expect.soft(entry.title, choice).toBeGreaterThanOrEqual(13);
      expect.soft(entry.copy, choice).toBeGreaterThanOrEqual(11);
      expect.soft(entry.textGap, choice).toBeGreaterThanOrEqual(2);
      expect.soft(entry.textFits, choice).toBe(true);
    }
    expect.soft(layout.opener.target, label).toBeGreaterThanOrEqual(44);
    expect.soft(layout.opener.label, label).toBeGreaterThanOrEqual(12);
    expect.soft(layout.opener.gap, label).toBeGreaterThanOrEqual(4);
  }
});

test("both practice routes restore the same chooser and daily opens by touch or mouse", async ({
  page,
}, info) => {
  const before = await saved(page);
  const modeButton = opener(page);
  if (info.project.use.hasTouch) await modeButton.tap();
  else await modeButton.click();
  const panel = dialog(page);
  await expect(panel).toHaveAccessibleName("Choose your battle");
  const classic = panel.locator('[data-mode="classic"]');
  const double = panel.locator('[data-mode="double"]');
  const triple = panel.locator('[data-mode="triple"]');
  const seven = panel.locator('[data-mode="seven"]');
  const ramp = panel.locator('[data-mode="ramp"]');
  const training = panel.locator('[data-mode="training"]');
  const practice = panel.locator("#choose-practice-opponent");
  const daily = panel.locator("#choose-daily-practice");
  const back = panel.getByRole("button", { name: "Back to battle modes" });

  await expect(classic).toHaveAttribute("aria-current", "true");
  await expect(classic).toHaveAccessibleName("Classic 1v1");
  await expect(classic).toHaveAccessibleDescription("Win trophies and chests.");
  await expect(panel.getByRole("button", { name: "Close dialog" })).toBeFocused();
  for (const option of [classic, double, triple, seven, ramp, training, practice, daily]) {
    await page.keyboard.press("Tab");
    await expect(option).toBeFocused();
  }
  const original = await panel.elementHandle();
  const capture = async (label: string) => {
    await page.mouse.move(0, 0);
    await expect(
      panel.locator("#choose-daily-practice:focus-visible"),
    ).toHaveCount(1);
    const png = await panel.screenshot({
      path: info.outputPath(`modes-${label}.png`),
      animations: "disabled",
      style: ".modal-backdrop { background: #0b1522; backdrop-filter: none; }",
    });
    return sharp(png).ensureAlpha().raw().toBuffer();
  };
  const initialPixels = await capture("before");

  await page.keyboard.press("Enter");
  await expect(panel).toHaveAccessibleName("Daily practice");
  await resize(page, landscape);
  await resize(page, short);
  await back.press("Enter");
  await expect(daily).toBeFocused();
  expect(
    visuallySamePixels(initialPixels, await capture("after-daily")),
  ).toBe(true);

  if (info.project.use.hasTouch) await daily.tap();
  else await daily.click();
  await expect(panel).toHaveAccessibleName("Daily practice");
  await back.click();
  await expect(daily).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(practice).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel).toHaveAccessibleName("Choose a practice opponent");
  await resize(page, landscape);
  await back.press("Enter");
  await expect(practice).toBeFocused();
  await expect(practice).toBeInViewport({ ratio: 1 });
  expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
  await resize(page, short);
  await page.keyboard.press("Tab");
  await expect(daily).toBeFocused();
  expect(
    visuallySamePixels(initialPixels, await capture("after-practice")),
  ).toBe(true);

  await page.keyboard.press("Escape");
  await expect(modeButton).toBeFocused();
  await page.keyboard.press("Enter");
  await double.press("Space");
  await expect(panel).toHaveCount(0);
  await expect(modeButton).toBeFocused();
  await expect(modeButton).toHaveAccessibleName("Battle mode: Double elixir");
  await page.keyboard.press("Enter");
  await expect(double).toHaveAttribute("aria-current", "true");
  await expect(panel.locator('[aria-current="true"]')).toHaveCount(1);
  expect(await saved(page)).toBe(before);
});

test("mode badges follow the selected pace and compact titles expand on rotation", async ({page}) => {
  await resize(page, landscape);
  for (const [mode, title, art, rate] of [
    ["classic", "1v1 Battle", "classic", ""],
    ["double", "Double Elixir Battle", "elixir", "2x"],
    ["triple", "Triple Elixir Battle", "elixir", "3x"],
    ["seven", "7x Elixir", "elixir", "7x"],
    ["ramp", "Ramp Up Battle", "ramp", ""],
    ["training", "Training Camp", "training", ""],
  ]) {
    await opener(page).click();
    const button = page.locator(`[data-mode="${mode}"]`);
    await expect(button).toHaveAccessibleName(title);
    const icon = button.locator(".mode-art image");
    const href = await icon.getAttribute("href");
    expect(href).toContain("/lobby/mode-"+art+".webp");
    await icon.evaluate(async el => {
      const img = new Image();
      img.src = el.getAttribute("href")!;
      await img.decode();
    });
    await button.click();
    await expect(opener(page).locator("image")).toHaveAttribute("href", href!);
    await expect(opener(page).locator(".mode-art")).toHaveText(rate);
  }
  await opener(page).click();
  await resize(page, short);
  await expect(page.locator('[data-mode="triple"]')).toHaveAccessibleName("Triple elixir");
});

test("draft shortcuts preserve the selected battle and restore focus after rotation", async ({page}, info) => {
  const before = await saved(page);
  await opener(page).click();
  await page.locator('[data-mode="double"]').click();
  await opener(page).click();
  for (const [id,title] of [
    ["draft","Draft Battle"], ["picks","Mega Draft Challenge"], ["classic","Classic Decks Battle"],
  ]) {
    const button = page.locator(`[data-format="${id}"]`);
    await resize(page, short);
    if (info.project.use.hasTouch) await button.tap();
    else await button.press("Enter");
    await expect(dialog(page)).toHaveAccessibleName(title);
    await expect(page.locator("#draft-back")).toHaveText("Back to modes");
    await resize(page, portrait);
    if (id === "picks") await page.keyboard.press("Escape");
    else await page.locator("#draft-back").click();
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport({ratio:1});
    await expect(page.locator("[data-mode=double]")).toHaveAttribute("aria-current","true");
  }
  expect(await saved(page)).toBe(before);
  await page.locator("[data-format=classic]").click();
  await expect(page.locator("#classic-rotation")).toHaveValue("friendly");
  await page.locator("#start-draft").click();
  await expect(page.locator(".competitor.enemy div > span")).toHaveText("Classic decks · Classic 1v1 · Practice AI");
});

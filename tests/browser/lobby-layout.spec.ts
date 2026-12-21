import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const short = { width: 320, height: 300 };
const portrait = { width: 320, height: 568 };
const landscape = { width: 844, height: 390 };
const desktop = { width: 1440, height: 900 };
const key = "browser-royale.profile.v1";
const primary = [
  ".sound-toggle",
  ".mode-select",
  "#arena-settings",
  "#battle-button",
  "#friend-button",
  '[data-nav="battle"]',
  '[data-nav="shop"]',
  '[data-nav="upgrades"]',
  '[data-nav="cards"]',
  '[data-nav="history"]',
];

type ArenaState = {
  renderedFrames: number;
  frameLoopRunning: boolean;
  renderPending: boolean;
  intro: { blocking: boolean };
  time: number;
};
const state = (page: Page) =>
  page.evaluate(
    () =>
      (window as Window & { __arena?: { state: ArenaState } }).__arena?.state,
  );
const ready = (page: Page) =>
  expect
    .poll(
      async () => {
        const current = await state(page);
        return (
          !!current && current.renderedFrames > 0 && !current.renderPending
        );
      },
      { timeout: 30000 },
    )
    .toBe(true);

async function openLobby(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto("/");
  await ready(page);
  await page.evaluate(() => document.fonts.ready);
}

async function resize(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.waitForFunction(
    ({ width, height }) =>
      matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
    size,
    { timeout: 10000 },
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await ready(page);
}

async function activate(page: Page, selector: string, touch: boolean) {
  const box = (await page.locator(selector).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  expect(
    await page.evaluate(
      ({ selector, x, y }) =>
        Boolean(document.elementFromPoint(x, y)?.closest(selector)),
      { selector, x, y },
    ),
    selector,
  ).toBe(true);
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

const measureLobby = (page: Page) =>
  page.evaluate(
    (selectors) => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        "#arena-canvas canvas",
      )!;
      const nav = document.querySelector(".primary-nav")!;
      const navBox = nav.getBoundingClientRect();
      const { clientWidth, clientHeight, scrollWidth } =
        document.documentElement;
      const cutoff =
        getComputedStyle(nav).position === "fixed" ? navBox.top : clientHeight;
      const controls = selectors.flatMap((selector) => {
        const el = document.querySelector(selector)!;
        const { x, y, width, height, bottom, right } =
          el.getBoundingClientRect();
        const points = [
          [x + width / 2, y + height / 2],
          [x + width / 2, y + 3],
          [x + width / 2, bottom - 3],
          [x + 3, y + height / 2],
          [right - 3, y + height / 2],
        ];
        return [
          {
            selector,
            x,
            y,
            width,
            height,
            clearance: (nav.contains(el) ? clientHeight : cutoff) - bottom,
            inViewport:
              x >= 0 &&
              y >= 0 &&
              right <= clientWidth &&
              bottom <= clientHeight,
            hit: points.every(([px, py]) =>
              el.contains(document.elementFromPoint(px, py)),
            ),
          },
        ];
      });
      const { x, y, width, height, bottom } = canvas.getBoundingClientRect();
      const heading = ["h1", ".mode-select", "#arena-settings"].map(
        (selector) =>
          document
            .querySelector(`.arena-heading ${selector}`)!
            .getBoundingClientRect(),
      );
      return {
        scroll: scrollY,
        overflow: scrollWidth - clientWidth,
        cutoff,
        controls,
        canvas: { x, y, width, height, clearance: cutoff - bottom },
        previewClear: controls
          .slice(3, 5)
          .every((control) => control.x >= x + width || control.y >= bottom),
        headingGap: Math.min(
          heading[1].left - heading[0].right,
          heading[2].left - heading[1].right,
        ),
      };
    },
    [...primary, ".player-card"],
  );

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
test.setTimeout(150000);
test.beforeEach(async ({ page }) => {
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
});

test("the lobby preview and primary actions are usable before scrolling", async ({
  page,
}, info) => {
  const sizes = [
    short,
    portrait,
    { width: 568, height: 320 },
    landscape,
    desktop,
  ];
  const sweep = [
    { width: 320, height: 341 },
    { width: 320, height: 371 },
    { width: 393, height: 852 },
    { width: 720, height: 390 },
    { width: 721, height: 390 },
    { width: 1024, height: 600 },
    { width: 1600, height: 670 },
    { width: 1600, height: 671 },
  ];
  const layouts = [];
  for (const size of [...sizes, ...sweep]) {
    if (sizes.includes(size)) await openLobby(page, size);
    else await resize(page, size);
    const layout = await measureLobby(page);
    const label = `${size.width}x${size.height}`;
    layouts.push({ size, ...layout });
    if (sizes.includes(size)) {
      await page.screenshot({
        path: info.outputPath(`lobby-${label}.png`),
        animations: "disabled",
      });
    }
    expect.soft(layout.scroll, label).toBe(0);
    expect.soft(layout.overflow, label).toBe(0);
    expect.soft(layout.canvas.height, label).toBeGreaterThanOrEqual(72);
    expect.soft(layout.headingGap, label).toBeGreaterThanOrEqual(4);
    const compact = size.width <= 720 || size.height <= 670;
    if (compact) {
      expect.soft(layout.canvas.clearance, label).toBeGreaterThanOrEqual(0);
      expect.soft(layout.previewClear, label).toBe(true);
    }
    for (const control of layout.controls) {
      const name = `${label}, ${control.selector}`;
      expect.soft(control.inViewport && control.hit, name).toBe(true);
      expect.soft(control.clearance, name).toBeGreaterThanOrEqual(0);
      if (compact) {
        expect
          .soft(Math.min(control.width, control.height), name)
          .toBeGreaterThanOrEqual(44);
      }
    }
  }
  await info.attach("lobby-layout", {
    body: JSON.stringify(layouts, null, 2),
    contentType: "application/json",
  });
});

test("the first-fold friend action and lobby pixels survive rotation", async ({
  page,
  browserName,
}, info) => {
  await openLobby(page, short);
  const profile = () => page.evaluate((key) => localStorage.getItem(key), key);
  const saved = await profile();
  await activate(page, "#friend-button", Boolean(info.project.use.hasTouch));
  await expect(page.getByRole("dialog")).toHaveAccessibleName(
    "Play with a friend",
  );
  await page.mouse.move(0, 0);
  // Keep the room open to freeze the arena, but remove its composited overlay.
  const overlay = await page.addStyleTag({
    content:
      "#modal-root { opacity: 0 !important; } .modal-backdrop { backdrop-filter: none !important; }",
  });
  await resize(page, short);
  const capture = async (label: string) => {
    const png = await page.screenshot({
      path: info.outputPath(`lobby-${label}.png`),
      animations: "disabled",
    });
    return sharp(png).ensureAlpha().raw().toBuffer();
  };
  const original = await capture("before-rotation");
  await resize(page, landscape);
  await resize(page, short);
  expect((await capture("after-rotation")).equals(original)).toBe(true);
  await overlay.evaluate((style) => { style.parentNode?.removeChild(style); });
  await page.keyboard.press("Escape");
  await expect(page.locator("#friend-button")).toBeFocused();
  await expect(
    page.getByRole("img", { name: "Goblin Stadium arena preview." }),
  ).toHaveAttribute("tabindex", "-1");
  const previous = browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab";
  await page.keyboard.press(previous);
  await expect(page.locator("#battle-button")).toBeFocused();
  await page.keyboard.press(previous);
  await expect(page.locator("#arena-settings")).toBeFocused();
  await page.keyboard.press(previous);
  await expect(page.locator(".mode-select")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.locator('[data-mode="double"]').press("Enter");
  await expect(page.locator(".mode-select")).toHaveAccessibleName(
    "Battle mode: Double elixir",
  );
  const lobby = await measureLobby(page);
  expect(lobby.headingGap).toBeGreaterThanOrEqual(4);
  expect(lobby.overflow).toBe(0);
  expect(lobby.scroll).toBe(0);
  expect(await profile()).toBe(saved);
});

test("the first-fold battle action launches a match and restores the lobby after the result and replay", async ({
  page,
}, info) => {
  await openLobby(page, portrait);
  const initial = await measureLobby(page);
  const touch = Boolean(info.project.use.hasTouch);
  const canvas = page.locator("#arena-canvas");
  const canvasFillsStage = () =>
    canvas.evaluate((el) => {
      const canvas = el.getBoundingClientRect();
      const stage = el.parentElement!.getBoundingClientRect();
      return canvas.width === stage.width && canvas.height === stage.height;
    });
  await activate(page, "#battle-button", touch);
  await expect
    .poll(async () => {
      const current = await state(page);
      return !!current && !current.intro.blocking && current.time > 0;
    })
    .toBe(true);
  await expect(page.locator(".lobby-bottom")).toBeHidden();
  await expect(canvas.locator("canvas")).toHaveAttribute("tabindex", "0");
  expect(await canvasFillsStage()).toBe(true);
  await activate(page, "#pause-button", touch);
  await page.getByRole("button", { name: "Leave battle", exact: true }).click();
  await page
    .getByRole("button", { name: "Back to arena", exact: true })
    .click();
  await expect(page.locator("#friend-button")).toBeVisible();
  await expect.poll(() => measureLobby(page)).toEqual(initial);

  await activate(page, '[data-nav="history"]', touch);
  await page.locator("[data-replay]").click();
  await expect(page.locator("body")).toHaveClass(/in-replay/);
  await expect(page.locator(".lobby-bottom")).toBeHidden();
  await expect(canvas.locator("canvas")).toHaveAttribute("tabindex", "0");
  expect(await canvasFillsStage()).toBe(true);
  await resize(page, landscape);
  expect(await canvasFillsStage()).toBe(true);
  await page.locator("#replay-exit").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await resize(page, portrait);
  await expect.poll(() => measureLobby(page)).toEqual(initial);
});

test("the stadium, rewards and live preview share the phone lobby", async ({
  page,
}, info) => {
  await openLobby(page, portrait);
  const preview = page.getByRole("button", { name: "Show battlefield" });
  const touch = Boolean(info.project.use.hasTouch);
  const dock = (await page.locator(".primary-nav").boundingBox())!;
  const slots = (await page.locator("#chest-slots").boundingBox())!;
  expect(slots.y + slots.height).toBeLessThan(dock.y);
  const stadium = preview.locator('image[href*="/ladder/"]');
  await expect(stadium).toBeVisible();
  const art = await stadium.getAttribute("href");
  expect(
    await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url!;
      await image.decode();
      return image.naturalWidth;
    }, art),
  ).toBeGreaterThan(0);
  await expect
    .poll(async () => (await state(page))?.frameLoopRunning)
    .toBe(false);
  await activate(page, ".arena-preview", touch);
  await expect(preview).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#arena-canvas")).toHaveCSS("opacity", "1");
  // The live field stays still under the suite's reduced-motion preference.
  await expect.poll(async () => (await state(page))?.frameLoopRunning).toBe(false);
  const frames = (await state(page))!.renderedFrames;
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect
    .poll(async () => (await state(page))?.renderedFrames)
    .toBeGreaterThan(frames);
  await activate(page, ".arena-preview", touch);
  await expect(preview).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(async () => (await state(page))?.frameLoopRunning)
    .toBe(false);
  await page.locator("#edit-deck").scrollIntoViewIfNeeded();
  await activate(page, '[data-nav="battle"]', touch);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

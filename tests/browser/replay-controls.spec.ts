import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import type { Replay } from "../../src/game/engine";
import { expectedCards } from "./native-assets";
let rules: typeof import("../../src/game/engine");
const replay: Replay = {
  ...JSON.parse(readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"))
    .replay,
  version: 5,
};
const key = "browser-royale.profile.v1";
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena.state);
test.beforeAll(async ({}, info) => {
  const file = info.outputPath("replay-control-rules.mjs");
  await build({
    stdin: {
      contents: 'export { Battle, STEP } from "./src/game/engine.ts";',
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: file,
  });
  rules = await import(pathToFileURL(file).href);
});

test("the replay timeline paints the actual seek position and stays usable at compact sizes", async ({
  page,
}, info) => {
  const duration = 1800;
  const compact = { width: 320, height: 300 };
  await page.setViewportSize(compact);
  await page.addInitScript(
    ({ key, replay, duration }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          sound: false,
          music: false,
          seenTutorial: true,
          history: [
            {
              id: 1,
              date: "2026-10-25T00:00:00Z",
              winner: "draw",
              crowns: [0, 0],
              mode: replay.mode,
              replay: { ...replay, actions: [], duration },
            },
          ],
        }),
      );
    },
    { key, replay, duration },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Replay timeline" });
  const timeline = page.locator(".replay-timeline");
  await expect(page.locator("#elixir-hud")).toHaveClass(/native-ready/);
  await page.evaluate(() => document.fonts.ready);

  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect.poll(async () => (await state(page)).time).toBeCloseTo(1 / 30, 9);
  await expect(slider).toBeFocused();
  await expect(slider).toHaveAccessibleDescription(/arrow keys step one frame/);
  await expect(timeline).toHaveCSS("outline-width", "3px");
  await expect(timeline).toHaveCSS("outline-offset", "-3px");
  await slider.press("Home");
  await slider.press("PageUp");
  await expect.poll(async () => (await state(page)).time).toBeCloseTo(6, 9);

  await page.mouse.move(0, 0);
  const capture = async (label: string, percent: number) => {
    const png = await timeline.screenshot({
      path: info.outputPath(`replay-timeline-${label}.png`),
      animations: "disabled",
    });
    const { data, info: pixels } = await sharp(png)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const rgb = (x: number, y: number) => {
      const offset = (y * pixels.width + x) * pixels.channels;
      return [...data.subarray(offset, offset + 3)];
    };
    const trackY = pixels.height / 2;
    const filled = [233, 182, 77];
    const empty = [97, 118, 148];
    expect(rgb(24, trackY)).toEqual(percent ? filled : empty);
    expect(rgb(pixels.width - 24, trackY)).toEqual(
      percent === 100 ? filled : empty,
    );
    const thumbX =
      percent === 0
        ? 8
        : percent === 100
          ? pixels.width - 8
          : Math.round(pixels.width / 2);
    expect(rgb(thumbX, trackY - 5)).toEqual([255, 208, 92]);
    const colors = new Set<string>();
    for (let i = 0; i < data.length; i += 3)
      colors.add(data.toString("hex", i, i + 3));
    expect([...colors].sort(), `${label} palette`).toEqual(
      ["122039", "617694", "db9a36", "e9b64d", "ffd05c", "fff0b0"].filter(
        (color) => (percent !== 0 || color !== "e9b64d") &&
          (percent !== 100 || color !== "617694"),
      ),
    );
    return data;
  };
  for (const [percent, elapsed] of [
    [0, "0:00"],
    [50, "0:30"],
  ] as const) {
    if (percent === 0) await slider.press("Home");
    else await slider.fill(String(percent));
    await expect(slider).toHaveAttribute("aria-valuetext", `${elapsed} of 1:00`);
    await slider.evaluate((input) => (input as HTMLInputElement).blur());
    await capture(String(percent), percent);
  }
  await slider.press("End");
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    "1:00 of 1:00, replay complete",
  );
  await slider.evaluate((input) => (input as HTMLInputElement).blur());
  const endPixels = await capture("100", 100);

  const resize = async (viewport: { width: number; height: number }) => {
    await page.setViewportSize(viewport);
    await page.waitForFunction(
      ({ width, height }) => innerWidth === width && innerHeight === height,
      viewport,
    );
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  };
  for (const viewport of [
    compact,
    { width: 419, height: 320 },
    { width: 420, height: 300 },
    { width: 420, height: 320 },
    { width: 459, height: 320 },
    { width: 460, height: 300 },
    { width: 460, height: 320 },
    { width: 568, height: 300 },
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await resize(viewport);
    const { width, height } = (await slider.boundingBox())!;
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
    const layout = await slider.evaluate((input) => {
      const box = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const seek = input.getBoundingClientRect();
      const clock = document.querySelector<HTMLElement>("#replay-clock")!;
      const actions = box(".replay-actions");
      const footer = box(".replay-controls");
      const tray = box("#battle-tray");
      const hand = box(".hand-row");
      const meter = box("#elixir-hud");
      return {
        clockFits: clock.clientWidth - clock.scrollWidth,
        clockToSeek: seek.left - clock.getBoundingClientRect().right - 4,
        seekToActions: Math.max(
          actions.left - seek.right,
          actions.top - seek.bottom,
        ),
        trayToHand: hand.top - tray.top,
        handToMeter: meter.top - hand.bottom,
        meterToFooter: footer.top - meter.bottom,
      };
    });
    expect(
      Object.fromEntries(Object.entries(layout).filter(([, gap]) => gap < 0)),
      `${viewport.width}×${viewport.height}`,
    ).toEqual({});
    await expect(slider).toHaveValue("100");
  }
  await resize(compact);
  expect((await capture("100-rotated", 100)).equals(endPixels)).toBe(true);

  await slider.press("Home");
  const { x, y, width, height } = (await slider.boundingBox())!;
  if (info.project.name === "desktop")
    await page.mouse.click(x + width * 0.7, y + height - 3);
  else await page.touchscreen.tap(x + width * 0.7, y + height - 3);
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(40);
  expect((await state(page)).time).toBeLessThan(45);
  await expect(page.getByRole("button", { name: "Resume replay" })).toBeVisible();

  await slider.fill("50");
  await slider.evaluate((input) => (input as HTMLInputElement).blur());
  for (const viewport of [
    { width: 419, height: 320 },
    { width: 1441, height: 900 },
  ]) {
    await resize(viewport);
    await capture(`50-${viewport.width}`, 50);
  }

  if (info.project.name === "desktop") {
    await page.emulateMedia({ forcedColors: "active" });
    await expect(slider).toHaveCSS("opacity", "1");
    await expect(timeline).toHaveCSS("outline-style", "none");
    await slider.press("End");
    await expect(slider).toHaveValue("100");
    await expect(
      page.getByRole("button", { name: "Restart replay" }),
    ).toBeVisible();
  }
});

for (const viewer of ["blue", "red"] as const)
  test(`${viewer} replay skips preserve canonical state, playback controls and phone layout`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ({ key, replay, viewer }) => {
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            name: "Replay Navigator",
            sound: false,
            music: false,
            seenTutorial: true,
            history: [
              {
                id: 42,
                date: "2026-10-24T12:00:00.000Z",
                mode: replay.mode,
                winner: viewer === "red" ? "blue" : "red",
                crowns: viewer === "red" ? [3, 0] : [0, 3],
                opponent: "Other King",
                opponentType: "friend",
                replay: { ...replay, perspective: viewer },
              },
            ],
          }),
        );
      },
      { key, replay, viewer },
    );
    await page.goto("/");
    await page.waitForFunction(() => !!(window as any).__arena);
    const before = await page.evaluate((key) => localStorage.getItem(key), key);
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator("[data-replay]").click();
    await page.locator("#replay-play").click();
    const back = page.getByRole("button", {
      name: "Back 10 seconds",
      exact: true,
    });
    const forward = page.getByRole("button", {
      name: "Forward 10 seconds",
      exact: true,
    });
    const seek = page.getByRole("slider", {
      name: "Replay timeline",
      exact: true,
    });
    const canvas = page.locator("#arena-canvas canvas");
    async function check(tick: number) {
      const expected = new rules.Battle({ replay });
      while (expected.tick < tick && !expected.winner) expected.step();
      await expect
        .poll(async () => (await state(page)).time)
        .toBe(expected.time);
      const actual = await state(page);
      expect(actual.time).toBe(expected.time);
      expect(actual.hand).toEqual(expected.players[viewer].hand);
      expect(actual.elixir).toBeCloseTo(expected.players[viewer].elixir, 9);
      expect(actual.actions).toBe(expected.actions.length);
      expect(actual.troops).toBe(
        expected.entities.filter((e) => e.kind === "troop").length,
      );
      expect(actual.paused).toBe(true);
    }
    await canvas.focus();
    await page.keyboard.press("Home");
    await expect(canvas).toHaveAttribute(
      "aria-keyshortcuts",
      /Shift\+ArrowLeft Shift\+ArrowRight/,
    );
    await page.keyboard.press("Shift+ArrowLeft");
    await check(0);
    await page.keyboard.press("Shift+ArrowRight");
    await check(30);
    await page.keyboard.press("Shift+ArrowRight");
    await check(60);
    await page.keyboard.press("Shift+ArrowLeft");
    await check(30);
    await page.keyboard.press("Home");
    await back.click();
    await check(0);
    await forward.click();
    await check(300);
    await forward.focus();
    await page.keyboard.press("Space");
    await check(600);
    await expect(page.locator("#replay-clock")).toHaveText("0:20 / 1:31");
    await expect(seek).toHaveAttribute("aria-valuetext", "0:20 of 1:31");
    await canvas.focus();
    await page.keyboard.press("ArrowRight");
    await check(900);
    await page.keyboard.press("ArrowLeft");
    await check(600);
    await page.keyboard.press("Control+ArrowRight");
    await check(600);
    await page.keyboard.down("Shift");
    await page.keyboard.down("ArrowRight");
    await page.keyboard.down("ArrowRight");
    await page.keyboard.up("ArrowRight");
    await page.keyboard.up("Shift");
    await check(630);
    await page.keyboard.press("Shift+ArrowLeft");
    await check(600);
    // Holding a shortcut must not continuously rebuild a long replay.
    await page.keyboard.down("ArrowRight");
    await page.keyboard.down("ArrowRight");
    await page.keyboard.up("ArrowRight");
    await check(900);
    await back.click();
    await check(600);
    // Focused arrows step one tick and never trigger the global shortcuts.
    await seek.focus();
    await page.keyboard.press("ArrowRight");
    await check(601);
    await page.keyboard.press("Shift+ArrowRight");
    await check(602);
    await canvas.focus();
    await page.keyboard.press("Home");
    await forward.click();
    await forward.click();
    await check(600);
    await page.locator("#arena-settings").click();
    await page.locator("#player-name").focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await check(600);
    await page.keyboard.press("Escape");
    await page.locator("#replay-speed").click();
    await expect(page.locator("#replay-speed")).toHaveAttribute(
      "aria-label",
      "Playback speed: 2×",
    );
    await forward.click();
    await check(900);
    await page.locator("#replay-play").click();
    await expect.poll(async () => (await state(page)).time).toBeGreaterThan(30);
    const finePlaying = (await state(page)).time;
    await canvas.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect
      .poll(async () => (await state(page)).time)
      .toBeGreaterThanOrEqual(finePlaying + 1);
    expect((await state(page)).paused).toBe(false);
    await expect(page.locator("#replay-speed")).toHaveText("2×");
    const playing = (await state(page)).time;
    await forward.click();
    const advanced = await state(page);
    expect(advanced.time).toBeGreaterThanOrEqual(playing + 10);
    expect(advanced.paused).toBe(false);
    await expect(page.locator("#replay-speed")).toHaveText("2×");
    await page.locator("#replay-play").click();
    await canvas.focus();
    await page.keyboard.press("End");
    await expect(page.locator("#replay-play")).toHaveAttribute(
      "aria-label",
      "Restart replay",
    );
    await expect(seek).toHaveValue("100");
    await expect(seek).toHaveAttribute("aria-valuetext", /replay complete$/);
    const end = (await state(page)).time;
    await page.keyboard.press("Shift+ArrowRight");
    expect((await state(page)).time).toBe(end);
    await page.keyboard.press("Shift+ArrowLeft");
    await expect
      .poll(async () => (await state(page)).time)
      .toBeCloseTo(end - 1, 9);
    expect((await state(page)).paused).toBe(true);
    await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(async () => (await state(page)).time).toBe(end);
    await forward.click();
    expect((await state(page)).time).toBe(end);
    await back.click();
    expect((await state(page)).time).toBeCloseTo(end - 10, 9);
    expect((await state(page)).winner).toBeNull();
    await expect(page.locator("#replay-play")).toHaveAttribute(
      "aria-label",
      "Resume replay",
    );
    await canvas.focus();
    await page.keyboard.press("Home");
    await forward.click();
    await forward.click();
    await check(600);
    if (viewer === "blue") {
      const plays = page.locator("#replay-plays");
      for (const size of [
        { width: 320, height: 568 },
        { width: 390, height: 844 },
        { width: 400, height: 320 },
        { width: 568, height: 320 },
        { width: 667, height: 375 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(size);
        await expect
          .poll(() =>
            page
              .locator(".arena-panel")
              .evaluate((e) => Math.round(e.getBoundingClientRect().height)),
          )
          .toBe(size.height);
        const bounds = await page
          .locator(
            ".replay-actions button,#replay-plays,#replay-seek,#replay-clock,#arena-canvas",
          )
          .evaluateAll((nodes) =>
            nodes.map((e) => {
              const r = e.getBoundingClientRect();
              return { id: e.id, x: r.x, y: r.y, w: r.width, h: r.height };
            }),
          );
        for (const b of bounds) {
          expect(b.x, b.id).toBeGreaterThanOrEqual(0);
          expect(b.y, b.id).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w, b.id).toBeLessThanOrEqual(size.width + 1);
          expect(b.y + b.h, b.id).toBeLessThanOrEqual(size.height + 1);
          if (!["replay-seek", "replay-clock", "arena-canvas"].includes(b.id)) {
            expect(b.w, b.id).toBeGreaterThanOrEqual(44);
            expect(b.h, b.id).toBeGreaterThanOrEqual(44);
          }
        }
        await plays.focus();
        await expect(plays).toBeFocused();
        expect(
          await page.locator(".replay-controls").evaluate((footer) => {
            const box = (selector: string) =>
              footer.querySelector(selector)!.getBoundingClientRect();
            const panel = footer.getBoundingClientRect();
            const position = box(".replay-position");
            const actions = box(".replay-actions");
            const outline = footer.querySelector(".replay-plays")!;
            const style = getComputedStyle(outline);
            const margin =
              parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
            const jump = outline.getBoundingClientRect();
            const meter = document
              .querySelector("#elixir-hud")!
              .getBoundingClientRect();
            return {
              separateRowsOrColumns:
                position.right <= actions.left ||
                position.bottom <= actions.top,
              focusRingInside:
                style.outlineStyle !== "none" &&
                jump.left - margin >= panel.left &&
                jump.top - margin >= panel.top &&
                jump.right + margin <= panel.right &&
                jump.bottom + margin <= panel.bottom,
              meterAboveControls: meter.bottom <= panel.top,
            };
          }),
          `${size.width} × ${size.height}`,
        ).toEqual({
          separateRowsOrColumns: true,
          focusRingInside: true,
          meterAboveControls: true,
        });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(size.width);
        if (size.width === 320 || size.width === 667)
          await page.screenshot({
            path: info.outputPath(`replay-${size.width}.png`),
          });
      }
    }
    await page.locator("#replay-exit").click();
    expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
      before,
    );
    expect(errors).toEqual([]);
  });

test("replay speed keys clamp rates, preserve pause and restart, and leave native controls and modifiers alone", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    ({ key, replay }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            name: "Speed Navigator",
            sound: false,
            music: true,
            seenTutorial: true,
            history: [
              {
                id: 42,
                date: "2026-10-24T12:00:00.000Z",
                mode: replay.mode,
                winner: "red",
                crowns: [0, 3],
                opponent: "Other King",
                opponentType: "friend",
                replay,
              },
            ],
          }),
        );
    },
    { key, replay },
  );
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await expect
    .poll(
      () => page.evaluate(() => (window as any).__arena?.state.loadedCards),
      { timeout: 60000 },
    )
    .toBe(expectedCards);
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  await page.locator("#replay-play").click();
  const frozen = (await state(page)).time;
  const canvas = page.locator("#arena-canvas canvas");
  const speed = page.locator("#replay-speed");
  async function rate(expected: number) {
    await expect(speed).toHaveText(`${expected}×`);
    await expect(speed).toHaveAttribute(
      "aria-label",
      `Playback speed: ${expected}×`,
    );
    const current = await state(page);
    expect(current.speed).toBe(expected);
    expect(current.music.rate).toBe(expected);
    expect(current.paused).toBe(true);
    expect(current.time).toBe(frozen);
  }
  await canvas.focus();
  await page.keyboard.press("-");
  await rate(0.5);
  await page.keyboard.press("-");
  await rate(0.25);
  await page.keyboard.press("-");
  await rate(0.25);
  await page.keyboard.press("=");
  await rate(0.5);
  await page.keyboard.press("Shift+=");
  await rate(1);
  await page.keyboard.press("Shift+=");
  await rate(2);
  await canvas.dispatchEvent("keydown", {
    key: "=",
    code: "Equal",
    repeat: true,
  });
  await rate(2);
  await page.keyboard.press("=");
  await rate(4);
  await page.keyboard.press("Shift+=");
  await rate(4);
  expect(
    await canvas.evaluate((e) => {
      const event = new KeyboardEvent("keydown", {
        key: "-",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      e.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(false);
  await rate(4);
  await speed.press("Space");
  await rate(0.5);
  await page.locator("#replay-seek").focus();
  await page.keyboard.press("=");
  await rate(0.5);
  await page
    .getByRole("button", { name: "Battle settings", exact: true })
    .click();
  await page.locator("#player-name").fill("");
  await page.locator("#player-name").press("=");
  await page.locator("#player-name").press("-");
  await page.locator("#player-name").press("Shift+=");
  await rate(0.5);
  await page.keyboard.press("Escape");
  await canvas.focus();
  await page.keyboard.press("=");
  await page.keyboard.press("=");
  await rate(2);
  await page.locator("#replay-seek").fill("100");
  await page
    .getByRole("button", { name: "Restart replay", exact: true })
    .click();
  await expect(speed).toHaveText("2×");
  await expect(speed).toHaveAttribute("title", /Minus|slower|Slower/);
  await page.locator("#replay-exit").click();
  expect((await state(page)).speed).toBe(1);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    before,
  );
  expect(errors).toEqual([]);
});

test("focused playback speed accepts its advertised keys without changing time or other controls", async ({
  page,
}, info) => {
  await page.addInitScript(
    ({ key, replay }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          name: "Rate Navigator",
          sound: false,
          music: false,
          seenTutorial: true,
          history: [
            {
              id: 42,
              date: "2026-10-24T12:00:00.000Z",
              mode: replay.mode,
              winner: "red",
              crowns: [0, 3],
              opponent: "Other King",
              replay,
            },
          ],
        }),
      );
    },
    { key, replay },
  );
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await expect
    .poll(
      () => page.evaluate(() => (window as any).__arena?.state.loadedCards),
      { timeout: 60000 },
    )
    .toBe(expectedCards);
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  await page.locator("#replay-play").click();
  const frozen = (await state(page)).time;
  const speed = page.locator("#replay-speed");
  await expect(speed).toHaveAttribute("aria-keyshortcuts", "- = Shift+=");
  await speed.focus();
  await speed.press("-");
  await expect(speed).toHaveText("0.5×");
  await speed.press("=");
  await expect(speed).toHaveText("1×");
  await speed.press("Shift+=");
  await expect(speed).toHaveText("2×");
  await speed.dispatchEvent("keydown", {
    key: "-",
    code: "Minus",
    repeat: true,
  });
  await expect(speed).toHaveText("2×");
  await speed.press("Control+-");
  await expect(speed).toHaveText("2×");
  await speed.press("Space");
  await expect(speed).toHaveText("4×");
  await expect(speed).toBeFocused();
  await page.locator("#replay-forward").press("-");
  await expect(speed).toHaveText("4×");
  await page.locator("#replay-seek").press("=");
  await expect(speed).toHaveText("4×");
  const current = await state(page);
  expect(current.speed).toBe(4);
  expect(current.music.rate).toBe(4);
  expect(current.time).toBe(frozen);
  expect(current.paused).toBe(true);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    before,
  );
});

import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { PRESETS } from "../../src/game/cards";
import type { RecordEntry } from "../../src/game/profile";

const key = "browser-royale.profile.v1";

test("settings report a failed save, remain exportable, and persist after storage recovers", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((key) => {
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          name: "Saved King",
          sound: false,
          music: false,
          seenTutorial: true,
        }),
      );
  }, key);
  await page.goto("/");
  await page.waitForFunction(() => !!(window as any).__arena);
  const stored = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    (window as any).__restoreSettingsStorage = () => {
      Storage.prototype.setItem = original;
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key)
        throw new DOMException("Storage is full", "QuotaExceededError");
      return original.call(this, name, value);
    };
  }, key);
  const settings = page.getByRole("button", {
    name: "Battle settings",
    exact: true,
  });
  const save = page.getByRole("button", { name: "Save settings", exact: true });
  await settings.click();
  await page.locator("#player-name").fill("Session King");
  await page.locator("#sound-setting").check();
  await page.locator("#music-setting").check();
  await save.click();
  await expect(page.locator("#toast")).toHaveText(
    "Settings applied for this session. Browser storage is unavailable.",
    { timeout: 1500 },
  );
  await expect(page.locator(".player-card .player-name")).toHaveText(
    "Session King",
  );
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    stored,
  );
  await settings.click();
  await expect(page.locator(".save-note")).toContainText(
    "Browser storage is unavailable",
  );
  await expect(page.locator(".save-note")).toContainText("Export a backup");
  await expect(page.locator("#sound-setting")).toBeChecked();
  await expect(page.locator("#music-setting")).toBeChecked();
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export progress", exact: true })
    .click();
  const download = await downloadEvent;
  const backup = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(backup.profile).toMatchObject({
    name: "Session King",
    sound: true,
    music: true,
  });
  await page.screenshot({
    path: info.outputPath("session-settings.png"),
    fullPage: true,
  });
  await page.evaluate(() => (window as any).__restoreSettingsStorage());
  await save.click();
  await expect(page.locator("#toast")).toHaveText("Settings saved.");
  expect(
    JSON.parse((await page.evaluate((key) => localStorage.getItem(key), key))!),
  ).toEqual(backup.profile);
  await settings.click();
  await expect(page.locator(".save-note")).toHaveText(
    "Progress saves automatically on this browser.",
  );
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__arena);
  await expect(page.locator(".player-card .player-name")).toHaveText(
    "Session King",
  );
  await settings.click();
  await expect(page.locator("#sound-setting")).toBeChecked();
  await expect(page.locator("#music-setting")).toBeChecked();
  expect(errors).toEqual([]);
});

for (const replay of [false, true])
  test(`compact ${replay ? "replay" : "battle"} notifications leave the arena and controls uncovered`, async ({
    page,
  }, info) => {
    test.setTimeout(120000);
    const record: RecordEntry = {
      id: 1,
      date: "2026-10-25T00:00:00Z",
      winner: "draw",
      crowns: [0, 0],
      mode: "classic",
      replay: {
        rulesFamily: "origin",
        version: 56,
        seed: 1,
        mode: "classic",
        deck: PRESETS[0].deck,
        enemyDeck: PRESETS[1].deck,
        duration: 1800,
        actions: [],
      },
    };
    await page.addInitScript(
      ({ key, record }) => {
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            name: "Settings King",
            seenTutorial: true,
            sound: false,
            music: false,
            history: [record],
          }),
        );
      },
      { key, record },
    );
    await page.goto("/");
    await expect(page.locator("#deck-preview .native-card-ready")).toHaveCount(
      8,
      { timeout: 60000 },
    );
    if (replay) {
      await page.locator('[data-nav="history"]').click();
      await page.locator('[data-replay="0"]').click();
      await page.getByRole("button", { name: "Pause replay" }).click();
      await page.locator("#replay-seek").fill("20");
      await page.locator("#replay-speed").click();
      await page.locator("#replay-side").click();
    } else {
      await page.locator("#battle-button").click();
      await expect(page.locator("body")).toHaveClass(/\bin-battle\b/);
    }

    const settings = page.locator("#arena-settings");
    const panel = page.locator(".arena-panel");
    const heading = panel.locator(".arena-heading");
    const toast = page.locator("#toast");
    const title = heading.locator(":scope > div");
    const headingPixels = async (label: string) => {
      await page.mouse.move(0, 0);
      await heading.evaluate(async () => {
        await document.fonts.ready;
        if (document.activeElement instanceof HTMLElement)
          document.activeElement.blur();
      });
      await expect(toast).toHaveCSS("opacity", "0");
      await heading.evaluate(
        () =>
          new Promise<void>((ready) =>
            requestAnimationFrame(() => requestAnimationFrame(() => ready())),
          ),
      );
      return sharp(
        await heading.screenshot({
          path: info.outputPath(`toolbar-${label}.png`),
          animations: "disabled",
          // Keep the icon visible and rasterized on the same layer before and
          // after the toast, including on desktop Chromium.
          style: "#arena-settings svg { transform: translateZ(0); }",
        }),
      ).ensureAlpha().raw().toBuffer();
    };
    const geometry = () =>
      panel.evaluate((element) => {
        const bounds = (selector: string) => {
          const target = element.querySelector(selector)!;
          const { x, y, width, height } = target.getBoundingClientRect();
          return target.getClientRects().length ? { x, y, width, height } : null;
        };
        return {
          heading: bounds(".arena-heading")!,
          arena: bounds("#arena-stage"),
          tray: bounds("#battle-tray"),
          playback: bounds(".replay-controls"),
          settings: bounds("#arena-settings")!,
          settingsGlyph: bounds("#arena-settings svg"),
          side: bounds("#replay-side"),
        };
      });

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 320, height: 300 },
      { width: 400, height: 320 },
      { width: 568, height: 320 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForFunction(
        ({ width, height }) => innerWidth === width && innerHeight === height,
        viewport,
      );
      await page.evaluate(
        () =>
          new Promise<void>((ready) =>
            requestAnimationFrame(() => requestAnimationFrame(() => ready())),
          ),
      );
      const beforePixels =
        viewport.width === 844 ? await headingPixels("before") : null;
      const before = await geometry();
      const size = `${viewport.width}x${viewport.height}`;
      await settings.click();
      const storageFails = viewport.width === 320;
      if (storageFails)
        await page.evaluate((key) => {
          const write = Storage.prototype.setItem;
          Storage.prototype.setItem = function (name, value) {
            if (name === key) {
              Storage.prototype.setItem = write;
              throw new DOMException("Storage is full", "QuotaExceededError");
            }
            return write.call(this, name, value);
          };
        }, key);
      await page
        .getByRole("button", { name: "Save settings", exact: true })
        .click();
      await expect(toast).toHaveText(
        storageFails
          ? "Settings applied for this session. Browser storage is unavailable."
          : "Settings saved.",
      );
      await expect(toast).toHaveCSS("opacity", "1");
      const box = (await toast.boundingBox())!;
      expect(box.x, size).toBeGreaterThanOrEqual(before.heading.x + 8);
      expect(box.y, size).toBeGreaterThanOrEqual(before.heading.y);
      expect(box.y + box.height, size).toBeLessThanOrEqual(
        before.heading.y + before.heading.height,
      );
      expect(box.x + box.width, size).toBeLessThanOrEqual(
        (before.side ?? before.settings).x - 6,
      );
      expect(
        await toast.evaluate(
          (e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight,
        ),
        size,
      ).toBe(true);
      expect(await geometry(), size).toEqual(before);
      await expect(title).toHaveCSS("opacity", "0");
      await expect(
        page.getByRole("heading", { name: "Goblin Stadium" }),
      ).toHaveCount(1);
      if (storageFails)
        await page.screenshot({
          path: info.outputPath("compact-notification.png"),
          animations: "disabled",
        });
      if (beforePixels) {
        await expect(toast).not.toHaveClass(/visible/);
        await expect(title).toHaveCSS("opacity", "1");
        expect(await geometry(), size).toEqual(before);
        const afterPixels = await headingPixels("after");
        expect(afterPixels.length).toBe(beforePixels.length);
        // Linux Chromium can round one antialiased title edge differently
        // after compositing. Bound the total difference across the entire bar.
        const difference = afterPixels.reduce(
          (sum, value, i) => sum + Math.abs(value - beforePixels[i]),
          0,
        );
        expect(difference).toBeLessThanOrEqual(5);
      }
    }

    if (replay) {
      await expect(page.locator("#replay-clock")).toHaveText("0:12 / 1:00");
      await expect(
        page.getByRole("button", { name: "Resume replay" }),
      ).toBeVisible();
      await expect(page.locator("#replay-speed")).toHaveText("2×");
      await expect(page.locator("#replay-side")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
  });

import { expect, test, type Locator } from "@playwright/test";
import sharp from "sharp";
import { PRESETS } from "../../src/game/cards";
import { encodeDeckCode } from "../../src/game/deck-code";
import type { RecordEntry } from "../../src/game/profile";
import { exportReplayFile } from "../../src/game/replay-file";
import { expectedEffects, expectedHealth, waitForMatchArt } from "./native-assets";

test.use({ serviceWorkers: "block" });

const pixels = (png: Buffer) => sharp(png).ensureAlpha().raw().toBuffer();

test("menu navigation and replay controls retain unrelated icons", async ({
  page,
}, info) => {
  const captures = !!process.env.ARENA_MENU_CAPTURES;
  const layout = process.env.ARENA_MENU_VIEWPORT;
  const short = { width: 568, height: 320 };
  const recorded: RecordEntry = {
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
      enemyDeck: PRESETS[0].deck,
      duration: 900,
      actions: [],
    },
  };
  if (captures) {
    test.setTimeout(150000);
    await page.clock.setFixedTime(new Date("2026-10-26T12:00:00Z"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (layout === "narrow")
      await page.setViewportSize({ width: 320, height: 568 });
    if (layout === "landscape")
      await page.setViewportSize({ width: 844, height: 390 });
    if (layout === "short") await page.setViewportSize(short);
  }
  await page.addInitScript(
    ({ recorded, captures }) => {
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          history: [recorded],
          chests: captures ? ["gold"] : [],
        }),
      );
    },
    { recorded, captures },
  );
  await page.goto("/");
  await expect(page.locator("#deck-preview .native-card-ready")).toHaveCount(
    8,
    {
      timeout: 60000,
    },
  );
  const nav = page.locator(".primary-nav svg.lobby-icon");
  let previousIcons = await nav.elementHandles();
  expect(previousIcons).toHaveLength(5);
  await nav.locator("image").evaluateAll(icons => Promise.all(icons.map(el => {
    const image = new Image();
    image.src = el.getAttribute("href")!;
    return image.decode();
  })));

  const dialog = page.getByRole("dialog");
  const close = page.getByRole("button", { name: "Close dialog" });
  const capture = async (
    label: string,
    surface: Locator = dialog,
    includeCanvas = false,
  ) => {
    await page.mouse.move(0, 0);
    await surface.evaluate(async (element) => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(element.querySelectorAll("img"), (image) =>
          image.src && !image.matches(".native-card-ready > img")
            ? image.decode()
            : undefined,
        ),
      );
      await new Promise<void>((ready) =>
        requestAnimationFrame(() => requestAnimationFrame(() => ready())),
      );
    });
    if (surface === dialog) {
      const { scroll, client } = await dialog.evaluate((element) => ({
        scroll: element.scrollWidth,
        client: element.clientWidth,
      }));
      expect(scroll, `${label} dialog horizontal overflow`).toBeLessThanOrEqual(
        client,
      );
    }
    return surface.screenshot({
      path: info.outputPath(`${label}.png`),
      animations: "disabled",
      style: `${includeCanvas ? "" : "#arena-canvas canvas,"} #toast { visibility: hidden !important; }`,
    });
  };
  const replacements: Record<string, number> = {};
  const countReplacements = async (label: string) => {
    replacements[label] = await page.evaluate(
      (original) => original.filter((icon) => !icon.isConnected).length,
      previousIcons,
    );
    previousIcons = await nav.elementHandles();
  };
  const checkMenu = async (label: string) => {
    await expect(dialog.locator('svg[data-lucide="x"]')).toBeVisible();
    await expect(dialog.locator("i[data-lucide]")).toHaveCount(0);
    await countReplacements(label);
    if (captures) await capture(label);
  };

  if (captures) {
    await capture("lobby", page.locator(".arena-panel"));
    await page.locator('[data-chest="0"]').click();
    await capture("chest-reward");
    await page.locator("#claim-done").click();
    await expect(page.locator("#chest-count")).toHaveText("0 / 4");
  }
  await page.locator("#arena-settings").click();
  await checkMenu("settings");
  if (captures) {
    await page.locator("#settings-help").click();
    await capture("help");
  }
  await close.click();
  await page.locator("#friend-button").click();
  await checkMenu("friend");
  await close.click();

  await page.locator('[data-nav="cards"]').click();
  await checkMenu("collection");
  await page.locator("[data-collection]").first().click();
  await expect(dialog.locator(".detail-art.native-card-ready")).toHaveCount(1);
  await checkMenu("card-details");
  await close.click();
  if (captures) {
    await page.locator('[data-nav="cards"]').click();
    await page.locator("#deck-codes").click();
    await page
      .locator("#shared-deck-code")
      .fill(encodeDeckCode(PRESETS[1].deck));
    await page
      .getByRole("button", { name: "Preview deck", exact: true })
      .click();
    await expect(
      dialog.locator("#shared-deck-preview .native-card-ready"),
    ).toHaveCount(8);
    await capture("shared-deck");
    await close.click();
  }

  await page.locator(".mode-select").click();
  await checkMenu("modes");
  await page.locator("#choose-practice-opponent").click();
  await expect(
    dialog.locator(".match-deck-grid .native-card-ready"),
  ).toHaveCount(16);
  await checkMenu("practice");
  await close.click();
  if (captures) {
    await page.locator(".mode-select").click();
    await page.locator("#choose-daily-practice").click();
    await expect(
      dialog.locator("[data-daily-card].native-card-ready"),
    ).toHaveCount(16);
    await capture("daily-practice");
    await page.locator("#daily-practice-back").click();
    await expect(page.locator("#choose-daily-practice")).toBeFocused();
    await close.click();
  }

  await page.locator('[data-nav="history"]').click();
  await checkMenu("history");
  await page.locator('[data-match-details="0"]').click();
  await expect(
    dialog.locator(".match-deck-grid .native-card-ready"),
  ).toHaveCount(16);
  await checkMenu("battle-details");
  await close.click();
  await page.locator('[data-nav="history"]').click();
  if (captures) {
    await page.locator("#replay-file").setInputFiles({
      name: "recording.json",
      mimeType: "application/json",
      buffer: Buffer.from(exportReplayFile(recorded, "Arena Player")),
    });
    await expect(
      dialog.locator(".match-deck-grid .native-card-ready"),
    ).toHaveCount(16);
    await capture("shared-replay");
    await close.click();
    await page.locator('[data-nav="history"]').click();
  }
  await page.locator('[data-replay="0"]').click();
  const play = page.locator("#replay-play");
  await expect(play.locator('svg[data-lucide="pause"]')).toBeVisible();
  await play.click();
  await expect(play.locator('svg[data-lucide="play"]')).toBeVisible();
  await countReplacements("replay-pause");
  if (captures) {
    await page.locator("#replay-seek").fill("40");
    await expect(page.locator("#hand .native-card-ready")).toHaveCount(4);
    await expect(page.locator("#replay-clock")).toHaveText("0:12 / 0:30");
    await capture("replay-controls", page.locator(".replay-controls"));
    await capture("replay-hand", page.locator("#battle-tray"));
    if (layout === "short") {
      const panel = page.locator(".arena-panel");
      const score = page.locator(".native-score-art > svg");
      const frame = async (label: string) => {
        await waitForMatchArt(page);
        await page.waitForFunction(
          (assets) => {
            const { state } = (
              window as Window & {
                __arena?: { state: Record<string, number | boolean> };
              }
            ).__arena!;
            return (
              !state.renderPending &&
              Object.entries(assets).every(
                ([key, count]) => state[key] === count,
              )
            );
          },
          {
            loadedEffects: expectedEffects,
            loadedHealth: expectedHealth,
          },
        );
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement)
            document.activeElement.blur();
        });
        return pixels(await capture(label, panel, true));
      };
      await expect(score).toHaveAttribute("viewBox", "-215 -107 80 210");
      const before = await frame("replay-frame");
      const settings = page.locator("#arena-settings");
      const help = page.locator("#settings-help");
      await settings.click();
      await help.scrollIntoViewIfNeeded();
      const scroll = await dialog.evaluate((element) => element.scrollTop);
      expect(scroll).toBeGreaterThan(0);
      await help.press("Enter");
      await page.locator("#help-done").click();
      await expect(help).toBeFocused();
      expect(await dialog.evaluate((element) => element.scrollTop)).toBe(
        scroll,
      );
      await page.keyboard.press("Escape");
      await expect(settings).toBeFocused();
      await page.setViewportSize({ width: 320, height: 568 });
      await expect(score).toHaveAttribute("viewBox", "-69 -132 80 266");
      await page.setViewportSize(short);
      await expect(score).toHaveAttribute("viewBox", "-215 -107 80 210");
      await expect(page.locator("#replay-clock")).toHaveText("0:12 / 0:30");
      const after = await frame("replay-restored-frame");
      expect(after.equals(before), "restored paused replay pixels").toBe(true);
    }
  }
  await play.click();
  await expect(play.locator('svg[data-lucide="pause"]')).toBeVisible();
  await countReplacements("replay-resume");
  await page.locator("#replay-exit").click();

  const deckArt = page.locator("#deck-preview .native-card-art > svg");
  const lobbyControls = page.locator("#deck-tabs button, #chest-slots > *");
  const sound = page.locator(".sound-toggle");
  const deckReplacements: number[] = [];
  const controlReplacements: number[] = [];
  for (const name of ["volume-2", "volume-x"]) {
    const icons = await deckArt.elementHandles();
    const controls = await lobbyControls.elementHandles();
    expect(icons).toHaveLength(8);
    expect(controls).toHaveLength(7);
    await sound.press("m");
    await expect(sound.locator("svg")).toHaveAttribute("data-lucide", name);
    deckReplacements.push(
      await page.evaluate(
        (art) => art.filter((svg) => !svg.isConnected).length,
        icons,
      ),
    );
    controlReplacements.push(
      await page.evaluate(
        (elements) => elements.filter((element) => !element.isConnected).length,
        controls,
      ),
    );
  }

  await info.attach("disconnected-artwork", {
    body: JSON.stringify({
      navigation: replacements,
      deck: deckReplacements,
      controls: controlReplacements,
    }),
    contentType: "application/json",
  });
  expect(replacements).toEqual(
    Object.fromEntries(Object.keys(replacements).map((label) => [label, 0])),
  );
  expect(deckReplacements).toEqual([0, 0]);
  expect(controlReplacements).toEqual([0, 0]);

  if (captures) {
    await page.locator("#battle-button").click();
    await page.locator("#pause-button").click();
    await expect(page.locator("#resume-button")).toBeFocused();
    await capture("pause");
    if (layout === "short") {
      const inspect = page.locator("#inspect-battle-deck");
      await page.keyboard.press("Tab");
      await inspect.focus();
      const before = await pixels(await capture("pause-inspect-focused"));
      await inspect.press("Enter");
      await expect(
        dialog.locator("[data-battle-card].native-card-ready"),
      ).toHaveCount(8);
      await capture("paused-deck");
      await dialog.locator('[data-battle-card="0"]').press("Enter");
      await expect(dialog.locator(".detail-art.native-card-ready")).toHaveCount(
        1,
      );
      await capture("paused-deck-card");
      await dialog
        .getByRole("button", { name: "Back to battle deck", exact: true })
        .press("Enter");
      await page.locator("#battle-deck-back").press("Enter");
      await expect(inspect).toBeFocused();
      const after = await pixels(await capture("pause-restored"));
      expect(after.equals(before), "restored pause dialog pixels").toBe(true);
    }
    await page.locator("#surrender-button").click();
    await expect(page.locator("#return-home")).toBeVisible({ timeout: 20000 });
    await capture("result");
    await page.locator("#return-home").click();
    await expect(page.locator("#battle-button")).toBeVisible();
  }
});

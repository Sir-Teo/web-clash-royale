import { expect, test } from "@playwright/test";
import clips from "../../src/game/apk-reactions.json" with { type: "json" };
import ladder from "../../src/game/apk-progression.json" with { type: "json" };
import { observeCombatAudio, playedCombatAudio } from "./audio-helpers";
import { waitForOpening } from "./battle-ready";

test.use({ viewport: { width: 320, height: 568 }, serviceWorkers: "block" });

test("road emotes can be played before claiming and sent from battle after reload", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, trophies: 4800, best: 4800, music: false, sound: false,
    }));
  });
  const save = () => page.evaluate(() => localStorage.getItem("browser-royale.profile.v1"));
  await page.goto("/");
  await page.locator("#open-road").click();
  for (const [name, clip] of Object.entries(clips)) {
    const arena = ladder.arenas.find(a => a.floor <= clip.at && a.upper > clip.at)!;
    await page.locator("#road-arena").selectOption(String(arena.number));
    const row = page.locator(`[data-threshold="${clip.at}"]`);
    const preview = row.locator("[data-road-emote]");
    const before = await save();
    await preview.click();
    await expect(page.locator("#modal-title")).toHaveText(name);
    await expect(page.locator(".emote-preview")).toContainText("Ready to claim");
    await expect(page.locator(".emote-preview")).toContainText("Sound off");
    const art = page.locator(".emote-preview .road-emote");
    const play = page.locator("#emote-preview-play");
    await expect(play).toHaveText("Play");
    await expect(art).toHaveCSS("background-image", new RegExp(clip.file + "-thumb.webp"));
    expect(await art.evaluate(el => el.getAnimations().length)).toBe(0);
    await play.click();
    await expect(play).toHaveText("Stop");
    await expect(art).toHaveCSS("background-image", new RegExp(clip.file + ".webp"));
    const animation = await art.evaluate(el => {
      const effect = el.getAnimations()[0].effect as KeyframeEffect;
      return { duration: effect.getTiming().duration, frames: effect.getKeyframes().length };
    });
    expect(animation.duration).toBeCloseTo(1000 * clip.frames / clip.fps);
    expect(animation.frames).toBe(clip.frames + 1);
    await play.click();
    await expect(play).toHaveText("Replay");
    await expect(art).toHaveCSS("background-image", new RegExp(clip.file + "-thumb.webp"));
    await page.keyboard.press("Escape");
    await expect(preview).toBeFocused();
    expect(await save()).toBe(before);
    await row.locator("[data-claim]").click();
    await expect(row.locator(".road-receipt")).toBeFocused();
    await expect(row.locator("[data-claim]")).toHaveCount(0);
  }
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  const tiles = page.locator("[data-inventory-emote]");
  await expect(tiles).toHaveCount(3);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await tiles.last().click();
  await expect(page.locator(".emote-preview")).toContainText("Available in battle");
  const play = page.locator("#emote-preview-play");
  await expect(play).toHaveText("Stop");
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(play).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".emote-preview .road-emote")).toBeInViewport({ ratio: 1 });
  await expect(play).toHaveText("Replay");
  await play.click();
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(play).toHaveText("Replay");
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await page.locator(".close-modal").click();
  await expect(tiles.last()).toBeFocused();
  await expect(tiles.last()).toBeInViewport();
  await page.locator(".close-modal").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  await page.locator("#emote-button").click();
  await expect(page.locator("[data-reward]")).toHaveCount(3);
  await page.locator('[data-reward="4700"]').click();
  await expect(page.locator(".reward-reaction.blue")).toHaveAttribute("aria-label", "Firecracker Kisses");
});

test("locked emote previews respect mute and cannot grant or send the reward", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version: 1, seenTutorial: true, trophies: 1000, best: 1100, music: false, sound: true, emotesMuted: true,
  })));
  const cues: string[] = [];
  page.on("request", request => {
    if (request.url().includes("audio/road-")) cues.push(request.url());
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  const arena = ladder.arenas.find(a => a.floor <= 2200 && a.upper > 2200)!;
  await page.locator("#road-arena").selectOption(String(arena.number));
  const row = page.locator('[data-threshold="2200"]');
  await row.locator("[data-road-emote]").click();
  await expect(page.locator(".emote-preview")).toContainText("1,100 more trophies");
  await expect(page.locator(".emote-preview")).toContainText("Emotes muted");
  await expect(page.locator(".reward-reaction")).toHaveCount(0);
  await page.locator("#emote-preview-back").click();
  await expect(row.locator("[data-road-emote]")).toBeFocused();
  await expect(row.locator("[data-claim]")).toHaveCount(0);
  expect(cues).toEqual([]);
});

test("the package voice starts with the preview and stops on return", async ({ page }) => {
  await observeCombatAudio(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version: 1, seenTutorial: true, trophies: 4800, best: 4800, music: false, sound: true,
  })));
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator('[data-road-emote="Firecracker Kisses"]').click();
  const audio = () => playedCombatAudio(page, ["/assets/audio/road-4700.ogg"]);
  await expect.poll(audio).toMatchObject([{ outcome: "playing", paused: false }]);
  await page.keyboard.press("Escape");
  await expect.poll(audio).toMatchObject([{ paused: true }]);
  await expect(page.locator('[data-claim="4700"]')).toBeVisible();
});

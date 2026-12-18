import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block" });
test("audio levels survive rotation and mute, and commit only with the Settings draft", async ({ page }) => {
  const key = "browser-royale.profile.v1";
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, name: "Mixer", seenTutorial: true, sound: true, music: false,
    }));
  }, key);
  const stored = () => page.evaluate(key => localStorage.getItem(key), key);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.locator("#arena-settings").click();
  const original = await stored();
  const mixer = page.getByRole("button", { name: "Audio Settings" });
  const sfx = page.getByRole("slider", { name: "SFX Volume" });
  const music = page.getByRole("slider", { name: "Music Volume" });
  const done = page.locator("#volume-done");
  await page.locator("#player-name").fill("Draft");
  await mixer.click();
  await expect(sfx).toHaveValue("100");
  await expect(music).toHaveAttribute("aria-valuetext", "Off");
  await sfx.fill("39");
  await sfx.press("ArrowRight");
  await music.fill("25");
  for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(size);
    for (const control of [sfx, music, done, page.locator("#volume-cancel")]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(sfx).toHaveAttribute("aria-valuetext", "40%");
    await expect(music).toHaveAttribute("aria-valuetext", "25%");
  }
  await done.click();
  await expect(mixer).toBeFocused();
  await expect(page.locator("#player-name")).toHaveValue("Draft");
  await expect(page.locator("#music-setting")).toBeChecked();
  await mixer.click();
  await sfx.fill("0");
  await page.keyboard.press("Escape");
  await expect(page.locator("#sound-level")).toHaveText("40%");
  await mixer.click();
  await sfx.fill("0");
  await done.click();
  await expect(page.locator("#sound-setting")).not.toBeChecked();
  expect(await stored()).toBe(original);
  await page.getByRole("button", { name: "Save settings" }).click();
  expect(JSON.parse((await stored())!)).toMatchObject({
    name: "Draft", sound: false, music: true, soundVolume: 40, musicVolume: 25,
  });
  await page.reload();
  await page.locator("#arena-settings").click();
  await page.locator("#sound-setting").check();
  await mixer.click();
  await expect(sfx).toHaveValue("40");
  await expect(music).toHaveValue("25");
  await music.fill("75");
  await done.click();
  await page.locator(".close-modal").click();
  await page.locator("#arena-settings").click();
  await expect(page.locator("#sound-setting")).not.toBeChecked();
  await expect(page.locator("#music-level")).toHaveText("25%");
});

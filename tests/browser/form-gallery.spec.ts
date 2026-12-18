import { test, expect } from "@playwright/test";
import { heroes } from "../../src/game/heroes";
import { evo } from "../../src/game/evolutions";

test("all Hero and Evolution previews show their matching portraits and abilities without saving", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version: 1, seenTutorial: true, sound: false, music: false,
  })));
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await expect(page.locator("#collection-grid .native-card-ready")).toHaveCount(124, {timeout: 30000});
  const save = () => page.evaluate(() => localStorage.getItem("browser-royale.profile.v1"));
  const original = await save();
  const forms = [
    ...Object.entries(heroes).map(([id, skill]) => ({ id, form: "hero", description: skill.name })),
    ...Object.entries(evo.descriptions).map(([id, description]) => ({ id, form: "evo", description })),
  ];
  expect(forms).toHaveLength(63);
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#card-back").click();
  const issues = await page.evaluate(async entries => {
    const errors: string[] = [];
    const click = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click();
    for (const { id, form, description } of entries) {
      click(`[data-collection="${id}"]`);
      click("#preview-" + form);
      const panel = document.querySelector<HTMLElement>(".modal")!;
      const key = form + "-" + id;
      const button = panel.querySelector<HTMLButtonElement>("#preview-" + form)!;
      await button.querySelector("img")!.decode();
      if (!panel.querySelector(`.detail-art image[href$="portrait-${key}.webp"]`)) errors.push(key + " portrait");
      if (!panel.querySelector(".ability-info")?.textContent?.includes(description)) errors.push(key + " description");
      if (panel.scrollWidth > panel.clientWidth + 1) errors.push(key + " overflow");
      for (const el of panel.querySelectorAll<HTMLButtonElement>(".form-preview button")) {
        const box = el.getBoundingClientRect();
        if (Math.min(box.width, box.height) < 44 || el.scrollWidth > el.clientWidth + 1)
          errors.push(key + " " + el.id);
      }
      click("#card-back");
      await new Promise(requestAnimationFrame);
    }
    return errors;
  }, forms);
  expect(issues).toEqual([]);
  expect(await save()).toBe(original);
});

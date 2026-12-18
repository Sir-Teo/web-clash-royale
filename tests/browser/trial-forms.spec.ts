import { expect, test } from "@playwright/test";

for (const [kind, trial, giant, archers] of [
  ["hero", "bowler", "", "evo"],
  ["evolution", "elite-barbarians", "hero", ""],
] as const) {
  test(`${kind} replacement previews the forms that carry into practice`, async ({page}) => {
    await page.setViewportSize({width:320,height:568});
    const key = "browser-royale.profile.v1";
    await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
      version:1, seenTutorial:true, sound:false, music:false, hero:"giant", evolution:"archers",
    })),key);
    await page.goto("/");
    await page.locator('[data-nav="cards"]').click();
    const saved = () => page.evaluate(key => localStorage.getItem(key),key);
    const before = await saved();
    const button = page.locator("#builder-" + kind);
    await button.click();
    await page.locator(`[data-form-trial="${trial}"]`).click();
    await page.setViewportSize({width:320,height:300});
    await expect(page.locator("#card-trial-note")).toContainText("Pick a card to replace");
    await expect.poll(() => page.locator(".modal").evaluate(panel =>
      panel.scrollHeight - panel.clientHeight)).toBeLessThanOrEqual(1);
    await page.locator("#compare-trial").click();
    const incoming = page.locator("#compare-pair .game-card").last();
    await expect(incoming).toHaveAttribute("data-card-form",kind === "hero" ? "hero" : "evo");
    await expect(incoming).toHaveAttribute("data-card-level","11");
    await page.locator("#compare-slot").selectOption("2");
    await expect(page.locator("#compare-pair .game-card").first()).toHaveAttribute("data-card-form",giant);
    await page.locator("#compare-back").click();
    for (const selector of ["[data-trial-slot]", '[data-practice-side="yours"] [data-practice-card]']) {
      await expect(page.locator(selector + '[data-native-card="giant"]')).toHaveAttribute("data-card-form",giant);
      await expect(page.locator(selector + '[data-native-card="archers"]')).toHaveAttribute("data-card-form",archers);
      if (selector === "[data-trial-slot]") await page.locator('[data-trial-slot="0"]').click();
    }
    await page.locator("#practice-back").click();
    await page.locator("#card-trial-back").click();
    await page.locator("#" + kind + "-back").click();
    await expect(button).toBeFocused();
    expect(await saved()).toBe(before);
  });
}

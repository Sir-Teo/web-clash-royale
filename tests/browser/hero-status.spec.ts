import { expect, test } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";
import { waitForOpening } from "./battle-ready";

const key = "browser-royale.profile.v1";
const id = "mini-pekka";

test("Breakfast Boost preview uses the actual cap and level comparison", async ({
  page,
}, info) => {
  const bag = emptyInventory();
  bag.levels[id] = 13;
  await page.addInitScript(
    ({ key, bag }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          useLevels: true,
          inventory: bag,
        }),
      ),
    { key, bag },
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await page.locator('[data-collection="mini-pekka"]').click();
  await page.locator("#preview-hero").click();
  const table = page.locator(".breakfast-stages");
  await expect(table.locator("caption")).toContainText("Lv. 16");
  await expect(table.locator("tbody small")).toHaveText([
    "+1",
    "+2",
    "+3",
    "+4",
  ]);
  await expect(table.locator("tbody tr:last-child td:last-child")).toHaveText(
    "1763",
  );
  await expect(page.locator(".ability-info")).not.toContainText("+5");
  const initial = page.viewportSize()!;
  for (const size of [
    initial,
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await table.evaluate((t) => t.scrollIntoView({ block: "center" }));
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    if (size === initial)
      await page
        .locator(".modal")
        .screenshot({ path: info.outputPath("boost.png") });
  }
  await page.locator("#compare-levels").click();
  await page.getByLabel("Compare with level").selectOption("15");
  await expect(
    page.getByRole("row", { name: /Max boost level/ }).locator("td"),
  ).toHaveText(["20", "20", "—"]);
  await page.keyboard.press("Escape");
  await page.locator("#preview-base").click();
  await expect(table).toHaveCount(0);
});

for (const hero of [id, "knight"]) {
  test(
    hero +
      " paid ability updates the HUD and practice undo restores the charge",
    async ({ page }, info) => {
      await page.addInitScript(
        ({ key, hero }) =>
          localStorage.setItem(
            key,
            JSON.stringify({
              version: 1,
              seenTutorial: true,
              music: false,
              sound: false,
              hero,
              deck: [
                hero,
                "archers",
                "giant",
                "musketeer",
                "wizard",
                "fireball",
                "arrows",
                "goblins",
              ],
            }),
          ),
        { key, hero },
      );
      await page.goto("/");
      await page.locator(".mode-select").click();
      await page.locator("#choose-practice-opponent").click();
      await page.locator("#practice-pace").selectOption("training");
      await page.evaluate(() => {
        Math.random = () => 0;
      });
      await page.locator("#start-practice").click();
      await waitForOpening(page);
      await page.locator(`#hand [data-native-card="${hero}"]`).click();
      const { x, y } = await page.evaluate(() =>
        (window as any).__arena.project(4, 23),
      );
      await page.mouse.click(x, y);
      const button = page.locator(`[data-ability="${hero}"]`);
      await expect(button).toBeEnabled({ timeout: 18000 });
      if (hero === id) {
        await expect(button).toHaveAttribute("data-charges", "+1");
        await expect(button).toHaveAccessibleName(
          /\+2 in \d+ seconds without hits/,
        );
        await page.screenshot({ path: info.outputPath("cooking.png") });
      }
      await button.click();
      const effect = page.locator(`[data-active-ability="${hero}"]`);
      await expect(effect).toHaveAccessibleName(
        hero === id ? /Boosted Lv\.12/ : /Shield/,
        { timeout: 10000 },
      );
      await expect(button).toHaveCount(0);
      if (hero === "knight")
        await page.screenshot({ path: info.outputPath("shield.png") });
      await page.locator("#pause-button").click();
      await page.locator("#practice-undo").click();
      await expect(effect).toHaveCount(0);
      await expect(button).toBeDisabled();
      await page.locator("#resume-button").click();
      await expect(button).toBeEnabled();
    },
  );
}

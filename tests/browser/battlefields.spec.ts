import { expect, test } from "@playwright/test";
import { arenas } from "../../src/game/progression";

test("the ladder field follows trophy progress and Training Camp has its own field", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    const trophies = Number(sessionStorage.getItem("floor") ?? 321);
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        trophies,
        best: trophies,
      }),
    );
  });
  await page.goto("/");
  const canvas = page.locator("#arena-canvas canvas").first();
  await expect(canvas).toHaveAttribute("data-battlefield", "2");
  await expect(canvas).toHaveAccessibleName(arenas[1].name + " arena preview.");
  await canvas.screenshot({ path: info.outputPath("bone.png") });
  await page.locator(".mode-select").click();
  await page.locator('[data-mode="training"]').click();
  await page.locator("#battle-button").click();
  await expect(canvas).toHaveAttribute("data-battlefield", "0");
  await expect(page.locator(".arena-heading h1")).toHaveText("Training Camp");
  await page.evaluate(
    (floor) => sessionStorage.setItem("floor", String(floor)),
    arenas.at(-1)!.floor,
  );
  await page.reload();
  await expect(canvas).toHaveAttribute("data-battlefield", "32");
  await page.locator("#battle-button").click();
  await expect(canvas).toHaveAccessibleName(
    "Battle arena. Select a card to deploy.",
  );
  await expect(canvas).toHaveAttribute("data-battlefield", "32");
  await canvas.screenshot({ path: info.outputPath("last.png") });
});

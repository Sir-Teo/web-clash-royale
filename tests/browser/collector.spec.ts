import { expect, test } from "@playwright/test";

test("equip and remove collection banners and show the collector skin in combat", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          inventory: {
            gems: 0,
            bank: 0,
            prestige: 0,
            claimed: [],
            tower: {},
            copies: {},
            levels: {},
            wins: {},
            wild: {},
            shards: {},
            collectionClaimed: 349,
          },
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator("#open-inventory").click();
  const buttons = page.locator("[data-cosmetic]");
  await expect(buttons).toHaveCount(7);
  const pick = (id: string) => page.locator(`[data-cosmetic="${id}"]`);
  for (const id of ["Chronos1020", "Chronos1023", "1057"]) {
    await pick(id).click();
    await expect(pick(id)).toHaveAttribute("aria-pressed", "true");
  }
  await pick("Chronos1020").click();
  await expect(pick("Chronos1020")).toHaveAttribute("aria-pressed", "false");
  await pick("Chronos1024").click();
  await page
    .locator(".collector-styles")
    .screenshot({
      path: info.outputPath("styles.png"),
      animations: "disabled",
    });
  await page.reload();
  await expect(page.locator(".player-card")).toHaveCSS(
    "background-image",
    /Chronos1023.*Chronos1024/,
  );
  await page.screenshot({ path: info.outputPath("home.png") });
  await page.locator("#battle-button").click();
  await page.waitForFunction(
    () => (window as any).__arena.state.collectorTowers === 3,
  );
  await expect(
    page.locator("#arena-canvas canvas").first(),
  ).toHaveAccessibleName("Battle arena. Select a card to deploy.");
  await page.waitForFunction(() => (window as any).__arena.state.time > 1);
  await page.screenshot({ path: info.outputPath("skin.png") });
  expect(errors).toEqual([]);
});

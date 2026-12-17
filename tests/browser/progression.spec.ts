import { expect, test } from "@playwright/test";

test("package typefaces, arena progression and a saved chest survive reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          trophies: 321,
          best: 321,
          gold: 100,
          chests: [{ index: 0, arena: 1, roll: 1 }],
          chestCursor: 1,
        }),
      );
  });
  await page.goto("/");
  await expect(page.locator(".arena-heading h1")).toHaveText("Bone Pit");
  await expect(page.locator(".stadium-tile image")).toHaveAttribute(
    "href",
    /arena2\.png$/,
  );
  const wallet = page.locator("#open-road");
  await wallet.click();
  const road = page.getByRole("dialog", { name: "Trophy Road" });
  await expect(road).toContainText("Arena 2 · Bone Pit");
  await expect(road).toContainText("Barbarian Bowl unlocks at 600");
  await expect(road).toContainText("Next ranked win · silver chest");
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return Promise.all(
        ["Clash Text", "Clash Title"].map(async (name) =>
          (await document.fonts.load('16px "' + name + '"')).some(
            (face) => face.status === "loaded",
          ),
        ),
      );
    }),
  ).toEqual([true, true]);
  await page.locator("#road-done").click();
  await expect(wallet).toBeFocused();
  await page.locator('[data-chest="0"]').click();
  await expect(page.locator(".reward-items")).toContainText("+22");
  await page.reload();
  await expect(wallet).toContainText("122");
  await expect(page.locator("[data-chest]")).toHaveCount(0);
});

test("long arena names and a full wallet fit a narrow lobby", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
        gold: 5000000,
        trophies: 13000,
        best: 13000,
      }),
    ),
  );
  await page.goto("/");
  const heading = page.locator(".arena-heading h1");
  await expect(heading).toHaveText("Little Prince's Tavern");
  await page.evaluate(() => document.fonts.ready);
  expect(
    await heading.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth + 1 &&
        el.getBoundingClientRect().right <
          document.querySelector(".mode-select")!.getBoundingClientRect().left,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.locator("#open-road").click();
  await expect(page.locator(".road-details")).toContainText(
    "Spirit Square unlocks at 13,500",
  );
});

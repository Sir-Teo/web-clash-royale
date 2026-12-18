import { expect, test } from "@playwright/test";

for (const [towerTroop, opponentTower] of [
  ["cannoneer", "duchess"],
  ["duchess", "chef"],
  ["chef", "cannoneer"],
]) {
  test(`native ${towerTroop} and ${opponentTower} occupy their own side towers`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(
      ({ towerTroop, opponentTower }) =>
        localStorage.setItem(
          "browser-royale.profile.v1",
          JSON.stringify({
            version: 1,
            seenTutorial: true,
            sound: false,
            music: false,
            towerTroop,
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
              opponentTower,
            },
          }),
        ),
      { towerTroop, opponentTower },
    );
    await page.goto("/");
    await page.locator("#battle-button").click();
    await page.waitForFunction(() => (window as any).__arena.state.time > 1);
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as any).__arena.state.nativeTowerOccupants.sort(),
        ),
      )
      .toEqual(
        [towerTroop, towerTroop, opponentTower, opponentTower]
          .map((id) => `tower-${id}-0.webp`)
          .sort(),
      );
    await page.screenshot({ path: info.outputPath("occupants.png") });
    expect(errors).toEqual([]);
  });
}

test("the revealed lobby tracks both tower selections and ranked level changes before battle", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version: 1, seenTutorial: true, sound: false, music: false, useLevels: true,
  })));
  await page.goto("/");
  const occupants = () => page.evaluate(() => (window as any).__arena.state.nativeTowerOccupants.sort());
  const health = () => page.evaluate(() => (window as any).__arena.state.units
    .filter((unit: {team: string}) => unit.team === "blue")
    .map((unit: {hp: number}) => unit.hp).sort((a: number, b: number) => a - b));
  const preview = page.locator(".arena-preview");
  await preview.click();
  await expect.poll(health).toContain(1192);
  await page.locator("#open-road").click();
  await page.locator("#tower-picker").click();
  await page.locator("#opponent-tower").selectOption("chef");
  await page.locator('[data-tower="cannoneer"]').click();
  await page.keyboard.press("Escape");
  const expected = ["cannoneer", "cannoneer", "chef", "chef"].map(id => "tower-" + id + "-0.webp");
  await expect.poll(occupants, {timeout: 20000}).toEqual(expected);
  await expect.poll(health).toContain(1635);
  await preview.click();
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator("#level-toggle").click();
  await page.keyboard.press("Escape");
  await preview.click();
  await expect.poll(occupants, {timeout: 20000}).toEqual(expected);
  await expect.poll(health).toContain(2616);
  await page.locator("#battle-button").click();
  await expect(page.getByRole("button", { name: "Pause battle", exact: true })).toBeVisible();
  await expect.poll(occupants, {timeout: 20000}).toEqual(expected);
  await expect.poll(health).toContain(2616);
});

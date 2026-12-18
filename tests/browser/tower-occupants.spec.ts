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

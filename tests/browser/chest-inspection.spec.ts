import { test, expect, type Page } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";
const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);

async function open(page: Page, maxed = false) {
  const bag = emptyInventory();
  bag.wild.Common = 2;
  bag.copies.musketeer = 1;
  bag.tower.Princess = 1;
  if (maxed) {
    bag.levels = { musketeer: 13, arrows: 15 };
    bag.copies = {};
    bag.tower = {};
    bag.towerLevels = { princess: 15 };
    bag.crystals = 45;
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    ({ key, bag }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            seenTutorial: true,
            sound: false,
            music: false,
            inventory: bag,
            trophies: 1100,
            best: 1100,
            chests: [
              { index: 0, arena: 4, roll: 1 },
              { index: 42, arena: 1, roll: 1 },
            ],
          }),
        );
    },
    { key, bag },
  );
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  await expect(page.locator("#claim-done")).toBeVisible();
}

async function inspect(page: Page, id: string, verify: () => Promise<void>) {
  const button = page.locator(`[data-reward-id="${id}"] button`);
  const prior = await saved(page);
  const tile = await button.elementHandle();
  for (const [width, height] of [
    [320, 300],
    [568, 320],
    [390, 844],
  ]) {
    await button.click();
    await expect(page.locator(".received-balance")).toBeVisible();
    await page.setViewportSize({ width, height });
    const back = page.getByRole("button", { name: "Back to rewards" });
    await expect(back).toBeInViewport({ ratio: 1 });
    await verify();
    const dialog = page.getByRole("dialog");
    await dialog.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(back).toBeInViewport({ ratio: 1 });
    expect(
      await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    if (width === 320) await page.keyboard.press("Escape");
    else if (width === 568) await page.locator(".close-modal").click();
    else await back.click();
    await expect(button).toBeFocused();
    expect(await tile!.evaluate((el) => el.isConnected)).toBe(true);
    await expect(page.locator("#claim-done")).toBeInViewport({ ratio: 1 });
    expect(await saved(page)).toEqual(prior);
  }
}

test("card, Wild Card and tower details restore the claimed chest without extra spending or rewards", async ({
  page,
}) => {
  await open(page);
  await inspect(page, "musketeer", async () => {
    await expect(page.locator(".received-balance")).toContainText("1 → 2");
    await expect(page.locator(".received-copies")).toContainText(
      "2 / 2 copies",
    );
    await expect(page.locator("#card-upgrade")).toHaveCount(0);
  });
  await inspect(page, "Common", async () => {
    await expect(page.locator(".received-balance")).toContainText("2 → 5");
    await expect(page.locator(".received-detail")).toContainText(
      "Common Wild Cards",
    );
  });
  await page.locator("#claim-done").click();
  await page.locator('[data-chest="0"]').click();
  await inspect(page, "princess", async () => {
    await expect(page.locator(".received-balance")).toContainText("1 → 4");
    await expect(page.locator(".received-stats")).toContainText("Level 2");
  });
  await page.locator("#claim-done").click();
  await page.reload();
  expect(await saved(page)).toMatchObject({
    chests: [],
    inventory: {
      tower: { Princess: 4 },
      wild: { Common: 5 },
      copies: { musketeer: 2 },
    },
  });
});

test("mixed receipts show both card and Crystal totals and itemize conversions", async ({
  page,
}) => {
  await open(page, true);
  await expect(page.locator(".reward-items b")).toHaveText(["+43", "+3", "+8"]);
  await inspect(page, "crystals", async () => {
    await expect(page.locator(".received-balance")).toContainText("45 → 53");
    await expect(page.locator(".received-sources b")).toHaveText(["+6", "+2"]);
    await expect(page.locator(".received-sources span")).toHaveText([
      "Musketeer1 × 6 each",
      "Arrows2 × 1 each",
    ]);
  });
  await page.locator("#claim-done").click();
  await page.locator('[data-chest="0"]').click();
  await inspect(page, "crystals", async () => {
    await expect(page.locator(".received-sources")).toContainText(
      "Tower Princess",
    );
    await expect(page.locator(".received-balance")).toContainText("53 → 56");
  });
  expect(await saved(page)).toMatchObject({
    chests: [],
    inventory: { crystals: 56, wild: { Common: 5 } },
  });
});

test("Crystal sources open collection stats and return through both receipt levels", async ({page}) => {
  await open(page, true);
  for (const sources of [["Musketeer", "Arrows"], ["Tower Princess"]]) {
    const prior = await saved(page);
    const crystals = page.locator('[data-reward-id="crystals"] button');
    await crystals.click();
    for (const name of sources) {
      const row = page.locator(".received-sources button").filter({hasText:name});
      const amount = await row.locator("b").innerText();
      await row.click();
      await expect(page.locator(".received-balance")).toContainText(amount+" Crystals");
      if (name === "Tower Princess") {
        await expect(page.locator(".received-stats")).toContainText("Max level");
        await expect(page.locator(".received-stats")).not.toContainText("Level 17");
      } else {
        await expect(page.locator(".ranked-stats")).toContainText("Collection · Level 16");
      }
      await page.setViewportSize({width:568,height:300});
      const back = page.getByRole("button", {name:"Back to Crystals"});
      await expect(back).toBeInViewport({ratio:1});
      if (name === "Arrows") await page.keyboard.press("Escape");
      else await back.click();
      await expect(row).toBeFocused();
      await expect(row).toBeInViewport();
      await page.setViewportSize({width:320,height:568});
    }
    await page.locator("#stack-back").click();
    await expect(crystals).toBeFocused();
    expect(await saved(page)).toEqual(prior);
    await page.locator("#claim-done").click();
    if (sources.length === 2) await page.locator('[data-chest="0"]').click();
  }
});

test("five high-arena stacks, bank overflow and mixed totals fit together", async ({
  page,
}) => {
  const bag = emptyInventory();
  bag.levels["mega-knight"] = 7;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    ({ key, bag }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          inventory: bag,
          gold: 4999990,
          chests: [{ index: 7, arena: 32, roll: 5, readyAt: 1 }],
        }),
      ),
    { key, bag },
  );
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".reward-items b")).toHaveText([
    "+3,300",
    "+219",
    "+600",
  ]);
  await expect(page.locator(".reward-copy")).toContainText(
    "3,290 gold sent to your bank",
  );
  const buttons = page.locator(".chest-cards button");
  await expect(buttons).toHaveCount(5);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [320, 300],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator("#claim-done")).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        buttons.evaluateAll(
          (els) =>
            els.filter((el) => {
              const r = el.getBoundingClientRect();
              return (
                r.width < 44 ||
                r.height < 44 ||
                !el.contains(
                  document.elementFromPoint(
                    r.x + r.width / 2,
                    r.y + r.height / 2,
                  ),
                )
              );
            }).length,
        ),
      )
      .toBe(0);
    await expect
      .poll(() =>
        page
          .locator('[data-reward-id="goblin-demolisher"] small')
          .evaluate(
            (el) =>
              el.getBoundingClientRect().height /
              parseFloat(getComputedStyle(el).lineHeight),
          ),
      )
      .toBeLessThan(2.1);
  }
});

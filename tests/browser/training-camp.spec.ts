import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test("Training Camp guides the hand, deployment and first chest", async ({
  page,
}) => {
  test.setTimeout(150000);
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
        }),
      );
  });
  await page.goto("/");
  const open = async () => {
    await page.locator("#open-road").click();
    await page.locator("#open-lessons").click();
  };
  await open();
  const second = page.locator('[data-lesson="2"]');
  await expect(page.locator("[data-lesson]")).toHaveCount(3);
  await expect(second).toBeDisabled();
  await page.locator('[data-lesson="1"]').click();
  await waitForOpening(page);
  await expect(page.locator("#hand-caption")).toContainText("Welcome", {
    timeout: 6000,
  });
  const marker = page.locator("#lesson-target");
  const hand = page.locator(".hand-card.lesson-card:not(.unaffordable)");
  for (let i = 1; i <= 3; i++) {
    await expect(marker).toBeVisible({ timeout: 30000 });
    await expect(hand).toBeEnabled({ timeout: 25000 });
    await hand.click();
    const box = (await marker.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.actions))
      .toBe(i);
  }
  await expect(marker).toBeHidden();
  await expect(page.locator("#rematch")).toHaveText("Training Camp", {
    timeout: 90000,
  });
  await page.locator("#rematch").click();
  await expect(second).toBeDisabled();
  const chest = page.locator('[data-lesson-chest="1"]');
  await expect(page.locator("#open-road")).toHaveAttribute(
    "aria-label",
    /chest ready/,
  );
  await chest.click();
  await expect(second).toBeDisabled();
  const upgrade = page.locator("#lesson-upgrade");
  await upgrade.click();
  await page.locator("#cancel-upgrade").click();
  await expect(upgrade).toBeFocused();
  await expect(upgrade).toHaveAttribute("data-payment","gold");
  await expect(page.locator("#gold")).toHaveText("118");
  await upgrade.click();
  await expect(page.getByRole("dialog")).toContainText("5 gold · 2 copies");
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator("#gold")).toHaveText("113");
  await expect(page.locator('.lesson[aria-current="step"] [data-lesson="2"]')).toBeEnabled();
  await expect(chest).toHaveCount(0);
  await page.reload();
  await open();
  await expect(chest).toHaveCount(0);
  await expect(second).toBeEnabled();
});

test("second win requests a name before the next claim on a short screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.addInitScript(() => {
    const k = "browser-royale.profile.v1";
    if (!localStorage.getItem(k))
      localStorage.setItem(
        k,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          inventory: {
            gems: 100,
            prestige: 4,
            bank: 0,
            copies: {},
            levels: { knight: 1 },
            wild: {},
            shards: {},
            wins: {},
            tower: {},
            claimed: [],
            lessonChests: [0, Date.now() + 2000],
          },
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await expect(page.locator("#open-lessons")).toContainText("Chest ready");
  await page.locator("#open-lessons").click();
  const third = page.locator('[data-lesson="3"]');
  const chest = page.locator('[data-lesson-chest="2"]');
  await expect(third).toBeDisabled();
  await expect(chest).toHaveCount(0);
  await expect(page.locator("#lesson-name-form")).toBeInViewport({ratio:1});
  await page.locator("#lesson-name").fill("   ");
  await page.locator("#lesson-name-form button").click();
  await expect(chest).toHaveCount(0);
  await page.locator("#lesson-name").fill("Royal Runner");
  await page.locator("#lesson-name-form button").click();
  await expect(third).toBeDisabled();
  await chest.click();
  await expect(third).toBeEnabled();
  await expect(third).toBeInViewport({ratio:1});
  await expect(page.locator(".lesson [role=status]")).toContainText("24 gold");
  const review = page.getByRole("button", {name: "View rewards"});
  await review.click();
  const drops = page.locator(".chest-receipt .chest-cards button");
  await expect(drops).toHaveCount(4);
  const rows = await drops.evaluateAll(buttons =>
    new Set(buttons.map(b => b.getBoundingClientRect().top)).size);
  expect(rows).toBe(2);
  await page.locator("#receipt-done").click();
  await expect(review).toBeFocused();
  await expect(page.locator("#open-road")).not.toHaveAttribute(
    "aria-label",
    /chest ready/,
  );
  await page.reload();
  await expect(page.locator(".player-card .player-name")).toHaveText(
    "Royal Runner",
  );
  await expect(page.locator("#gold")).toHaveText("124");
});

test("camp previews the scripted drops and keeps the active battle clear of the header", async ({page}) => {
  await page.setViewportSize({width:320,height:300});
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1",
    JSON.stringify({version:1,seenTutorial:true,music:false,sound:false})));
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator("#open-lessons").click();
  const rewards = page.locator(".lesson-reward");
  await expect(rewards.nth(0)).toContainText("18 gold · 3 cards");
  await expect(rewards.nth(1)).toContainText("24 gold · 4 cards");
  await expect(rewards.nth(2)).toContainText("28–32 gold · 4 cards");
  expect(await rewards.nth(0).locator(".lesson-drop").evaluateAll(images => images.map(i => i.getAttribute("alt"))))
    .toEqual(["Knight","Musketeer","Mini P.E.K.K.A"]);
  await expect(rewards.nth(1).locator(".lesson-drop")).toHaveCount(4);
  await expect(rewards.nth(2).locator(".lesson-drop")).toHaveCount(0);
  const active = page.locator('.lesson[aria-current="step"]');
  await expect(active.locator("[data-lesson]")).toBeEnabled();
  await expect(active).toBeInViewport({ratio:1});
});

test("the final silver chest counts down and grants one reward in place", async ({page}) => {
  await page.clock.install();
  await page.setViewportSize({width:568,height:300});
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version:1,seenTutorial:true,music:false,sound:false,gold:113,
      inventory:{gems:100,prestige:4,bank:0,copies:{},levels:{knight:1},wild:{},shards:{},wins:{},
        tower:{},claimed:[],lessonNameConfirmed:true,lessonChests:[0,0,Date.now()+10800000]},
    }));
  });
  const open = async () => {
    await page.goto("/");
    await page.locator("#open-road").click();
    await page.locator("#open-lessons").click();
  };
  await open();
  const chest = page.locator('[data-lesson-chest="3"]');
  await expect(chest).toBeInViewport({ratio:1});
  await expect(chest).toBeDisabled();
  await page.clock.fastForward(7205000);
  await expect(chest).toContainText("Unlocks in 59:");
  await page.clock.fastForward(3600000);
  await expect(chest).toHaveText("Open silver chest");
  await chest.click();
  const receipt = page.locator(".lesson [role=status]");
  await expect(receipt).toBeFocused();
  await expect(receipt).toBeInViewport({ratio:1});
  await expect(receipt).toContainText(/(28|29|30|31|32) gold/);
  await expect(page.locator(".lesson[aria-current]")).toHaveCount(0);
  const balance = await page.locator("#gold").innerText();
  await open();
  await expect(chest).toHaveCount(0);
  await expect(page.locator("#gold")).toHaveText(balance);
});

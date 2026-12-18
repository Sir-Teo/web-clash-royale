import { test, expect, type Page } from "@playwright/test";

const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
const sunday = "2026-12-20T12:30:00Z";

async function open(page: Page, time = sunday, gold = 10000, trophies = 4900) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install({ time: new Date(time) });
  await page.addInitScript(
    ({ key, gold, trophies }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            seenTutorial: true,
            sound: false,
            music: false,
            best: trophies,
            trophies,
            gold,
          }),
        );
    },
    { key, gold, trophies },
  );
  await page.goto("/");
  await page.locator('[data-nav="shop"]').click();
}

test("inspect a quoted stack, rotate, resume the countdown and purchase once", async ({
  page,
}) => {
  await open(page);
  const before = await saved(page);
  const buy = page.locator('[data-offer="3"]');
  const inspect = page.getByRole("button", { name: "Inspect Rage" });
  const quote = page.locator(".shop-offer.quoting");
  const meter = buy.locator("..").getByRole("meter", { name: "Copies for Level 7" });
  await expect(meter).toHaveText("0 / 2");
  await expect(meter).toHaveAttribute("aria-valuenow", "0");
  const clock = await page.locator("#shop-countdown").elementHandle();
  const time = await clock!.textContent();
  await buy.click();
  await expect(quote).toContainText("0 → 9 copies");
  await inspect.click();
  await expect(page.locator(".offer-preview")).toContainText(
    "9 × Rage · 1,800 gold",
  );
  await expect(page.locator(".offer-preview")).toContainText(
    "2 copies required for Level 7",
  );
  await expect(page.locator(".detail-art")).toHaveAttribute(
    "data-native-card",
    "rage",
  );
  await expect(
    page.locator("#card-upgrade, #use-card, [data-offer]"),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 300 });
  await page.clock.fastForward(120000);
  await page.keyboard.press("Escape");
  await expect(inspect).toBeFocused();
  await expect(quote).toBeInViewport({ ratio: 1 });
  await expect(buy).toHaveText("Confirm 1,800 gold");
  expect(await clock!.evaluate((el) => el.isConnected)).toBe(true);
  expect(await clock!.textContent()).not.toBe(time);
  const resumed = await clock!.textContent();
  await page.clock.fastForward(61000);
  await expect(page.locator("#shop-countdown")).not.toHaveText(resumed!);
  expect(await saved(page)).toBe(before);
  await buy.click();
  await expect(buy).toBeDisabled();
  await expect(meter).toHaveText("9 / 2");
  await expect(meter).toHaveAttribute("aria-valuenow", "2");
  await expect(meter).toHaveAttribute("aria-valuetext", "9 / 2 copies");
  expect(await buy.evaluate(el => getComputedStyle(el, "::before").backgroundImage))
    .toContain("shop-purchased.webp");
  await inspect.click();
  await expect(page.locator(".offer-preview")).toContainText("Purchased!");
  await expect(page.locator(".offer-preview")).not.toContainText("→");
  await page.locator("#card-back").click();
  await expect(inspect).toBeFocused();
  await expect(buy).toBeDisabled();
  expect(JSON.parse((await saved(page))!)).toMatchObject({
    gold: 8200,
    inventory: { copies: { rage: 9 } },
  });
});

test("free and unaffordable portraits can be inspected without claiming or paying", async ({
  page,
}) => {
  await open(page, sunday, 0);
  const before = await saved(page);
  await expect(page.locator('[data-offer="3"]')).toBeDisabled();
  for (const slot of [0, 6, 1, 2, 3]) {
    const tile = page.locator(`[data-offer="${slot}"]`).locator("..");
    const portrait = tile.locator(".offer-inspect");
    await portrait.scrollIntoViewIfNeeded();
    const top = await page.locator(".modal").evaluate((el) => el.scrollTop);
    await portrait.click();
    await expect(page.locator(".offer-preview")).toContainText(
      slot === 0 || slot === 6 ? "Free" : "gold",
    );
    if (slot === 3)
      await expect(page.locator(".offer-shortfall")).toHaveText(
        "Need 1,800 more gold",
      );
    await page.locator(".close-modal").click();
    await expect(portrait).toBeFocused();
    expect(
      await page.locator(".modal").evaluate((el) => el.scrollTop),
    ).toBeCloseTo(top, 0);
  }
  expect(await saved(page)).toBe(before);
  await expect(page.locator('[data-offer="6"]')).toHaveText("Free");
});

test("midnight while inspecting drops the old price and loads Sunday's deals", async ({
  page,
}) => {
  await open(page, "2026-12-19T23:58:00Z");
  const before = await saved(page);
  await page.locator('[data-offer="3"]').click();
  await page.locator(".quoting .offer-inspect").click();
  await expect(page.locator(".offer-preview")).toBeVisible();
  await page.clock.fastForward(125000);
  await page.locator("#card-back").click();
  await expect(page.locator(".shop-details .road-receipt")).toContainText(
    "New daily offers",
  );
  await expect(page.locator(".quoting")).toHaveCount(0);
  await expect(page.locator('[data-offer="6"]')).toHaveText("Free");
  expect(await saved(page)).toBe(before);
});

test("a purchase in a second tab invalidates the inspected quote", async ({
  page,
  context,
}) => {
  await open(page);
  await page.locator('[data-offer="3"]').click();
  await page.locator(".quoting .offer-inspect").click();
  await expect(page.locator(".offer-preview")).toBeVisible();
  const second = await context.newPage();
  await open(second);
  const other = second.locator('[data-offer="3"]');
  await other.click();
  await other.click();
  await expect(other).toBeDisabled();
  const updated = await saved(second);
  await second.close();
  await page.locator("#card-back").click();
  await expect(page.locator(".shop-details .road-receipt")).toContainText(
    "Progress changed",
  );
  await expect(page.locator(".quoting")).toHaveCount(0);
  await expect(page.locator('[data-offer="3"]')).toBeDisabled();
  expect(await saved(page)).toBe(updated);
});

test("max-level deals show the Crystal conversion before purchase", async ({
  page,
}) => {
  await page.addInitScript(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          best: 4900,
          trophies: 4900,
          gold: 10000,
          inventory: {
            gems: 100,
            bank: 0,
            prestige: 0,
            claimed: [],
            copies: {},
            levels: { rage: 10 },
            wild: {},
            wins: {},
            shards: {},
            tower: {},
          },
        }),
      ),
    key,
  );
  await open(page);
  await page.setViewportSize({ width: 320, height: 300 });
  const inspect = page.getByRole("button", { name: "Inspect Rage" });
  const buy = page.locator('[data-offer="3"]');
  await expect(buy.locator("..").locator(".shop-copies")).toHaveText("Max level");
  await expect(buy.locator("..").getByRole("meter")).toHaveCount(0);
  await inspect.click();
  await expect(page.locator(".offer-preview")).toContainText("540 Crystals");
  await expect(page.locator(".offer-preview")).toContainText("Max level");
  await expect(page.locator(".offer-progress")).toHaveCount(0);
  await page.locator("#card-back").click();
  await buy.click();
  await expect(page.locator(".shop-offer.quoting")).toBeInViewport({
    ratio: 1,
  });
  await buy.click();
  await expect(page.locator(".shop-offer.settled .road-receipt")).toContainText(
    "540 Crystals received",
  );
  expect(JSON.parse((await saved(page))!)).toMatchObject({
    gold: 8200,
    inventory: { crystals: 540 },
  });
});

test("a full rotation of paid card quotes fits under the title on short phones", async ({
  page,
}) => {
  await open(page, sunday, 5000000, 10000);
  await page.setViewportSize({ width: 320, height: 300 });
  await page.evaluate(() => document.fonts.ready);
  const before = await saved(page);
  let total = 0;
  for (let day = 0; day < 30; day++) {
    if (day) await page.clock.fastForward(86400000);
    const report = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>(".modal")!;
      const heading = panel.querySelector(".modal-heading")!;
      const issues: string[] = [];
      const offers = panel.querySelectorAll<HTMLButtonElement>(
        ".shop-offer:not(.gift):has([data-offer-card]) [data-offer]",
      );
      for (const button of offers) {
        button.click();
        const quote = panel.querySelector(".quoting")!;
        const box = quote.getBoundingClientRect();
        if (
          box.top < heading.getBoundingClientRect().bottom - 1 ||
          box.bottom > panel.getBoundingClientRect().bottom + 1 ||
          panel.scrollWidth > panel.clientWidth + 1
        )
          issues.push(quote.querySelector("strong")!.textContent!);
        panel.querySelector<HTMLButtonElement>("#cancel-offer")!.click();
      }
      return { count: offers.length, issues };
    });
    expect(report.issues, "day " + day).toEqual([]);
    total += report.count;
  }
  // Three daily rarity stacks and five Legendary offers per rotation.
  expect(total).toBe(95);
  expect(await saved(page)).toBe(before);
});

test("Daily Deals fits three columns on phones with room and preserves offer order", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, columns] of [[320, 2], [360, 3], [390, 3], [568, 3]]) {
    await page.setViewportSize({ width, height: width > 500 ? 320 : 740 });
    const grid = page.locator(".shop-grid");
    const layout = await grid.evaluate(el => {
      const tiles = [...el.querySelectorAll<HTMLElement>(".shop-offer")];
      const first = tiles[0].offsetTop;
      return {
        row: tiles.filter(tile => tile.offsetTop === first).length,
        clipped: [...el.querySelectorAll<HTMLElement>(".shop-offer, button, strong, .shop-copies")]
          .filter(item => item.scrollWidth > item.clientWidth + 1)
          .map(item => item.textContent),
      };
    });
    expect(layout).toEqual({ row: columns, clipped: [] });
    const offer = grid.locator('[data-offer="3"]');
    await offer.click();
    await expect(grid.locator(".quoting")).toBeInViewport({ ratio: 1 });
    await expect(grid.locator("#cancel-offer")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(offer).toBeFocused();
    expect(await grid.locator("[data-offer]").evaluateAll(nodes =>
      nodes.map(el => el.getAttribute("data-offer")))).toEqual(["0", "6", "1", "2", "3", "5"]);
  }
});

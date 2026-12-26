import { expect, test } from "@playwright/test";
import { expectedBuildings } from "./native-assets";
import { waitForOpening } from "./battle-ready";

const forms = [
  ["cannon", "9 barrage shells", "Barrage per shell"],
  ["musketeer", "3 sniper shots", "Sniper damage"],
  ["archers", "Power Shot from 4.5 tiles", "Power Shot"],
  ["executioner", "Close hits within 2.5 tiles", "Close hit"],
] as const;

test("evolved placement tracks streamed artwork, directs aim and clears on cancel or invalid tiles", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/combat.html?scene=deployment&form=evo");
  await expect(page.locator("#status")).toContainText(
    `${expectedBuildings} buildings loaded`,
    { timeout: 60000 },
  );
  const current = async () =>
    JSON.parse(
      (await page
        .locator("#destruction")
        .getAttribute("data-placement-range"))!,
    ).placement;
  for (const [card, hint] of [
    ...forms,
    ["hunter", "Net within 4 tiles"],
    ["elite-barbarians", "Spears at 3–4.5 tiles"],
    ["electro-giant", "Level pulse · 6 tiles"],
    ["goblin-drill", "Moves near towers · 5 tiles"],
  ] as const) {
    await page.locator("#death-card").selectOption(card);
    await page.locator("#preview-formation").click();
    await expect(page.locator(".placement-feedback")).toContainText(hint);
    await expect.poll(current, { timeout: 15000 }).toMatchObject({
      card,
      guide: true,
      evolved: true,
      artwork: Array(
        card === "archers" || card === "elite-barbarians" ? 2 : 1,
      ).fill(`evo-${card}-0.webp`),
    });
    await page
      .locator("#arena")
      .screenshot({ path: info.outputPath(card + ".png") });
    await page.locator("#preview-invalid").click();
    await expect
      .poll(current)
      .toMatchObject({ guide: false, valid: false, evolved: true });
    await expect(page.locator(".placement-feedback")).not.toContainText(hint);
    await page.locator("#preview-formation").click();
    await expect.poll(current).toMatchObject({ guide: true });
    await page.locator("#preview-hide").click();
    await expect.poll(current).toBeNull();
  }
  expect(errors).toEqual([]);
});

test("four evolved attacks have separate stats and upgrade comparisons", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
        useLevels: true,
      }),
    ),
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  for (const [id, , stat] of forms) {
    await page.locator(`[data-collection="${id}"]`).click();
    const cell = page.locator(`[data-card-stat="${stat}"] b`);
    await expect(cell).toHaveCount(0);
    await page.locator("#preview-evo").click();
    const damage = await cell.innerText();
    expect(damage).toMatch(/^\d+$/);
    if (id === "archers")
      await expect(page.locator('[data-card-stat="Range"] b')).toHaveText(
        "6 tiles",
      );
    if (id === "cannon") {
      await cell.scrollIntoViewIfNeeded();
      await page
        .locator(".modal")
        .screenshot({ path: info.outputPath("stats.png") });
    }
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.locator("#compare-levels").click();
    await page.getByLabel("Compare with level").selectOption("11");
    const row = page
      .locator(".level-report tr")
      .filter({ has: page.getByText(stat, { exact: true }) });
    await expect(row.locator("td").nth(1)).toHaveText(damage);
    await page.keyboard.press("Escape");
    await page.locator("#preview-base").click();
    await expect(cell).toHaveCount(0);
    await page.locator("#card-back").click();
  }
});

test("cycling the Executioner in practice changes his drag preview on the next draw", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
        evolution: "executioner",
        deck: [
          "executioner",
          "skeletons",
          "goblins",
          "spear-goblins",
          "ice-spirit",
          "bats",
          "fire-spirits",
          "bomber",
        ],
      }),
    );
  });
  await page.goto("/");
  await page.locator(".mode-select").click();
  await page.locator("#choose-practice-opponent").click();
  await page.locator("#practice-pace").selectOption("seven");
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#start-practice").click();
  await waitForOpening(page);
  const state = () => page.evaluate(() => (window as any).__arena.state);
  const point = await page.evaluate(() =>
    (window as any).__arena.project(9, 22),
  );
  const card = page.locator('#hand [data-native-card="executioner"]');
  const drag = async () => {
    const rect = (await card.boundingBox())!;
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(point.x, point.y);
  };
  await expect(card).toHaveAttribute("data-card-form", "");
  await expect
    .poll(async () => (await state()).elixir, { timeout: 30000 })
    .toBeGreaterThanOrEqual(5);
  await drag();
  await expect
    .poll(async () => (await state()).placement)
    .toMatchObject({ card: "executioner", guide: false, valid: true });
  await page.mouse.up();
  await expect(card).toHaveCount(0);
  for (let i = 0; i < 4; i++) {
    const { hand, handCosts } = await state();
    const slot = handCosts.indexOf(Math.min(...handCosts));
    const next = page.locator(`#hand [data-native-card="${hand[slot]}"]`);
    await expect
      .poll(async () => (await state()).elixir, { timeout: 15000 })
      .toBeGreaterThanOrEqual(handCosts[slot]);
    await next.click();
    await page.mouse.click(point.x, point.y);
    await expect(next).toHaveCount(0);
  }
  await expect(card).toHaveAttribute("data-card-form", "evo");
  await expect
    .poll(async () => (await state()).elixir, { timeout: 30000 })
    .toBeGreaterThanOrEqual(5);
  await drag();
  await expect
    .poll(async () => (await state()).placement)
    .toMatchObject({
      card: "executioner",
      guide: true,
      artwork: ["evo-executioner-0.webp"],
    });
  await expect(page.locator(".placement-feedback")).toContainText(
    "Close hits within 2.5 tiles",
  );
  const top = await page.evaluate(() =>
    (window as any).__arena.project(9, 19.5),
  );
  const label = (await page.locator(".placement-feedback").boundingBox())!;
  expect(label.y + label.height).toBeLessThan(top.y);
  expect(label.height).toBeLessThan(45);
  await page.screenshot({ path: info.outputPath("practice.png") });
  await page.mouse.up();
  await expect(card).toHaveCount(0);
  await expect(page.locator(".placement-feedback")).toBeHidden();
});

import { CARD_MAP } from "../../src/game/cards";
import { test, expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
const number = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
const deck = [
  "rage",
  "freeze",
  "poison",
  "rocket",
  "fireball",
  "arrows",
  "zap",
  "minion-horde",
];
const key = "browser-royale.profile.v1";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ deck, key }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          deck,
          seenTutorial: true,
          sound: false,
          music: false,
        }),
      ),
    { deck, key },
  );
  await page.goto("/");
  await page.waitForFunction(() => !!(window as any).__arena);
});

const compactCard = { width: 320, height: 300 };
const shortLandscape = { width: 844, height: 390 };

async function resizeCard(page: Page, size: typeof compactCard) {
  await page.setViewportSize(size);
  await page.waitForFunction(
    ({ width, height }) =>
      matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
    size,
  );
  await page.evaluate(
    () =>
      new Promise<void>((ready) =>
        requestAnimationFrame(() => requestAnimationFrame(() => ready())),
      ),
  );
}

function cardActionBounds(action: Locator) {
  return action.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const panel = button.closest(".modal")!;
    const viewport = panel.getBoundingClientRect();
    const footer = panel.querySelector(".card-detail-footer");
    const bottom =
      footer && !footer.contains(button)
        ? footer.getBoundingClientRect().top
        : viewport.bottom;
    return {
      width: box.width,
      height: box.height,
      clearance: bottom - box.bottom,
      hit: button.contains(
        document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
      ),
    };
  });
}

test("compact card details fit the portrait and first stat row above their action", async ({
  page,
}, info) => {
  const measurements = [];
  for (const size of [
    compactCard,
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    shortLandscape,
  ]) {
    await resizeCard(page, size);
    await page.locator('#deck-preview [data-card-info="poison"]').click();
    const panel = page.getByRole("dialog", { name: "Poison" });
    await expect(panel.locator(".detail-art.native-card-ready")).toHaveCount(1, {
      timeout: 30000,
    });
    await page.evaluate(() => document.fonts.ready);
    const layout = await panel.evaluate((element) => {
      const rect = (selector: string) =>
        element.querySelector(selector)!.getBoundingClientRect();
      const svg = element.querySelector<SVGSVGElement>(".detail-art svg")!;
      const { a, b, c, d } = svg.getScreenCTM()!;
      const rows = [...element.querySelectorAll("[data-card-stat]")].map((row) =>
        row.getBoundingClientRect(),
      );
      return {
        scroll: element.scrollTop,
        overflow: element.scrollWidth - element.clientWidth,
        headerBottom: rect(".modal-heading").bottom,
        closeHeight: rect(".close-modal").height,
        portraitTop: rect(".detail-art svg").top,
        portraitBottom: rect(".detail-art svg").bottom,
        descriptionBottom: rect(".level-pill").bottom,
        overviewRight: rect(".card-overview").right,
        statLeft: rows[0].left,
        statTop: rows[0].top,
        statBottom: Math.max(
          ...rows.filter(({ top }) => top === rows[0].top).map(({ bottom }) => bottom),
        ),
        artScale: Math.hypot(a, b) / Math.hypot(c, d),
        actionTop: rect(".card-detail-footer, #card-edit-deck").top,
      };
    });
    const action = panel.getByRole("button", { name: "Open deck builder" });
    const bounds = await cardActionBounds(action);
    measurements.push({ size, ...layout, action: bounds });
    const label = `${size.width}x${size.height}`;
    await page.screenshot({
      path: info.outputPath(`card-details-${label}.png`),
      animations: "disabled",
    });
    expect.soft(layout.scroll, label).toBe(0);
    expect.soft(layout.overflow, label).toBe(0);
    expect.soft(layout.closeHeight, label).toBeGreaterThanOrEqual(44);
    expect
      .soft(layout.portraitTop, label)
      .toBeGreaterThanOrEqual(layout.headerBottom);
    if (size.width >= 721) {
      expect.soft(layout.statLeft, label).toBeGreaterThanOrEqual(layout.overviewRight + 8);
      expect.soft(layout.statTop, label).toBeGreaterThanOrEqual(layout.headerBottom);
    } else {
      expect.soft(layout.statTop, label)
        .toBeGreaterThanOrEqual(Math.max(layout.portraitBottom, layout.descriptionBottom));
    }
    expect.soft(layout.statBottom, label).toBeLessThanOrEqual(layout.actionTop - 4);
    expect.soft(layout.artScale, label).toBeCloseTo(1, 4);
    expect
      .soft(Math.min(bounds.width, bounds.height), label)
      .toBeGreaterThanOrEqual(44);
    expect.soft(bounds.clearance, label).toBeGreaterThanOrEqual(4);
    expect.soft(bounds.hit, label).toBe(true);
    await panel.getByRole("button", { name: "Close dialog" }).press("Escape");
  }
  await info.attach("card-details-layouts", {
    body: JSON.stringify(measurements, null, 2),
    contentType: "application/json",
  });
});

test("the compact inspector keeps Back available and restores its art and focus from a card trial", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await resizeCard(page, compactCard);
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').press("Enter");
  await page.locator("#card-search").fill("Goblin Gang");
  const opener = page.locator('[data-collection="goblin-gang"]');
  // Compare two renders of the fully loaded native portrait.
  await expect(opener).toHaveClass(/native-card-ready/, { timeout: 30000 });
  await opener.press("Enter");
  const panel = page.getByRole("dialog", { name: "Goblin Gang", exact: true });
  await expect(panel.locator(".detail-art.native-card-ready")).toHaveCount(1, {
    timeout: 30000,
  });
  await expect(
    panel.locator('[data-card-stat="Spear Goblin targets"] b'),
  ).toHaveText("Air & ground");
  const originalArt = await panel.locator(".detail-art svg").elementHandle();
  const trial = panel.getByRole("button", { name: "Try Goblin Gang in practice" });
  const back = panel.getByRole("button", { name: "Back to collection" });
  expect.soft((await cardActionBounds(back)).hit).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.keyboard.press("Tab");
  await expect(trial).toBeFocused();
  await expect.soft
    .poll(async () => (await cardActionBounds(trial)).clearance)
    .toBeGreaterThanOrEqual(4);
  const scroll = await panel.evaluate((element) => element.scrollTop);
  const capture = async (label: string) =>
    sharp(
      await panel.screenshot({
        path: info.outputPath(`card-trial-${label}.png`),
        animations: "disabled",
        style: "#arena-canvas canvas, #toast { visibility: hidden !important; }",
      }),
    )
      .ensureAlpha()
      .raw()
      .toBuffer();
  const initialPixels = await capture("before");
  await trial.press("Enter");
  await expect(page.locator("[data-trial-slot]")).toHaveCount(8);
  await page.getByRole("button", { name: "Back to card details" }).press("Enter");
  await expect(trial).toBeFocused();
  expect(await panel.evaluate((element) => element.scrollTop)).toBe(scroll);
  const restored = await capture("after");
  expect(restored.length).toBe(initialPixels.length);
  // The rounded panel border can differ by one channel level on a repaint.
  expect(restored.every((value, i) => Math.abs(value - initialPixels[i]) <= 1)).toBe(true);

  await trial.press("Enter");
  await resizeCard(page, shortLandscape);
  await page.getByRole("button", { name: "Back to card details" }).press("Enter");
  await expect(trial).toBeFocused();
  await expect
    .poll(async () => (await cardActionBounds(trial)).clearance)
    .toBeGreaterThanOrEqual(4);
  expect(await originalArt!.evaluate((svg) => svg.isConnected)).toBe(true);
  const box = (await back.boundingBox())!;
  expect((await cardActionBounds(back)).hit).toBe(true);
  if (info.project.use.hasTouch)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(opener).toBeFocused();
  await expect(page.locator("#card-search")).toHaveValue("Goblin Gang");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
});

test("spell details describe their actual damage, allegiance and timed effects", async ({
  page,
}, info) => {
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  const cases = [
    [
      "rage",
      {
        "Speed boost": "+30%",
        Duration: "4.5 s",
        Linger: "Up to 1 s",
        "Impact damage": "179",
        "Crown Tower damage": "46",
        "Impact delay": "0.5 s",
      },
    ],
    [
      "freeze",
      { Effect: "Freeze", Duration: "3.5 s", Damage: "148", "Crown Tower damage": "38", "Hidden Tesla": "Affected" },
    ],
    [
      "poison",
      {
        "Damage per second": "92",
        "Movement slow": "15%",
        "Crown Tower / second": "20",
        Duration: "8 s",
        Linger: "Up to 1 s",
      },
    ],
    [
      "rocket",
      { Damage: "1,484", "Crown Tower damage": "342", Radius: "2 tiles" },
    ],
    [
      "fireball",
      { Damage: "688", "Crown Tower damage": "159", Knockback: "1 tile" },
    ],
    [
      "arrows",
      { "Volley damage": "366", "Crown Tower damage": "75", Waves: "3", "Damage per wave": "122", "Wave interval": "0.2 s" },
    ],
    ["zap", { Damage: "192", "Crown Tower damage": "48", Stun: "0.5 s" }],
  ] as const;
  for (const [id, expected] of cases) {
    await page.locator(`#deck-preview [data-card-info="${id}"]`).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    for (const [label, value] of Object.entries(expected))
      await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(
        value,
      );
    if (id !== "rage")
      await expect(page.locator('[data-card-stat="Targets"] b')).toHaveText(
        "Enemy air & ground",
      );
    await expect(page.locator(".level-pill")).toContainText(
      "CURRENT ARENA STATS",
    );
    await expect(page.locator('[data-card-stat="Area damage"]')).toHaveCount(0);
    if (id === "rage")
      await expect(page.locator('[data-card-stat="Damage"]')).toHaveCount(0);
    const overflow = await page
      .locator(".modal")
      .evaluate((e) => e.scrollWidth > e.clientWidth);
    expect(overflow).toBe(false);
    const boxes = await page
      .locator("[data-card-stat]")
      .evaluateAll((elements) =>
        elements.map((e) => ({
          left: e.getBoundingClientRect().left,
          right: e.getBoundingClientRect().right,
        })),
      );
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
    if (id === "poison" && info.project.name !== "mobile") {
      await page.locator(".stat-grid").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath("poison-card-stats.png"),
        animations: "disabled",
      });
    }
    await page.keyboard.press("Escape");
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    before,
  );
});

test("shared-deck card inspection shows per-troop stats and building lifetimes without changing the deck", async ({
  page,
}, info) => {
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  const preview = [
    "minion-horde",
    "skeleton-army",
    "archers",
    "cannon",
    "tesla",
    "goblin-gang",
    "giant",
    "witch",
  ];
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#deck-codes").click();
  await page
    .locator("#shared-deck-code")
    .fill("BRA-DECK-1:" + preview.join(","));
  await page.getByRole("button", { name: "Preview deck", exact: true }).click();
  for (const [id, expected] of [
    [
      "minion-horde",
      {
        "Hitpoints per troop": "230",
        "Damage per troop": "107",
        Count: "6",
        "Hit interval": "1.2 s",
      },
    ],
    [
      "skeleton-army",
      { "Hitpoints per troop": "81", "Damage per troop": "81", Count: "15" },
    ],
    ["archers", { "Hitpoints per troop": "304", Count: "2",
      "Attack windup": "0.5 s", "Projectile speed": "10 tiles/s" }],
    ["goblin-gang", {
      Goblins: "3", "Spear Goblins": "3", Count: "6",
      "Goblin windup": "0.6 s", "Spear Goblin windup": "0.5 s", "Spear Goblin shot speed": "8.33 tiles/s",
      "Goblin hitpoints": number(CARD_MAP.goblins.hp),
      "Goblin damage": number(CARD_MAP.goblins.damage),
      "Goblin hit interval": `${number(CARD_MAP.goblins.interval)} s`,
      "Goblin range": `${number(CARD_MAP.goblins.range)} tiles`,
      "Goblin targets": "Ground",
      "Spear Goblin hitpoints": number(CARD_MAP["spear-goblins"].hp),
      "Spear Goblin damage": number(CARD_MAP["spear-goblins"].damage),
      "Spear Goblin hit interval": `${number(CARD_MAP["spear-goblins"].interval)} s`,
      "Spear Goblin range": `${number(CARD_MAP["spear-goblins"].range)} tiles`,
      "Spear Goblin targets": "Air & ground",
    }],
    ["cannon", { Hitpoints: "824", Lifetime: "30 s", Targets: "Ground" }],
    [
      "tesla",
      { Hitpoints: "1,182", Lifetime: `${CARD_MAP.tesla.lifetime} s`, Targets: "Air & ground" },
    ],
  ] as const) {
    await page.locator(`[data-code-card="${id}"]`).click();
    for (const [label, value] of Object.entries(expected))
      await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(
        value,
      );
    expect(
      await page
        .locator(".modal")
        .evaluate((e) => e.scrollWidth > e.clientWidth),
    ).toBe(false);
    if (id === "goblin-gang") {
      for (const label of ["Hitpoints per troop", "Damage per troop", "Targets"])
        await expect(page.locator(`[data-card-stat="${label}"]`)).toHaveCount(0);
      await expect(page.locator(".card-rule-note")).toContainText("per troop of the named type");
      await page.locator('[data-card-stat="Spear Goblin targets"]').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-card-stat="Spear Goblin targets"]')).toBeInViewport();
      await page.screenshot({ path: info.outputPath("goblin-gang-mixed-details.png"), animations: "disabled" });
    }
    await page
      .getByRole("button", { name: "Back to deck codes", exact: true })
      .click();
    await expect(page.locator("#shared-deck-preview")).toBeVisible();
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    before,
  );
});

test("shielded troop details separate body and shield hitpoints without changing the deck", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').click();
  for (const [id, query, expected] of [
    [
      "guards",
      "Guards",
      { "Hitpoints per troop": "81", "Shield per troop": "256", Count: "3" },
    ],
    [
      "dark-prince",
      "Dark Prince",
      { Hitpoints: "1,200", "Shield hitpoints": "240", Count: "1" },
    ],
  ] as const) {
    await page.locator("#card-search").fill(query);
    await page.locator(`[data-collection="${id}"]`).click();
    for (const [label, value] of Object.entries(expected))
      await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(
        value,
      );
    await expect(page.locator(".card-rule-note")).toContainText(
      "Shield hitpoints are separate.",
    );
    await expect(page.locator(".card-rule-note")).toContainText(
      "A hit that breaks the shield does not damage the body.",
    );
    if (id === "guards")
      await expect(page.locator(".card-rule-note")).toContainText(
        "Damage is per troop, per hit.",
      );
    expect(
      await page
        .locator(".modal")
        .evaluate((element) => element.scrollWidth > element.clientWidth),
    ).toBe(false);
    if (id === "guards") {
      await page.locator(".stat-grid").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath("guards-shield-details.png"),
        animations: "disabled",
      });
    }
    await page
      .getByRole("button", { name: "Back to collection", exact: true })
      .click();
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    before,
  );
  expect(errors).toEqual([]);
});

test("charger details show charge damage and distance on a narrow phone", async ({ page }, info) => {
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').click();
  for (const [id, name, damage, distance] of [
    ["prince", "Prince", "783", "2.5 tiles"],
    ["dark-prince", "Dark Prince", "532", "3 tiles"],
    ["battle-ram", "Battle Ram", "573", "3 tiles"],
  ]) {
    await page.locator("#card-search").fill(name);
    await page.locator(`[data-collection="${id}"]`).click();
    await expect(page.locator('[data-card-stat="Charge damage"] b')).toHaveText(damage);
    await expect(page.locator('[data-card-stat="Charge distance"] b')).toHaveText(distance);
    const jump = page.locator('[data-card-stat="Jump speed"] b');
    if (id === "battle-ram") await expect(jump).toHaveCount(0);
    else await expect(jump).toHaveText("2.67 tiles/s");
    await expect(page.locator(".card-rule-note")).toContainText("Stun resets the charge.");
    await page.locator('[data-card-stat="Charge distance"]').scrollIntoViewIfNeeded();
    expect(await page.locator(".modal").evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false);
    if (id === "dark-prince") await page.screenshot({
      path: info.outputPath("dark-prince-charge-details.png"), animations: "disabled",
    });
    await page.getByRole("button", { name: "Back to collection", exact: true }).click();
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
});

test("production and summoner details show initial waves, spacing and death spawns", async ({ page }, info) => {
  test.setTimeout(180000);
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').click();
  for (const [id, name, expected] of [
    ["elixir-collector", "Elixir Collector", {
      "Elixir per cycle": "1", "Production interval": "15 s", "Elixir on destruction": "1", Lifetime: "110 s",
    }],
    ["witch", "Witch", {
      Spawns: "4 Skeletons", "First spawn delay": "1 s", "Wave interval": "7 s",
      "Troop spacing": "0 s", "Spawn deploy time": "1 s", Targets: "Air & ground",
      "Spawn targets": "Ground", "Spawn hitpoints": number(CARD_MAP.skeletons.hp),
      "Spawn damage per hit": number(CARD_MAP.skeletons.damage),
    }],
    ["night-witch", "Night Witch", {
      Spawns: "2 Bats", "First spawn delay": "1 s", "Spawn interval": "5 s",
      "On destruction": "1 Bat", "Spawn targets": "Air & ground", Targets: "Ground",
    }],
    ["goblin-hut", "Goblin Hut", {
      Spawns: "1 Spear Goblin", "First spawn delay": "0 s", "Spawn interval": "2.2 s",
      "Troop deploy time": "0.5 s", Lifetime: "30 s", "On destruction": "1 Spear Goblin", "Activation range": "6 tiles",
    }],
    ["tombstone", "Tombstone", {
      Spawns: "2 Skeletons", "First spawn delay": "0 s", "Wave interval": "4 s", "Troop spacing": "0.5 s",
      "On destruction": "4 Skeletons", "Troop deploy time": "1 s", Lifetime: "30 s",
    }],
    ["furnace", "Furnace", {
      Damage: "179", Range: "5.5 tiles", Targets: "Air & ground", "Hit interval": "1.7 s",
      Spawns: "1 Fire Spirit", "First spawn delay": "1.95 s", "Spawn interval": "5 s",
      "Troop deploy time": "0.5 s", "Move speed": "1 tile/s",
    }],
    ["barbarian-hut", "Barbarian Hut", {
      Spawns: "3 Barbarians", "First spawn delay": "0 s", "Wave interval": "15 s", "On destruction": "1 Barbarian",
      "Troop spacing": "0.5 s", "Troop deploy time": "1 s", Lifetime: "30 s",
    }],
  ] as const) {
    await page.locator("#card-search").fill(name);
    await page.locator(`[data-collection="${id}"]`).click();
    await expect(page.locator(".detail-art.native-card-ready")).toHaveCount(1, { timeout: 30000 });
    for (const [label, value] of Object.entries(expected))
      await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(value);
    await expect(page.locator('[data-card-stat="Deploy time"] b')).toHaveText("1 s");
    if (!["witch", "night-witch", "furnace"].includes(id))
      for (const label of ["Damage per hit", "Hit interval", "Range", "Targets"])
        await expect(page.locator(`[data-card-stat="${label}"]`)).toHaveCount(0);
    await expect(page.locator(".card-rule-note")).toContainText(
      id === "elixir-collector" ? "Stored elixir is capped at 10." :
        id === "witch" ? "Skeletons appear together after deployment." :
        id === "night-witch" ? "Summons Bats after deployment." :
        id === "furnace" ? "The spawn clock starts after deployment." :
        id === "goblin-hut" ? "Spawns only while enemy troops are in range." :
        "The first wave starts as deployment finishes.",
    );
    if (id === "tombstone")
      await expect(page.locator(".card-rule-note")).toContainText("when its lifetime expires");
    expect(await page.locator(".modal").evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false);
    await page.locator(".stat-grid").scrollIntoViewIfNeeded();
    if (id !== "elixir-collector") {
      await page.locator('[data-card-stat="First spawn delay"]').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-card-stat="First spawn delay"]')).toBeInViewport();
    }
    if (["witch", "night-witch", "elixir-collector", "tombstone", "furnace"].includes(id))
      await page.screenshot({ path: info.outputPath(`${id}-production-details.png`), animations: "disabled" });
    await page.locator('[data-card-stat="Elixir"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-card-stat="Elixir"]')).toBeInViewport();
    await page.getByRole("button", { name: "Back to collection", exact: true }).click();
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
});

test("death-spawn troop details distinguish released bodies, targets and timing", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').click();
  for (const [id, name, child, expected] of [
    ["golem", "Golem", "golemite", {
      "On destruction": "2 Golemites", "Deploy time": "3 s",
      "Spawn targets": "Buildings", "Spawn deploy time": "1 s",
      "Death damage": "225", "Death radius": "2 tiles",
      "Golemite death damage": "99", "Golemite death radius": "2 tiles",
    }],
    ["lava-hound", "Lava Hound", "lava-pup", {
      "On destruction": "6 Lava Pups", "Deploy time": "1 s",
      "Spawn targets": "Air & ground", "Spawn deploy time": "1 s",
    }],
    ["battle-ram", "Battle Ram", "barbarians", {
      "On destruction": "2 Barbarians", "Deploy time": "1 s",
      "Spawn targets": "Ground", "Spawn deploy time": "1 s",
      "Charge damage": "573", "Charge distance": "3 tiles",
    }],
    ["night-witch", "Night Witch", "bats", {
      "On destruction": "1 Bat", "Deploy time": "1 s",
      "Spawn targets": "Air & ground", "Spawn deploy time": "1 s",
      Spawns: "2 Bats", "First spawn delay": "1 s", "Spawn interval": "5 s",
    }],
  ] as const) {
    await page.locator("#card-search").fill(name);
    await page.locator(`[data-collection="${id}"]`).click();
    for (const [label, value] of Object.entries({
      ...expected,
      "Spawn hitpoints": number(CARD_MAP[child].hp),
      "Spawn damage per hit": number(CARD_MAP[child].damage),
      "Spawn hit interval": `${number(CARD_MAP[child].interval)} s`,
    }))
      await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(value);
    await expect(page.locator(".card-rule-note")).toContainText("per troop");
    await page.locator('[data-card-stat="On destruction"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-card-stat="On destruction"]')).toBeInViewport();
    expect(await page.locator(".modal").evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(false);
    const bounds = await page.locator("[data-card-stat]").evaluateAll((rows) => rows.map((row) => ({
      left: row.getBoundingClientRect().left, right: row.getBoundingClientRect().right,
    })));
    for (const box of bounds) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
    if (id === "golem" || id === "night-witch")
      await page.screenshot({ path: info.outputPath(`${id}-death-spawn-details.png`), animations: "disabled" });
    await page.locator('[data-card-stat="Elixir"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-card-stat="Elixir"]')).toBeInViewport();
    await page.getByRole("button", { name: "Back to collection", exact: true }).click();
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  expect(errors).toEqual([]);
});

test("Inferno detail panels show three per-hit stages and total lock times", async ({ page }, info) => {
  if (info.project.name !== "desktop") await page.setViewportSize({ width: 320, height: 568 });
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').click();
  for (const [id, name, damage] of [
    ["inferno-tower", "Inferno Tower", ["43", "158", "847"]],
    ["inferno-dragon", "Inferno Dragon", ["35", "120", "422"]],
  ] as const) {
    await page.locator("#card-search").fill(name);
    await page.locator(`[data-collection="${id}"]`).click();
    await expect(page.locator(".detail-art.native-card-ready")).toHaveCount(1, { timeout: 30000 });
    for (const [stage, value] of damage.entries())
      await expect(page.locator(`[data-card-stat="Stage ${stage + 1} damage"] b`)).toHaveText(value);
    await expect(page.locator('[data-card-stat="Stage 2 after"] b')).toHaveText("2 s");
    await expect(page.locator('[data-card-stat="Stage 3 after"] b')).toHaveText("4 s");
    await expect(page.locator('[data-card-stat="Hit interval"] b')).toHaveText("0.4 s");
    await expect(page.locator('[data-card-stat="Damage per hit"]')).toHaveCount(0);
    await expect(page.locator(".card-rule-note")).toContainText("Damage is per hit");
    await expect(page.locator(".card-rule-note")).toContainText("Rage accelerates the ramp and slow delays it");
    await expect(page.locator(".card-rule-note")).toContainText("Stun, losing range or changing targets resets");
    expect(await page.locator(".modal").evaluate((modal) => modal.scrollWidth > modal.clientWidth)).toBe(false);
    await page.locator('[data-card-stat="Stage 3 after"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-card-stat="Stage 3 after"]')).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`${id}-stage-details.png`), animations: "disabled" });
    await page.getByRole("button", { name: "Back to collection", exact: true }).click();
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
});

for (const [id, name, damage, delay] of [
  ["giant-skeleton", "Giant Skeleton", "688", "3 s"],
  ["bomb-tower", "Bomb Tower", "222", "3 s"],
  ["balloon", "Balloon", "240", "3 s"],
] as const)
test(`${name} details distinguish its delayed air-and-ground death bomb`, async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  if (info.project.name !== "desktop") await page.setViewportSize({ width: 320, height: 568 });
  const before = await page.evaluate(key => localStorage.getItem(key), key);
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill(name);
  await page.locator(`[data-collection="${id}"]`).click();
  await expect(page.locator(".detail-art.native-card-ready")).toHaveCount(1, { timeout: 30000 });
  for (const [label, value] of Object.entries({
    "Damage per hit": number(CARD_MAP[id].damage),
    Targets: id === "balloon" ? "Buildings" : "Ground", "Death bomb damage": damage, "Bomb delay": delay,
    "Bomb radius": "3 tiles", "Bomb targets": "Air & ground",
    ...(id === "giant-skeleton" ? { "Bomb knockback": "1.8 tiles" } : {}),
  })) await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(value);
  await expect(page.locator(".card-rule-note")).toContainText("where it is destroyed");
  if (id === "giant-skeleton") await expect(page.locator(".card-rule-note")).toContainText("eligible troops");
  else {
    await expect(page.locator(".card-rule-note")).toContainText(
      id === "balloon" ? "normal attack targets buildings" : "normal attack targets ground enemies");
    await expect(page.locator('[data-card-stat="Bomb knockback"]')).toHaveCount(0);
  }
  await page.locator('[data-card-stat="Bomb targets"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-card-stat="Bomb targets"]')).toBeInViewport();
  expect(await page.locator(".modal").evaluate(modal => modal.scrollWidth > modal.clientWidth)).toBe(false);
  const bounds = await page.locator("[data-card-stat]").evaluateAll(rows => rows.map(row => ({ left: row.getBoundingClientRect().left, right: row.getBoundingClientRect().right })));
  for (const box of bounds) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  await page.screenshot({ path: info.outputPath(`${id}-bomb-details.png`), animations: "disabled" });
  await page.locator('[data-card-stat="Elixir"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-card-stat="Elixir"]')).toBeInViewport();
  await page.getByRole("button", { name: "Back to collection", exact: true }).click();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(before);
  expect(errors).toEqual([]);
});

test("opening a trial while the native card library loads keeps the portrait and actions in place", async ({page}) => {
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/assets/ui/cards/cards.json", async route => {
    await blocked;
    await route.continue();
  });
  await resizeCard(page, compactCard);
  await page.reload({waitUntil:"domcontentloaded"});
  try {
    await page.locator('[data-nav="cards"]').click();
    await page.locator("#card-search").fill("Goblin Gang");
    await page.locator('[data-collection="goblin-gang"]').click();
    const art = page.locator(".detail-art");
    await expect(art.locator("> img")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const bounds = await art.boundingBox();
    const trial = page.locator("#try-card-practice");
    await trial.click();
    release();
    await expect(page.locator("[data-trial-slot].native-card-ready").first()).toBeVisible({timeout:30000});
    await page.locator("#card-trial-back").click();
    await expect(trial).toBeFocused();
    await expect(art.locator("svg")).toBeVisible();
    expect(await art.boundingBox()).toEqual(bounds);
    expect((await cardActionBounds(trial)).hit).toBe(true);
  } finally {
    release();
  }
});

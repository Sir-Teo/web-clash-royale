import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test("Hero and Evolution pickers persist and allow one form per card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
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
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator("#evolution-picker").click();
  await expect(page.locator("[data-evolution]")).toHaveCount(45);
  await page.locator("#form-search").fill("Knight");
  await expect(page.locator("[data-evolution]:visible")).toHaveCount(2);
  await page.locator('[data-evolution="knight"]').click();
  const deck = page.locator('#deck-preview [data-native-card="knight"]');
  await expect(deck.locator('image[href$="portrait-evo-knight.webp"]')).toHaveCount(1);
  await page.locator("#hero-picker").click();
  await expect(page.locator("[data-hero]")).toHaveCount(18);
  const panel = page.getByRole("dialog");
  const portraits = panel.locator('img[src*="/portrait-hero-"]');
  await expect(portraits).toHaveCount(18);
  await portraits.evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  expect(
    await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  const skills = panel.locator(".hero-skill .ability-icon");
  await expect(skills).toHaveCount(18);
  await skills.evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  const find = panel.getByRole("searchbox", {name:"Find a Hero or ability"});
  await find.fill("stone swish");
  await expect(panel.locator("[data-hero]:visible")).toHaveCount(1);
  await expect(panel.locator('[data-hero="bowler"]')).toBeVisible();
  await find.fill("Knight");
  await expect(panel.locator(".upgrade-entry:visible strong")).toHaveText("Knight · 3 elixir");
  await page.locator('[data-hero="knight"]').click();
  await page.reload();
  // The deck draws its portraits after the page starts again.
  await expect(deck.locator('image[href$="portrait-hero-knight.webp"]')).toHaveCount(1, { timeout: 30000 });
  await deck.click();
  await expect(page.locator('.detail-art image[href$="portrait-hero-knight.webp"]')).toHaveCount(1);
  await expect(page.locator(".ability-info img")).toHaveAttribute("src", /abilities\/knight.png$/);
  await expect(page.locator(".ability-info")).toContainText("Hero");
  await expect(page.locator(".ability-info")).toContainText("Shield · 512");
  await expect(page.locator(".ability-info")).toContainText("Taunt · 4 s");
  await page.locator(".close-modal").click();
  await page.locator("#open-road").click();
  await expect(page.locator("#hero-picker")).toContainText("Knight");
  await expect(page.locator("#evolution-picker")).toContainText("None");
});

test("a Hero fires from the match controls", async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        hero: "knight",
      }),
    );
  });
  await page.goto("/");
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const state = () => page.evaluate(() => (window as any).__arena.state);
  const hand: string[] = (await state()).hand;
  expect(hand).toContain("knight");
  const knight = page.locator('#hand [data-native-card="knight"]');
  await expect(knight).toHaveAttribute("data-cycle", "★");
  expect(await knight.evaluate(el => getComputedStyle(el, "::after").backgroundImage))
    .toContain("hero-ability.webp");
  await expect(knight.locator('image[href$="portrait-hero-knight.webp"]')).toHaveCount(1);
  await knight.click();
  const point = await page.evaluate(() =>
    (window as any).__arena.project(9, 22),
  );
  await page.mouse.click(point.x, point.y);
  const button = page.locator('[data-ability="knight"]');
  await expect(button).toBeEnabled({ timeout: 15000 });
  await expect(button.locator("img")).toHaveAttribute("src", /abilities\/knight.png$/);
  const atlas = async () => (await state()).matchArt.heroUnits[0]?.atlas;
  await expect.poll(atlas).toBe("hero-knight-0.webp");
  await expect(button).toBeInViewport({ ratio: 1 });
  expect(await button.evaluate(el => getComputedStyle(el, "::before").backgroundImage))
    .toContain("ability-button.webp");
  for (const [width, height] of [[400, 320], [320, 300]]) {
    await page.setViewportSize({ width, height });
    const clipped = await page.evaluate(() => {
      const controls = document.querySelectorAll<HTMLElement>(
        "#champion-abilities button, .battle-tools button, #hand button",
      );
      return [...controls].filter(control => {
        const r = control.getBoundingClientRect();
        return r.width < 44 || r.height < 44 ||
          [r.left + 6, r.right - 6].some(x => [r.top + 6, r.bottom - 6].some(y =>
            !control.contains(document.elementFromPoint(x, y))));
      }).map(control => control.getAttribute("aria-label"));
    });
    expect(clipped, `${width} × ${height}`).toEqual([]);
  }
  const before = await state();
  if (info.project.use.hasTouch) await button.tap();
  else await button.click();
  await expect.poll(atlas).toBe("hero-knight-shield-0.webp");
  await expect(button).toHaveCount(0);
  expect((await state()).hand).toEqual(before.hand);
});

test("a one-cycle Evolution shows a single socket in the live hand", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, evolution: "giant", hero: "mini-pekka",
      inventory: {
        gems: 0, bank: 0, prestige: 0, claimed: [], copies: {}, levels: {},
        wild: {}, shards: { giant: 6 }, wins: {}, tower: {},
      },
    }));
  });
  await page.goto("/");
  await page.evaluate(() => { Math.random = () => 0.5; });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const giant = page.locator('#hand [data-native-card="giant"]');
  await expect(giant).toHaveAccessibleName(/Evolution 0\/1/);
  expect(await giant.evaluate(el => getComputedStyle(el, "::after").backgroundImage))
    .toContain("cycle-0-1.webp");
  const next = page.locator(".next-card-picture");
  await expect(next).toHaveAccessibleName(/, Hero$/);
  expect(await next.evaluate(el => getComputedStyle(el, "::after").backgroundImage))
    .toContain("hero-ability.webp");
});

test("collection level battles preserve the deck and expose saved levels", async ({
  page,
}, info) => {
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
  await page.locator("#open-road").click();
  await page.locator("#open-inventory").click();
  await page.locator("#level-toggle").click();
  await expect(page.locator("#level-toggle")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const knight = page.locator('#deck-preview [data-native-card="knight"]');
  await expect(knight).toHaveAttribute("data-card-level", "1");
  await page.reload();
  await expect(knight).toHaveAccessibleName(/level 1$/);
  await knight.click();
  await expect(page.locator(".detail-art")).toHaveAttribute("data-card-level", "1");
  await expect(page.locator(".ranked-stats")).toContainText("Ranked · Level 1");
  await expect(page.locator(".ranked-stats dd")).toHaveText(["690", "79"]);
  await expect(page.locator(".level-pill")).toContainText("TOURNAMENT STATS · LEVEL 11");
  await page.locator(".close-modal").click();
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  await expect(page.locator('#hand [data-cycle^="Lv "]')).toHaveCount(4);
  expect(await page.locator("#hand .hand-card").evaluateAll(cards =>
    cards.every(card => getComputedStyle(card,"::after").display === "block"))).toBe(true);
  await expect(page.locator('[data-health-kind="king"]').first()).toHaveAttribute(
    "data-health-level", /^[1-9]$/,
  );
  if (info.project.name === "desktop") {
    const card = page.locator('#hand [data-cycle^="Lv "]').first();
    const level = (await card.getAttribute("data-cycle"))!.slice(3);
    await card.click();
    const point = await page.evaluate(() => (window as any).__arena.project(6,22));
    await page.mouse.move(point.x, point.y);
    await expect(page.locator(".placement-feedback")).toContainText("Level " + level);
    await card.click();
  }
  await page.getByRole("button", {name:"Pause battle", exact:true}).click();
  await page.getByRole("button", {name:"Inspect battle deck", exact:true}).click();
  const captured = page.locator('[data-battle-card][data-native-card="knight"]');
  await expect(captured).toHaveAttribute("data-card-level","1");
  await captured.click();
  await expect(page.locator(".ranked-stats dd")).toHaveText(["690","79"]);
});

test("claimed road emotes animate offline-capable solo reactions", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        best: 4800,
        trophies: 4800,
        music: false,
        sound: false,
        inventory: {
          gems: 100,
          prestige: 0,
          bank: 0,
          copies: {},
          levels: {},
          wild: {},
          shards: {},
          wins: {},
          tower: {},
          claimed: [2200, 4000, 4700],
        },
      }),
    ),
  );
  await page.goto("/");
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  await page.locator("#emote-button").click();
  await expect(page.locator("[data-reward]")).toHaveCount(3);
  await page.locator('[data-reward="4000"]').click();
  const bubble = page.locator(".reward-reaction");
  await expect(bubble).toBeVisible();
  await expect(bubble).toHaveAttribute("aria-label", "Clap");
  await expect(bubble).toBeHidden({ timeout: 8000 });
});

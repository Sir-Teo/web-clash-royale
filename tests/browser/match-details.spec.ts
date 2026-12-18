import { test, expect, type Page, type Locator } from "@playwright/test";
import { readFileSync } from "node:fs";
import { levelAmount } from "../../src/game/battle-levels";
import { PRESETS } from "../../src/game/cards";
import { expectedCards } from "./native-assets";

const replay = JSON.parse(
  readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"),
).replay;
const profile = {
  version: 1,
  name: "Deck Tester",
  gold: 1234,
  trophies: 123,
  best: 123,
  wins: 1,
  battles: 2,
  crowns: 3,
  deck: replay.deck,
  decks: [replay.deck, PRESETS[1].deck, PRESETS[2].deck],
  activeDeck: 0,
  chests: [],
  sound: false,
  music: false,
  emotesMuted: false,
  seenTutorial: true,
  history: [
    {
      id: 1,
      date: "2026-10-22T12:00:00.000Z",
      winner: "red",
      crowns: [0, 3],
      mode: replay.mode,
      opponent: "Royal Trainer",
      opponentType: "ai",
      replay,
    },
    {
      id: 2,
      date: "2026-10-22T13:00:00.000Z",
      winner: "blue",
      crowns: [3, 0],
      mode: replay.mode,
      opponent: "<b>Blue & King</b>",
      opponentType: "friend",
      matchId: "FRIEND",
      replay: { ...replay, perspective: "red" },
    },
  ],
};
const saved = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("browser-royale.profile.v1")!),
  );
for (const index of [0, 1])
  test(`repeated adoption of a ${index ? "red" : "blue"} recorded deck preserves the original Undo`, async ({
    page,
  }) => {
    const before = await saved(page);
    await open(page, index);
    const grid = await page.locator(".match-decks").elementHandle();
    await expect(page.locator("#match-deck-status")).toBeHidden();
    await page.locator("#match-deck-slot").selectOption("2");
    const use = page.locator('[data-use-match-deck="opponent"]');
    await use.click();
    expect((await saved(page)).activeDeck).toBe(2);
    expect(await grid!.evaluate(el => el.isConnected)).toBe(true);
    await expect(page.locator("#match-deck-slot option:checked")).toHaveText("Battle deck 3 (active)");
    await use.click();
    await page.locator("#undo-match-deck").click();
    expect(await grid!.evaluate(el => el.isConnected)).toBe(true);
    await expect(page.locator("#match-deck-slot option:checked")).toHaveText("Battle deck 3");
    const after = await saved(page);
    for (const field of ["activeDeck", "deck", "decks"])
      expect(after[field]).toEqual(before[field]);
  });
const ids = (root: Locator) =>
  root
    .locator("[data-native-card]")
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).dataset.nativeCard),
    );
async function open(page: Page, index = 0) {
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await expect(page.locator("[data-replay]")).toHaveCount(2);
  await page.locator(`[data-match-details="${index}"]`).click();
  await expect(
    page.getByRole("heading", { name: "Battle details", exact: true }),
  ).toBeVisible();
}
async function activate(page: Page, button: Locator) {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await button.tap();
  else await button.click();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript((profile) => {
    if (!localStorage.getItem("browser-royale.profile.v1"))
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify(profile),
      );
  }, profile);
  await page.goto("/");
  await expect
    .poll(
      () => page.evaluate(() => (window as any).__arena?.state.loadedCards),
      { timeout: 60000 },
    )
    .toBe(expectedCards);
});

test("a post-APK recording still identifies its older rules in card details", async ({ page }) => {
  await page.evaluate(() => {
    const key = "browser-royale.profile.v1";
    const profile = JSON.parse(localStorage.getItem(key)!);
    Object.assign(profile.history[0].replay, { version: 78, rulesFamily: "origin", actions: [] });
    localStorage.setItem(key, JSON.stringify(profile));
  });
  await page.reload();
  await open(page);
  await page.locator('[data-match-side="opponent"] [data-match-card="giant"]').click();
  await expect(page.locator(".level-pill")).toHaveText("ARCHIVED ARENA STATS · LEVEL 11");
});

test("inspects recorded cards, copies and undoes a deck, persists it and replays the original match", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const before = await saved(page);
  const migratedHistory = before.history;
  await open(page);
  expect(await ids(page.locator('[data-match-side="yours"]'))).toEqual(
    replay.deck,
  );
  expect(await ids(page.locator('[data-match-side="opponent"]'))).toEqual(
    replay.enemyDeck,
  );
  await page.screenshot({
    path: info.outputPath("battle-details.png"),
    fullPage: false,
    animations: "disabled",
  });
  await page
    .getByLabel("Destination battle deck", { exact: true })
    .selectOption("1");
  await expect(page.locator("#match-copy-note")).toHaveText(
    "Replaces battle deck 2 and selects it.",
  );
  await activate(
    page,
    page.getByRole("button", { name: "Use opponent deck", exact: true }),
  );
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "Battle deck 2 selected and saved.",
  );
  const copied = await saved(page);
  expect(copied.activeDeck).toBe(1);
  expect(copied.deck).toEqual(replay.enemyDeck);
  expect(copied.decks[1]).toEqual(replay.enemyDeck);
  expect(copied.decks[0]).toEqual(before.decks[0]);
  expect(copied.decks[2]).toEqual(before.decks[2]);
  expect(copied.history).toEqual(migratedHistory);
  expect(copied.gold).toBe(before.gold);
  expect(copied.trophies).toBe(before.trophies);
  await page
    .locator('[data-match-side="opponent"] [data-match-card="giant"]')
    .click();
  await expect(
    page.getByRole("heading", { name: "Giant", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to battle details", exact: true })
    .click();
  await expect(
    page.getByLabel("Destination battle deck", { exact: true }),
  ).toHaveValue("1");
  await page
    .getByRole("button", { name: "Undo deck change", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "Previous decks restored.",
  );
  expect(await saved(page)).toEqual({ ...before, history: migratedHistory });
  await page
    .getByRole("button", { name: "Use opponent deck", exact: true })
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.reload();
  await expect
    .poll(
      () => page.evaluate(() => (window as any).__arena?.state.loadedCards),
      { timeout: 60000 },
    )
    .toBe(expectedCards);
  await expect
    .poll(() => ids(page.locator("#deck-preview")))
    .toEqual(replay.enemyDeck);
  await expect(page.locator("#deck-tabs > span")).toHaveText("Custom deck");
  await open(page);
  expect(await ids(page.locator('[data-match-side="yours"]'))).toEqual(
    replay.deck,
  );
  await page
    .getByRole("button", { name: "Use your recorded deck", exact: true })
    .click();
  expect((await saved(page)).deck).toEqual(replay.deck);
  await page
    .getByRole("button", { name: "Watch this replay", exact: true })
    .click();
  const timeline = page.getByRole("slider", { name: "Replay timeline" });
  await timeline.focus();
  await timeline.press("End");
  await expect
    .poll(() => page.evaluate(() => (window as any).__arena.state.winner))
    .toBe("red");
  expect((await saved(page)).history).toEqual(migratedHistory);
  await expect(page.locator("[data-use-match-deck]")).toHaveCount(0);
  await expect(page.locator("#match-deck-slot")).toHaveCount(0);
  await expect(page.locator("#practice-recorded-deck")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("red-side friend details show and copy the opponent's canonical blue deck", async ({
  page,
}) => {
  await open(page, 1);
  expect(await ids(page.locator('[data-match-side="yours"]'))).toEqual(
    replay.enemyDeck,
  );
  expect(await ids(page.locator('[data-match-side="opponent"]'))).toEqual(
    replay.deck,
  );
  await expect(page.locator(".match-result strong")).toHaveText("Victory");
  await expect(page.locator(".match-result > b")).toHaveAttribute(
    "aria-label",
    "Your crowns 3, opponent crowns 0",
  );
  await expect(
    page.locator(
      '.match-deck-panel[data-match-side="opponent"] .match-deck-heading p',
    ),
  ).toHaveText("<b>Blue & King</b>");
  await expect(page.locator(".match-result span b")).toHaveCount(0);
  await page
    .getByLabel("Destination battle deck", { exact: true })
    .selectOption("2");
  await activate(
    page,
    page.getByRole("button", { name: "Use opponent deck", exact: true }),
  );
  const current = await saved(page);
  expect(current.activeDeck).toBe(2);
  expect(current.deck).toEqual(replay.deck);
  expect(current.decks[2]).toEqual(replay.deck);
});

test("log and deck details fit small phones and landscape with keyboard focus contained", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  for (const button of await page.locator(".history-actions button").all()) {
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await page.locator('[data-match-details="0"]').click();
  const first = page.getByRole("button", { name: "Close dialog", exact: true }),
    last = page.getByRole("button", { name: "Watch this replay", exact: true });
  await first.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  const destination = page.getByLabel("Destination battle deck", {
    exact: true,
  });
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-match-card]").first()).toBeFocused();
  await destination.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator('[data-match-side="opponent"] [data-deck-tower]')).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("[data-match-card]").last()).toBeFocused();
  for (const card of await page.locator("[data-match-card]").all()) {
    const box = (await card.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await first.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("battle-details-narrow.png"),
    fullPage: false,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  for (const button of [
    destination,
    page.getByRole("button", { name: "Use opponent deck", exact: true }),
    page.getByRole("button", {
      name: "Practice against this deck",
      exact: true,
    }),
    last,
  ]) {
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(844);
    await expect
      .poll(() =>
        button.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const dialog = element.closest(".modal")!.getBoundingClientRect();
          return (
            Math.round(
              (Math.min(bounds.bottom, dialog.bottom) -
                Math.max(bounds.top, dialog.top)) *
                100,
            ) / 100
          );
        }),
      )
      .toBeGreaterThanOrEqual(44);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const paintedHeight = await page
    .getByRole("dialog")
    .evaluate((element) => element.scrollHeight);
  await page.screenshot({
    path: info.outputPath("battle-details-landscape.png"),
    fullPage: false,
  });
  expect(
    await page.getByRole("dialog").evaluate((element) => element.scrollHeight),
  ).toBe(paintedHeight);
  expect(
    await last.evaluate((element) => {
      const bounds = element.getBoundingClientRect(),
        dialog = element.closest(".modal")!.getBoundingClientRect();
      return (
        Math.min(bounds.bottom, dialog.bottom) -
        Math.max(bounds.top, dialog.top)
      );
    }),
  ).toBeGreaterThanOrEqual(44);
});

test("deck copying and Undo stay usable when browser storage refuses writes", async ({
  page,
}) => {
  const before = await saved(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await open(page);
  await page
    .getByLabel("Destination battle deck", { exact: true })
    .selectOption("1");
  await page
    .getByRole("button", { name: "Use opponent deck", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "selected for this session. Browser storage is unavailable.",
  );
  expect(await ids(page.locator("#deck-preview"))).toEqual(replay.enemyDeck);
  expect(await saved(page)).toEqual(before);
  await page
    .getByRole("button", { name: "Undo deck change", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "Previous decks restored for this session.",
  );
  expect(await ids(page.locator("#deck-preview"))).toEqual(before.deck);
});

test("battle log previews both starting decks from the viewer's side and reuses them on return", async ({page}) => {
  await page.setViewportSize({width:320, height:568});
  const before = await saved(page);
  await page.locator('[data-nav="history"]').click();
  const list = await page.locator(".history-list").elementHandle();
  for (const [width, height] of [[320,568],[568,320],[900,740]]) {
    await page.setViewportSize({width, height});
    for (const selector of ["[data-compare='0']", "[data-replay='0']", "[data-match-details='0']"])
      await expect(page.locator(selector)).toBeInViewport({ratio:1});
  }
  await page.setViewportSize({width:320, height:568});
  for (const index of [0,1]) {
    const compare = page.locator(`[data-compare="${index}"]`);
    const cards = (side:string) => compare.locator(`[data-history-side="${side}"] img`).evaluateAll(async images =>
      Promise.all(images.map(async node => {
        await (node as HTMLImageElement).decode();
        return node.getAttribute("data-portrait");
      })));
    expect(await cards("yours")).toEqual(index ? replay.enemyDeck : replay.deck);
    expect(await cards("opponent")).toEqual(index ? replay.deck : replay.enemyDeck);
    await compare.click();
    await expect(page.getByRole("heading", {name:"Battle details"})).toBeVisible();
    expect(await ids(page.locator('[data-match-side="yours"]'))).toEqual(index ? replay.enemyDeck : replay.deck);
    await page.locator("#match-log").click();
    await expect(compare).toBeFocused();
    expect(await list!.evaluate(el => el.isConnected)).toBe(true);
  }
  expect(await saved(page)).toEqual(before);
});

test("compact battle details show both starting decks and keep replay actions reachable", async ({page}, info) => {
  await page.setViewportSize({width:320, height:568});
  await open(page);
  const body = page.locator(".recording-scroll");
  for (const [width,height] of [[320,568],[568,320],[390,844],[900,740]]) {
    await page.setViewportSize({width,height});
    await body.evaluate(el => { el.scrollTop = 0; });
    await expect.poll(() => body.evaluate(el => {
      const area = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll("[data-match-card]")).filter(card => {
        const box = card.getBoundingClientRect();
        return box.width >= 44 && box.height >= 44 && box.top >= area.top - 1 &&
          box.bottom <= area.bottom + 1 && box.left >= area.left && box.right <= area.right;
      }).length;
    })).toBe(16);
    await page.getByRole("dialog").screenshot({path:info.outputPath("compare-" + width + ".png"), animations:"disabled"});
    for (const position of [0, 0.5, 1]) {
      await body.evaluate((el,p) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * p; }, position);
      for (const id of ["#match-log", "#match-replay"]) {
        await expect(page.locator(id)).toBeInViewport({ratio:1});
        await page.locator(id).click({trial:true});
      }
    }
  }
});

test("recorded towers compare the selected perspective and retain deck choices after rotation", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.evaluate(() => {
    const key = "browser-royale.profile.v1";
    const profile = JSON.parse(localStorage.getItem(key)!);
    const recording = profile.history[1].replay;
    Object.assign(recording, {
      version:104, rulesFamily:"origin", actions:[], towerTroop:"cannoneer", opponentTower:"chef",
      towerLevel:10, levels:Object.fromEntries(recording.deck.map((id:string) => [id, 11])),
    });
    localStorage.setItem(key, JSON.stringify(profile));
  });
  await page.reload();
  const before = await saved(page);
  await open(page,1);
  await page.locator("#match-deck-slot").selectOption("2");
  const tower = page.locator('[data-match-side="opponent"] .deck-tower');
  await expect(tower).toHaveText("Cannoneer · Lv. 10");
  await activate(page, tower);
  const sides = page.locator("[data-tower-side]");
  await expect(sides.last()).toHaveAttribute("aria-pressed","true");
  await expect(sides.last()).toContainText(levelAmount("tower",10,2616).toLocaleString("en-US")+" HP");
  await expect(sides.first()).toContainText("Royal Chef");
  await expect(sides.first()).toContainText("2,703 HP");
  await expect(page.locator("#tower-ability")).toContainText("Cannoneer");
  await page.setViewportSize({width:320,height:300});
  await expect(page.locator("#deck-tower-back")).toBeInViewport({ratio:1});
  await expect.poll(async () => sides.evaluateAll(rows => {
    const stats = rows.map(row => row.lastElementChild!.getBoundingClientRect().top);
    return Math.abs(stats[0]-stats[1]);
  })).toBeLessThanOrEqual(1);
  await sides.first().click();
  await expect(page.locator("#tower-ability")).toContainText("Pancake");
  await page.setViewportSize({width:568,height:320});
  await expect(page.locator("#deck-tower-back")).toBeInViewport({ratio:1});
  await page.keyboard.press("Escape");
  await expect(tower).toBeFocused();
  await expect(tower).toBeInViewport();
  await expect(page.locator("#match-deck-slot")).toHaveValue("2");
  expect(await saved(page)).toEqual(before);
});

test("battle log practice uses the rival's recorded side and returns to the same filtered decks", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  const before = await saved(page);
  await page.locator('[data-nav="history"]').click();
  for (const [i,query] of ["trainer","king"].entries()) {
    await page.locator("#history-search").fill(query);
    const row = page.locator(`[data-history-index="${i}"]`);
    const compare = await row.locator(".history-decks").elementHandle();
    for (const side of ["yours","opponent"]) {
      const images = row.locator(`[data-history-side="${side}"] img`);
      expect(await images.evaluateAll(nodes => new Set(nodes.map(el => el.getBoundingClientRect().top)).size)).toBe(2);
    }
    const practice = row.locator("[data-practice-record]");
    await practice.click();
    await expect(page.locator("#practice-deck")).toHaveValue("0");
    expect(await ids(page.locator('[data-practice-side="opponent"]'))).toEqual(i ? replay.deck : replay.enemyDeck);
    if (i) await page.keyboard.press("Escape");
    else await page.locator("#practice-back").click();
    await expect(practice).toBeFocused();
    await expect(page.locator("#history-search")).toHaveValue(query);
    expect(await compare!.evaluate(el => el.isConnected)).toBe(true);
  }
  expect(await saved(page)).toEqual(before);
});

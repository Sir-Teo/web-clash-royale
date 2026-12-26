import { waitForOpening } from "./battle-ready";
import { test, expect, type Page } from "@playwright/test";
import { expectedCards, expectedEffects } from "./native-assets";

test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 150000 });
const key = "browser-royale.profile.v1";
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena?.state ?? {});
const game = (s: any) => ({
  time: s.time,
  units: s.units,
  hand: s.hand,
  elixir: s.elixir,
  actions: s.actions,
  winner: s.winner,
});
const pixels = (page: Page, path?: string) =>
  page.locator("#arena-canvas canvas").screenshot({
    path,
    style: "#modal-root, #toast { visibility: hidden !important; }",
    animations: "disabled",
  });
const framebuffer = (page: Page) =>
  page.locator("#arena-canvas canvas").evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext("webgl2")!;
    return {
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      viewport: Array.from(gl.getParameter(gl.VIEWPORT) as Int32Array).slice(2),
    };
  });
async function result(page: Page, victory = false, rewardCase: "first" | "unlock" | "tiers" = "unlock") {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(
    ({ key, victory, rewardCase }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          wins: victory ? 7 : 0,
          inventory: victory ? {
            wins: rewardCase === "tiers" ? { knight: 3 } : rewardCase === "first" ? {} : { knight:2, archers:2, giant:2, musketeer:2, "mini-pekka":2, fireball:2, arrows:2, goblins:2 },
            levels:rewardCase === "tiers" ? { knight: 9 } : {},
            mastery:rewardCase === "tiers" ? { "knight/DealDamage": 36999, "knight/ReceiveHits": 1399 } : undefined,
            copies:{}, tower:{}, claimed:[], wild:{}, shards:{}, bank:0, prestige:0, gems:0,
          } : undefined,
          trophies: victory ? 60 : 0,
          best: victory ? 60 : 0,
        }),
      );
    },
    { key, victory, rewardCase },
  );
  await page.goto("/");
  await expect
    .poll(
      async () => {
        const s = await state(page);
        return [
          s.matchArt?.missingAnimations.length,
          s.loadedCards,
          s.loadedEffects,
          s.loadedEndings,
          s.renderPending,
        ];
      },
      { timeout: 90000 },
    )
    .toEqual([0, expectedCards, expectedEffects, 5, false]);
  if (victory)
    await page.evaluate(async rewardCase => {
      const path = "/src/game/battle-core.ts";
      const { Battle } = (await import(
        path
      )) as typeof import("../../src/game/battle-core");
      const step = Battle.prototype.step;
      Battle.prototype.step = function (this: InstanceType<typeof Battle>) {
        step.call(this);
        Battle.prototype.step = step;
        if (rewardCase === "tiers") {
          this.mastery!.add("knight", "DealDamage", 73002);
          this.mastery!.add("knight", "ReceiveHits");
        } else for (let i = 0; i < (rewardCase === "first" ? 4 : 1); i++) {
          this.players.blue.elixir = 10;
          this.play("blue", i, 4 + i * 2, 21);
        }
        this.players.blue.crowns = 3;
        this.finish("blue", "King Tower destroyed");
      };
    }, rewardCase);
  await page.locator("#battle-button").click();
  await waitForOpening(page, 30000);
  if (!victory) {
    await page
      .getByRole("button", { name: "Pause battle", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Leave battle", exact: true })
      .click();
  }
  await expect(page.locator("#return-home")).toBeVisible({ timeout: 20000 });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}
async function quiet(page: Page) {
  await expect
    .poll(async () => {
      const s = await state(page);
      return s.renderPending || s.frameLoopRunning;
    })
    .toBe(false);
  const before = await state(page);
  await page.waitForTimeout(400);
  const after = await state(page);
  expect(after.renderedFrames).toBe(before.renderedFrames);
  expect(after.destruction.time).toBe(before.destruction.time);
  expect(after.animationTime).toBe(before.animationTime);
  expect(game(after)).toEqual(game(before));
  expect(after.fps).toBe(0);
  expect(after.frameLoopRunning).toBe(false);
  return after;
}

test("ranked victory fits all three rewards and result actions on compact phones", async ({
  page,
}, info) => {
  test.skip(
    !!process.env.ARENA_PRODUCTION,
    "Uses a deterministic development battle outcome",
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await result(page, true);
  const dialog = page.getByRole("dialog", { name: "VICTORY" });
  await expect(dialog.locator(".mastery-payout")).toHaveText("Card Mastery · +1,000 gold banked");
  const mastery = dialog.locator(".mastery-payout");
  const saved = () => page.evaluate(k => localStorage.getItem(k), key);
  const before = await saved();
  for (const width of [320,568]) {
    await page.setViewportSize({width, height:width === 320 ? 568 : 320});
    await dialog.screenshot({animations:"disabled", path:info.outputPath("result-" + width + ".png")});
    for (const selector of [".result-score", ".result-rewards", ".mastery-payout", "#rematch", "#watch-replay", "#return-home"])
      await expect(dialog.locator(selector)).toBeInViewport({ratio:1});
    const scores = await dialog.locator(".result-score > span").evaluateAll(sides =>
      sides.map(el => el.getBoundingClientRect().height));
    expect(scores[0]).toBe(scores[1]);
    await mastery.click();
    const report = page.getByRole("dialog", {name:"Card Mastery"});
    await expect(report.locator("h3")).toHaveCount(1);
    await expect(report.locator(".battle-task")).toContainText("Win Battles");
    await expect(report.locator(".battle-task")).toContainText("3 / 3");
    await expect(report.locator(".battle-task small")).toHaveText("+1,000 gold banked");
    await expect(report.getByRole("button", {name:"Back to result"})).toBeInViewport({ratio:1});
    await report.screenshot({animations:"disabled", path: info.outputPath("mastery-" + width + ".png")});
    if (width === 320) await page.keyboard.press("Escape");
    else await report.getByRole("button", {name:"Back to result"}).click();
    await expect(mastery).toBeFocused();
    expect(await saved()).toBe(before);
  }
  const rewards = dialog.locator(".result-rewards");
  const chest = rewards.getByRole("img", { name: "Crown Chest" });
  await expect(rewards.locator(":scope > div")).toHaveCount(3);
  await expect(rewards).toContainText("+400");
  await expect(chest).toBeVisible();
  await chest.evaluate((element: HTMLImageElement) => element.decode());
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(() =>
        rewards.evaluate((row) => {
          const area = row.getBoundingClientRect();
          return [...row.children].map((cell) => {
            const box = cell.getBoundingClientRect();
            return box.left >= area.left - 0.5 && box.right <= area.right + 0.5;
          });
        }),
      )
      .toEqual([true, true, true]);
    for (const action of ["Play Again", "Watch replay", "Back to arena"]) {
      const button = dialog.getByRole("button", { name: action, exact: true });
      await button.scrollIntoViewIfNeeded();
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await rewards.scrollIntoViewIfNeeded();
    await rewards.screenshot({
      path: info.outputPath(`victory-rewards-${viewport.width}.png`),
    });
  }
  await page.locator("#return-home").click();
  await expect(page.locator("#gold")).toHaveText("500");
  await page.getByRole("button", { name: /Unlock crown chest/ }).click();
  await expect(page.locator("#gold")).toHaveText("500");
  const readyAt = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).chests[0].readyAt, key);
  await page.clock.setFixedTime(new Date(readyAt));
  await page.getByRole("button", { name: "Open crown chest" }).click();
  await expect(page.locator(".reward-items")).toContainText("+480");
  await page.locator("#claim-done").click();
  await expect(page.locator("#gold")).toHaveText("980");
  await page.locator('[data-nav="history"]').click();
  await page.locator("#expand-history").click();
  await page.locator("#confirm-history").click();
  await expect(page.locator("#gold")).toHaveText("480");
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key),
  ).toMatchObject({
    gold: 480,
    trophies: 90,
    best: 90,
    expandedHistory: true,
    chestCursor: 8,
    chests: [],
  });
});

test("the result dialog retains its arena and redraws on page restoration, reduced motion and resize", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await result(page);
  const held = await quiet(page);
  const saved = await page.evaluate((key) => localStorage.getItem(key), key);
  const original = await pixels(page);
  await page.waitForTimeout(400);
  expect((await pixels(page)).equals(original)).toBe(true);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect
    .poll(async () => (await state(page)).renderedFrames)
    .toBeGreaterThan(held.renderedFrames);
  const shown = await quiet(page);
  expect(game(shown)).toEqual(game(held));
  expect((await pixels(page)).equals(original)).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(async () => (await state(page)).renderedFrames)
    .toBeGreaterThan(shown.renderedFrames);
  const reduced = await quiet(page);
  await page.setViewportSize(
    info.project.name === "desktop"
      ? { width: 780, height: 640 }
      : { width: 320, height: 568 },
  );
  await expect
    .poll(async () => (await state(page)).renderedFrames)
    .toBeGreaterThan(reduced.renderedFrames);
  const resized = await quiet(page);
  expect(game(resized)).toEqual(game(held));
  await page.screenshot({
    path: info.outputPath("resting-result.png"),
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Watch replay", exact: true }).click();
  await expect
    .poll(async () => (await state(page)).renderedFrames)
    .toBeGreaterThan(resized.renderedFrames);
  await expect.poll(async () => (await state(page)).screen).toBe("replay");
  const beforeExit = await state(page);
  await page.locator("#replay-exit").click();
  await expect(
    page.getByRole("heading", { name: "DEFEAT" }),
  ).toBeVisible();
  await expect
    .poll(async () => (await state(page)).renderedFrames)
    .toBeGreaterThan(beforeExit.renderedFrames);
  expect((await quiet(page)).screen).toBe("lobby");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    saved,
  );
  expect(errors).toEqual([]);
});

test("a result survives WebGL recovery, then Play Again starts a live arena", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 568, height: 320 });
  await result(page);
  const watch = page.locator("#watch-replay");
  const retry = page.getByRole("button", { name: "Play Again", exact: true });
  const notice = page.getByRole("dialog").locator("#result-graphics-note");
  await expect(notice).toBeHidden();
  const held = await quiet(page);
  const before = await pixels(page, info.outputPath("result-arena-before.png"));
  const buffer = await framebuffer(page);
  await watch.focus();
  await expect(watch).toBeFocused();
  const saved = await page.evaluate((key) => localStorage.getItem(key), key);
  expect(
    await page.locator("#arena-canvas canvas").evaluate((element) => {
      const extension = (element as HTMLCanvasElement)
        .getContext("webgl2")
        ?.getExtension("WEBGL_lose_context");
      (window as any).__resultContext = extension;
      extension?.loseContext();
      return !!extension;
    }),
  ).toBe(true);
  await expect
    .poll(async () => (await state(page)).graphicsAvailable)
    .toBe(false);
  await expect(notice).toContainText("Graphics interrupted");
  await expect(watch).toBeDisabled();
  await expect(retry).toBeDisabled();
  await expect(watch).toBeFocused();
  await expect(page.locator("#return-home")).toBeEnabled();
  await watch.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".replay-controls")).toBeHidden();
  if (info.project.name !== "desktop") {
    await page.setViewportSize({ width: 320, height: 568 });
    await notice.scrollIntoViewIfNeeded();
    expect(
      await notice.evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        const dialog = element.closest(".modal")!.getBoundingClientRect();
        return (
          left >= dialog.left &&
          right <= dialog.right &&
          top >= dialog.top &&
          bottom <= dialog.bottom
        );
      }),
    ).toBe(true);
    await page.setViewportSize({ width: 568, height: 320 });
  }
  await notice.screenshot({
    path: info.outputPath("result-recovery-notice.png"),
  });
  expect(game(await state(page))).toEqual(game(held));
  await page.evaluate(() => (window as any).__resultContext.restoreContext());
  await expect
    .poll(async () => (await state(page)).graphicsAvailable, { timeout: 45000 })
    .toBe(true);
  const restored = await quiet(page);
  expect(game(restored)).toEqual(game(held));
  expect(restored.destruction.time).toBe(held.destruction.time);
  await expect(notice).toBeHidden();
  await expect(watch).toBeEnabled();
  await expect(watch).toBeFocused();
  expect(await framebuffer(page)).toEqual(buffer);
  expect(buffer.viewport).toEqual(buffer.buffer);
  expect(
    (await pixels(page, info.outputPath("result-arena-restored.png"))).equals(
      before,
    ),
    "restored result arena pixels",
  ).toBe(true);
  await expect(page.locator("#return-home")).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    saved,
  );
  await retry.click();
  await expect.poll(async () => (await state(page)).winner).toBeNull();
  await expect
    .poll(async () => (await state(page)).renderedFrames)
    .toBeGreaterThan(restored.renderedFrames);
  expect((await state(page)).destruction.time).toBeLessThan(3);
  await waitForOpening(page, 30000);
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("ranked victory shows progress before payouts and keeps the last card reachable", async ({page}) => {
  test.skip(!!process.env.ARENA_PRODUCTION, "Uses a deterministic development battle outcome");
  await page.setViewportSize({width:568, height:320});
  await result(page, true, "first");
  const opener = page.locator(".mastery-payout");
  await expect(opener).toContainText("View progress");
  await opener.click();
  const report = page.locator(".battle-mastery");
  await expect(report.locator("h3")).toHaveCount(4);
  await expect(report.locator(".battle-task small")).toHaveCount(0);
  await expect(report.locator(".battle-task").last()).toContainText("1 / 3");
  const back = report.getByRole("button", {name:"Back to result"});
  await expect(back).toBeInViewport({ratio:1});
  await page.locator('[data-view="battle-mastery"]').evaluate(panel => panel.scrollTop = panel.scrollHeight);
  const finalRow = await report.locator(".battle-task").last().boundingBox();
  expect(finalRow!.y + finalRow!.height).toBeLessThanOrEqual((await back.boundingBox())!.y);
  await page.getByRole("button", {name:"Close dialog"}).click();
  await expect(opener).toBeFocused();
});

test("ranked victory itemizes crossed tiers and opens all tasks without awarding twice", async ({page}, info) => {
  test.skip(!!process.env.ARENA_PRODUCTION, "Uses a deterministic development battle outcome");
  const phone = info.project.name !== "desktop";
  if (phone) await page.setViewportSize({width:320, height:568});
  await result(page, true, "tiers");
  const opener = page.locator(".mastery-payout");
  const saved = () => page.evaluate(k => localStorage.getItem(k)!, key);
  const before = await saved();
  expect(JSON.parse(before).inventory.bank).toBe(14000);
  await expect(opener).toContainText("+14,000 gold banked");
  await opener.click();
  const panel = page.getByRole("dialog", {name:"Card Mastery"});
  await expect(panel.locator("h3")).toContainText("Lv. 10");
  await expect(panel.locator(".battle-tier small")).toHaveText([
    "+4,000 gold banked", "+4,000 gold banked", "+6,000 gold banked",
  ]);
  const damage = panel.locator('[data-earned="DealDamage"]');
  await expect(damage).toContainText("+73,002");
  await expect(damage).toContainText("110,001 / 170,000");
  await expect(damage.getByRole("progressbar")).toHaveAttribute("aria-valuenow","110001");
  await expect(damage.getByRole("progressbar")).toHaveAttribute("aria-valuemax","170000");
  await expect(panel.locator('[data-earned="ReceiveHits"]')).toContainText("1,400 / 3,500");
  const back = panel.getByRole("button",{name:"Back to result"});
  await expect(back).toBeInViewport({ratio:1});
  await panel.screenshot({path:info.outputPath("tiers.png"), animations:"disabled"});
  const summary = panel.locator("summary");
  await expect(summary).toContainText("4 / 7 tiers");
  await summary.press("Enter");
  const task = panel.locator('[data-task="ReceiveHits"]');
  const tier = task.locator('[data-tier="2"]');
  await tier.click();
  await expect(tier).toHaveAttribute("aria-pressed","true");
  await expect(task.locator(".mastery-target > span:visible")).toContainText("1,400 / 5,900");
  if (phone) await page.setViewportSize({width:568, height:320});
  await tier.scrollIntoViewIfNeeded();
  await panel.evaluate(el => el.scrollTop = el.scrollHeight);
  await expect(tier).toBeInViewport({ratio:1});
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const box = await tier.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual((await back.boundingBox())!.y);
  await panel.screenshot({path:info.outputPath("all-tasks.png"), animations:"disabled"});
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(panel.locator(".battle-tier")).toHaveCount(3);
  await back.click();
  await expect(opener).toBeFocused();
  expect(await saved()).toBe(before);
});

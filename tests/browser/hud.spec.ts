import { test, expect } from "@playwright/test";
import {
  expectedAnimations,
  expectedBuildings,
  expectedEffects,
  expectedHealth,
} from "./native-assets";
import { readFileSync } from "node:fs";
const replay = JSON.parse(
  readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"),
).replay;

for (const [pacing, seconds, overtime, seekPercent, clock] of [
  ["standard", 240, 1, 75.4, "1:00"],
  ["friendly", 360, 3, 50.2, "3:00"],
] as const) {
  test(`rules 59 ${pacing} replay uses its own overtime clock and elixir badge`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      (recording) => localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          sound: false,
          seenTutorial: true,
          history: [{
            id: 1,
            date: "2026-10-22T12:00:00Z",
            mode: "classic",
            winner: "draw",
            crowns: [0, 0],
            replay: recording,
          }],
        }),
      ),
      { ...replay, version: 59, pacing, duration: seconds * 30, actions: [] },
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator('[data-replay="0"]').click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    const seek = page.getByRole("slider", { name: "Replay timeline" });
    const timer = page.locator(".native-timer-art");
    const notice = page.locator("#battle-announcements");
    await seek.fill(String(seekPercent));
    await expect(timer.locator("text")).toHaveText([clock, "Overtime"], { timeout: 30000 });
    await expect(page.getByRole("timer")).toHaveAttribute("aria-label", `Overtime: ${clock}`);
    await expect(notice).toHaveAttribute("data-clip", "print_extra_time");
    await expect(page.locator("#elixir-rate text")).toHaveText("x2");
    await seek.fill((183 * 100 / seconds).toFixed(2));
    await expect(notice).toHaveAttribute("aria-label", `+${overtime * 60}s Extra Time`);
    if (pacing === "friendly") {
      await seek.fill("83.5");
      await expect(timer.locator("text")).toHaveText(["1:00", "Overtime"]);
      await expect(notice).toHaveAttribute("aria-label", "60 Seconds Left");
      await expect(page.locator("#elixir-rate text")).toHaveText("x2");
    }
    await seek.fill("100");
    await expect(timer.locator("text")).toHaveText(["0:00", "Overtime"]);
    await expect.poll(() => page.evaluate(() => (window as any).__arena.state.winner)).toBe("draw");
    expect(errors).toEqual([]);
  });
}

test("native timer transitions and independent crown awards freeze and reset correctly", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/hud.html");
  await expect(page.locator("#status")).toContainText("6 HUD clips", {
    timeout: 30000,
  });
  const timer = page.locator(".native-timer-art"),
    score = page.locator(".native-score-art");
  await expect(timer.locator("text")).toHaveText(["3:00", "Time left:"]);
  await page.locator("#blue").fill("2");
  await expect(score).toHaveAttribute("data-blue-frame", "0");
  await expect(score).toHaveAttribute("data-red-frame", "99");
  await expect(score.locator("text")).toHaveText(["0", "2"]);
  await page.locator("#step").click();
  await expect(score).toHaveAttribute("data-blue-frame", "3");
  const held = await score.innerHTML();
  await page.waitForTimeout(200);
  expect(await score.innerHTML()).toBe(held);
  for (const [time, name, frame, text] of [
    ["180.2", "HUD_topRight", "6", "0:00"],
    ["180.7", "HUD_topRight_overtime", "6", "2:00"],
    ["181", "HUD_topRight_overtime", "14", "1:59"],
    ["300", "HUD_topRight_overtime", "14", "0:00"],
    ["30", "HUD_topRight", "0", "2:30"],
  ]) {
    await page.locator("#time").fill(time);
    await expect(timer).toHaveAttribute("data-clip", name);
    await expect(timer).toHaveAttribute("data-frame", frame);
    await expect(timer.locator("text").first()).toHaveText(text);
    await expect(score).toHaveAttribute("data-blue-frame", "99");
  }
  await page.locator("#time").fill("181");
  await page.locator("#red").fill("1");
  await expect(score).toHaveAttribute("data-red-frame", "0");
  await page.locator("#reset").click();
  await expect(score).toHaveAttribute("data-red-frame", "99");
  await page.screenshot({
    path: `test-results/${info.project.name}-native-hud-fixture.png`,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#time").fill("180");
  await expect(timer).toHaveAttribute("data-clip", "HUD_topRight_overtime");
  await expect(timer).toHaveAttribute("data-frame", "14");
  await page.locator("#blue").fill("3");
  await expect(score).toHaveAttribute("data-blue-frame", "99");
  expect(errors).toEqual([]);
});

test("replay HUD and tray fit compact screens without paused writes", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (replay) =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          sound: false,
          seenTutorial: true,
          history: [
            {
              id: 1,
              date: "2026-10-22T12:00:00Z",
              mode: "classic",
              winner: "draw",
              crowns: [0, 0],
              playerName: "WWWWWWWWWWWWWWWWWW",
              opponent: "WWWWWWWWWWWWWWWWWW",
              replay,
            },
          ],
        }),
      ),
    { ...replay, version: 5, duration: 9000, actions: [] },
  );
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => (window as any).__arena?.state.loadedHud), {
      timeout: 30000,
    })
    .toBe(6);
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator('[data-replay="0"]').click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  const seek = page.getByRole("slider", { name: "Replay timeline" }),
    timer = page.locator(".native-timer-art");
  await seek.fill("60.1");
  await expect(timer).toHaveAttribute("data-clip", "HUD_topRight");
  await expect(timer).toHaveAttribute("data-frame", "9");
  await seek.fill("60.2");
  await expect(timer).toHaveAttribute("data-clip", "HUD_topRight_overtime");
  await expect(timer).toHaveAttribute("data-frame", "3");
  await seek.fill("83");
  await expect(timer).toHaveAttribute("data-frame", "14");
  await expect(timer.locator("text")).toHaveText(["0:51", "Overtime"]);
  await expect(page.locator("#elixir-rate text")).toHaveText("x3");
  const sizes =
    info.project.name === "desktop"
      ? [{ width: 1440, height: 900 }]
      : [
          { width: 320, height: 568 },
          { width: 360, height: 640 },
          { width: 375, height: 667 },
          { width: 390, height: 844 },
          { width: 420, height: 320 },
          { width: 480, height: 320 },
          { width: 568, height: 320 },
          { width: 667, height: 375 },
          { width: 844, height: 390 },
        ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    const landscape = size.width > size.height && size.height < 540;
    await expect(page.locator(".native-score-art > svg")).toHaveAttribute(
      "viewBox",
      landscape ? "-215 -107 80 210" : "-69 -132 80 266",
    );
    await expect
      .poll(() =>
        page.evaluate(() => {
          const a = document
            .querySelector("#arena-canvas")!
            .getBoundingClientRect();
          return [
            ...document.querySelectorAll(
              ".native-timer-ready,.native-score-ready,#elixir-rate",
            ),
          ].every((e) => {
            const r = e.getBoundingClientRect();
            return (
              r.left >= a.left - 1 &&
              r.right <= a.right + 1 &&
              r.top >= a.top - 1 &&
              r.bottom <= a.bottom + 1
            );
          });
        }),
      )
      .toBe(true);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const box = (selector: string) =>
              document.querySelector(selector)!.getBoundingClientRect();
            const name = box(".match-top .competitor b"),
              timer = box(".native-timer-ready"),
              rate = box("#elixir-rate"),
              score = box(".native-score-ready"),
              tools = box(".battle-tools"),
              hand = box(".hand-row"),
              elixir = box("#elixir-hud"),
              tray = box("#battle-tray"),
              controls = box(".replay-controls");
            const clearance = {
              timerWidth: timer.width - 84,
              nameToRate: rate.left - name.right,
              timerToScore: score.top - timer.bottom,
              scoreToTools: tools.top - score.bottom,
              trayTopToHand: hand.top - tray.top,
              handToElixir: elixir.top - hand.bottom,
              elixirToTrayBottom: tray.bottom - elixir.bottom,
              trayToControls: controls.top - tray.bottom,
            };
            return Object.fromEntries(
              Object.entries(clearance).filter(([, gap]) => gap < -0.5),
            );
          }),
        { message: `HUD clearance at ${size.width} × ${size.height}` },
      )
      .toEqual({});
    const scores = await page
      .locator(".native-score-art text")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    for (const h of scores)
      expect(h, `crown digit height at ${size.width} × ${size.height}`)
        .toBeGreaterThan(15);
    const digits = await timer.locator("text").first().boundingBox();
    expect(digits!.height).toBeGreaterThan(20);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    if (
      size.width === 390 ||
      size.width === 667 ||
      info.project.name === "desktop"
    )
      await page.screenshot({
        path: `test-results/${info.project.name}-native-hud-${size.width}.png`,
      });
  }
  await expect
    .poll(() =>
      page.locator(".match-top, .replay-controls").evaluateAll(
        (elements) =>
          new Promise<number>((resolve) => {
            let count = 0;
            const o = new MutationObserver((r) => (count += r.length));
            for (const element of elements)
              o.observe(element, {
                subtree: true,
                attributes: true,
                childList: true,
                characterData: true,
              });
            setTimeout(() => {
              o.disconnect();
              resolve(count);
            }, 200);
          }),
      ),
    )
    .toBe(0);
  await seek.fill("10");
  await expect(timer).toHaveAttribute("data-clip", "HUD_topRight");
  await expect(timer).toHaveAttribute("data-frame", "0");
  await expect(timer.locator("text").first()).toHaveText("2:30");
  await expect(page.locator(".native-score-art")).toHaveAttribute(
    "data-red-frame",
    "99",
  );
  expect(errors).toEqual([]);
});

test("live replay crown flights reach native counter artwork and seeking clears award feedback", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (replay) =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          sound: false,
          seenTutorial: true,
          history: [
            {
              id: 1,
              date: "2026-10-22T12:00:00Z",
              mode: "classic",
              winner: "red",
              crowns: [0, 3],
              replay,
            },
          ],
        }),
      ),
    { ...replay, version: 5 },
  );
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => (window as any).__arena?.state.loadedHud), {
      timeout: 30000,
    })
    .toBe(6);
  await expect
    .poll(
      () =>
        page.evaluate(
          ({ effects, animations, buildings, health }) => {
            const s = (window as any).__arena.state;
            return (
              s.loadedEffects === effects &&
              s.loadedAnimations === animations &&
              s.loadedBuildings === buildings &&
              s.loadedHealth === health
            );
          },
          {
            effects: expectedEffects,
            animations: expectedAnimations,
            buildings: expectedBuildings,
            health: expectedHealth,
          },
        ),
      { timeout: 30000 },
    )
    .toBe(true);
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator('[data-replay="0"]').click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  const seek = page.getByRole("slider", { name: "Replay timeline" });
  await seek.fill("98");
  await expect(page.locator(".native-score-art")).toHaveAttribute(
    "data-red-frame",
    "99",
  );
  await page.evaluate(async () => {
    (window as any).__nearestRedCrown = Infinity;
    (window as any).__crownSamples = [];
    const path = "/src/ui/hud.ts";
    const { NativeBattleHud } = await import(path);
    const target = NativeBattleHud.prototype.target;
    NativeBattleHud.prototype.target = function (team: string) {
      const rect = target.call(this, team);
      if (team === "red" && rect)
        (window as any).__lastCrownTarget = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      return rect;
    };
    const sample = () => {
      const a = document
        .querySelector("#arena-canvas")!
        .getBoundingClientRect();
      const r = document
        .querySelector('.native-score-art [data-binding="starEnemy"]')!
        .getBoundingClientRect();
      const x = r.left + r.width / 2 - a.left;
      const y = r.top + r.height / 2 - a.top;
      for (const f of (window as any).__arena.state.crownFlights)
        if (f.team === "red" && f.visible) {
          (window as any).__nearestRedCrown = Math.min(
            (window as any).__nearestRedCrown,
            Math.hypot(f.x - x, f.y - y),
          );
          if ((window as any).__crownSamples.length < 300)
            (window as any).__crownSamples.push({
              f,
              x,
              y,
              actualTarget: (window as any).__lastCrownTarget,
              arena: { x: a.left, y: a.top },
              time: (window as any).__arena.state.time,
            });
        }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.locator("#replay-speed").click();
  await page
    .getByRole("button", { name: "Resume replay", exact: true })
    .click();
  await expect(page.locator("#red-crowns")).toHaveText("3");
  await expect
    .poll(() => page.evaluate(() => (window as any).__arena.state.hud.redFrame))
    .toBeLessThan(99);
  await expect
    .poll(() => page.evaluate(() => (window as any).__nearestRedCrown), {
      timeout: 5000,
      intervals: [25, 25, 50],
    })
    .toBeLessThan(15)
    .catch(async (error) => {
      await info.attach("crown-target-samples", {
        body: JSON.stringify(
          await page.evaluate(() => (window as any).__crownSamples),
        ),
        contentType: "application/json",
      });
      throw error;
    });
  await seek.fill("100");
  await expect(page.locator(".native-score-art")).toHaveAttribute(
    "data-red-frame",
    "99",
  );
  await expect(page.locator("#red-crowns")).toHaveText("3");
  await seek.fill("0");
  await expect(page.locator("#red-crowns")).toHaveText("0");
  await expect(page.locator(".native-score-art")).toHaveAttribute(
    "data-red-frame",
    "99",
  );
  expect(errors).toEqual([]);
});

test("unavailable native HUD retains the timer, crowns and standard-rate layout", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/assets/ui/hud/hud.json", (r) => r.abort());
  await page.route("**/assets/ui/elixir/elixir.json", (r) => r.abort());
  await page.goto("/");
  await page.locator("#battle-button").click();
  await expect(page.locator("#hand .game-card").first()).toBeEnabled({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "Pause battle", exact: true }).click();
  await expect(page.locator(".native-timer-ready")).toHaveCount(0);
  await expect(page.locator("#match-clock")).toBeVisible();
  await expect(page.locator("#red-crowns")).toBeVisible();
  await expect(page.locator("#blue-crowns")).toHaveText("0");
  await expect(page.locator("#elixir-hud")).not.toHaveClass(/native-ready/);
  await expect(page.locator("#elixir-rate")).toBeHidden();
  expect(errors).toEqual([]);
});

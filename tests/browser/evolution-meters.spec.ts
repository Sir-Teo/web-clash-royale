import { test, expect } from "@playwright/test";
import type { Replay } from "../../src/game/engine";

function recording(
  evolution: "hunter" | "musketeer" | "elite-barbarians",
): Replay {
  // Complete cycles in the right lane. The evolved troop in the left
  // lane meets an approaching Giant without interference from those waves.
  const pair = evolution === "elite-barbarians";
  const ticks = pair
    ? [81, 97, 113, 129, 145]
    : [49, 65, 97, 113, 129, 161, 177, 193, 209, 225];
  const cycle = [
    evolution,
    "ice-spirit",
    "goblins",
    "fire-spirits",
    "skeletons",
  ] as const;
  return {
    rulesFamily: "origin",
    version: 136,
    evolution,
    seed: 2,
    mode: "seven",
    deck: [
      evolution,
      "skeletons",
      "ice-spirit",
      "fire-spirits",
      "bats",
      "goblins",
      "spear-goblins",
      "bomber",
    ],
    enemyDeck: [
      "giant",
      "mini-pekka",
      "archers",
      "knight",
      "goblins",
      "bats",
      "arrows",
      "fireball",
    ],
    actions: [
      ...ticks.map((tick, i) => ({
        tick,
        team: "blue" as const,
        card: cycle[i % 5],
        x: 14,
        y: 28,
      })),
      { tick: pair ? 209 : 273, team: "blue", card: evolution, x: 4, y: 23 },
      {
        tick: pair ? 263 : 327,
        team: "red",
        card: "giant",
        x: 4,
        y: evolution === "hunter" ? 12 : 8,
      },
    ],
    duration: 900,
  };
}
for (const id of ["musketeer", "hunter", "elite-barbarians"] as const)
  test(
    id + " meter follows attacks, rewind and side switches",
    async ({ page }, info) => {
      test.setTimeout(120000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript((replay) => {
        localStorage.removeItem("browser-royale.artwork");
        localStorage.setItem(
          "browser-royale.profile.v1",
          JSON.stringify({
            version: 1,
            seenTutorial: true,
            sound: false,
            music: false,
            history: [
              {
                id: 123,
                date: "2026-10-31T12:00:00.000Z",
                opponent: "Test",
                opponentType: "ai",
                winner: "blue",
                crowns: [0, 0],
                mode: replay.mode,
                replay,
              },
            ],
          }),
        );
      }, recording(id));
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      if (id === "elite-barbarians") {
        await page.route(
          "**/assets/animations/evo-elite-barbarians.json",
          async (route) => {
            await gate;
            await route.continue();
          },
        );
      }
      await page.goto("/");
      await page
        .getByRole("button", { name: "Battle log", exact: true })
        .click();
      await page.locator("[data-replay]").click();
      await page
        .getByRole("button", { name: "Pause replay", exact: true })
        .click();
      const seek = async (percent: number) => {
        await page.locator("#replay-seek").fill(String(percent));
        await expect
          .poll(() => page.evaluate(() => (window as any).__arena.state.time))
          .toBeCloseTo(percent * 0.3, 4);
      };
      const meter = page.locator(".evolution-meter");
      if (id === "elite-barbarians") {
        try {
          await seek(28);
          await expect(meter).toHaveCount(2);
          await meter.evaluateAll((nodes) =>
            nodes.forEach((node) => node.setAttribute("data-held", "yes")),
          );
        } finally {
          release();
        }
        await expect
          .poll(
            () =>
              page.evaluate(() =>
                (window as any).__arena.state.matchArt.evolvedUnits.map(
                  (unit: { atlas: string }) => unit.atlas,
                ),
              ),
            { timeout: 30000 },
          )
          .toEqual([
            "evo-elite-barbarians-0.webp",
            "evo-elite-barbarians-0.webp",
          ]);
        await expect(page.locator(".evolution-meter[data-held]")).toHaveCount(
          2,
        );
        for (const side of ["Blue", "Red"]) {
          if (side === "Red") await page.locator("#replay-side").click();
          await expect(meter.first()).toHaveAccessibleName(
            new RegExp("^" + side + " .*Rage spear in"),
          );
          await expect
            .poll(() =>
              meter.evaluateAll((bars) => {
                if (bars.length !== 2) return false;
                const [a, b] = bars.map((el) => el.getBoundingClientRect());
                return (
                  a.height >= 7 &&
                  b.height >= 7 &&
                  a.width >= 20 &&
                  b.width >= 20 &&
                  (a.right <= b.left || b.right <= a.left)
                );
              }),
            )
            .toBe(true);
          await page.screenshot({ path: info.outputPath(side + ".png") });
        }
        await seek(20);
        await expect(meter).toHaveCount(0);
        expect(errors).toEqual([]);
        return;
      }
      await seek(30);
      await expect(meter).toHaveCount(0);
      await seek(35);
      await expect(meter).toHaveCount(1);
      await expect(meter).toBeInViewport();
      if (id === "musketeer") {
        await expect(meter).toHaveAccessibleName(
          "Blue Musketeer, 3 sniper shots left",
        );
        for (const [percent, count] of [
          [38, 2],
          [42, 1],
          [46, 0],
        ]) {
          await seek(percent);
          await expect(meter).toHaveAttribute("data-count", String(count));
        }
        await seek(38);
        await expect(meter).toHaveAccessibleName(
          /2 sniper shots left, next in 0.7 s/,
        );
      } else {
        const fill = () =>
          meter
            .locator("span")
            .evaluate((el) =>
              (el as HTMLElement).style.getPropertyValue("--fill"),
            );
        await expect(meter).toHaveAccessibleName("Blue Hunter, Net in 0.6 s");
        await seek(40);
        await expect(meter).toHaveAccessibleName("Blue Hunter, Net ready");
        await expect.poll(fill).toBe("100%");
        await seek(58);
        await expect(meter).toHaveAccessibleName("Blue Hunter, Net in 2.6 s");
        await expect.poll(fill).toBe("49%");
      }
      await page.screenshot({ path: info.outputPath("blue.png") });
      await page.locator("#replay-side").click();
      await expect(meter).toHaveAccessibleName(/^Red /);
      await expect(meter).toBeInViewport();
      await page.screenshot({ path: info.outputPath("red.png") });
      await seek(25);
      await expect(meter).toHaveCount(0);
      await seek(35);
      await expect(meter).toHaveCount(1);
      await expect(meter).toHaveAccessibleName(
        id === "hunter"
          ? "Red Hunter, Net in 0.6 s"
          : "Red Musketeer, 3 sniper shots left",
      );
      expect(errors).toEqual([]);
    },
  );

test("Hunter and timed Evolutions show their own details on a narrow screen", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        useLevels: true,
      }),
    ),
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  for (const [id, label, value] of [
    ["hunter", "Net cooldown", "5 s"],
    ["elite-barbarians", "Spear damage", "220"],
    ["goblin-drill", "Move at", "66% / 33% HP"],
    ["electro-giant", "First pulse", "2.5 s"],
  ]) {
    await page.locator(`[data-collection="${id}"]`).click();
    const cell = page.locator(`[data-card-stat="${label}"] b`);
    await expect(cell).toHaveCount(0);
    if (id === "hunter")
      await expect(page.locator('[data-card-stat="Full volley"] b')).toHaveText(
        "840",
      );
    await page.locator("#preview-evo").click();
    await expect(cell).toHaveText(value);
    await cell.scrollIntoViewIfNeeded();
    await expect(cell).toBeInViewport();
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    if (id === "hunter")
      await page
        .locator(".modal")
        .screenshot({ path: info.outputPath("hunter.png") });
    await page.locator("#card-back").click();
  }
});

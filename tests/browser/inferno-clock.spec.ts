import { CURRENT_RULES } from "../../src/game/match-pacing";
import { test, expect } from "@playwright/test";
import { expectedEffects } from "./native-assets";
import type { Replay } from "../../src/game/engine";

test("saved replays render a fresh Clone beam only under rules 62", async ({ page }) => {
  const replay: Replay = {
    version: 62,
    rulesFamily: "origin",
    mode: "classic",
    seed: 48,
    deck: ["clone", "inferno-dragon", "sparky", "guards", "giant", "golem", "night-witch", "knight"],
    enemyDeck: ["giant", "golem", "cannon", "x-bow", "tesla", "elixir-collector", "tombstone", "archers"],
    duration: 568,
    actions: [
      { tick: 255, team: "red", card: "golem", x: 4, y: 14 },
      { tick: 255, team: "blue", card: "inferno-dragon", x: 4, y: 24 },
      { tick: 525, team: "blue", card: "clone", x: 4, y: 20.5 },
    ],
  };
  await page.addInitScript(
    (recording) => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1,
      seenTutorial: true,
      sound: false,
      history: [62, 61].map((version) => ({
        id: version,
        date: "2026-10-22T12:00:00Z",
        mode: "classic",
        winner: "draw",
        crowns: [0, 0],
        replay: { ...recording, version },
      })),
    })),
    replay,
  );
  await page.goto("/");
  for (const [index, version, stage, beam] of [
    [0, 62, 0, "inferno_dragon_beam"],
    [1, 61, 2, "inferno_dragon_beam2"],
  ] as const) {
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator(`[data-replay="${index}"]`).click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    await page.getByRole("slider", { name: "Replay timeline" }).fill("100");
    await expect.poll(() => page.evaluate(() => {
      const state = (window as any).__arena.state;
      const copyId = state.cloneFilter.find((copy: { applied: boolean }) => copy.applied)?.id;
      const beams = state.infernoBeams as { id: number; stage: number; beam: string }[];
      return {
        version: state.rulesVersion,
        copy: beams.find((item) => item.id === copyId),
        original: beams.find((item) => item.id !== copyId),
      };
      // The first replay also downloads and decodes its artwork.
    }), { timeout: 30000 }).toMatchObject({
      version,
      copy: { stage, beam },
      original: { stage: 2, beam: "inferno_dragon_beam2" },
    });
    await page.locator("#replay-exit").click();
  }
});

for (const card of ["inferno-tower", "inferno-dragon"] as const)
  test(`${card} renders buff-adjusted clock stages on both teams`, async ({
    page,
  }, info) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/tests/fixtures/combat.html");
    await page.locator("#scenario").selectOption("inferno-clock");
    await page.locator("#attack-card").selectOption(card);
    await expect(page.locator("#status")).toContainText(
      `${expectedEffects} effects`,
      { timeout: 60000 },
    );
    const state = async () =>
      JSON.parse(
        (await page
          .locator("#destruction")
          .getAttribute("data-inferno-clock"))!,
      ) as {
        version: number;
        time: number;
        bodies: {
          id: number;
          card: string;
          team: string;
          mode: string;
          lock: { elapsed: number; stage: number };
        }[];
      };
    const beams = async () =>
      JSON.parse(
        (await page
          .locator("#destruction")
          .getAttribute("data-inferno-beams"))!,
      ) as {
        id: number;
        stage: number;
        beam: string;
      }[];
    const rates: Record<string, number> = {
      normal: 1,
      rage: 1.30,
      slow: 0.70,
      both: 0.90,
    };
    const clips =
      card === "inferno-tower"
        ? ["inferno_beam", "inferno_beam_stage2", "inferno_beam_stage3"]
        : [
            "inferno_dragon_beam",
            "inferno_dragon_beam1",
            "inferno_dragon_beam2",
          ];
    const check = async (seconds: number) => {
      const current = await state(),
        visual = await beams();
      expect(current.version).toBe(CURRENT_RULES);
      expect(current.time).toBe(seconds);
      expect(current.bodies).toHaveLength(8);
      expect(visual).toHaveLength(8);
      expect(new Set(current.bodies.map((body) => body.team)).size).toBe(2);
      for (const body of current.bodies) {
        const elapsed = seconds * rates[body.mode];
        const stage = elapsed >= 4 ? 2 : elapsed >= 2 ? 1 : 0;
        expect(body.lock.elapsed).toBeCloseTo(elapsed, 8);
        expect(body.lock.stage).toBe(stage);
        expect(visual.find((beam) => beam.id === body.id)).toMatchObject({
          stage,
          beam: clips[stage],
        });
      }
    };
    for (let second = 1; second <= 7; second++) {
      await page.locator("#second").click();
      await expect
        .poll(async () => (await state()).time, { timeout: 30000 })
        .toBe(second);
      await check(second);
      if (second === 2 || second === 4) {
        await page
          .locator("main")
          .screenshot({
            path: info.outputPath(`${card}-buffed-${second}s.png`),
          });
        const held = { state: await state(), beams: await beams() };
        await page.waitForTimeout(150);
        expect({ state: await state(), beams: await beams() }).toEqual(held);
      }
      if (second === 4) {
        await page.locator("#rebuild").click();
        await expect
          .poll(async () => (await beams()).length, { timeout: 30000 })
          .toBe(8);
        await check(second);
      }
    }
    expect(errors).toEqual([]);
  });

import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { CURRENT_RULES } from "../../src/game/match-pacing";
import type { Replay } from "../../src/game/engine";
let rules: typeof import("../../src/game/engine");
const archived = [
  "legacy-replay.json",
  "combat-v2-replay.json",
  "combat-v3-replay.json",
  "combat-v4-replay.json",
].map(
  (name) =>
    JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8")).replay as Replay,
);
archived.push({ ...archived[3], version: 5 });

// Record legal commands using the actual opening hand, costs and draw delay
// for each release. Reusing an unrelated deck's commands can silently skip plays.
function recording(version: Replay["version"], mode: Replay["mode"] = "classic"): Replay {
  if (version <= archived.length) return archived[version - 1];
  const start = new rules.Battle({ seed: 713, mode, ai: false }).exportReplay();
  const battle = new rules.Battle({ replay: { ...start, version, duration: 720 } });
  while (battle.tick < 720 && !battle.winner) {
    if (battle.tick % 90 === 0) {
      for (const team of ["blue", "red"] as const) {
        const player = battle.players[team];
        for (let slot = 0; slot < player.hand.length; slot++) {
          if (battle.play(team, slot, 4, team === "blue" ? 20 : 12).ok) break;
        }
      }
    }
    battle.step();
  }
  const replay = battle.exportReplay();
  for (const team of ["blue", "red"]) expect(replay.actions.some(a => a.team === team)).toBe(true);
  return replay;
}

// The battle log retains ten entries. Keep the short run focused on the
// original fixtures and the latest rule transition.
const versions = process.env.ARENA_REPLAY_SWEEP === "1"
  ? Array.from({ length: CURRENT_RULES }, (_, i) => i + 1)
  : [...archived.map(r => r.version), CURRENT_RULES - 1, CURRENT_RULES];
const cases: [Replay["version"], Replay["mode"]][] =
  versions.map(version => [version as Replay["version"], "classic"]);
for (const mode of ["triple", "ramp", "seven"] as const) cases.push([CURRENT_RULES, mode]);
const key = "browser-royale.profile.v1";
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena.state);
test.beforeAll(async ({}, info) => {
  const file = info.outputPath("replay-seeking-rules.mjs");
  await build({
    stdin: {
      contents: 'export { Battle, STEP } from "./src/game/engine.ts";',
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: file,
  });
  rules = await import(pathToFileURL(file).href);
});
for (let first = 0; first < cases.length; first += 10) {
  const batch = cases.slice(first, first + 10);
  for (const viewer of ["blue", "red"] as const)
    test(viewer + " seeks and resumes rules " + batch.map(([v, mode]) => mode === "classic" ? v : mode).join(", "), async ({ page }) => {
    test.setTimeout(240000);
    const fixtures = batch.map(([version, mode]) => recording(version, mode));
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(
      ({ key, fixtures, viewer }) => {
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            name: "Seek King",
            sound: false,
            music: false,
            seenTutorial: true,
            history: fixtures.map((replay, index) => ({
              id: index + 1,
              date: "2026-10-24T12:00:00.000Z",
              mode: replay.mode,
              winner: viewer === "red" ? "blue" : "red",
              crowns: viewer === "red" ? [3, 0] : [0, 3],
              opponent: `Rules ${replay.version}`,
              opponentType: "friend",
              replay: { ...replay, perspective: viewer },
            })),
          }),
        );
      },
      { key, fixtures, viewer },
    );
    await page.goto("/");
    await page.waitForFunction(() => !!(window as any).__arena);
    const before = await page.evaluate((key) => localStorage.getItem(key), key);
    function expected(replay: Replay, tick: number) {
      const source = new rules.Battle({ replay });
      while (source.tick < tick && !source.winner) source.step();
      if (source.tick >= replay.duration && !source.winner)
        source.finish("red", "Replay complete");
      const winner =
        source.winner && source.winner !== "draw" && viewer === "red"
          ? source.winner === "red"
            ? "blue"
            : "red"
          : source.winner;
      return {
        time: source.time,
        towers: source.entities.filter(e => e.kind === "tower").map(e => e.hp),
        winner,
        hand: source.players[viewer].hand,
        elixir: source.players[viewer].elixir,
        troops: source.entities.filter((entity) => entity.kind === "troop")
          .length,
        actions: source.actions.length,
      };
    }
    for (const [index, replay] of fixtures.entries()) {
      await page
        .getByRole("button", { name: "Battle log", exact: true })
        .click();
      await page.locator(`[data-replay="${index}"]`).click();
      await page
        .getByRole("button", { name: "Pause replay", exact: true })
        .click();
      const seek = page.getByRole("slider", { name: "Replay timeline" });
      for (const percent of [75, 25, 0, 100, 25]) {
        await seek.fill(String(percent));
        await expect(seek).not.toHaveAttribute("aria-busy", "true");
        const actual = await state(page),
          target = Math.floor((replay.duration * percent) / 100),
          wanted = expected(replay, target);
        expect(actual.rulesVersion).toBe(replay.version);
        expect(actual.units.filter((e: { card: string }) => e.card === "tower").map((e: { hp: number }) => e.hp))
          .toEqual(wanted.towers);
        expect(actual.paused).toBe(true);
        expect(actual.time).toBe(wanted.time);
        expect(actual.winner).toBe(wanted.winner);
        expect(actual.hand).toEqual(wanted.hand);
        expect(actual.elixir).toBeCloseTo(wanted.elixir, 9);
        expect(actual.troops).toBe(wanted.troops);
        expect(actual.actions).toBe(wanted.actions);
        expect(actual.enemyDeck).toEqual(
          viewer === "red" ? replay.deck : replay.enemyDeck,
        );
        await expect(page.locator("#replay-play")).toHaveAttribute(
          "aria-label",
          wanted.winner ? "Restart replay" : "Resume replay",
        );
      }
      const start = (await state(page)).time;
      await page
        .getByRole("button", { name: "Resume replay", exact: true })
        .click();
      await expect
        .poll(async () => (await state(page)).time)
        .toBeGreaterThan(start);
      await page
        .getByRole("button", { name: "Pause replay", exact: true })
        .click();
      const actual = await state(page),
        wanted = expected(replay, Math.round(actual.time / rules.STEP));
      expect(actual.hand).toEqual(wanted.hand);
      expect(actual.actions).toBe(wanted.actions);
      expect(actual.troops).toBe(wanted.troops);
      expect(actual.elixir).toBeCloseTo(wanted.elixir, 9);
      await page.locator("#replay-exit").click();
    }
    expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
      before,
    );
    expect(errors).toEqual([]);
  });
}

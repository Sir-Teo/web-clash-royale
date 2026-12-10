import { expectedEffects } from "./native-assets";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import {
  decodeAudioFiles,
  observeCombatAudio,
  playedCombatAudio,
  replaySeekValue,
} from "./audio-helpers";

const manifest = JSON.parse(
  readFileSync("reference/client/death-audio-manifest.json", "utf8"),
);
const files: string[] = manifest.audioFiles.map((file: { path: string }) =>
  file.path.replace(/^public/, ""),
);

test("all audible native death sounds decode in the browser", async ({
  page,
}, info) => {
  await page.goto("/");
  const audible = files.filter((path) => !path.endsWith("/dummy_01.ogg"));
  const decoded = await decodeAudioFiles(page, audible);
  expect(decoded).toHaveLength(audible.length);
  await info.attach("decoded-death-audio.json", {
    body: JSON.stringify(decoded, null, 2),
    contentType: "application/json",
  });
  expect(
    decoded.every(
      (sound) => Number.isFinite(sound.duration) && sound.duration > 0,
    ),
  ).toBe(true);
});

for (const perspective of ["blue", "red"] as const)
  test(`${perspective} replay deaths play native sounds and stay silent across pause, seek and mute`, async ({
    page,
  }, info) => {
    const rules = info.outputPath("death-rules.mjs");
    await build({
      stdin: {
        contents:
          'export { Battle } from "./src/game/engine.ts"; export { deathAudioPlan } from "./src/game/death-audio.ts";',
        resolveDir: process.cwd(),
      },
      bundle: true,
      platform: "node",
      format: "esm",
      outfile: rules,
    });
    const { Battle, deathAudioPlan } = (await import(
      pathToFileURL(rules).href
    )) as typeof import("../../src/game/engine") &
      typeof import("../../src/game/death-audio");
    const fixture = JSON.parse(
      readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"),
    );
    const replay = { ...fixture.replay, version: 5, perspective };
    const battle = new Battle({ replay });
    // Derive a real recorded death from canonical commands, without mutating game state.
    while (
      !battle.events.some((e) => e.type === "death" && e.card !== "tower") &&
      !battle.winner
    )
      battle.step();
    const death = battle.events.find(
      (e) => e.type === "death" && e.card !== "tower",
    )!;
    expect(death).toBeDefined();
    const cues = deathAudioPlan(
      death.card!,
      replay.seed ^ death.id,
      perspective === "red"
        ? death.team === "red"
          ? "blue"
          : "red"
        : death.team,
    );
    expect(cues.length).toBeGreaterThan(0);
    const expectedFiles = cues.map((cue) => `/assets/audio/${cue.file}.ogg`);
    await observeCombatAudio(page);
    await page.addInitScript(
      (saved) => {
        localStorage.setItem(
          "browser-royale.profile.v1",
          JSON.stringify(saved),
        );
      },
      {
        version: 1,
        sound: true,
        music: false,
        seenTutorial: true,
        battles: 1,
        history: [
          {
            id: 1,
            date: "2026-10-22T12:00:00.000Z",
            mode: replay.mode,
            winner: "red",
            crowns: [0, 3],
            replay,
          },
        ],
      },
    );
    await page.goto("/");
    await expect
      .poll(
        () => page.evaluate(() => (window as any).__arena?.state.loadedEffects),
        { timeout: 30000 },
      )
      .toBe(expectedEffects);
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator('[data-replay="0"]').click();
    await page
      .getByRole("button", { name: "Pause replay", exact: true })
      .click();
    const timeline = page.getByRole("slider", { name: "Replay timeline" });
    const before = Math.max(
      0,
      ((death.time * 30 - 45) / replay.duration) * 100,
    );
    await timeline.fill(replaySeekValue(before));
    // dummy_01 is shared by deployment and the Wizard death placeholder.
    // A filename's presence in the death manifest does not identify its trigger.
    const nativeCalls = async () =>
      (await playedCombatAudio(page, expectedFiles)).filter(
        (entry) =>
          entry.time >= death.time && entry.time <= death.time + 0.6,
      );
    const allCalls = async () =>
      (await playedCombatAudio(page)).map(
        ({ path, rate, volume, time }) => ({ path, rate, volume, time }),
      );
    expect(await nativeCalls()).toEqual([]);
    await page
      .getByRole("button", { name: "Resume replay", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await nativeCalls()).map((cue) => cue.path),
        { timeout: 15000 },
      )
      .toEqual(expectedFiles);
    await expect
      .poll(async () =>
        (await nativeCalls()).every((entry) => entry.outcome === "playing"),
      )
      .toBe(true);
    // Let the next recorded deployment play the shared placeholder before
    // pausing, reproducing the CI ordering that used to misclassify it.
    await expect
      .poll(
        async () =>
          (await allCalls()).some(
            (entry) =>
              entry.path === "/assets/audio/dummy_01.ogg" &&
              entry.time > death.time + 0.6,
          ),
        { timeout: 15000 },
      )
      .toBe(true);
    await page
      .getByRole("button", { name: "Pause replay", exact: true })
      .click();
    const played = await nativeCalls();
    expect(played).toHaveLength(cues.length);
    for (const [index, entry] of played.entries()) {
      expect(entry.rate).toBeCloseTo(cues[index].pitch);
      expect(entry.volume).toBeCloseTo(cues[index].volume);
      expect(entry.time).toBeGreaterThanOrEqual(death.time);
    }
    const pausedCalls = await allCalls();
    await page.waitForTimeout(250);
    expect(await allCalls()).toEqual(pausedCalls);
    await timeline.fill("90");
    expect(await allCalls()).toEqual(pausedCalls);
    await timeline.fill(replaySeekValue(before));
    await page
      .getByRole("button", { name: "Battle settings", exact: true })
      .click();
    await page.locator("label:has(#sound-setting)").click();
    await expect(page.locator("#sound-setting")).not.toBeChecked();
    await page
      .getByRole("button", { name: "Save settings", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Resume replay", exact: true })
      .click();
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.time), {
        timeout: 15000,
      })
      .toBeGreaterThan(death.time + 0.3);
    await page
      .getByRole("button", { name: "Pause replay", exact: true })
      .click();
    expect(await allCalls()).toEqual(pausedCalls);
  });

import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { expectedAnimations } from "./native-assets";

type Gameplay = {
  card(id: string): void;
  squadScene(close: boolean): void;
  squadClips: string[];
  impacts: { name: string; frame: number }[];
  match(index: number): void;
  advance(ticks: number): void;
  redraw(): void;
  project(x: number, y: number): { x: number; y: number };
  cards: string[];
  shots: { visible: boolean; sprites: { name: string; frame: number }[] }[];
  state: {
    ready: boolean;
    frames: number;
    time: number;
    tick: number;
    endTick: number;
    winner: string | null;
    actions: number;
    played: string[];
    failures: string[];
    loadedAnimations: number;
  };
};
declare global {
  interface Window {
    __gameplay: Gameplay;
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/fixtures/gameplay.html");
  await expect
    .poll(
      () =>
        page.evaluate(() => ({
          ready: window.__gameplay?.state.ready,
          loaded: window.__gameplay?.state.loadedAnimations,
        })),
      { timeout: 120_000 },
    )
    .toEqual({ ready: true, loaded: expectedAnimations });
});

test("native grass stays flat and visible on both halves of the battlefield", async ({
  page,
}) => {
  const image = await page.locator("canvas").screenshot();
  const points = await page.evaluate(() =>
    [10, 22].map((y) => window.__gameplay.project(9, y)),
  );
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (const point of points) {
    const offset = (Math.round(point.y) * info.width + Math.round(point.x)) * 3;
    const [red, green, blue] = data.subarray(offset, offset + 3);
    expect(
      green,
      `grass at ${JSON.stringify(point)}: ${[red, green, blue]}`,
    ).toBeGreaterThan(red * 1.05);
    expect(green).toBeGreaterThan(blue * 1.3);
  }
  expect(await page.evaluate(() => window.__gameplay.state.failures)).toEqual(
    [],
  );
});

test("deployment filters release their stretched transforms before the troop starts moving", async ({
  page,
}) => {
  await page.evaluate(() => {
    window.__gameplay.card("knight");
    window.__gameplay.advance(30);
  });
  expect(await page.evaluate(() => window.__gameplay.state.failures)).toEqual(
    [],
  );
});

test("both teams render distinct squad members and both attack modes", async ({ page }, info) => {
  for (const close of [false, true]) {
    const mode = close ? "melee" : "ranged";
    const clips = await page.evaluate(close => {
      const game = window.__gameplay;
      game.squadScene(close);
      game.advance(12);
      return game.squadClips;
    }, close);
    await page.locator("canvas").screenshot({ path: info.outputPath(mode + "-windup.png") });
    const names = ["normal", "strong", "light"].flatMap(member =>
      ["", "_red"].map(team => `three_musketeer_${member}${team}_attack${close ? 2 : 1}`));
    expect(clips.map(clip => clip?.slice(0, -2)).sort()).toEqual(names.sort());
    const result = await page.evaluate(() => {
      const game = window.__gameplay;
      for (let i = 0; i < 30 && game.impacts.length < 6; i++) game.advance(1);
      game.advance(1);
      return { impacts: game.impacts, failures: game.state.failures };
    });
    await page.locator("canvas").screenshot({ path: info.outputPath(mode + "-hit.png") });
    expect(result.failures).toEqual([]);
    expect(result.impacts.map(hit => hit.name)).toEqual(Array(6).fill(mode + "-hit"));
    expect(result.impacts.every(hit => hit.frame > 0)).toBe(true);
  }
});

test("both teams animate the Furnace projectile from the troop atlas", async ({ page }, info) => {
  const result = await page.evaluate(() => {
    const game = window.__gameplay;
    game.card("furnace");
    const visibleShots = () => game.shots.filter(shot =>
      shot.visible && shot.sprites[0]?.name === "furnace_rework_projectile_01");
    for (let i = 0; i < 240 && visibleShots().length < 2; i++) game.advance(1);
    const first = visibleShots().map(shot => shot.sprites[0].frame);
    game.advance(2);
    return { first, next: visibleShots().map(shot => shot.sprites[0].frame), failures: game.state.failures };
  });
  await page.locator("canvas").screenshot({ path: info.outputPath("furnace-flight.png") });
  expect(result.failures).toEqual([]);
  expect(result.first).toHaveLength(2);
  expect(result.next).toHaveLength(2);
  expect(result.next).not.toEqual(result.first);
});

test("renders every card for both teams through deployment and combat", async ({
  page,
}, info) => {
  test.skip(
    process.env.ARENA_VISUAL_SWEEP !== "1",
    "Opt-in all-card frame sweep",
  );
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cards = await page.evaluate(() => window.__gameplay.cards);
  for (const id of cards) {
    await page.evaluate((id) => window.__gameplay.card(id), id);
    for (const [phase, ticks] of [
      ["deploy", 15],
      ["moving", 75],
      ["combat", 360],
    ] as const) {
      await page.evaluate((ticks) => window.__gameplay.advance(ticks), ticks);
      await page
        .locator("canvas")
        .screenshot({ path: info.outputPath(`${id}-${phase}.png`) });
    }
    expect(
      await page.evaluate(() => window.__gameplay.state.failures),
      id,
    ).toEqual([]);
  }
  const state = await page.evaluate(() => window.__gameplay.state);
  expect(cards.filter((id) => !state.played.includes(id))).toEqual([]);
  expect(state.frames).toBeGreaterThan(cards.length * 400);
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify({
      project: info.project.name,
      cards: cards.length,
      frames: state.frames,
    }),
  );
});

test("renders complete AI matches frame by frame through victory", async ({
  page,
}, info) => {
  test.skip(
    process.env.ARENA_VISUAL_SWEEP !== "1",
    "Opt-in complete match frame sweep",
  );
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const index of [0, 7]) {
    await page.evaluate((index) => window.__gameplay.match(index), index);
    let state = await page.evaluate(() => window.__gameplay.state);
    while (!state.winner && state.tick < state.endTick) {
      const previousTick = state.tick;
      await page.evaluate(
        (ticks) => window.__gameplay.advance(ticks),
        Math.min(150, state.endTick - previousTick),
      );
      state = await page.evaluate(() => window.__gameplay.state);
      expect(state.tick).toBeGreaterThan(previousTick);
      await page
        .locator("canvas")
        .screenshot({
          path: info.outputPath(`match-${index}-${Math.round(state.time)}.png`),
        });
      expect(state.failures).toEqual([]);
    }
    expect(state.winner).toBeTruthy();
    expect(state.actions).toBeGreaterThan(10);
    console.log(
      JSON.stringify({
        project: info.project.name,
        match: index,
        time: state.time,
        winner: state.winner,
        frames: state.frames,
      }),
    );
  }
  expect(errors).toEqual([]);
});

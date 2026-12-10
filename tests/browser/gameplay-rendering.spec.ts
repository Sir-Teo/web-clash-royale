import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { expectedAnimations } from "./native-assets";

type Gameplay = {
  card(id: string): void;
  match(index: number): void;
  advance(ticks: number): void;
  redraw(): void;
  project(x: number, y: number): { x: number; y: number };
  cards: string[];
  state: {
    ready: boolean;
    frames: number;
    time: number;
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
    while (!state.winner && state.time < 241) {
      await page.evaluate(() => window.__gameplay.advance(150));
      state = await page.evaluate(() => window.__gameplay.state);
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

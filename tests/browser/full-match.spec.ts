import { expect, test } from "@playwright/test";
import { CARD_MAP, type CardId } from "../../src/game/cards";

test.use({
  video: process.env.ARENA_VISUAL_SWEEP === "1"
    ? { mode: "on", size: { width: 720, height: 900 } }
    : "off",
});

type MatchState = {
  intro: { blocking: boolean };
  selected: number;
  time: number;
  winner: string | null;
  reason: string;
  actions: number;
  hand: CardId[];
  handCosts: (number | null)[];
  elixir: number;
  lastPlayed: CardId | null;
  renderedFrames: number;
};

type MatchAudio = { mediaElementPlays: number; started: number };
type InputTiming = {
  kind: "card press" | "arena drop";
  queueMs: number;
  frameMs: number;
};

test("plays a real-time AI battle to its result and replays the ending", async ({
  page,
}, info) => {
  test.skip(
    process.env.ARENA_FULL_MATCH !== "1",
    "Opt-in real-time battle soak",
  );
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: true,
        music: false,
      }),
    );
    const stats: MatchAudio = { mediaElementPlays: 0, started: 0 };
    Object.defineProperty(window, "__matchAudio", { value: stats });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      stats.mediaElementPlays++;
      return play.call(this);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if (this.context.state === "running") stats.started++;
    };
  });
  const state = () =>
    page.evaluate(() => {
      const {
        intro,
        selected,
        time,
        winner,
        reason,
        actions,
        hand,
        handCosts,
        elixir,
        lastPlayed,
        renderedFrames,
      } = (window as Window & { __arena: { state: MatchState } }).__arena.state;
      return {
        intro,
        selected,
        time,
        winner,
        reason,
        actions,
        hand,
        handCosts,
        elixir,
        lastPlayed,
        renderedFrames,
      };
    });

  await page.goto("/");
  const battleButton = page.locator("#battle-button");
  if (info.project.use.hasTouch) await battleButton.tap();
  else await battleButton.click();
  await expect
    .poll(async () => (await state()).intro.blocking, {
      timeout: 60_000,
    })
    .toBe(false);
  const start = await state();
  const started = performance.now();
  const samples = await page.evaluateHandle(() => {
    const arena = (window as Window & { __arena: { renderedFrames: number } })
      .__arena;
    const frameGaps: number[] = [];
    const inputTimings: InputTiming[] = [];
    let pending: {
      kind: InputTiming["kind"];
      stamp: number;
      dispatched: number;
      frame: number;
    }[] = [];
    let last = performance.now();
    let rendered = arena.renderedFrames;
    let frame: number;
    const capture = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const kind = event.target.closest("#hand [data-slot]")
        ? "card press"
        : event.target.closest("#arena-canvas")
          ? "arena drop"
          : null;
      if (kind)
        pending.push({
          kind,
          stamp: event.timeStamp,
          dispatched: performance.now(),
          frame: arena.renderedFrames,
        });
    };
    document.addEventListener("pointerdown", capture, true);
    const sample = () => {
      const count = arena.renderedFrames;
      if (count !== rendered) {
        const now = performance.now();
        frameGaps.push(now - last);
        last = now;
        rendered = count;
        pending = pending.filter(({ kind, stamp, dispatched, frame }) => {
          if (frame === count) return true;
          inputTimings.push({
            kind,
            queueMs: dispatched - stamp,
            frameMs: now - stamp,
          });
          return false;
        });
      }
      frame = requestAnimationFrame(sample);
    };
    frame = requestAnimationFrame(sample);
    return {
      stop: () => {
        cancelAnimationFrame(frame);
        document.removeEventListener("pointerdown", capture, true);
        return { frameGaps, inputTimings };
      },
    };
  });
  let match = start;
  let attempts = 0;
  let deployments = 0;
  let nextPlay = start.time;
  let nextCapture = 0;
  while (!match.winner && performance.now() - started < 390_000) {
    const slot = match.handCosts.findIndex(
      (cost) => cost !== null && cost <= match.elixir,
    );
    if (slot >= 0 && match.time >= nextPlay) {
      const x = attempts++ % 2 ? 14 : 4;
      const id = match.hand[slot];
      const y = CARD_MAP[id].kind === "spell" ? 24 : 21;
      const point = await page.evaluate(
        ({ x, y }) =>
          (
            window as Window & {
              __arena: {
                project: (x: number, y: number) => { x: number; y: number };
              };
            }
          ).__arena.project(x, y),
        { x, y },
      );
      const card = page.locator(`#hand [data-slot="${slot}"]`);
      if (info.project.use.hasTouch) {
        const bounds = await card.boundingBox();
        if (bounds) {
          await page.touchscreen.tap(
            bounds.x + bounds.width / 2,
            bounds.y + bounds.height / 2,
          );
          await page.touchscreen.tap(point.x, point.y);
        }
      } else {
        await card.click({ timeout: 3000 });
        await page.mouse.click(point.x, point.y);
      }
      nextPlay = match.time + 2;
      const after = await state();
      if (
        after.selected === -1 &&
        after.lastPlayed === id &&
        after.actions > match.actions
      )
        deployments++;
    }
    // Space real player inputs out without changing the simulation clock.
    await page.waitForTimeout(450);
    match = await state();
    if (process.env.ARENA_VISUAL_SWEEP === "1" && match.time >= nextCapture) {
      await page.locator("#arena-canvas").screenshot({
        path: info.outputPath(`game-${Math.floor(match.time)}.png`),
      });
      nextCapture = match.time + 10;
    }
  }
  const { frameGaps: gaps, inputTimings } = await samples.evaluate((probe) =>
    probe.stop(),
  );
  await samples.dispose();
  const elapsed = (performance.now() - started) / 1000;
  gaps.sort((a, b) => a - b);
  const audio = await page.evaluate(
    () => (window as Window & { __matchAudio: MatchAudio }).__matchAudio,
  );
  const maxPressMs = Math.max(
    ...inputTimings
      .filter(({ kind }) => kind === "card press")
      .map(({ frameMs }) => frameMs),
  );
  const maxDropMs = Math.max(
    ...inputTimings
      .filter(({ kind }) => kind === "arena drop")
      .map(({ frameMs }) => frameMs),
  );
  console.log(
    JSON.stringify({
      project: info.project.name,
      winner: match.winner,
      reason: match.reason,
      attempts,
      deployments,
      gameSeconds: match.time,
      wallSeconds: Math.round(elapsed),
      renderedFps: (match.renderedFrames - start.renderedFrames) / elapsed,
      p95FrameGapMs: gaps[Math.floor(gaps.length * 0.95)],
      gapsOver100Ms: gaps.filter((gap) => gap > 100).length,
      maxFrameGapMs: gaps.at(-1),
      maxPressMs,
      maxDropMs,
      maxInputQueueMs: Math.max(...inputTimings.map(({ queueMs }) => queueMs)),
      audio,
    }),
  );
  expect(match.winner).toBeTruthy();
  expect(deployments).toBeGreaterThanOrEqual(4);
  expect(
    inputTimings.filter(({ kind }) => kind === "card press").length,
  ).toBeGreaterThanOrEqual(deployments);
  expect(
    inputTimings.filter(({ kind }) => kind === "arena drop").length,
  ).toBeGreaterThanOrEqual(deployments);
  expect(maxPressMs).toBeLessThan(1_000);
  expect(maxDropMs).toBeLessThan(1_000);
  expect(gaps.at(-1)).toBeLessThan(2_000);
  expect(audio.started).toBeGreaterThan(0);
  expect(audio.mediaElementPlays).toBe(0);
  await expect(page.locator(".result-score")).toBeVisible({ timeout: 20_000 });
  if (process.env.ARENA_VISUAL_SWEEP === "1")
    await page.screenshot({ path: info.outputPath("result.png") });
  const score = await page.locator(".result-score").textContent();
  await page.getByRole("button", { name: "Watch replay", exact: true }).click();
  await page.getByRole("slider", { name: "Replay timeline" }).press("End");
  await expect
    .poll(async () => {
      const { winner, reason, time } = await state();
      return { winner, reason, time };
    })
    .toEqual({ winner: match.winner, reason: match.reason, time: match.time });
  await page.locator("#replay-exit").click();
  await expect(page.locator(".result-score")).toHaveText(score ?? "");
  expect(errors).toEqual([]);
});

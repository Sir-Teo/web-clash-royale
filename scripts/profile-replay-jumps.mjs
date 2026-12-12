// Run against a production preview. An optional second URL enables paired
// comparisons with the order reversed on successive rounds.
import { chromium, devices } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const rounds = Number(process.env.ARENA_PROFILE_ROUNDS ?? 5);
const settle = process.env.ARENA_PROFILE_SETTLE === "1";
assert(
  Number.isInteger(rounds) && rounds > 0,
  "Choose a positive number of rounds",
);
const { replay } = JSON.parse(
  await readFile("tests/fixtures/combat-v2-replay.json", "utf8"),
);
const targets = {
  current: process.env.ARENA_PROFILE_URL ?? "http://127.0.0.1:5189",
};
if (process.env.ARENA_BASELINE_URL)
  targets.baseline = process.env.ARENA_BASELINE_URL;

const browser = await chromium.launch({
  args: [
    "--enable-webgl",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});

async function setup(url) {
  const page = await browser.newPage({
    ...devices["iPhone 13"],
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  await page.addInitScript((replay) => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        history: [
          {
            id: 1,
            date: "2026-10-22T12:00:00Z",
            mode: replay.mode,
            winner: "red",
            crowns: [0, 3],
            replay,
          },
        ],
      }),
    );
  }, replay);
  await page.goto(url);
  await page.waitForFunction(() => window.__arena?.renderedFrames > 1);
  return page;
}

async function jump(page) {
  await page.bringToFront();
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.evaluate(() => {
    // Starve speculative prefetch to reproduce a jump to an unprepared frame.
    window.requestIdleCallback = () => 1;
    document.querySelector('[data-replay="0"]').click();
    document.querySelector("#replay-play").click();
  });
  if (settle) {
    // Let the opening render and texture updates drain. Checkpoint preparation
    // stays disabled, so the simulation still has the full recording to run.
    await page.evaluate(async () => {
      const start = performance.now();
      let lastWork = start;
      let previous = window.__arena.renderedFrames;
      do {
        await new Promise(requestAnimationFrame);
        const { renderedFrames, frameLoopRunning } = window.__arena.state;
        if (frameLoopRunning || renderedFrames !== previous)
          lastWork = performance.now();
        previous = renderedFrames;
        if (performance.now() - start > 15000)
          throw new Error("Opening did not settle");
      } while (performance.now() - lastWork < 250);
    });
  }
  const result = await page.evaluate(async (duration) => {
    const api = window.__arena;
    const slider = document.querySelector("#replay-seek");
    if (!api.state.paused || api.time !== 0)
      throw new Error("Expected paused opening");
    slider.value = "100";
    const start = performance.now();
    const elapsed = () => Math.round((performance.now() - start) * 100) / 100;
    const timer = new Promise((resolve) =>
      setTimeout(
        () =>
          resolve({
            timerMs: elapsed(),
            timerBeforeDestination: api.time < duration / 30,
          }),
        0,
      ),
    );
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    const inputMs = elapsed();
    if (slider.hasAttribute("aria-busy")) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Seek timed out")),
          15000,
        );
        const observer = new MutationObserver(() => {
          if (slider.hasAttribute("aria-busy")) return;
          clearTimeout(timeout);
          observer.disconnect();
          resolve();
        });
        observer.observe(slider, {
          attributes: true,
          attributeFilter: ["aria-busy"],
        });
      });
    }
    const simulationMs = elapsed();
    const atCommit = api.renderedFrames;
    // A submitted draw is observable, unlike physical GPU scanout.
    while (api.renderedFrames === atCommit) {
      if (elapsed() > 15000) throw new Error("No destination frame submitted");
      await new Promise(requestAnimationFrame);
    }
    const drawMs = elapsed();
    const { time, actions, winner } = api.state;
    return {
      inputMs,
      simulationMs,
      drawMs,
      ...(await timer),
      time,
      actions,
      winner,
    };
  }, replay.duration);
  assert.equal(result.time, replay.duration / 30);
  assert.equal(result.actions, replay.actions.length);
  assert.equal(result.winner, "red");
  await page.locator("#replay-exit").click();
  return result;
}
function median(values) {
  const list = values.toSorted((a, b) => a - b);
  const halfway = Math.floor(list.length / 2);
  return (list[halfway] + list[Math.ceil(list.length / 2) - 1]) / 2;
}
const samples = {};
const summary = {};
try {
  const pages = {};
  for (const [name, url] of Object.entries(targets)) {
    pages[name] = await setup(url);
    samples[name] = [];
  }
  for (let round = 0; round < rounds; round++) {
    const keys = Object.keys(targets);
    if (round % 2) keys.reverse();
    for (const key of keys) samples[key].push(await jump(pages[key]));
  }
  for (const [name, data] of Object.entries(samples)) {
    summary[name] = Object.fromEntries(
      ["inputMs", "simulationMs", "drawMs", "timerMs"].map((field) => [
        field,
        median(data.map((r) => r[field])),
      ]),
    );
    summary[name].timersBeforeDestination = data.filter(
      (r) => r.timerBeforeDestination,
    ).length;
  }
  console.log(
    JSON.stringify(
      {
        rounds,
        settle,
        browser: browser.version(),
        ticks: replay.duration,
        summary,
        samples,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

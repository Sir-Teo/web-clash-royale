// Start Vite/preview on 5188; this probe also runs against an earlier build.
import { chromium } from "playwright";
import sharp from "sharp";
const types = process.argv.includes("--types");
const inspect = process.argv.includes("--inspect");
const cycles = process.argv.includes("--cycles");
if (Number(types) + Number(inspect) + Number(cycles) > 1)
  throw new Error("Choose --types, --inspect or --cycles");
const searches = ["g", "go", "gob", "goblin", ""];
const wholeDialog = types || inspect;

const browser = await chromium.launch({
  args: [
    "--enable-webgl",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 700 },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
      }),
    ),
  );
  const url = process.env.ARENA_PROFILE_URL ?? "http://127.0.0.1:5188/";
  await page.goto(url);
  await page.waitForFunction(
    () => window.__arena && !window.__arena.state.renderPending,
    null,
    { timeout: 90000 },
  );
  await page.locator('[data-nav="cards"]').click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        "#collection-grid [data-native-card].native-card-ready",
      ).length === window.__arena.state.loadedCards &&
      window.__arena.state.loadedCards > 0,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#card-search").focus();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  const scroll = await page.locator(".modal").evaluate((el) => el.scrollTop);
  const pixels = () =>
    page.locator(".modal").screenshot({ animations: "disabled" });
  const beforePixels = inspect ? null : await pixels();
  // Warm the exact same retained rows for every sample. Force layout after
  // each input so the browser cannot collapse all five changes into one.
  const layout = cycles ? await page.evaluate(queries => {
    const grid = document.querySelector("#collection-grid");
    const input = document.querySelector("#card-search");
    const samples = [];
    for (let i = 0; i < 18; i++) {
      const start = performance.now();
      for (const query of queries) {
        input.value = query;
        input.dispatchEvent(new Event("input"));
        void grid.offsetHeight;
      }
      if (i >= 3) samples.push(performance.now() - start);
    }
    return { medianMs: samples.slice().sort((a, b) => a - b)[7], samples };
  }, searches) : undefined;
  const initial = await page.evaluate((wholeDialog) => {
    const grid = document.querySelector("#collection-grid");
    const refs = [...grid.querySelectorAll("[data-native-card]")].map(
      (card) => ({
        id: card.dataset.nativeCard,
        card,
        svg: card.querySelector(".native-card-art > svg"),
      }),
    );
    const metrics = {
      artRebuilds: 0,
      gridMutations: 0,
      dialogRebuilds: 0,
      otherMutations: 0,
    };
    const collect = (records) => {
      for (const r of records) {
        if (
          r.type === "childList" &&
          r.target.matches?.(".native-card-art") &&
          (!wholeDialog || r.target.closest("#collection-grid"))
        )
          metrics.artRebuilds++;
        else if (r.type === "childList" && r.target.id === "collection-grid")
          metrics.gridMutations++;
        else if (r.type === "childList" && r.target.id === "modal-root")
          metrics.dialogRebuilds++;
        else metrics.otherMutations++;
      }
    };
    const observer = new MutationObserver(collect);
    observer.observe(
      wholeDialog ? document.querySelector("#modal-root") : grid,
      {
        subtree: true,
        childList: true,
        attributes: true,
      },
    );
    window.__collectionProbe = { grid, refs, metrics, observer, collect };
    return {
      cards: refs.length,
      nodes: grid.querySelectorAll("*").length,
      frames: window.__arena.state.renderedFrames,
    };
  }, wholeDialog);
  const inputs = [];
  const started = performance.now();
  if (inspect) {
    const start = performance.now();
    await page.locator('[data-collection="musketeer"]').click();
    await page
      .getByRole("button", { name: "Back to collection", exact: true })
      .click();
    inputs.push({
      card: "musketeer",
      elapsedMs: performance.now() - start,
      count: await page.locator("#collection-grid [data-collection]").count(),
    });
  } else
    for (const value of types
      ? ["troop", "spell", "building", "all"]
      : searches) {
      const start = performance.now();
      if (types) await page.locator(`[data-filter="${value}"]`).click();
      else await page.locator("#card-search").fill(value);
      inputs.push({
        [types ? "type" : "search"]: value,
        elapsedMs: performance.now() - start,
        count: await page.locator("#collection-grid [data-collection]").count(),
      });
    }
  const elapsedMs = performance.now() - started;
  const final = await page.evaluate((inspect) => {
    const p = window.__collectionProbe;
    const grid = document.querySelector("#collection-grid");
    p.collect(p.observer.takeRecords());
    p.observer.disconnect();
    const retained = p.refs.filter(
      (ref) =>
        grid.querySelector(`[data-native-card="${ref.id}"]`) === ref.card,
    );
    return {
      ...p.metrics,
      retainedCards: retained.length,
      retainedSvg: retained.filter(
        (ref) => ref.card.querySelector(".native-card-art > svg") === ref.svg,
      ).length,
      cards: grid.querySelectorAll("[data-collection]").length,
      nodes: grid.querySelectorAll("*").length,
      frames: window.__arena.state.renderedFrames,
      ...(inspect
        ? {
            focusedCard:
              document.activeElement?.getAttribute("data-collection"),
            scrollTop: document.querySelector(".modal").scrollTop,
          }
        : {}),
    };
  }, inspect);
  if (!inspect) {
    await page.locator("#card-search").focus();
    await page.mouse.move(0, 0);
    await page
      .locator(".modal")
      .evaluate((el, scroll) => (el.scrollTop = scroll), scroll);
    await page.waitForTimeout(180);
  }
  const afterPixels = inspect ? null : await pixels();
  if (errors.length) throw new Error(errors.join("\n"));
  let comparison;
  if (beforePixels && afterPixels) {
    const [before, after] = await Promise.all(
      [beforePixels, afterPixels].map(png => sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })),
    );
    if (before.info.width !== after.info.width || before.info.height !== after.info.height)
      throw new Error("Collection dialog resized after restoring filters");
    let maxChannelDelta = 0;
    let changedPixels = 0;
    for (let i = 0; i < before.data.length; i += 4) {
      let delta = 0;
      for (let c = i; c < i + 4; c++)
        delta = Math.max(delta, Math.abs(before.data[c] - after.data[c]));
      if (delta) changedPixels++;
      maxChannelDelta = Math.max(maxChannelDelta, delta);
    }
    comparison = { sameModalPixels: changedPixels === 0, changedPixels, maxChannelDelta };
  }
  console.log(
    JSON.stringify(
      {
        url,
        mode: inspect ? "inspection" : types ? "type-filters" : "search",
        elapsedMs,
        layout,
        inputs,
        initial,
        final,
        ...comparison,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

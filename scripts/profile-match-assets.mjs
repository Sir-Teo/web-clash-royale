// Compare cold page loads without counting the separate offline service worker install.
import { chromium, devices } from "playwright";
import { strict as assert } from "node:assert";

const browser = await chromium.launch({
  args: ["--enable-webgl", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const results = [];
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      ...(mobile ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } }),
      serviceWorkers: "block",
    });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      performance.setResourceTimingBufferSize(4096);
      localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
        version: 1, seenTutorial: true, sound: false, music: false,
      }));
    });
    await page.goto(process.env.ARENA_PROFILE_URL ?? "http://127.0.0.1:5188/");
    for (const screen of ["lobby", "battle"]) {
      if (screen === "battle")
        await page.evaluate(() => {
          const random = Math.random;
          // Use the same solo opponent across builds.
          Math.random = () => 42 / 2147483646;
          try { document.querySelector("#battle-button").click(); }
          finally { Math.random = random; }
        });
      await page.waitForFunction(screen => {
        const state = window.__arena?.state;
        return state?.screen === screen && state.renderPending === false;
      }, screen, { timeout: 60000 });
      const report = await page.evaluate(() => {
        const s = window.__arena.state;
        const resources = performance.getEntriesByType("resource")
          .filter(entry => /\/assets\/(animations|buildings)\//.test(entry.name));
        return {
          screen: s.screen, seed: s.seed, opponent: s.enemyDeck,
          sprites: s.loadedAnimations, buildings: s.loadedBuildings,
          requests: resources.length,
          encodedBytes: resources.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
          files: resources.map(e => e.name.split("/assets/").pop()).sort(),
        };
      });
      if (screen === "battle") assert.equal(report.seed, 43);
      assert(report.sprites && report.buildings && report.encodedBytes);
      results.push({ mobile, ...report });
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}

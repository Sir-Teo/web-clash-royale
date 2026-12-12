// Use a production preview on 5189. Count HTTP response bodies before the
// browser decompresses them, including worker requests on the same origin.
import { chromium, devices } from "playwright";
import { createServer, get } from "node:http";
import { once } from "node:events";
import { strict as assert } from "node:assert";

const requests = [];
const retry = process.argv.includes("--retry");
let corruptAsset = false;
const proxy = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:5189");
  if (url.origin !== "http://127.0.0.1:5189") return res.writeHead(400).end();
  // A mixed release can return 200 and still contain the wrong asset.
  if (corruptAsset && url.pathname === "/assets/ui/manifest.json") {
    res.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    });
    return res.end("{}");
  }
  const row = {
    path: url.pathname,
    versioned: url.searchParams.has("v"),
    bytes: 0,
  };
  requests.push(row);
  get(url, { headers: req.headers }, (response) => {
    res.writeHead(response.statusCode, response.headers);
    response.on("data", (chunk) => (row.bytes += chunk.length));
    response.on("end", () => (row.end = performance.now()));
    response.pipe(res);
  }).on("error", () => res.writeHead(502).end());
});
proxy.listen(0, "127.0.0.1");
await once(proxy, "listening");
const root = "http://127.0.0.1:" + proxy.address().port;
const browser = await chromium.launch({
  args: [
    "--enable-webgl",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
const summarize = (rows) => ({
  requests: rows.length,
  bytes: rows.reduce((sum, r) => sum + r.bytes, 0),
});
try {
  const battleOnly = process.argv.includes("--battle-only");
  for (const mode of retry
    ? ["lobby"]
    : battleOnly
      ? ["battle"]
      : ["battle", "lobby"]) {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    const page = await context.newPage();
    if (process.argv.includes("--no-aa"))
      await page.addInitScript(() => {
        localStorage.setItem("browser-royale.edges", "off");
      });
    await page.addInitScript(() => {
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          sound: false,
          music: false,
          seenTutorial: true,
        }),
      );
    });
    requests.length = 0;
    const start = performance.now();
    const sample = (stage, at = performance.now()) => {
      console.log(
        JSON.stringify({
          mode,
          stage,
          ms: Math.round(at - start),
          ...summarize(requests.filter((r) => r.end <= at)),
        }),
      );
    };
    await page.goto(root, { waitUntil: "domcontentloaded" });
    await page.locator("#battle-button").waitFor();
    sample("button visible");
    if (mode === "battle") {
      await page.locator("#battle-button").click();
      await page.waitForFunction(
        () =>
          window.__arena.state.screen === "battle" &&
          !window.__arena.state.intro.blocking,
      );
      const { index, point } = await page.evaluate(() => {
        const s = window.__arena.state;
        const index = s.hand.findIndex(
          (card, i) =>
            s.handCosts[i] <= s.elixir &&
            !["arrows", "fireball", "zap"].includes(card),
        );
        return { index, point: window.__arena.project(4, 21) };
      });
      assert.ok(index >= 0);
      await page.locator('[data-slot="' + index + '"]').click();
      await page.evaluate(() => {
        document.querySelector("#arena-canvas").addEventListener(
          "pointerdown",
          (event) => {
            const from = event.timeStamp;
            window.__inputQueueMs = performance.now() - from;
            document.addEventListener(
              "pointerdown",
              () => {
                window.__afterInputMs = performance.now() - from;
              },
              { once: true },
            );
            const frames = window.__arena.renderedFrames;
            const inspect = () => {
              if (
                window.__arena.renderedFrames === frames ||
                !window.__arena.state.lastPlayed
              )
                return requestAnimationFrame(inspect);
              window.__deploymentDelay = performance.now() - from;
            };
            requestAnimationFrame(inspect);
          },
          { capture: true, once: true },
        );
      });
      await page.mouse.click(point.x, point.y);
      await page.waitForFunction(() => window.__deploymentDelay !== undefined);
      sample("first deployment");
      console.log(
        JSON.stringify(
          await page.evaluate(() => ({
            inputToObservedRenderMs: window.__deploymentDelay,
            inputQueueMs: window.__inputQueueMs,
            throughInputHandlerMs: window.__afterInputMs,
            ratio: window.__arena.state.renderPixelRatio,
            atlasBytes: window.__arena.state.atlasBytes,
          })),
        ),
      );
      await page.waitForFunction(() => !window.__arena.state.renderPending);
      sample("art settled");
    } else {
      for (const seconds of retry ? [5] : [10, 30]) {
        const at = start + seconds * 1000;
        await page.waitForTimeout(Math.max(0, at - performance.now()));
        sample("idle", at);
      }
      assert.equal(
        requests.some((r) => r.versioned),
        false,
      );
      await page
        .getByRole("button", { name: "Battle settings", exact: true })
        .click();
      const beforeInstall = requests.length;
      corruptAsset = retry;
      await page.locator("#offline-download").click();
      if (retry) {
        const retryButton = page.getByRole("button", {
          name: /Download failed.*Retry/,
        });
        await retryButton.waitFor({ timeout: 120000 });
        assert.ok(
          await page.evaluate(() => !navigator.serviceWorker.controller),
        );
        sample("mismatched release rejected");
        corruptAsset = false;
        await retryButton.click();
      }
      await page.waitForFunction(
        () => navigator.serviceWorker.controller !== null,
        null,
        { timeout: 120000 },
      );
      sample("offline ready");
      const installer = requests.slice(beforeInstall);
      const paths = new Set(
        installer.filter((r) => r.bytes).map((r) => r.path),
      );
      const overlap = requests
        .slice(0, beforeInstall)
        .filter((r) => paths.has(r.path) && r.bytes);
      console.log(
        JSON.stringify({
          installer: summarize(installer),
          duplicatePaths: summarize(overlap),
        }),
      );
      if (overlap.length && process.env.ARENA_TRACE)
        console.log(overlap.map((r) => [r.path, r.bytes]));
      assert.equal(
        overlap.length,
        0,
        "Lobby assets were transferred twice on the local preview",
      );
      await context.setOffline(true);
      await page.reload();
      await page.locator("#battle-button").click();
      await page.waitForFunction(
        () =>
          window.__arena.state.screen === "battle" &&
          window.__arena.state.actions > 0,
      );
      console.log("Offline solo play verified");
    }
    await context.close();
  }
} finally {
  await browser.close();
  proxy.closeAllConnections();
  proxy.close();
}

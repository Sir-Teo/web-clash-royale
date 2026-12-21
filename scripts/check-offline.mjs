import { chromium, devices } from "playwright";
import { build } from "esbuild";
import { access, readFile } from "node:fs/promises";
import scenery from "../src/render/scenery-assets.json" with { type: "json" };
// Compare the cached app against the source rules, independently of the
// running page. Bundle the TypeScript module for Node 22.12 compatibility.
const { outputFiles } = await build({
  stdin: {
    contents: `export { CURRENT_RULES } from "./src/game/match-pacing";
               export { STARTER_DECK, CARDS } from "./src/game/cards";`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const { CURRENT_RULES, STARTER_DECK, CARDS } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
);
const siteBase = process.env.VITE_BASE_PATH || "/";
if (!siteBase.startsWith("/") || !siteBase.endsWith("/"))
  throw new Error("VITE_BASE_PATH must start and end with /");
const gameUrl = new URL(
  process.env.ARENA_BASE_URL || new URL(siteBase, "http://127.0.0.1:5189").href,
);
if (!gameUrl.pathname.endsWith("/")) gameUrl.pathname += "/";

const packageAudio = JSON.parse(
  await readFile("reference/client/apk-audio-manifest.json", "utf8"),
);
const unitAudio = JSON.parse(
  await readFile("reference/client/apk-unit-audio.json", "utf8"),
);
const deathAudioManifest = JSON.parse(
  await readFile("reference/client/death-audio-manifest.json", "utf8"),
);
const combatAudioManifest = JSON.parse(
  await readFile("reference/client/combat-audio-manifest.json", "utf8"),
);
const assetManifest = JSON.parse(
  await readFile("public/assets/manifest.json", "utf8"),
);
const projectileArt = Object.keys(JSON.parse(await readFile("reference/client/apk-magic-arrows.json","utf8")));
projectileArt.push(...Object.keys(JSON.parse(await readFile("reference/client/apk-mounted-art.json","utf8"))));
const extraSpells = JSON.parse(await readFile('public/assets/effects/apk-spells.json','utf8'));
const expectedEffects = JSON.parse(
  await readFile("public/assets/effects/manifest.json", "utf8"),
).clips + projectileArt.length + Object.keys(extraSpells.clips).length;
// Verify every lazy match asset, including replay-only models, without
// constructing an entire roster of WebGL materials on the lobby screen.
const offlineMatchArt = new Set();
offlineMatchArt.add(new URL("assets/ui/cards/crystals.png",gameUrl).href);
for (const rarity of Object.keys(JSON.parse(await readFile("reference/client/apk-wild-cards.json","utf8"))))
  offlineMatchArt.add(new URL(`assets/ui/cards/wild-${rarity.toLowerCase()}.png`,gameUrl).href);
for (const file of ["apk-spells.json",...extraSpells.textures.map(t=>t.file)])
  offlineMatchArt.add(new URL(`assets/effects/${file}`,gameUrl).href);
for (const clip of projectileArt)
  offlineMatchArt.add(new URL(`assets/effects/${clip}.png`,gameUrl).href);
for (const card of ["heal", "furnace", "three-musketeers"])
  offlineMatchArt.add(new URL(`assets/ui/cards/portrait-${card}.webp`, gameUrl).href);
for (const dir of ["animations", "buildings"]) {
  const root = `assets/${dir}/`;
  const manifest = JSON.parse(await readFile(`public/${root}manifest.json`, "utf8"));
  for (const { id, textures } of manifest.files) {
    offlineMatchArt.add(new URL(`${root}${id}.json`, gameUrl).href);
    for (const { file } of textures)
      offlineMatchArt.add(new URL(root + file, gameUrl).href);
  }
}
for (const id of [
  ...JSON.parse(await readFile("src/render/apk-form-units.json", "utf8")),
  ...Object.keys(JSON.parse(await readFile("reference/client/apk-hero-units.json", "utf8"))),
]) {
  offlineMatchArt.add(new URL(`assets/animations/${id}.json`, gameUrl).href);
  offlineMatchArt.add(new URL(`assets/animations/${id}-0.webp`, gameUrl).href);
}
offlineMatchArt.add(new URL("assets/ui/abilities/warp-target.png",gameUrl).href);
const heroes = JSON.parse(await readFile("src/game/apk-heroes.json", "utf8"));
const champions = JSON.parse(await readFile("src/game/apk-champions.json", "utf8"));
for (const id of [...Object.keys(champions), ...Object.keys(heroes)])
  offlineMatchArt.add(new URL(`assets/ui/abilities/${id}.png`, gameUrl).href);
const evolutions = JSON.parse(await readFile("src/game/apk-evolutions.json", "utf8"));
for (const [form, cards] of [["hero", heroes], ["evo", evolutions.cycles]]) {
  for (const id of Object.keys(cards))
    offlineMatchArt.add(new URL(`assets/ui/cards/portrait-${form}-${id}.webp`, gameUrl).href);
}
for (const chest of ["wooden", "silver", "star", "tower"]) {
  offlineMatchArt.add(new URL(`assets/chests/cycle-${chest}.png`, gameUrl).href);
  offlineMatchArt.add(new URL(`assets/chests/open-${chest}.webp`, gameUrl).href);
}
// A phone installs resized copies in place of the oversized sheets.
const phone = process.env.ARENA_PHONE === "1";
const otherResolution = [];
for (const href of [...offlineMatchArt]) {
  const path = href.slice(gameUrl.href.length).replace(/^assets\//, "assets/phone/");
  if (!(await access("dist/" + path).then(() => true, () => false))) continue;
  const resized = new URL(path, gameUrl).href;
  if (phone) {
    offlineMatchArt.delete(href);
    offlineMatchArt.add(resized);
  }
  otherResolution.push(phone ? href : resized);
}
if (!otherResolution.length) throw new Error("Resized phone sheets are missing");
const cardIds = Object.keys(
  JSON.parse(await readFile("public/assets/ui/cards/cards.json", "utf8"))
    .portraits,
);
const expectedCards = CARDS.length;
for (const { portrait } of CARDS) {
  if (portrait)
    offlineMatchArt.add(new URL(`assets/ui/cards/portrait-${portrait}.webp`, gameUrl).href);
}
for (const id of cardIds)
  offlineMatchArt.add(new URL("assets/cards/" + id + ".webp", gameUrl).href);
const expectedHealth = Object.keys(
  JSON.parse(await readFile("public/assets/ui/health/health.json", "utf8"))
    .clips,
).length;
const sceneryLayout = JSON.parse(
  await readFile(`public/assets/scenery/${scenery.layout}`, "utf8"),
);
const offlineArtwork = [
  ...Array.from({ length: 32 }, (_, i) => `assets/ladder/arena${i + 1}.png`),
  "assets/characters/knight.png",
  ...[
    scenery.floor,
    ...Object.keys(scenery.fallbacks).map((id) => `${id}.png`),
    ...sceneryLayout.map(({ file }) => file),
  ].map((file) => `assets/scenery/${file.replace(/\.png$/, ".webp")}`),
].map((path) => new URL(path, gameUrl).href);
const nativeAudioPaths = [
  ...new Set([
    ...[
      ...deathAudioManifest.audioFiles,
      ...combatAudioManifest.audioFiles,
    ].map((file) => file.path.replace(/^public/, "")),
    ...Object.keys({ ...packageAudio.samples, ...unitAudio.samples }).map(file => `/assets/audio/${file}.ogg`),
    ...assetManifest.files
      .filter((file) => file.source.startsWith("music/"))
      .map((file) => `/assets/${file.path}`),
  ]),
].map((path) => new URL(path.replace(/^\//, ""), gameUrl).href);
const browser = await chromium.launch({
  args: [
    "--enable-webgl",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const context = await browser.newContext(phone ? {
    ...devices["iPhone 13"], deviceScaleFactor: 1,
  } : {
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  // Check offline correctness with a cold asset cache on a busy test host.
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  const misplaced = new Set();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.origin === gameUrl.origin &&
      !url.pathname.startsWith(gameUrl.pathname)
    )
      misplaced.add(url.pathname);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error("Browser:", m.text());
  });
  page.on("requestfailed", (r) =>
    console.error("Failed:", r.url(), r.failure()?.errorText),
  );
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(gameUrl.href);

  await page.waitForFunction(() => !!window.__arena);
  await page.getByRole("button", { name: "Battle settings", exact: true }).click();
  await page.locator("#offline-download").click();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 120000 });
  const scope = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistration())?.scope,
  );
  if (scope !== gameUrl.href)
    throw new Error(`Expected worker scope ${gameUrl.href}, received ${scope}`);
  // The default lobby streams match assets on demand. Load every cached atlas
  // on the offline reload so the complete artwork checks below can run.
  await page.evaluate(() => localStorage.setItem("browser-royale.artwork", "all"));
  await context.setOffline(true);
  await page.reload();
  // Launch the cached module graph, including any chunks shared with the page.
  // Merely finding the worker entry in CacheStorage misses broken imports.
  await page.evaluate(async ({ deck, rules }) => {
    const names = await caches.keys();
    for (const name of names) {
      if (!name.startsWith("browser-royale-")) continue;
      const cache = await caches.open(name);
      const script = (await cache.keys()).find(request =>
        /\/assets\/peer-host-worker-[^/]+\.js$/.test(new URL(request.url).pathname));
      if (!script) continue;
      const worker = new Worker(script.url, { type: "module" });
      const player = { name: "Offline", deck };
      const id = "1234567890abcdef12345678";
      let timeout;
      try {
        await new Promise((resolve, reject) => {
          timeout = setTimeout(() => reject(new Error("Timed out starting the offline host")), 15000);
          worker.onerror = event => reject(new Error(event.message || "Offline host failed to load"));
          worker.onmessage = ({ data: { team, message } }) => {
            if (team !== "blue" || message.type !== "state") return;
            if (message.state.deploymentVersion !== rules || !message.state.entities.length)
              reject(new Error("Offline host did not start the current battle rules"));
            else resolve();
          };
          worker.postMessage({ type: "init", id, mode: "classic", player, seed: 42 });
          worker.postMessage({ type: "join", player });
          for (const team of ["blue", "red"])
            worker.postMessage({ type: "command", team,
              message: { type: "ready", matchId: id + ":1", ready: true } });
        });
      } finally {
        clearTimeout(timeout);
        worker.terminate();
      }
      return;
    }
    throw new Error("Browser match worker is missing from the offline cache");
  }, { deck: STARTER_DECK, rules: CURRENT_RULES });
  await page.evaluate(async () => {
    for (const family of ["Clash Text", "Clash Title"]) {
      const faces = await document.fonts.load(`16px "${family}"`);
      if (!faces.some(face => face.status === "loaded"))
        throw new Error(`Missing offline font: ${family}`);
    }
  });
  const missingArtwork = await page.evaluate(async (paths) => {
    const missing = await Promise.all(paths.map(async (path) => {
      try {
        const response = await fetch(path);
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/"))
          return path;
      } catch {
        return path;
      }
    }));
    return missing.filter(Boolean);
  }, offlineArtwork);
  if (missingArtwork.length)
    throw new Error(`Missing offline artwork: ${missingArtwork.join(", ")}`);
  const invalidArt = await page.evaluate(async paths => {
    const missing = [];
    for (let i = 0; i < paths.length; i += 8) {
      await Promise.all(paths.slice(i, i + 8).map(async path => {
        try {
          const response = await fetch(path);
          if (!response.ok) throw new Error();
          if (path.endsWith(".json")) {
            const data = await response.json();
            if (!data.frames.length || !data.textures.length) throw new Error();
          } else {
            const bitmap = await createImageBitmap(await response.blob());
            bitmap.close();
          }
        } catch {
          missing.push(path);
        }
      }));
    }
    return missing;
  }, [...offlineMatchArt]);
  if (invalidArt.length)
    throw new Error(`Invalid offline match art: ${invalidArt.join(", ")}`);
  const archiveCached = await page.evaluate(async () => {
    const urls = await Promise.all(
      (await caches.keys()).filter((name) => name.startsWith("browser-royale-"))
        .map(async (name) => (await caches.open(name)).keys()),
    );
    return urls.flat().some(({ url }) =>
      /\/assets\/(?:sprites\/|cards\/[^/]+\.png$|scenery\/[^/]+\.png$)/.test(
        new URL(url).pathname,
      ),
    );
  });
  const duplicates = await page.evaluate(async (paths) => {
    const cached = new Set();
    for (const name of await caches.keys())
      for (const { url } of await (await caches.open(name)).keys()) cached.add(url.split("?")[0]);
    return paths.filter((path) => cached.has(path));
  }, otherResolution);
  if (duplicates.length)
    throw new Error("Both sheet resolutions were cached: " + duplicates.join(", "));
  if (archiveCached) throw new Error("Reference-only artwork was precached");
  const phoneInstall = await page.evaluate(async () => {
    const manifestLink = document.querySelector('link[rel="manifest"]');
    const touchLink = document.querySelector('link[rel="apple-touch-icon"]');
    if (!manifestLink || !touchLink) return false;
    const response = await fetch(manifestLink.href);
    if (!response.ok) return false;
    const manifest = await response.json();
    const basePath = new URL(".", manifestLink.href).pathname;
    if (
      manifest.display !== "standalone" ||
      new URL(manifest.start_url, manifestLink.href).pathname !== basePath ||
      new URL(manifest.scope, manifestLink.href).pathname !== basePath ||
      manifest.icons?.length !== 3 ||
      !manifest.icons.some((icon) => icon.purpose === "maskable")
    )
      return false;
    const paths = [
      ...manifest.icons.map(
        (icon) => new URL(icon.src, manifestLink.href).href,
      ),
      touchLink.href,
    ];
    return (
      await Promise.all(
        paths.map(async (path) => {
          const icon = await fetch(path);
          if (
            !icon.ok ||
            !icon.headers.get("content-type")?.includes("image/png")
          )
            return false;
          const bitmap = await createImageBitmap(await icon.blob());
          const valid = bitmap.width >= 180 && bitmap.height === bitmap.width;
          bitmap.close();
          return valid;
        }),
      )
    ).every(Boolean);
  });
  if (!phoneInstall)
    throw new Error("Phone install manifest or icons are unavailable offline");
  const offlineNativeAudio = await page.evaluate(async (paths) => {
    return Promise.all(
      paths.map(async (path) => {
        const response = await fetch(path);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return (
          response.ok && String.fromCharCode(...bytes.slice(0, 4)) === "OggS"
        );
      }),
    );
  }, nativeAudioPaths);

  if (!offlineNativeAudio.every(Boolean))
    throw new Error(
      "Native combat/death audio or battle music is missing from the offline cache",
    );
  await page.waitForFunction(
    ({ cards, health }) =>
      window.__arena?.state.matchArt.coreReady &&
      window.__arena.state.matchArt.missingAnimations.length === 0 &&
      window.__arena.state.matchArt.missingBuildings.length === 0 &&
      window.__arena?.state.loadedAnnouncements === 5 &&
      window.__arena?.state.loadedIntros === 2 &&
      window.__arena?.state.loadedElixir === 8 &&
      window.__arena?.state.loadedCards === cards &&
      window.__arena?.state.loadedHealth === health &&
      window.__arena?.state.loadedHud === 6 &&
      window.__arena?.state.loadedEndings === 5 &&
      window.__arena?.state.loadedConnectionWarnings === 1 &&
      window.__arena?.state.loadedEmotes === 17 &&
      document.fonts.check('40px "Supercell Magic"') &&
      document.fonts.check('22px "SC CCBackBeat"') &&
      window.__arena?.state.nativeTowerPrincesses === 4 &&
      window.__arena?.state.nativePrincessTowers === 4,
    {
      cards: expectedCards,
      health: expectedHealth,
    },
  );
  console.log(
    "Offline title:",
    await page.title(),
    "HTML:",
    (await page.content()).slice(0, 200),
  );
  await page.locator("#deck-preview [data-card-info]").first().click();
  await page.locator(".card-detail").waitFor();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.locator("#battle-button").click();
  await page.locator("#hand .game-card").first().waitFor();
  await page.waitForFunction(n => window.__arena.state.loadedEffects === n, expectedEffects);
  await page.waitForFunction(
    (expectedRules) =>
      window.__arena?.state.rulesVersion === expectedRules &&
      window.__arena.state.pacing === "standard" &&
      window.__arena.state.matchArt.missingAnimations.length === 0 &&
      window.__arena.state.matchArt.missingBuildings.length === 0 &&
      window.__arena.state.time > 0,
    CURRENT_RULES,
  );
  await page.getByRole("button", { name: "King emotes", exact: true }).click();
  const voice = page.waitForResponse((r) =>
    r.url().endsWith("/king_crying_01.ogg"),
  );
  await page
    .getByRole("button", { name: "Send King cry", exact: true })
    .click();
  await page.waitForFunction(
    () => window.__arena.state.emotes.blue?.kind === "cry",
  );
  const response = await voice;
  if (!response.ok() || !response.fromServiceWorker())
    throw new Error("Emote voice did not load from the offline cache");
  await page.getByRole("button", { name: "King emotes", exact: true }).click();
  await page
    .getByRole("button", { name: "Send Good luck!", exact: true })
    .click();
  await page.waitForFunction(
    () => window.__arena.state.emotes.blue?.kind === "good-luck",
  );
  await page
    .locator(".native-emote-bubble.blue text")
    .filter({ hasText: "Good luck!" })
    .waitFor();
  if (errors.length) throw new Error(errors.join("\n"));
  if (misplaced.size)
    throw new Error(
      `Game requested assets outside its hosting path: ${[...misplaced].join(", ")}`,
    );
  console.log(
    `Production offline reload, browser match worker, card inspection, battle start, ${offlineMatchArt.size} animation, building and card files, ${nativeAudioPaths.length} native combat/death/music files and connection/emote/voice/font/quick chat passed.`,
  );
} finally {
  await browser.close();
}

import { waitForOpening } from "./battle-ready";
import { launchPeerBrowser } from "./peer-browser";
import {
  test,
  expect as baseExpect,
  type Page,
} from "@playwright/test";
import sharp from "sharp";
import {
  STARTER_DECK,
  PRESETS,
  CARD_MAP,
  type CardId,
} from "../../src/game/cards";
import { expectedCards, expectedEffects } from "./native-assets";
const expect = baseExpect.configure({ timeout: 20000 });
test.use({ serviceWorkers: "block", actionTimeout: 20000 });
const key = "browser-royale.profile.v1";
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena?.state);
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const confirmed = (page: Page) =>
  page
    .locator("[data-peer-card]")
    .evaluateAll((elements) =>
      elements.map((e) => (e as HTMLElement).dataset.peerCard),
    );
async function init(page: Page, name: string) {
  await page.addInitScript(
    ({ name, deck, decks, key }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          name,
          deck,
          decks,
          activeDeck: 0,
          sound: false,
          music: false,
          seenTutorial: true,
        }),
      );
    },
    {
      name,
      key,
      deck: STARTER_DECK,
      decks: [STARTER_DECK, PRESETS[1].deck, PRESETS[2].deck],
    },
  );
  await page.goto("/");
  await expect
    .poll(
      async () => {
        const s = await state(page);
        return s
          ? [
              s.loadedEffects,
              s.matchArt?.missingAnimations.length,
              s.matchArt?.missingBuildings.length,
              s.loadedCards,
            ]
          : [];
      },
      { timeout: 60000 },
    )
    .toEqual([
      expectedEffects,
      0,
      0,
      expectedCards,
    ]);
  await page.locator("#friend-button").click();
}
async function close(page: Page) {
  await page.keyboard.press("Escape");
}
async function name(page: Page, value: string) {
  await page.locator("#arena-settings").click();
  await page.locator("#player-name").fill(value);
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
}

for (const reverse of [false, true])
  test(`lobby edits synchronize loadouts and freeze match identity${reverse ? " with the project browser as guest" : ""}`, async ({
    page: projectPage,
    browser,
    browserName,
    baseURL,
  }, info) => {
    test.skip(
      reverse && browserName !== "webkit",
      "The reverse WebKit role runs in the WebKit project.",
    );
    test.setTimeout(240000);
    const counterpart = await launchPeerBrowser(browserName);
    const context = await (counterpart ?? browser).newContext({
      ...info.project.use,
      baseURL,
      serviceWorkers: "block",
    } as any);
    context.setDefaultTimeout(20000);
    const other = await context.newPage();
    const [page, friend] = reverse
      ? [other, projectPage]
      : [projectPage, other];
    if (info.project.name !== "desktop") {
      await page.setViewportSize({ width: 320, height: 740 });
      await friend.setViewportSize({ width: 320, height: 740 });
    }
    const errors: string[] = [];
    for (const p of [page, friend])
      p.on("pageerror", (e) => errors.push(e.message));
    try {
      await init(page, "Blue King");
      await init(friend, "Red King");
      test.skip(
        !(await projectPage.evaluate(
          () => typeof RTCPeerConnection === "function",
        )),
        "This browser platform does not expose RTCPeerConnection.",
      );
      await page.locator("#create-peer").click();
      await expect(page.locator("#peer-share")).toHaveValue(/^CR1\./);
      const invite = await page.locator("#peer-share").inputValue();
      // Host edits after creating the offer, before the other browser joins.
      await close(page);
      await page.locator('[data-deck="1"]').click();
      await name(page, "Blue Ahead");
      await page.locator("#friend-button").click();
      await expect(page.locator("#peer-share")).toHaveValue(invite);
      await friend.locator("#peer-invite").fill(invite);
      await friend.locator('#peer-join-form button[type="submit"]').click();
      await expect(friend.locator("#peer-share")).toHaveValue(/^CR1\./);
      const reply = await friend.locator("#peer-share").inputValue();
      // Guest edits after creating the answer, before the host accepts it.
      await close(friend);
      await friend.locator('[data-deck="2"]').click();
      await name(friend, "Red Ahead");
      await friend.locator("#friend-button").click();
      await expect(friend.locator("#peer-share")).toHaveValue(reply);
      await page.locator("#peer-reply").fill(reply);
      await page.locator('#peer-accept-form button[type="submit"]').click();
      for (const p of [page, friend]) {
        await expect(p.locator(".room-players")).toContainText("Blue Ahead", {
          timeout: 30000,
        });
        await expect(p.locator(".room-players")).toContainText("Red Ahead");
        await expect(p.locator(".room-note")).toContainText(
          "Base cards and Tower Princess only. Solo Heroes and Evolutions stay off.",
        );
      }
      await expect.poll(() => confirmed(page)).toEqual(PRESETS[1].deck);
      await expect.poll(() => confirmed(friend)).toEqual(PRESETS[2].deck);
      const previousSize = page.viewportSize()!;
      await page.setViewportSize({ width: 320, height: 568 });
      await expect(page.locator("#room-ready")).toBeInViewport({ ratio: 1 });
      await page.setViewportSize(previousSize);
      await page.locator("#room-ready").click();
      await expect(page.locator("#room-ready")).toHaveText("Cancel ready");
      // A guest change must clear the already-ready host.
      await close(friend);
      await friend.locator('[data-deck="0"]').click();
      await name(friend, "Red Later");
      await friend.locator("#friend-button").click();
      await expect(page.locator("#room-ready")).toHaveText("Ready for battle");
      await expect.poll(() => confirmed(friend)).toEqual(STARTER_DECK);
      await expect(page.locator(".room-players")).toContainText("Red Later");
      // Unrelated settings do not clear readiness.
      await page.locator("#room-ready").click();
      await expect(page.locator("#room-ready")).toHaveText("Cancel ready");
      await close(page);
      await page.locator("#arena-settings").click();
      await page.locator("#music-setting").check();
      await page
        .getByRole("button", { name: "Save settings", exact: true })
        .click();
      await page.locator("#friend-button").click();
      await expect(page.locator("#room-ready")).toHaveText("Cancel ready");
      // A host order/name change also resets its own Ready check.
      await close(page);
      await page.locator('[data-nav="cards"]').click();
      await page.locator('[data-edit-slot="0"]').focus();
      await page.keyboard.press("Alt+ArrowRight");
      await page.locator("#deck-done").click();
      await name(page, "Blue Final");
      await page.setViewportSize({ width: 844, height: 390 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.locator("#friend-button").click();
      const deck = [...PRESETS[1].deck];
      [deck[0], deck[1]] = [deck[1], deck[0]];
      await expect.poll(() => confirmed(page)).toEqual(deck);
      await expect(page.locator("#room-ready")).toHaveText("Ready for battle");
      await expect(friend.locator(".room-players")).toContainText("Blue Final");
      await expect(page.locator("[data-peer-card]")).toHaveCount(8);
      expect(
        await page
          .locator(".modal")
          .evaluate((e) => e.scrollWidth > e.clientWidth),
      ).toBe(false);
      if (info.project.name !== "mobile")
        await page.screenshot({
          path: info.outputPath("peer-confirmed-deck.png"),
          animations: "disabled",
        });
      await page.locator("#room-ready").click();
      await expect(page.locator("#room-ready")).toHaveText("Cancel ready");
      const dialog = page.getByRole("dialog");
      const cards = page.locator("[data-peer-card]");
      const card = cards.last();
      const back = page.getByRole("button", { name: "Back to friend lobby" });
      await expect(
        page.locator("[data-peer-card].native-card-ready"),
      ).toHaveCount(8);
      await dialog.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.mouse.move(0, 0);
      await card.scrollIntoViewIfNeeded();
      await card.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(card).toBeFocused();
      await expect(page.locator("#toast")).not.toHaveClass(/visible/);
      const original = await cards.elementHandles();
      const art = card.locator(".native-card-art");
      const markup = await art.innerHTML();
      const artBounds = await art.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const panel = element.closest(".modal")!.getBoundingClientRect();
        return {
          left: Math.floor(bounds.left - panel.left),
          top: Math.floor(bounds.top - panel.top),
          right: Math.ceil(bounds.right - panel.left),
          bottom: Math.ceil(bounds.bottom - panel.top),
        };
      });
      const scroll = await dialog.evaluate((element) => element.scrollTop);
      expect(scroll).toBeGreaterThan(0);
      // Keep the same opaque layer for both captures. Recreating it over
      // an animated arena can change compositing by a color level in WebKit.
      const backdrop = await page.addStyleTag({
        content: ".modal-backdrop { background: #0b1521 !important; backdrop-filter: none !important; animation: none !important; }",
      });
      const capture = async (label: string) =>
        sharp(
          await dialog.screenshot({
            path: info.outputPath(`peer-deck-${label}.png`),
            animations: "disabled",
          }),
        ).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const reference = await capture("before");
      await card.press("Enter");
      await back.press("Enter");
      await expect(card).toBeFocused();
      expect(await dialog.evaluate((element) => element.scrollTop)).toBe(scroll);
      expect(
        await cards.evaluateAll(
          (elements, nodes) =>
            elements.length === nodes.length &&
            elements.every((element, index) => element === nodes[index]),
          original,
        ),
      ).toBe(true);
      expect(await art.innerHTML()).toBe(markup);
      const restored = await capture("after");
      await backdrop.evaluate((element) => (element as HTMLStyleElement).remove());
      expect(restored.info).toEqual(reference.info);
      const touchChromium =
        info.project.name !== "desktop" &&
        (browserName === "chromium" || reverse);
      if (!touchChromium) expect(restored.data.equals(reference.data)).toBe(true);
      else {
        // Rendering the enlarged portrait can change Chromium's raster of that
        // same SVG. Layout, focus outline and the other portraits must be exact.
        const { width, channels } = restored.info;
        let changedArt = 0;
        let changedOutside = 0;
        for (let i = 0; i < restored.data.length; i += channels) {
          if (restored.data.readUInt32LE(i) === reference.data.readUInt32LE(i))
            continue;
          const x = (i / channels) % width;
          const y = Math.floor(i / channels / width);
          if (
            x >= artBounds.left &&
            x < artBounds.right &&
            y >= artBounds.top &&
            y < artBounds.bottom
          ) changedArt++;
          else changedOutside++;
        }
        expect(changedOutside).toBe(0);
        expect(changedArt).toBeLessThanOrEqual(1500);
      }
      await expect(page.locator("#room-ready")).toHaveText("Cancel ready");
      await card.press("Enter");
      await page.setViewportSize({ width: 320, height: 568 });
      // A room packet can arrive while the player is still reading the card.
      await close(friend);
      await name(friend, "Red Final");
      await friend.locator("#friend-button").click();
      await expect(friend.locator(".room-players")).toContainText("Red Final");
      await back.press("Enter");
      await expect(card).toBeFocused();
      await expect(card).toBeInViewport({ ratio: 0.99 });
      expect(
        await card.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const panel = element.closest(".modal")!.getBoundingClientRect();
          const style = getComputedStyle(element);
          const outset =
            parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
          return (
            element.matches(":focus-visible") &&
            bounds.top - outset >= panel.top &&
            bounds.bottom + outset <= panel.bottom
          );
        }),
      ).toBe(true);
      await expect(page.locator(".room-players")).toContainText("Red Final");
      await expect(page.locator("#room-ready")).toHaveText("Ready for battle");
      await page.screenshot({
        path: info.outputPath("peer-deck-rotated.png"),
        animations: "disabled",
      });
      await page.locator("#room-ready").click();
      await friend.locator("#room-ready").click();
      for (const p of [page, friend])
        await expect
          .poll(async () => (await state(p)).multiplayer?.phase, {
            timeout: 30000,
          })
          .toBe("playing");
      await expect(page.locator(".match-bottom .player-name")).toHaveText(
        "Blue Final",
      );
      await expect(friend.locator(".match-bottom .player-name")).toHaveText(
        "Red Final",
      );
      await expect(friend.locator(".competitor.enemy b")).toHaveText(
        "Blue Final",
      );
      expect(
        (await state(page)).hand.every((id: CardId) => deck.includes(id)),
      ).toBe(true);
      expect(
        (await state(friend)).hand.every((id: CardId) =>
          STARTER_DECK.includes(id),
        ),
      ).toBe(true);
      // The peer has no opponent deck until troops are revealed.
      expect((await state(friend)).matchArt.animations).not.toContain("hog-rider");
      expect((await state(page)).matchArt.animations).toContain("hog-rider");
      expect((await state(page)).matchArt.buildings).toContain("cannon");
      // A saved name change during play is for future matches.
      await name(page, "Blue Future");
      await expect(page.locator(".match-bottom .player-name")).toHaveText(
        "Blue Final",
      );
      await expect(friend.locator(".competitor.enemy b")).toHaveText(
        "Blue Final",
      );
      expect((await saved(page)).name).toBe("Blue Future");
      await waitForOpening(page, 5000);
      const setGuestHidden = (hidden: boolean) =>
        friend.evaluate((hidden) => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value: hidden,
          });
          document.dispatchEvent(new Event("visibilitychange"));
        }, hidden);
      const status = page
        .getByRole("status")
        .and(page.locator("#connection-status"));
      await setGuestHidden(true);
      await expect(status).toHaveText("Battle paused · return to both game tabs");
      const pausedTime = (await state(page)).time;
      const battleSizes = [
        { width: 320, height: 568 },
        { width: 320, height: 300 },
        { width: 568, height: 320 },
        { width: 400, height: 320 },
        { width: 844, height: 390 },
      ];
      for (const viewport of battleSizes) {
        await page.setViewportSize(viewport);
        const size = `${viewport.width}x${viewport.height}`;
        const layout = await status.evaluate((notice) => {
          const box = notice.getBoundingClientRect();
          const bounds = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect();
          const stage = bounds("#arena-stage");
          const timer = bounds(".match-timer");
          const crowns = bounds(".match-crowns");
          return {
            inside:
              box.left >= stage.left + 6 &&
              box.right <= stage.right - 6 &&
              box.top >= stage.top + 6 &&
              box.bottom <= stage.bottom - 6,
            timerGap: box.top - timer.bottom,
            crownsGap: crowns.left - box.right,
            fontSize: parseFloat(getComputedStyle(notice).fontSize),
          };
        });
        expect(layout.inside, size).toBe(true);
        expect(layout.timerGap, size).toBeGreaterThanOrEqual(6);
        expect(layout.crownsGap, size).toBeGreaterThanOrEqual(6);
        expect(layout.fontSize, size).toBeGreaterThanOrEqual(11);
        if (viewport.width === 400) {
          await page.locator("#arena-settings").click();
          await page.getByRole("button", { name: "Save settings" }).click();
          const toast = page.locator("#toast");
          await expect(toast).toHaveText("Settings saved.");
          await expect(toast).toHaveCSS("opacity", "1");
          const box = (await toast.boundingBox())!;
          expect(box.y + box.height).toBeLessThan(
            (await page.locator(".match-timer").boundingBox())!.y,
          );
          await expect(status).toHaveText("Battle paused · return to both game tabs");
          await page.screenshot({
            path: info.outputPath("compact-peer-paused.png"),
            animations: "disabled",
          });
        }
      }
      expect((await state(page)).time).toBe(pausedTime);
      await expect(page.locator("#connection-warning")).toBeHidden();
      await setGuestHidden(false);
      await expect(status).toContainText("FRIENDLY");
      await expect
        .poll(async () => (await state(page)).time)
        .toBeGreaterThan(pausedTime);
      await expect(page.locator("#toast")).not.toHaveClass(/visible/);
      for (const size of battleSizes) {
        await page.setViewportSize(size);
        // ResizeObserver updates the camera before the next frame replaces
        // the previous WebGL buffer. Wait for both to use the new viewport.
        await expect.poll(() => page.evaluate(({ width, height }) => {
          const canvas = document.querySelector<HTMLCanvasElement>("#arena-canvas canvas")!;
          const box = canvas.getBoundingClientRect();
          return innerWidth === width && innerHeight === height &&
            Math.abs(canvas.width / canvas.height - box.width / box.height) < 0.02;
        }, size), { message: JSON.stringify(size) }).toBe(true);
        const live = await status.evaluate((notice) => {
          const box = notice.getBoundingClientRect();
          const bounds = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect();
          const title = bounds(".arena-heading h1");
          return {
            arenaGap: bounds("#arena-stage").top - box.bottom,
            buttonGap: bounds("#arena-settings").left - box.right,
            titleGap: Math.max(box.top - title.bottom, box.left - title.right),
            readable: box.height >= 11 && box.width >= notice.scrollWidth - 1,
          };
        });
        const label = JSON.stringify({ size, live });
        expect(live.arenaGap, label).toBeGreaterThanOrEqual(0);
        expect(live.buttonGap, label).toBeGreaterThanOrEqual(0);
        expect(live.titleGap, label).toBeGreaterThanOrEqual(0);
        expect(live.readable, label).toBe(true);
        if (size.width === 320 && size.height === 568)
          await page.screenshot({ path: info.outputPath("compact-peer-playing.png") });
      }
      const hand = await state(page);
      const slot = hand.hand.findIndex(
        (id: CardId) =>
          CARD_MAP[id].kind === "troop" && CARD_MAP[id].cost <= hand.elixir,
      );
      expect(slot).toBeGreaterThanOrEqual(0);
      await page.keyboard.press(String(slot + 1));
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await state(page)).actions).toBe(1);
      await expect.poll(async () => {
        const { matchArt } = await state(friend);
        return matchArt.animations.includes(hand.hand[slot]) &&
          matchArt.missingAnimations.length === 0;
      }).toBe(true);
      await friend.locator("#pause-button").click();
      await friend.locator("#online-surrender").click();
      for (const p of [page, friend])
        await expect.poll(async () => (await saved(p)).history.length).toBe(1);
      const blue = (await saved(page)).history[0],
        red = (await saved(friend)).history[0];
      expect(blue.replay.deck).toEqual(deck);
      expect(blue.replay.enemyDeck).toEqual(STARTER_DECK);
      expect(red.replay.deck).toEqual(deck);
      expect(red.replay.enemyDeck).toEqual(STARTER_DECK);
      expect(red.replay.perspective).toBe("red");
      expect(blue.opponent).toBe("Red Final");
      expect(red.opponent).toBe("Blue Final");
      expect(blue.playerName).toBe("Blue Final");
      expect(red.playerName).toBe("Red Final");
      expect(blue.replay.actions).toHaveLength(1);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
      await counterpart?.close();
    }
  });

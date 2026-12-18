import { waitForOpening } from "./battle-ready";
import { test, expect, type Locator } from "@playwright/test";
import sharp from "sharp";
import { QUICK_CHATS, QUICK_CHAT_LABELS } from "../../src/game/emotes";
const state = (page: any) =>
  page.evaluate(() => (window as any).__arena?.state);
test("all sixteen native King voices decode in the browser", async ({
  page,
}) => {
  await page.goto("/tests/fixtures/emotes.html");
  const voices = await page.evaluate(async () => {
    const data = await (await fetch("/assets/ui/emotes/emotes.json")).json();
    const names = Object.values(data.voices).flatMap(
      (voice: any) => voice.files,
    ) as string[];
    return Promise.all(
      names.map(
        (name) =>
          new Promise<{ name: string; duration: number }>((resolve, reject) => {
            const audio = new Audio(`/assets/audio/${name}.ogg`);
            const timer = setTimeout(
              () => finish(new Error(`${name}: decode timeout`)),
              10000,
            );
            function finish(error?: Error) {
              clearTimeout(timer);
              audio.oncanplay = null;
              audio.onerror = null;
              const duration = audio.duration;
              audio.pause();
              audio.removeAttribute("src");
              audio.load();
              if (error) reject(error);
              else resolve({ name, duration });
            }
            audio.oncanplay = () => finish();
            audio.onerror = () =>
              finish(
                new Error(
                  `${name}: ${audio.error?.message ?? "decode failed"}`,
                ),
              );
            audio.preload = "auto";
            audio.load();
          }),
      ),
    );
  });
  expect(voices).toHaveLength(16);
  expect(
    voices.every(
      (voice) => Number.isFinite(voice.duration) && voice.duration > 0,
    ),
  ).toBe(true);
});
test("native emotes preserve both bubbles, four expressions, manual frames and reduced motion", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/emotes.html");
  await expect(page.locator("#status")).toContainText("17 native clips");
  const blue = page.locator(".native-emote-bubble.blue"),
    red = page.locator(".native-emote-bubble.red");
  await page.getByRole("button", { name: "Show player", exact: true }).click();
  await page.locator("#time").fill("0.5");
  await expect(blue).toHaveAttribute("data-frame", "30");
  await page.locator("#kind").selectOption("cry");
  await page
    .getByRole("button", { name: "Show opponent", exact: true })
    .click();
  await expect(red).toHaveAttribute("data-frame", "0");
  await expect(blue).toHaveAttribute("data-frame", "30");
  await page.locator("#time").fill("1");
  await expect(blue).toHaveAttribute("data-expression", "20");
  await expect(red).toHaveAttribute("data-expression", "14");
  const held = await blue.innerHTML();
  await page.waitForTimeout(150);
  expect(await blue.innerHTML()).toBe(held);
  const original = await blue.locator("svg").elementHandle();
  await page.getByRole("button", { name: "Step frame", exact: true }).click();
  await expect(blue).toHaveAttribute("data-frame", "61");
  expect(
    await blue
      .locator("svg")
      .evaluate((svg, previous) => svg === previous, original),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/${info.project.name}-native-emotes.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "King emotes", exact: true }).click();
  const portraits = page.locator("[data-emote] img");
  await expect(portraits).toHaveCount(4);
  expect(await portraits.evaluateAll(images => images.every(img =>
    img instanceof HTMLImageElement && img.naturalWidth === 160 &&
    img.src.endsWith("/king-" + img.closest("button")!.dataset.emote + ".webp")))).toBe(true);
  await expect(page.locator("[data-quick-chat] svg text")).toHaveCount(6);
  await page.screenshot({
    path: `test-results/${info.project.name}-native-emote-selector.png`,
    fullPage: true,
  });
  for (const kind of ["angry", "thumbs"]) {
    await page.locator("#kind").selectOption(kind);
    await page
      .getByRole("button", { name: "Show player", exact: true })
      .click();
    await expect(blue).toHaveAttribute("data-kind", kind);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#time").fill("0.5");
  await expect(blue).toHaveAttribute("data-frame", "60");
  const reduced = await blue.innerHTML();
  await page.locator("#time").fill("1.5");
  expect(await blue.innerHTML()).toBe(reduced);
  await page.locator("#time").fill("2.5");
  await expect(blue).toBeHidden();
  await expect(red).toBeHidden();
  expect(errors).toEqual([]);
});

test("retained King reactions and quick chat match rebuilt native frames", async ({
  page,
}) => {
  await page.goto("/tests/fixtures/emotes.html");
  await expect(page.locator("#status")).toContainText("17 native clips");
  await page.getByRole("button", { name: "Show player", exact: true }).click();
  await page.locator("#time").fill("1");
  const bubble = page.locator(".native-emote-bubble.blue");
  await expect(bubble).toHaveAttribute("data-frame", "60");
  const before = await bubble.screenshot({ animations: "disabled" });

  const difference = await page.evaluate(async () => {
    const nativeModule = "/src/ui/native.ts";
    const dataModule = "/src/ui/emote-data.ts";
    const gameModule = "/src/game/emotes.ts";
    const {
      renderNativeFrame,
      renderRetainedNativeFrame,
      freezeNativeArtwork,
    } = await import(nativeModule);
    const { EmoteClock, EMOTE_DURATION, QUICK_CHAT_DURATION, emoteView } =
      await import(dataModule);
    const { EMOTES, QUICK_CHATS, isEmote, reactionLabel } = await import(
      gameModule
    );
    const path = "/assets/ui/emotes";
    const data = await fetch(`${path}/emotes.json`).then((r) => r.json());
    freezeNativeArtwork(data);
    for (const team of ["blue", "red"] as const) {
      for (const kind of [...EMOTES, ...QUICK_CHATS]) {
        const chat = !isEmote(kind);
        const options = {
          path,
          viewBox: chat
            ? team === "blue"
              ? "-160 -120 365 170"
              : "-180 -70 365 125"
            : team === "blue"
              ? "-85 -155 290 220"
              : "-175 -100 260 175",
          prefix: `emote-${team}`,
          font: '"SC CCBackBeat",sans-serif',
          fit: true,
          sliceOverlap: { 218: 0.08 },
          ariaLabel: `${team === "blue" ? "You" : "Opponent"}: ${reactionLabel(kind)}`,
        };
        const reference = document.createElement("div");
        const retained = document.createElement("div");
        const clock = new EmoteClock();
        clock.show(team, kind);
        const frames = Math.round(
          60 * (chat ? QUICK_CHAT_DURATION : EMOTE_DURATION),
        );
        const overrides = chat ? { "bubble/txt": reactionLabel(kind) } : {};
        for (let frame = 0; frame < frames; frame++) {
          clock.active[team]!.time = frame / 60;
          const current = clock.frame(team)!;
          const view = emoteView(
            data,
            team,
            kind,
            current.bubble,
            current.expression,
          );
          renderNativeFrame(reference, view, "display", 0, overrides, options);
          renderRetainedNativeFrame(
            retained,
            view,
            "display",
            0,
            overrides,
            options,
          );
          if (
            reference.innerHTML !== retained.innerHTML ||
            reference.getAttribute("aria-label") !==
              retained.getAttribute("aria-label")
          )
            return `${team}:${kind}:${frame}`;
          if (team === "blue" && kind === "laugh" && frame === 60)
            renderNativeFrame(
              document.querySelector(".native-emote-bubble.blue")!,
              view,
              "display",
              0,
              overrides,
              options,
            );
        }
      }
    }
    return null;
  });
  expect(difference).toBeNull();
  const after = await bubble.screenshot({ animations: "disabled" });
  const pixels = (png: Buffer) => sharp(png).ensureAlpha().raw().toBuffer();
  expect((await pixels(after)).equals(await pixels(before))).toBe(true);
});

test("native quick chat renders every phrase on both sides with the archived font", async ({
  page,
}, info) => {
  await page.goto("/tests/fixtures/emotes.html");
  await expect(page.locator("#status")).toContainText("17 native clips");
  expect(
    await page.evaluate(() => document.fonts.check('22px "SC CCBackBeat"')),
  ).toBe(true);
  for (const phrase of QUICK_CHATS) {
    await page.locator("#kind").selectOption(phrase);
    for (const team of ["blue", "red"] as const) {
      await page.locator(`#${team}-show`).click();
      await page.locator("#time").fill("1");
      const bubble = page.locator(`.native-emote-bubble.${team}`);
      await expect(bubble).toHaveAttribute("data-kind", phrase);
      await expect(bubble.locator("text")).toHaveText(
        QUICK_CHAT_LABELS[phrase],
      );
      expect(
        await bubble
          .locator("text")
          .evaluate((n) => getComputedStyle(n).fontFamily),
      ).toContain("SC CCBackBeat");
      const visible = await bubble.locator("text").boundingBox();
      const box = await bubble.boundingBox();
      expect(visible!.width).toBeGreaterThan(15);
      expect(visible!.x).toBeGreaterThanOrEqual(box!.x);
      expect(visible!.x + visible!.width).toBeLessThanOrEqual(
        box!.x + box!.width,
      );
    }
  }
  await page.locator("#kind").selectOption("well-played");
  await page.locator("#blue-show").click();
  await page.locator("#kind").selectOption("good-luck");
  await page.locator("#red-show").click();
  await page.locator("#time").fill("1");
  await page.screenshot({
    path: `test-results/${info.project.name}-native-quick-chat.png`,
    fullPage: true,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#time").fill("1.5");
  await expect(page.locator(".native-emote-bubble.blue")).toHaveAttribute(
    "data-frame",
    "60",
  );
  await page.locator("#time").fill("2.5");
  await expect(page.locator(".native-emote-bubble.blue")).toBeHidden();
});
test("battle emotes have touch controls, cooldown, mute persistence and lifecycle cleanup", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("browser-royale.profile.v1"))
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({ version: 1, sound: false, seenTutorial: true }),
      );
  });
  await page.goto("/");
  await expect
    .poll(async () => (await state(page))?.loadedEmotes, { timeout: 30000 })
    .toBe(17);
  await page.locator("#battle-button").click();
  await waitForOpening(page, 5000);
  const toggle = page.getByRole("button", { name: "King emotes", exact: true });
  const press = (element: Locator) =>
    info.project.name === "desktop" ? element.click() : element.tap();
  await press(toggle);
  const menu = page.getByRole("group", { name: "King emotes", exact: true });
  await expect(menu).toBeVisible();
  const boxes = await page
    .locator("[data-emote],[data-quick-chat],.emote-mute,#emote-button")
    .evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { w: r.width, h: r.height };
      }),
    );
  expect(boxes.every((r) => r.w >= 44 && r.h >= 44)).toBe(true);
  await press(
    page.getByRole("button", { name: "Send King laugh", exact: true }),
  );
  const blue = page.locator(".native-emote-bubble.blue");
  await expect(blue).toHaveAttribute("data-kind", "laugh");
  await toggle.click();
  await expect(
    page.getByRole("button", { name: "Send King cry", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Send Good luck!", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  expect((await state(page)).paused).toBe(false);
  await toggle.click();
  await page.getByRole("button", { name: "Mute emotes", exact: true }).click();
  await expect(blue).toBeHidden();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("browser-royale.profile.v1")!)
          .emotesMuted,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Unmute emotes", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Send King thumbs up", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Send King thumbs up", exact: true })
    .click();
  await page.getByRole("button", { name: "Pause battle", exact: true }).click();
  const held = await blue.innerHTML();
  await page.waitForTimeout(200);
  expect(await blue.innerHTML()).toBe(held);
  await page
    .getByRole("button", { name: "Resume battle", exact: true })
    .click();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect((await state(page)).emotes.blue).toBeNull();
  await page.evaluate(() => {
    delete (document as any).hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page
    .getByRole("button", { name: "Resume battle", exact: true })
    .click();
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 844, height: 390 });
  await toggle.click();
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  const size = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await page.screenshot({
    path: `test-results/${info.project.name}-battle-emote-menu.png`,
    fullPage: true,
  });
  const chat = page.getByRole("button", {
    name: "Send Well played!",
    exact: true,
  });
  await expect(chat).toBeEnabled();
  await press(chat);
  await expect(blue).toHaveAttribute("data-kind", "well-played");
  await toggle.click();
  await expect(
    page.getByRole("button", { name: "Send King laugh", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Mute emotes", exact: true }).click();
  await expect(blue).toBeHidden();
  await page.reload();
  await expect
    .poll(async () => (await state(page))?.emotes.muted, { timeout: 30000 })
    .toBe(true);
});
test("a missing King portrait falls back without disabling the other reactions", async ({ page }) => {
  await page.route("**/assets/ui/emotes/king-cry.webp", route => route.abort());
  await page.goto("/tests/fixtures/emotes.html");
  await page.locator("#toggle").click();
  const cry = page.locator('[data-emote="cry"]');
  await expect(cry.locator("svg")).toBeVisible();
  await expect(page.locator("[data-emote] img")).toHaveCount(3);
  await cry.click();
  await expect(page.locator(".native-emote-bubble.blue")).toHaveAttribute("data-kind", "cry");
});

test("missing native emote assets retain working text reactions", async ({
  page,
}) => {
  await page.route("**/assets/ui/emotes/emotes.json", (r) => r.abort());
  await page.goto("/tests/fixtures/emotes.html");
  await page.getByRole("button", { name: "Show player", exact: true }).click();
  await expect(page.locator(".native-emote-bubble.blue")).toHaveText("Ha ha!");
  await page.locator("#kind").selectOption("good-game");
  await page.locator("#red-show").click();
  await expect(page.locator(".native-emote-bubble.red")).toHaveText(
    "Good game!",
  );
  await page.getByRole("button", { name: "King emotes", exact: true }).click();
  await page.getByRole("button", { name: "Mute emotes", exact: true }).click();
  await expect(page.locator(".native-emote-bubble.blue")).toBeHidden();
  await expect(page.locator(".native-emote-bubble.red")).toBeHidden();
});

test("the compact battle picker keeps its art and touch targets inside the arena", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("/");
  await page.locator("#battle-button").click();
  const toggle = page.locator("#emote-button"),
    menu = page.locator(".emote-selector");
  await expect(page.locator(".emote-panel-art > svg")).toHaveCount(1, {
    timeout: 30000,
  });
  await expect(toggle).toBeEnabled({ timeout: 15000 });
  for (const { width, height } of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 400, height: 320 },
    { width: 600, height: 300 },
  ]) {
    await page.setViewportSize({ width, height });
    await toggle.click();
    await expect(menu).toBeVisible();
    expect(
      await menu.evaluate((panel) => {
        const art = panel
          .querySelector(".emote-panel-art")!
          .getBoundingClientRect();
        const arena = panel.closest(".arena-stage")!.getBoundingClientRect();
        const tools = document
          .querySelector(".battle-tools")!
          .getBoundingClientRect();
        const clearance = {
          top: art.top - arena.top,
          bottom: tools.top - art.bottom,
          left: art.left - arena.left,
          right: arena.right - art.right,
        };
        return Object.fromEntries(
          Object.entries(clearance).filter(([, gap]) => gap < -0.5),
        );
      }),
      `emote panel clearance at ${width} × ${height}`,
    ).toEqual({});
    for (const button of await menu.getByRole("button").all()) {
      await button.scrollIntoViewIfNeeded();
      expect(
        await button.evaluate((element) => {
          const r = element.getBoundingClientRect();
          return (
            r.width >= 44 &&
            r.height >= 44 &&
            [r.left + 2, r.right - 2].every((x) =>
              [r.top + 2, r.bottom - 2].every((y) =>
                element.contains(document.elementFromPoint(x, y)),
              ),
            )
          );
        }),
        `${width} × ${height}: ${await button.getAttribute("aria-label")}`,
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(menu).toBeHidden();
  }
});

test("reaction artwork updates during the three-second voice cooldown on each side", async ({ page }) => {
  await page.goto("/tests/fixtures/emotes.html");
  await expect(page.locator("#status")).toContainText("17 native clips");
  const shots = await page.evaluate(() => {
    let now = 100;
    const cue = document.querySelector<HTMLElement>("#cue")!;
    const send = (side: string, kind: string) => {
      cue.textContent = "";
      document.querySelector<HTMLSelectElement>("#kind")!.value = kind;
      document.querySelector<HTMLButtonElement>(`#${side}-show`)!.click();
      const bubble = document.querySelector<HTMLElement>(`.native-emote-bubble.${side}`)!;
      return [bubble.dataset.kind, Boolean(cue.textContent)];
    };
    Object.defineProperty(performance, "now", { configurable: true, value: () => now });
    try {
      const results = [send("blue", "laugh")];
      now += 2999;
      results.push(send("blue", "cry"), send("red", "laugh"));
      now++;
      results.push(send("blue", "thumbs"));
      document.querySelector<HTMLButtonElement>("#reset")!.click();
      results.push(send("red", "cry"));
      return results;
    } finally {
      Reflect.deleteProperty(performance, "now");
    }
  });
  expect(shots).toEqual([
    ["laugh", true], ["cry", false], ["laugh", true], ["thumbs", true], ["cry", true],
  ]);
});

test("earned reactions stay tappable across rotation and keyboard navigation follows the rows", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version:1, seenTutorial:true, sound:false, music:false, trophies:4800, best:4800,
    inventory:{gems:100,prestige:0,bank:0,copies:{},levels:{},wild:{},shards:{},wins:{},tower:{},claimed:[2200,4000,4700]},
  })));
  await page.goto("/");
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const toggle = page.locator("#emote-button");
  const panel = page.locator(".emote-selector-content");
  const mute = page.locator(".emote-mute");
  await page.setViewportSize({width:320,height:568});
  await toggle.press("Enter");
  await expect(page.locator('[data-emote="laugh"]')).toBeFocused();
  await expect(page.locator('[data-reward="2200"] span')).toHaveCSS("background-image", /road-2200-thumb\.webp/);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-reward="2200"]')).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-reward="4000"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-quick-chat="well-played"]')).toBeFocused();
  for (const [width,height] of [[320,568],[568,320],[600,300],[400,320],[320,300]]) {
    await page.setViewportSize({width,height});
    await expect.poll(() => panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (width >= 568 || height >= 568)
      await expect.poll(() => panel.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    await expect(mute).toBeInViewport({ratio:1});
    const footer = await mute.boundingBox();
    for (const reward of await page.locator("[data-reward]").all()) {
      await reward.scrollIntoViewIfNeeded();
      const rect = (await reward.boundingBox())!;
      expect(Math.min(rect.width,rect.height)).toBeGreaterThanOrEqual(44);
      await expect(reward).toBeInViewport({ratio:1});
      expect(await mute.boundingBox()).toEqual(footer);
    }
  }
  await page.keyboard.press("End");
  await expect(mute).toBeFocused();
  await expect(mute).toBeInViewport({ratio:1});
  await page.keyboard.press("Escape");
  await toggle.click();
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBe(0);
  await mute.focus();
  await page.keyboard.press("ArrowDown");
  await expect(mute).toBeFocused();
  await page.keyboard.press("ArrowUp");
  const last = page.locator("[data-quick-chat]:focus");
  await expect(last).toHaveAttribute("data-quick-chat", /^(good-game|oops)$/);
  await expect(last).toBeInViewport({ ratio: 1 });
});

test("dismissing the picker on a legal tile keeps the selected card until the next tap", async ({page}, info) => {
  await page.setViewportSize({width:768,height:1024});
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version:1, seenTutorial:true, sound:false, music:false,
  })));
  await page.goto("/");
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const card = page.locator("#hand .game-card:enabled:not(.unaffordable)").first();
  const touch = info.project.use.hasTouch;
  if (touch) await card.tap();
  else await card.click();
  const before = await state(page);
  expect(before.selected).toBeGreaterThanOrEqual(0);
  const toggle = page.locator("#emote-button");
  if (touch) await toggle.tap();
  else await toggle.click();
  const tile = await page.evaluate(() => {
    const {x,y} = (window as any).__arena.project(2, 21);
    if (!document.elementFromPoint(x,y)?.closest("#arena-canvas")) throw Error("Tile not exposed");
    return {x,y};
  });
  const tap = () => touch ? page.touchscreen.tap(tile.x,tile.y) : page.mouse.click(tile.x,tile.y);
  await tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect((await state(page)).selected).toBe(before.selected);
  expect((await state(page)).actions).toBe(before.actions);
  await tap();
  await expect.poll(async () => (await state(page)).actions).toBeGreaterThan(before.actions);
});

test("earned reactions animate independently, respect reduced motion and clear on mute", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/tests/fixtures/emotes.html");
  await expect(page.locator("#status")).toContainText("17 native clips", {timeout:30000});
  const show = (side: string, name: string) => page.evaluate(({side,name}) => {
    const select = document.querySelector<HTMLSelectElement>("#kind")!;
    select.add(new Option(name, name));
    select.value = name;
    document.querySelector<HTMLButtonElement>("#" + side + "-show")!.click();
  }, {side,name});
  await show("red", "Firecracker Kisses");
  await show("blue", "Happy Knight");
  const red = page.locator(".reward-reaction.red");
  const blue = page.locator(".reward-reaction.blue");
  await expect(blue).toBeVisible();
  await expect(red).toBeVisible();
  const position = () => red.evaluate(el => getComputedStyle(el).backgroundPosition);
  const resting = await position();
  await page.locator("#step").click();
  expect(await position()).toBe(resting);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect.poll(position).not.toBe(resting);
  await show("blue", "laugh");
  await expect(blue).toHaveCount(0);
  await expect(red).toBeVisible();
  await page.locator("#toggle").click();
  await page.locator(".emote-mute").click();
  await expect(red).toHaveCount(0);
  await expect(page.locator(".native-emote-bubble.blue")).toBeHidden();
});

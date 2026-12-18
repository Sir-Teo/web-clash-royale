import { test, expect } from "@playwright/test";
import { waitForOpening } from "./battle-ready";
for (const format of ["draft", "picks", "classic"])
  test("deal and play " + format, async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
        }),
      ),
    );
    await page.goto("/");
    await page.locator(".mode-select").click();
    await page.locator("#choose-practice-opponent").click();
    await page.locator('[data-format="' + format + '"]').click();
    const cards = page.locator("[data-pick]");
    await expect(cards).toHaveCount(
      format === "picks" ? 36 : format === "draft" ? 2 : 0,
    );
    if (format === "draft") {
      const original = page.viewportSize()!;
      await page.setViewportSize({width:320,height:300});
      await expect.poll(() => page.locator(".draft-scroll").evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      for (const card of await cards.all()) await expect(card).toBeInViewport({ratio:1});
      await page.setViewportSize(original);
    }
    for (
      let i = 0;
      i < (format === "picks" ? 8 : format === "draft" ? 4 : 0);
      i++
    )
      await cards.first().click();
    const dealt = page.locator(".draft-side [data-drafted]");
    await expect(dealt).toHaveCount(16);
    await expect.poll(() => dealt.evaluateAll(nodes => nodes.every(el => {
      const art = el.querySelector(".native-card-art svg");
      return art ? art.getBoundingClientRect().width > 0 : (el.querySelector("img")?.naturalWidth ?? 0) > 0;
    }))).toBe(true);
    const deck = await dealt.evaluateAll(nodes => nodes.map(n => n.getAttribute("data-drafted")));
    const titles = await page.locator(".draft-side .classic-deck-name").allTextContents();
    expect(new Set(titles).size).toBe(format === "classic" ? 2 : 0);
    if (format === "classic") {
      const original = page.viewportSize()!;
      await page.setViewportSize({width:568,height:320});
      for (const card of await dealt.all()) await expect(card).toBeInViewport({ratio:1});
      await page.setViewportSize(original);
    }
    await dealt.last().click();
    await expect(page.locator("#card-back")).toHaveText("Back to draft");
    await page.locator("#card-back").click();
    await expect(dealt.last()).toBeFocused();
    expect(await dealt.evaluateAll(nodes => nodes.map(n => n.getAttribute("data-drafted")))).toEqual(deck);
    await page.screenshot({ animations:"disabled", path: test.info().outputPath("draft.png") });
    await page.locator("#start-draft").click();
    await waitForOpening(page);
    await expect(page.locator("#hand [data-slot]")).toHaveCount(4);
    if (format === "classic") {
      await page.locator("#pause-button").click();
      await page.locator("#inspect-battle-deck").click();
      const title = page.locator("#battle-deck-panel .classic-deck-name");
      await expect(title).toHaveText(titles[0]);
      await page.locator("#battle-inspect-side").selectOption("opponent");
      await expect(title).toHaveText(titles[1]);
      await page.locator("#battle-deck-back").click();
    }
  });

test("Mega Draft retains the pool, picks and practice setup across inspection and rotation", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  const key = "browser-royale.profile.v1";
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version:1, seenTutorial:true, music:false, sound:false,
  })), key);
  await page.goto("/");
  const before = await page.evaluate(key => localStorage.getItem(key),key);
  await page.locator(".mode-select").click();
  await page.locator("#choose-practice-opponent").click();
  await page.locator("#practice-pace").selectOption("triple");
  const opener = page.locator('[data-format="picks"]');
  await opener.click();
  const grid = page.locator(".draft-grid");
  const cards = grid.locator(".game-card");
  const ids = () => cards.evaluateAll(nodes => nodes.map(el => el.getAttribute("data-native-card")));
  const original = await ids();
  const scroll = page.locator(".draft-scroll");
  const top = () => scroll.evaluate(el => el.scrollTop);
  await scroll.evaluate(el => el.scrollTop = el.scrollHeight);
  const position = await top();
  expect(position).toBeGreaterThan(0);
  await cards.last().click();
  expect(await top()).toBe(position);
  expect(await ids()).toEqual(original);
  await expect(cards.last()).toBeDisabled();
  await expect(cards.last()).toHaveAttribute("data-picked-by","You");
  await expect(grid.locator('[data-picked-by="AI"]')).toHaveCount(2);
  await expect.poll(() => cards.last().evaluate(el => getComputedStyle(el, "::after").display)).toBe("grid");
  await expect(page.locator("#draft-turn")).toContainText("Pick 2 of 8");
  await page.locator("#draft-review").click();
  const first = page.locator("[data-drafted]").first();
  await expect(first).toHaveAttribute("data-drafted",original[35]!);
  await first.click();
  await expect(page.locator("#card-back")).toHaveText("Back to draft");
  await page.keyboard.press("Escape");
  await expect(first).toBeFocused();
  await page.locator("#draft-review").click();
  expect(await top()).toBe(position);
  for (const [width,height] of [[320,300],[568,320],[390,844]]) {
    await page.setViewportSize({width,height});
    for (const action of ["#draft-review","#draft-back","#draft-again"])
      await expect(page.locator(action)).toBeInViewport({ratio:1});
    await expect.poll(() => scroll.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => cards.evaluateAll(nodes => Math.min(...nodes.map(el=>el.getBoundingClientRect().width)))).toBeGreaterThanOrEqual(44);
  }
  await page.locator("[data-pick]").first().press("Enter");
  await expect(page.locator("[data-pick]:focus")).toHaveCount(1);
  await page.locator("#draft-again").click();
  await expect(page.locator("[data-pick]")).toHaveCount(36);
  await expect(page.locator("#draft-review")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await expect(opener).toBeInViewport();
  await expect(page.locator("#practice-pace")).toHaveValue("triple");
  expect(await page.evaluate(key => localStorage.getItem(key),key)).toBe(before);
});

import { CARD_MAP, type CardId } from "../../src/game/cards";
import { checkDeckWindow } from "./deck-window";
import { CURRENT_RULES } from "../../src/game/match-pacing";
import { readFileSync } from "node:fs";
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
      for (const [width,height] of [[740,300],[511,481],[359,481],[320,300]]) {
        await page.setViewportSize({width,height});
        await expect.poll(() => page.locator(".draft-scroll").evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
        for (const card of await cards.all()) await expect(card).toBeInViewport({ratio:1});
      }
      const pair = await cards.evaluateAll(nodes => nodes.map(el => el.getAttribute("data-pick")));
      const inspect = page.locator("#draft-inspect");
      await inspect.click();
      await expect(inspect).toHaveAttribute("aria-pressed", "true");
      for (const card of await cards.all()) {
        await card.press("Enter");
        await expect(page.locator("#card-back")).toHaveText("Back to draft");
        await page.keyboard.press("Escape");
        await expect(card).toBeFocused();
      }
      await inspect.click();
      await expect(page.locator("#draft-turn")).toContainText("Pick 1 of 4");
      expect(await cards.evaluateAll(nodes => nodes.map(el => el.getAttribute("data-pick")))).toEqual(pair);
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
      for (const [width,height] of [[320,568],[568,320]]) {
        await page.setViewportSize({width,height});
        for (const card of await dealt.all()) {
          await expect(card).toBeInViewport({ratio:1});
          expect((await card.boundingBox())!.width).toBeGreaterThanOrEqual(44);
        }
      }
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
    } else {
      await page.locator("#pause-button").click();
    }
    const paused = () => page.evaluate(() => {
      const { paused, time, seed, hand, enemyDeck } = (window as any).__arena.state;
      return { paused, time, seed, hand, enemyDeck };
    });
    const before = await paused();
    expect(before.paused).toBe(true);
    const newDeal = page.locator("#new-deal");
    await newDeal.click();
    await expect(page.locator("#draft-back")).toHaveText("Back to pause");
    if (format === "classic") {
      await expect(page.locator(".classic-deck-name").first()).not.toHaveText(titles[0]);
      await dealt.last().click();
      await page.locator("#card-back").click();
    } else {
      await cards.first().click();
    }
    await page.keyboard.press("Escape");
    await expect(newDeal).toBeFocused();
    expect(await paused()).toEqual(before);
    await page.locator("#surrender-button").click();
    const label = format === "classic" ? "Classic decks" : format === "picks" ? "Mega Draft" : "Draft";
    const note = page.locator(".practice-result-note");
    const next = page.locator(".ending-continue:visible");
    await expect(next.or(note)).toBeVisible({timeout:20000});
    if (await next.isVisible()) await next.click();
    await expect(note).toContainText(label + " · Practice AI");
    await expect(page.locator("#rematch")).toHaveText("Same decks");
    await newDeal.click();
    await expect(page.locator("#draft-back")).toHaveText("Back to result");
    await page.locator(".close-modal").click();
    await expect(newDeal).toBeFocused();
    await page.locator("#return-home").click();
    await page.getByRole("button", { name:"Battle log", exact:true }).click();
    await expect(page.locator(".history-record-meta")).toContainText(label);
    await page.locator('[data-match-details="0"]').click();
    await expect(page.locator(".match-metadata")).toContainText(label);
    await expect(page.locator(".match-decks .classic-deck-name")).toHaveText(titles);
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
  const inspect = page.locator("#draft-inspect");
  await inspect.click();
  await cards.last().click();
  await page.locator("#card-back").click();
  await expect(cards.last()).toBeFocused();
  expect(await top()).toBe(position);
  await expect(grid.locator("[data-pick]")).toHaveCount(36);
  await inspect.click();
  await cards.last().click();
  expect(await top()).toBe(position);
  expect(await ids()).toEqual(original);
  await expect(cards.last()).toBeDisabled();
  await expect(cards.last()).toHaveAttribute("data-picked-by","You");
  await expect(grid.locator('[data-picked-by="AI"]')).toHaveCount(2);
  await expect.poll(() => cards.last().evaluate(el => getComputedStyle(el, "::after").display)).toBe("grid");
  await expect(page.locator("#draft-turn")).toContainText("Pick 2 of 8");
  await inspect.click();
  await cards.last().click();
  await page.locator("#card-back").click();
  await expect(cards.last()).toBeFocused();
  await inspect.click();
  await expect(cards.last()).toBeDisabled();
  await expect(grid.locator("[data-pick]")).toHaveCount(33);
  await page.locator("#draft-review").click();
  await expect(inspect).toBeHidden();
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
    for (const action of ["#draft-review","#draft-back","#draft-again","#draft-inspect"])
      await expect(page.locator(action)).toBeInViewport({ratio:1});
    await expect.poll(() => scroll.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => cards.evaluateAll(nodes => Math.min(...nodes.map(el=>el.getBoundingClientRect().width)))).toBeGreaterThanOrEqual(44);
  }
  await page.locator("[data-pick]").first().press("Enter");
  await expect(page.locator("[data-pick]:focus")).toHaveCount(1);
  await inspect.click();
  await page.locator("#draft-again").click();
  await expect(inspect).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("[data-pick]")).toHaveCount(36);
  await expect(page.locator("#draft-review")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await expect(opener).toBeInViewport();
  await expect(page.locator("#practice-pace")).toHaveValue("triple");
  expect(await page.evaluate(key => localStorage.getItem(key),key)).toBe(before);
});

test("Classic deck names follow replay perspective and stay aligned after rotation", async ({ page }) => {
  const { classic } = JSON.parse(readFileSync("src/game/apk-drafts.json", "utf8"));
  await page.addInitScript(replay => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version:1, seenTutorial:true, music:false, sound:false,
    history:[{
      id:1, date:"2026-10-28T12:00:00Z", mode:"classic", winner:"red", crowns:[0,3],
      opponent:"Classic decks AI", playerName:"Recorded Pilot", practice:true,
      practiceFormat:"classic", opponentType:"ai", replay,
    }],
  })), {
    version:CURRENT_RULES, rulesFamily:"origin", seed:44, mode:"classic",
    deck:classic.Champ_AQ_EBARBS, enemyDeck:classic.GSkellyLoon, actions:[], duration:2400,
  });
  await page.goto("/");
  await page.locator("[data-nav=history]").click();
  await page.locator("#history-toggle").click();
  await page.locator("#history-search").fill("Queenly Fishin");
  await page.locator("[data-replay]").click();
  await page.locator("#replay-play").click();
  const titles = ["Queenly Bridge Spam", "Fishin' for 'Loons"];
  for (const reverse of [false,true]) {
    if (reverse) await page.locator("#replay-side").click();
    await page.locator("#arena-settings").click();
    await page.locator("#settings-replay-decks").click();
    await expect(page.locator(".match-decks .classic-deck-name")).toHaveText(reverse ? [...titles].reverse() : titles);
    if (!reverse) await checkDeckWindow(page, 16);
    await page.locator("#replay-decks-back").click();
    await page.locator(".close-modal").click();
  }
});

test("redealing from pause and results keeps pace and only saves finished battles", async ({page}) => {
  const key = "browser-royale.profile.v1";
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version:1, seenTutorial:true, music:false, sound:false,
  })), key);
  await page.setViewportSize({width:320,height:568});
  await page.goto("/");
  await page.locator(".mode-select").click();
  await page.locator("#choose-practice-opponent").click();
  await page.locator("#practice-pace").selectOption("triple");
  await page.locator('[data-format="classic"]').click();
  const rotation = page.locator("#classic-rotation");
  await expect(rotation).toHaveValue("all");
  await expect(rotation.locator("option")).toHaveCount(7);
  await rotation.selectOption("kings");
  await expect(page.locator(".classic-deck-name")).toHaveText([/YaoYao|Coltonw83|ChiefPat|TopNotch/, /YaoYao|Coltonw83|ChiefPat|TopNotch/]);
  await rotation.selectOption("helsinki");
  const start = async () => {
    await expect(rotation).toHaveValue("helsinki");
    for (const name of await page.locator(".classic-deck-name").all())
      await expect(name).toHaveText(/Jason|Steroidi69|Naazime|Elfe|ClashWithAsh/);
    const deck = await page.locator("[data-drafted]").evaluateAll(nodes => nodes.map(n => n.getAttribute("data-drafted")));
    await page.locator("#start-draft").click();
    await waitForOpening(page);
    await expect(page.locator(".competitor.enemy div > span")).toContainText(/triple|3×/i);
    expect(await page.evaluate(() => (window as any).__arena.state.enemyDeck)).toEqual(deck.slice(8));
    return deck.slice(0,8);
  };
  const first = await start();
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).history ?? [],key);
  await page.locator("#pause-button").click();
  await page.locator("#new-deal").click();
  const second = await start();
  expect(second).not.toEqual(first);
  expect(await saved()).toHaveLength(0);
  await page.locator("#pause-button").click();
  await page.locator("#surrender-button").click();
  await expect(page.locator("#rematch")).toBeVisible({ timeout: 20000 });
  await page.setViewportSize({width:568,height:320});
  for (const button of await page.locator(".result-actions button").all())
    await expect(button).toBeInViewport({ratio:1});
  await page.locator("#new-deal").click();
  expect(await start()).not.toEqual(second);
  expect(await saved()).toMatchObject([{practiceFormat:"classic",mode:"triple",replay:{deck:second}}]);
});

test("Classic Evolution cards stay equipped in the deal, pause and both recorded decks", async ({page}) => {
  const key = "browser-royale.profile.v1";
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version:1, seenTutorial:true, music:false, sound:false,
  })), key);
  await page.setViewportSize({width:320,height:568});
  await page.goto("/");
  await page.locator(".mode-select").click();
  await page.locator("[data-format=classic]").click();
  await page.locator("#classic-rotation").selectOption("evolution");
  const assigned = page.locator('[data-drafted][data-card-form="evo"]');
  await expect(assigned).toHaveCount(2);
  const ids = await assigned.evaluateAll(cards => cards.map(card => card.getAttribute("data-drafted")!));
  for (const [index,card] of (await assigned.all()).entries()) {
    await expect(card).toHaveAccessibleName(/Evolution/);
    await expect(card).toBeInViewport({ratio:1});
    await expect.poll(() => card.evaluate(el => getComputedStyle(el,"::before").backgroundImage)).toContain("evolution-top.webp");
    await card.click();
    await expect(page.locator(".detail-art")).toHaveAttribute("data-card-form","evo");
    await expect(page.locator(".detail-art")).toHaveAttribute("data-native-card",ids[index]);
    await expect(page.locator(".ability-info")).toContainText("Evolution");
    await page.locator("#card-back").click();
  }
  await page.locator("#start-draft").click();
  await waitForOpening(page);
  await page.locator("#pause-button").click();
  await page.locator("#inspect-battle-deck").click();
  for (const [i,side] of ["yours","opponent"].entries()) {
    await page.locator("#battle-inspect-side").selectOption(side);
    const evo = page.locator('[data-battle-card][data-card-form="evo"]');
    await expect(evo).toHaveAttribute("data-native-card",ids[i]);
  }
  await page.locator("#battle-deck-back").click();
  await page.locator("#surrender-button").click();
  await expect(page.locator("#practice-result-decks")).toBeVisible({timeout:20000});
  const record = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).history[0],key);
  expect(record.replay).toMatchObject({evolution:ids[0], opponentEvolution:ids[1]});
  await page.locator("#practice-result-decks").click();
  await page.setViewportSize({width:568,height:320});
  for (const [i,side] of ["yours","opponent"].entries()) {
    const evo = page.locator(`[data-match-side="${side}"] [data-match-card][data-card-form="evo"]`);
    await expect(evo).toHaveAttribute("data-native-card",ids[i]);
    await evo.click();
    await expect(page.locator(".detail-art")).toHaveAttribute("data-card-form","evo");
    await page.locator("#card-back").click();
  }
});

test("Mega Draft shows all 36 choices on typical phones and desktop with usable touch targets", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1",
    JSON.stringify({version:1,seenTutorial:true,music:false,sound:false})));
  await page.goto("/");
  await page.locator(".mode-select").click();
  await page.locator('[data-format="picks"]').click();
  await page.evaluate(() => document.fonts.ready);
  for (const [width,height] of [[375,667],[360,740],[390,844],[412,915],[768,1024],[1280,800]]) {
    await page.setViewportSize({width,height});
    await expect.poll(() => page.locator(".draft-scroll").evaluate(el => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll("[data-pick]")].filter(card => {
        const r = card.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.top >= box.top && r.bottom <= box.bottom &&
          r.left >= box.left && r.right <= box.right;
      }).length;
    }), {message: width + "×" + height}).toBe(36);
  }
});

for (const format of ["draft","picks"]) {
  test(format + " shows both live decks and resets them on a fresh deal", async ({page}) => {
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1",
      JSON.stringify({version:1,seenTutorial:true,music:false,sound:false})));
    await page.goto("/");
    await page.locator(".mode-select").click();
    await page.locator(`[data-format="${format}"]`).click();
    const progress = page.locator(".draft-progress");
    const picks = page.locator("[data-pick]");
    await expect(progress.locator("span")).toHaveCount(16);
    for (let turn = 1; turn <= 3; turn++) {
      const choice = await picks.first().getAttribute("data-pick");
      await picks.first().click();
      const names = await progress.locator("img").evaluateAll(async images => {
        await Promise.all(images.map(image => (image as HTMLImageElement).decode()));
        return images.map(image => (image as HTMLImageElement).alt);
      });
      const count = format === "draft" ? turn * 2 : turn;
      expect(names).toHaveLength(count + (format === "draft" ? count : Math.ceil(turn/2)*2));
      expect(names[format === "draft" ? count-2 : count-1]).toBe(CARD_MAP[choice as CardId].name);
      if (format === "draft") await expect(page.locator("#draft-turn")).toContainText("Received " + names[count-1]);
      await page.locator("#draft-review").click();
      await expect(progress).toBeHidden();
      const review = await page.locator("[data-drafted]").evaluateAll(cards => cards.map(card => card.getAttribute("data-drafted")));
      expect(review.map(id => CARD_MAP[id as CardId].name)).toEqual(names);
      await page.locator("#draft-review").click();
    }
    await page.locator("#draft-again").click();
    await expect(progress.locator("img")).toHaveCount(0);
    await expect(page.locator("#draft-turn")).not.toContainText("Picked");
  });
}

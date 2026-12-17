import { observeCombatAudio, playedCombatAudio } from "./audio-helpers";
import { CURRENT_RULES } from "../../src/game/match-pacing";
import { expect, test, type Page } from "@playwright/test";
import { STARTER_DECK } from "../../src/game/cards";

test.use({ serviceWorkers: "block" });

async function open(page: Page, history: unknown[] = [], sound = false) {
  await page.addInitScript(({ history, sound }) => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound,
        music: false,
        history,
      }),
    );
  }, { history, sound });
  await page.goto("/");
  await page.waitForFunction(
    () => (window as any).__arena?.state.loadedElixir === 8,
  );
}

for (const [mode, start, seconds, initialRate, overtime, finalRate] of [
  ["classic", 6, 2.8, 1, 2, 3],
  ["double", 0, 1.4, 2, 2, 2],
  ["triple", 0, 0.93, 3, 3, 3],
  ["ramp", 3, 2.8, 1, 4, 5],
  ["seven", 0, 0.4, 7, 7, 7],
] as const) {
  test(`${mode} shows its starting elixir through the intro and then fills at the package rate`, async ({
    page,
  }) => {
    await open(page);
    if (mode !== "classic") {
      await page.locator(".mode-select").click();
      await page.locator('[data-mode="' + mode + '"]').click();
    }
    await page.locator("#battle-button").click();
    const bar = page.locator("#elixir-hud");
    await expect(bar).toHaveAttribute("aria-valuenow", String(start));
    await expect(bar).toHaveAttribute(
      "aria-valuetext",
      new RegExp(initialRate + " times"),
    );
    await page.waitForFunction(() => (window as any).__arena.state.time >= 1.5);
    await page.locator("#pause-button").click();
    const { time, elixir, rulesVersion } = await page.evaluate(
      () => (window as any).__arena.state,
    );
    expect(rulesVersion).toBe(CURRENT_RULES);
    expect(elixir).toBeCloseTo(start + time / seconds, 8);
    expect(Number(await bar.getAttribute("aria-valuenow"))).toBeCloseTo(
      elixir,
      2,
    );
  });

  test(`${mode} replay shows the two-minute overtime clock and correct final rate`, async ({
    page,
  }, info) => {
    const replay = {
      version: mode === "classic" || mode === "double" ? 71 : CURRENT_RULES,
      seed: 90,
      mode,
      deck: STARTER_DECK,
      enemyDeck: STARTER_DECK,
      ...(mode === "classic" ? { pacing: "standard" } : {}),
      duration: 9000,
      actions: [],
    };
    if (mode === "ramp") await observeCombatAudio(page);
    await open(page, [
      {
        id: 1,
        date: "2026-12-16T12:00:00Z",
        mode,
        winner: "draw",
        crowns: [0, 0],
        replay,
      },
    ], mode === "ramp");
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator('[data-replay="0"]').click();
    await page
      .getByRole("button", { name: "Pause replay", exact: true })
      .click();
    const seek = page.locator("#replay-seek");
    const warnings = () => playedCombatAudio(page, ["/assets/audio/apk_60_sec_warn_02_v2.ogg"]);
    if (mode === "ramp") {
      await seek.fill("19.9");
      await page.getByRole("button", { name: "Resume replay", exact: true }).click();
      await expect.poll(warnings).toHaveLength(1);
      await page.getByRole("button", { name: "Pause replay", exact: true }).click();
      await expect(page.locator("#elixir-rate text")).toHaveText("x2");
    }
    await seek.fill("60");
    await expect(page.locator("#match-clock")).toHaveText("2:00");
    await expect(page.locator("#phase-label")).toHaveText("SUDDEN DEATH");
    await expect(page.locator("#elixir-rate text")).toHaveText("x" + overtime);
    await seek.fill("81");
    await expect(page.locator("#match-clock")).toHaveText("0:57");
    await expect(page.locator("#elixir-rate text")).toHaveText(
      "x" + finalRate,
    );
    await page.screenshot({ path: info.outputPath(`${mode}-overtime.png`) });
    await seek.fill("70");
    if (mode === "ramp") expect(await warnings()).toHaveLength(1);
    await expect(page.locator("#elixir-rate text")).toHaveText("x" + overtime);
  });
}

for (const [version, name, cost, count] of [
  [68, "Fire Spirits", 2, 3],
  [69, "Fire Spirit", 1, 1],
] as const) {
  test(`rules ${version} retain the Fire Spirit hand, artwork label and squad size`, async ({ page }) => {
    const deck = ["fire-spirits", ...STARTER_DECK.slice(1)];
    await open(page, [{
      id: 1,
      date: "2026-12-16T12:00:00Z",
      mode: "classic",
      winner: "draw",
      crowns: [0, 0],
      replay: {
        version, seed: 1, mode: "classic", pacing: "standard", duration: 9000,
        deck, enemyDeck: STARTER_DECK, actions: [],
      },
    }]);
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator('[data-replay="0"]').click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    const card = page.locator('#hand [data-native-card="fire-spirits"]');
    await expect(card).toHaveAttribute("aria-label", `Inspect ${name}, ${cost} elixir`);
    await card.click();
    await expect(page.locator(".detail-art.native-card-ready text"))
      .toHaveText([String(cost), name, "Level 11"]);
    await expect(page.locator('[data-card-stat="Count"] b')).toHaveText(String(count));
  });
}


for (const [version, id, name, cost, portrait] of [
  [70, "heal", "Heal", 3, "portrait-heal.webp"],
  [71, "heal", "Heal Spirit", 1, "portrait-heal-spirit.webp"],
  [71, "furnace", "Furnace", 4, "portrait-furnace.webp"],
  [72, "furnace", "Furnace", 4, "portrait-furnace-rework.webp"],
  [72, "three-musketeers", "Three Musketeers", 9, "portrait-three-musketeers.webp"],
  [73, "knight", "Knight", 3, "portrait-knight.webp"],
  [74, "knight", "Knight", 3, "portrait-knight.webp"],
  [74, "dark-prince", "Dark Prince", 4, "portrait-dark-prince.webp"],
  [75, "dark-prince", "Dark Prince", 4, "portrait-dark-prince.webp"],
  [74, "miner", "Miner", 3, "portrait-miner.webp"],
  [75, "miner", "Miner", 3, "portrait-miner.webp"],
  [74, "bandit", "Bandit", 3, "portrait-bandit.webp"],
  [75, "bandit", "Bandit", 3, "portrait-bandit.webp"],
  [75, "balloon", "Balloon", 5, "portrait-balloon.webp"],
  [76, "balloon", "Balloon", 5, "portrait-balloon.webp"],
  [76, "ice-golem", "Ice Golem", 2, "portrait-ice-golem.webp"],
  [76, "ice-spirit", "Ice Spirit", 1, "portrait-ice-spirit.webp"],
  [76, "sparky", "Sparky", 6, "portrait-sparky.webp"],
  [77, "sparky", "Sparky", 6, "portrait-sparky.webp"],
  [76, "executioner", "Executioner", 5, "portrait-executioner.webp"],
  [77, "executioner", "Executioner", 5, "portrait-executioner.webp"],
  [77, "bowler", "Bowler", 5, "portrait-bowler.webp"],
  [76, "inferno-dragon", "Inferno Dragon", 4, "portrait-inferno-dragon.webp"],
  [77, "inferno-dragon", "Inferno Dragon", 4, "portrait-inferno-dragon.webp"],
  [77, "rage", "Rage", 2, "portrait-rage.webp"],
  [78, "rage", "Rage", 2, "portrait-rage.webp"],
  [77, "lumberjack", "Lumberjack", 4, "portrait-lumberjack.webp"],
  [78, "lumberjack", "Lumberjack", 4, "portrait-lumberjack.webp"],
  [78, "bomb-tower", "Bomb Tower", 4, "portrait-bomb-tower.webp"],
  [79, "bomb-tower", "Bomb Tower", 4, "portrait-bomb-tower.webp"],
  [78, "mortar", "Mortar", 4, "portrait-mortar.webp"],
  [79, "mortar", "Mortar", 4, "portrait-mortar.webp"],
  [79, "x-bow", "X-Bow", 6, "portrait-x-bow.webp"],
  [79, "cannon", "Cannon", 3, "portrait-cannon.webp"],
  [79, "inferno-tower", "Inferno Tower", 5, "portrait-inferno-tower.webp"],
  [79, "rocket", "Rocket", 6, "portrait-rocket.webp"],
  [80, "rocket", "Rocket", 6, "portrait-rocket.webp"],
  [79, "fireball", "Fireball", 4, "portrait-fireball.webp"],
  [80, "fireball", "Fireball", 4, "portrait-fireball.webp"],
  [79, "zap", "Zap", 2, "portrait-zap.webp"],
  [80, "zap", "Zap", 2, "portrait-zap.webp"],
  [79, "arrows", "Arrows", 3, "portrait-arrows.webp"],
  [80, "arrows", "Arrows", 3, "portrait-arrows.webp"],
  [79, "electro-wizard", "Electro Wizard", 4, "portrait-electro-wizard.webp"],
  [80, "electro-wizard", "Electro Wizard", 4, "portrait-electro-wizard.webp"],
  [80, "graveyard", "Graveyard", 5, "portrait-graveyard.webp"],
  [81, "graveyard", "Graveyard", 5, "portrait-graveyard.webp"],
  [81, "lightning", "Lightning", 6, "portrait-lightning.webp"],
  [82, "lightning", "Lightning", 6, "portrait-lightning.webp"],
  [81, "freeze", "Freeze", 4, "portrait-freeze.webp"],
  [82, "freeze", "Freeze", 4, "portrait-freeze.webp"],
  [82, "poison", "Poison", 4, "portrait-poison.webp"],
  [83, "poison", "Poison", 4, "portrait-poison.webp"],
  [83, "tornado", "Tornado", 3, "portrait-tornado.webp"],
  [84, "tornado", "Tornado", 3, "portrait-tornado.webp"],
  [79, "tesla", "Tesla", 4, "portrait-tesla.webp"],
  [73, "three-musketeers", "Three Musketeers", 9, "portrait-three-musketeers-rework.webp"],
] as const) {
  test(`rules ${version} show ${name} in the replay hand and inspector`, async ({ page }, info) => {
    const deck = [id, ...STARTER_DECK.filter(card => card !== id).slice(-7)];
    await open(page, [{
      id: 1, date: "2026-12-16T12:00:00Z", mode: "classic", winner: "draw", crowns: [0, 0],
      replay: {
        version, seed: 1, mode: "classic", pacing: "standard", duration: 9000,
        deck, enemyDeck: STARTER_DECK, actions: [],
      },
    }]);
    await page.getByRole("button", { name: "Battle log", exact: true }).click();
    await page.locator('[data-replay="0"]').click();
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    const card = page.locator(`#hand [data-native-card="${id}"]`);
    await expect(card).toHaveAttribute("aria-label", `Inspect ${name}, ${cost} elixir`);
    await expect(card.locator(`image[href$="${portrait}"]`)).toHaveCount(1);
    await card.click();
    await expect(page.locator(".detail-art.native-card-ready text"))
      .toHaveText([String(cost), name, "Level 11"]);
    await expect(page.locator(`.detail-art image[href$="${portrait}"]`)).toHaveCount(1);
    if (id === "tornado") {
      await expect(page.locator('[data-card-stat="Duration"] b')).toHaveText(version === 83 ? "3.05 s" : "1.05 s");
      if (version === 84) {
        await expect(page.locator('[data-card-stat="Damage per hit"] b')).toHaveText("84");
        await expect(page.locator('[data-card-stat="Crown Tower damage"] b')).toHaveText("23");
      } else await expect(page.locator('[data-card-stat="Damage per second"] b')).toHaveText("94");
    } else if (id === "poison") {
      await expect(page.locator('[data-card-stat="Damage per second"] b')).toHaveText(version === 82 ? "121" : "92");
      await expect(page.locator('[data-card-stat="Crown Tower / second"] b')).toHaveText(version === 82 ? "49" : "20");
      const slow = page.locator('[data-card-stat="Movement slow"] b');
      if (version === 83) await expect(slow).toHaveText("15%");
      else await expect(slow).toHaveCount(0);
    } else if (id === "lightning") {
      await expect(page.locator('[data-card-stat="Damage per strike"] b')).toHaveText(version === 81 ? "1,378" : "1,057");
      await expect(page.locator('[data-card-stat="Crown Tower damage"] b')).toHaveText(version === 81 ? "552" : "265");
      await expect(page.locator('[data-card-stat="Strike interval"] b')).toHaveText(version === 81 ? "0.46 s" : "0.5 s");
    } else if (id === "freeze") {
      await expect(page.locator('[data-card-stat="Duration"] b')).toHaveText(version === 81 ? "5.5 s" : "3.5 s");
      if (version === 82) {
        await expect(page.locator('[data-card-stat="Damage"] b')).toHaveText("148");
        await expect(page.locator('[data-card-stat="Crown Tower damage"] b')).toHaveText("38");
      } else await expect(page.locator('[data-card-stat="Damage"]')).toHaveCount(0);
    } else if (id === "graveyard") {
      await expect(page.locator('[data-card-stat="Duration"] b')).toHaveText(version === 80 ? "10 s" : "9 s");
      await expect(page.locator('[data-card-stat="Radius"] b')).toHaveText(version === 80 ? "5 tiles" : "4 tiles");
      await expect(page.locator('[data-card-stat="First spawn"] b')).toHaveText(version === 80 ? "1.5 s" : "2.2 s");
      if (version === 81) {
        await expect(page.locator('[data-card-stat="Skeletons"] b')).toHaveText("12");
        await expect(page.locator('[data-card-stat="Last spawn"] b')).toHaveText("8.2 s");
        await expect(page.locator('[data-card-stat="Deploy time"] b')).toHaveText("0.5 s");
        await expect(page.locator('[data-card-stat="Spawn interval"]')).toHaveCount(0);
      } else await expect(page.locator('[data-card-stat="Spawn interval"] b')).toHaveText("0.5 s");
    } else if (id === "arrows" || id === "fireball" || id === "rocket" || id === "zap") {
      const damage = { arrows: [147, 75], fireball: [276, 159], rocket: [594, 342], zap: [77, 48] };
      await expect(page.locator('[data-card-stat="Crown Tower damage"] b')).toHaveText(String(damage[id][version - 79]));
      if (id === "arrows")
        await expect(page.locator('[data-card-stat="Waves"] b')).toHaveText(version === 79 ? "1" : "3");
    } else if (id === "electro-wizard") {
      const shock = page.locator('[data-card-stat="Deploy damage"] b');
      if (version === 80) await expect(shock).toHaveText("192");
      else await expect(shock).toHaveCount(0);
    } else if (id === "heal")
      await expect(page.locator('[data-card-stat="Healing per pulse"]')).toHaveCount(version === 71 ? 1 : 0);
    else if (id === "knight") {
      await expect(page.locator('[data-card-stat="Hitpoints"] b')).toHaveText(version === 74 ? "1,766" : "1,666");
      await expect(page.locator('[data-card-stat="Hit interval"] b')).toHaveText(version === 74 ? "1.2 s" : "1.1 s");
    } else if (id === "dark-prince") {
      await expect(page.locator('[data-card-stat="Shield hitpoints"] b')).toHaveText(version === 75 ? "240" : "322");
      await expect(page.locator('[data-card-stat="Charge distance"] b')).toHaveText(version === 75 ? "3 tiles" : "2.5 tiles");
    } else if (id === "miner") {
      await expect(page.locator('[data-card-stat="Crown Tower damage"] b')).toHaveText(version === 75 ? "39" : "78");
    } else if (id === "rage" || id === "lumberjack") {
      const label = id === "rage" ? "Duration" : "Death Rage duration";
      const damage = id === "rage" ? "Impact damage" : "Bottle damage";
      await expect(page.locator(`[data-card-stat="${label}"] b`)).toHaveText(
        version === 77 ? "8.5 s" : id === "rage" ? "4.5 s" : "5.5 s",
      );
      const packet = page.locator(`[data-card-stat="${damage}"] b`);
      if (version === 78) await expect(packet).toHaveText("179");
      else await expect(packet).toHaveCount(0);
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.screenshot({ path: info.outputPath(`${id}-rules-${version}.png`), animations: "disabled" });
    } else if (id === "sparky") {
      await expect(page.locator('[data-card-stat="Charge time"] b')).toHaveText(version === 77 ? "3 s" : "4.5 s");
      await expect(page.locator('[data-card-stat="Recoil"]')).toHaveCount(version === 77 ? 1 : 0);
    } else if (id === "bowler" || id === "executioner") {
      await expect(page.locator('[data-card-stat="Projectile range"] b')).toHaveText(version === 77 ? "7 tiles" : "6.5 tiles");
    } else if (id === "bomb-tower") {
      const bomb = page.locator('[data-card-stat="Death bomb damage"] b');
      if (version === 79) {
        await expect(bomb).toHaveText("222");
        await expect(page.locator('[data-card-stat="Bomb targets"] b')).toHaveText("Air & ground");
      } else await expect(bomb).toHaveCount(0);
    } else if (id === "mortar" || id === "x-bow") {
      await expect(page.locator('[data-card-stat="Deploy time"] b')).toHaveText(version === 79 ? "3.5 s" : "4 s");
      if (id === "mortar")
        await expect(page.locator('[data-card-stat="Minimum range"] b')).toHaveText(version === 79 ? "3.5 tiles" : "4.5 tiles");
    } else if (id === "inferno-tower") {
      await expect(page.locator('[data-card-stat="Stage 3 damage"] b')).toHaveText("847");
    } else if (id === "tesla") {
      await expect(page.locator('[data-card-stat="Lifetime"] b')).toHaveText("25 s");
    } else if (id === "cannon") {
      await expect(page.locator('[data-card-stat="Damage per hit"] b')).toHaveText("202");
    } else if (id === "inferno-dragon") {
      await expect(page.locator('[data-card-stat="Stage 3 damage"] b')).toHaveText(version === 77 ? "422" : "424");
    } else if (id === "balloon") {
      await expect(page.locator('[data-card-stat="Bomb delay"] b')).toHaveText(version === 76 ? "3 s" : "1 s");
      await expect(page.locator('[data-card-stat="Death bomb damage"] b')).toHaveText(version === 76 ? "240" : "330");
    } else if (id === "ice-golem") {
      await expect(page.locator('[data-card-stat="Slow field duration"] b')).toHaveText("1 s");
      await expect(page.locator('[data-card-stat="Slow duration"] b')).toHaveText("2.5 s");
    } else if (id === "ice-spirit") {
      await expect(page.locator('[data-card-stat="Freeze duration"] b')).toHaveText("1.1 s");
    } else if (id === "bandit") {
      await expect(page.locator('[data-card-stat="Dash preparation"] b')).toHaveText(version === 75 ? "0.8 s" : "1 s");
      await expect(page.locator('[data-card-stat="Dash damage"] b')).toHaveText(version === 75 ? "389" : "387");
    } else if (id === "three-musketeers") {
      await expect(page.locator('[data-card-stat="Attack windup"] b')).toHaveText(version === 73 ? "0.6–0.65 s" : "0.5 s");
      await expect(page.locator('[data-card-stat="Projectile speed"] b')).toHaveText("16.67 tiles/s");
      await expect(page.locator('[data-card-stat="Melee damage"]')).toHaveCount(version === 73 ? 1 : 0);
      await expect(page.locator('[data-card-stat="Hitpoints per troop"] b')).toHaveText(version === 73 ? "906" : "720");
    } else {
      await expect(page.locator('[data-card-stat="Lifetime"]')).toHaveCount(version === 71 ? 1 : 0);
      await expect(page.locator('[data-card-stat="Spawns"] b')).toHaveText(version === 71 ? "2 Fire Spirits" : "1 Fire Spirit");
    }
    if (["tornado", "poison", "freeze", "lightning", "graveyard", "arrows", "electro-wizard", "mortar", "bomb-tower", "x-bow"].includes(id))
      await page.screenshot({ path: info.outputPath(`${id}-rules-${version}.png`), animations: "disabled" });
  });
}

import { expect, it } from "vitest";
import { Battle, STEP } from "../src/game/engine";
import { abilities, championHits, type Champion } from "../src/game/champions";
import { heroes, type Hero } from "../src/game/heroes";
import { BEAM_RULES, CURRENT_RULES } from "../src/game/match-pacing";
import { STARTER_DECK } from "../src/game/cards";
import { deckLevels } from "../src/game/battle-levels";
import { cook } from "../src/game/tower-troops";
import settings from "../src/game/apk-interactions.json";
import { applySnapshot, snapshot } from "../src/network/perspective";
import { abilityPreview } from "../src/ui/ability-preview";
import { championStatus, soulHint } from "../src/ui/champion-status";
import { collectionStats, upgradeStats } from "../src/ui/upgrade-stats";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

function advance(b: Battle, ticks: number) {
  for (let i = 0; i < ticks; i++) b.step();
}

function setup(id: Champion, archived = false) {
  const deck = [id, ...STARTER_DECK.slice(1)];
  const options = {
    ai: false,
    seed: 7,
    deck,
    levels: deckLevels(deck, { [id]: 1 }),
  };
  const b = archived
    ? archivedBattle(BEAM_RULES, options)
    : new Battle(options);
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 4, 22).ok).toBe(true);
  advance(b, 70);
  for (const e of b.entities) {
    e.speed = 0;
    e.cooldown = 100;
  }
  b.players.blue.elixir = 10;
  const unit = b.entities.find((e) => e.card === id)!;
  const status = () => championStatus(id, unit, b);
  const boost = () => {
    const tower = b.entities.find((e) => e.king && e.team === "blue")!;
    tower.pancakeTarget = unit.id;
    tower.pancakeAt = 10;
    expect(cook(tower, b.entities, 10, b.rulesVersion)).toBe(unit);
    expect(unit.battleLevel).toBe(13);
  };
  const pay = () => expect(b.activateAbility("blue", id).ok).toBe(true);
  return { b, unit, boost, status, pay };
}

it.each(Object.keys(abilities) as Champion[])(
  "matches %s card timings, combat and level comparisons",
  (id) => {
    const { b, unit, pay, status } = setup(id);
    const preview = abilityPreview(id, "", CURRENT_RULES, 12);
    const { trigger, cast } = settings.casts[id];
    expect(abilityPreview(id, "", BEAM_RULES, 12)).toBe("");
    expect(status()).toBeUndefined();
    pay();
    if (trigger) {
      expect(preview).toContain(`Trigger · ${trigger / 1000} s`);
      expect(preview).toContain(`Cast · ${cast / 1000} s`);
      const caster =
        id === "goblinstein"
          ? b.entities.find((e) => e.id === unit.partnerId)!
          : unit;
      expect(caster.castUntil).toBe(b.tick + Math.ceil(cast / (1000 * STEP)));
      advance(b, Math.ceil(trigger / (1000 * STEP)) - 1);
      expect(status()?.label).toBe("Casting");
      b.step();
      expect(status()?.label).not.toBe("Casting");
    } else {
      expect(preview).toContain("No cast delay");
      expect(status()?.label).toBe("Seeking target");
    }
    for (const [label] of championHits(id)) {
      const row = upgradeStats(id, 12).find((r) => r.label === label)!;
      expect(preview).toContain(`<b>${row.before}</b>`);
      expect(row.after).toBeGreaterThan(row.before);
    }
  },
);

it.each(Object.keys(heroes) as Hero[])(
  "shows %s timing only on the Hero form",
  (id) => {
    const { trigger, cast } = heroes[id];
    expect(abilityPreview(id, "", CURRENT_RULES, 11)).toBe("");
    expect(abilityPreview(id, "evo", CURRENT_RULES, 11)).toBe("");
    const preview = abilityPreview(id, "hero", CURRENT_RULES, 11);
    expect(preview).toContain(
      cast ? `Cast · ${cast / 1000} s` : "No cast delay",
    );
    if (trigger) expect(preview).toContain(`Trigger · ${trigger / 1000} s`);
  },
);

it("allows the second escape exactly 90 ticks after tick 70 and preserves the archived rounding", () => {
  for (const archived of [false, true]) {
    const { b, unit, pay, status } = setup("boss-bandit", archived);
    pay();
    advance(b, 6);
    expect(status()?.label).toBe("Escape");
    advance(b, 21);
    expect(status()).toMatchObject({ phase: "cooldown", badge: "2.1s" });
    advance(b, 62);
    expect(b.abilityActor("blue", "boss-bandit")).toBeUndefined();
    b.step();
    if (archived) {
      expect(b.abilityActor("blue", "boss-bandit")).toBeUndefined();
      b.step();
    }
    expect(status()).toBeUndefined();
    expect(b.abilityActor("blue", "boss-bandit")).toBe(unit);
    pay();
    advance(b, 100);
    expect(b.activateAbility("blue", "boss-bandit").ok).toBe(false);
  }
});

it("shows actual held cast time, protection and expiry on both peer views", () => {
  const { b, unit, pay, status } = setup("monk");
  pay();
  unit.capturedBy = b.entities.find((e) => e.king && e.team === "red")!.id;
  advance(b, 5);
  expect(status()).toMatchObject({ label: "Casting", badge: "0.7s" });
  delete unit.capturedBy;
  advance(b, 21);
  expect(status()).toMatchObject({ label: "Protected", badge: "4.0s" });
  const other = new Battle({ ai: false });
  applySnapshot(other, snapshot(b), "red");
  const monk = other.entities.find((e) => e.card === "monk")!;
  expect(monk.team).toBe("red");
  expect(championStatus("monk", monk, other)).toEqual(status());
  advance(b, 121);
  expect(status()).toBeUndefined();
});

it("counts souls collected during casting in the summoned group", () => {
  const { b, unit, pay } = setup("skeleton-king");
  unit.souls = 9;
  expect(soulHint(unit)).toContain("summons 15 Skeletons");
  pay();
  for (let i = 0; i < 2; i++) {
    const enemy = b["spawn"]("giant", "red", 5, 9, false, 0);
    b["hurt"](enemy, enemy.hp, true);
  }
  advance(b, 15);
  expect(soulHint(unit)).toBe("10 of 10 souls, summons 16 Skeletons");
  expect(b.entities.filter((e) => e.card === "skeletons")).toHaveLength(16);
});

it.each([
  ["goblinstein", "Link per hit"],
  ["barbarian-king", "Grab damage"],
  ["golden-knight", "Dash damage"],
  ["boss-bandit", "Dash damage"],
  ["monk", "Third punch"],
  ["little-prince", "Rescue damage"],
  ["mighty-miner", "Bomb damage"],
  ["mighty-miner", "Stage 2 damage"],
  ["mighty-miner", "Stage 3 damage"],
] as const)(
  "uses the current body's level for %s %s and the original level in older battles",
  (id, label) => {
    for (const archived of [true, false]) {
      const { b, unit, boost, pay } = setup(id, archived);
      const stats = Object.fromEntries(collectionStats(id, archived ? 12 : 13));
      const target = b["spawn"]("giant", "red", unit.x, unit.y - 1, false, 0);
      target.speed = 0;
      target.cooldown = 100;
      const health = target.hp;
      if (id === "monk" || label.startsWith("Stage")) {
        boost();
        unit.comboTarget = target.id;
        unit.combo = id === "monk" ? 2 : label === "Stage 2 damage" ? 5 : 10;
        b["releaseAttack"](unit, target, unit.damage);
      } else if (id === "boss-bandit") {
        target.y = unit.y - 4;
        b["stepApproach"](unit, target);
        boost();
        for (let i = 0; i < 30 && target.hp === health; i++)
          b["stepApproach"](unit, target);
      } else {
        pay();
        boost();
        for (let i = 0; i < 45 && target.hp === health; i++) b.step();
      }
      expect(health - target.hp, "rules " + b.rulesVersion).toBe(stats[label]);
    }
  },
);

it("keeps the level when the bomb was planted even if the Miner levels up during the fuse", () => {
  const { b, unit, boost, pay } = setup("mighty-miner");
  pay();
  advance(b, 15);
  const bomb = b.projectiles.find((p) => p.source === unit.id && p.damage)!;
  expect(bomb.damage).toBe(
    Object.fromEntries(collectionStats("mighty-miner", 12))["Bomb damage"],
  );
  boost();
  advance(b, 10);
  expect(bomb.damage).toBe(365);
});

it("ends the link indicator when the paired Doctor falls", () => {
  const { b, unit, status, pay } = setup("goblinstein");
  pay();
  advance(b, 2);
  expect(status()?.label).toBe("Linked");
  b.entities.find((e) => e.id === unit.partnerId)!.hp = 0;
  expect(status()).toBeUndefined();
});

it("restores both paid escapes after seeking back into the cooldown", () => {
  const id = "boss-bandit";
  const deck: typeof STARTER_DECK = [id, ...STARTER_DECK.slice(1)];
  const game = [1, 2, 3, 4, 5, 6, 7, 8]
    .map((seed) => new Battle({ ai: false, deck, seed }))
    .find((b) => b.players.blue.hand.includes(id))!;
  advance(game, 300);
  expect(game.play("blue", game.players.blue.hand.indexOf(id), 4, 22).ok).toBe(
    true,
  );
  advance(game, 60);
  expect(game.activateAbility("blue", id).ok).toBe(true);
  advance(game, 90);
  expect(game.activateAbility("blue", id).ok).toBe(true);
  advance(game, 90);
  const playback = new Battle({ replay: game.exportReplay() });
  advance(playback, 400);
  const restore = playback.captureReplayCheckpoint();
  const actor = () => playback.entities.find((e) => e.card === id)!;
  for (let i = 0; i < 2; i++) {
    restore();
    expect(championStatus(id, actor(), playback)?.phase).toBe("cooldown");
    advance(playback, 100);
    expect(playback.actions).toEqual(game.actions);
    expect(actor().abilityUses).toBe(2);
    expect(championStatus(id, actor(), playback)).toBeUndefined();
  }
});

it("uses the tower-specific link hit on the next pulse after a Chef boost", () => {
  const { b, unit, pay, boost } = setup("goblinstein");
  const target = b.entities.find((e) => e.team === "red" && e.king)!;
  Object.assign(target, { x: unit.x, y: unit.y, hp: 9999, maxHp: 9999 });
  pay();
  advance(b, 2);
  expect(9999 - target.hp).toBe(25);
  boost();
  advance(b, 15);
  expect(9999 - target.hp).toBe(25 + 28);
});

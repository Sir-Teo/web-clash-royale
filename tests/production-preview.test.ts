import collection from "../src/game/apk-collection.json";
import { expect, it } from "vitest";
import { Battle, STEP } from "../src/game/engine";
import { CARD_MAP, type CardId } from "../src/game/cards";
import { CURRENT_RULES, TICKS_PER_SECOND } from "../src/game/match-pacing";
import { summonProfile } from "../src/game/summon-clock";
import {
  productionPlan,
  productionPreview,
} from "../src/ui/production-preview";
import { productionStatus } from "../src/ui/production-status";
import { cardDetails } from "../src/ui/card-details";
import { collectionStats, upgradeStats } from "../src/ui/upgrade-stats";
import { stageCard } from "./fixtures/hand";

const cards = [
  "goblin-hut",
  "barbarian-hut",
  "tombstone",
  "night-witch",
  "witch",
  "furnace",
] as const;
function setup(card: CardId, level?: number, version = CURRENT_RULES) {
  const deck: CardId[] = [
    card,
    "knight",
    "ice-spirit",
    "bats",
    "goblins",
    "bomber",
    "arrows",
    "giant",
  ];
  const live = new Battle({
    ai: false,
    seed: 2,
    deck,
    levels: level ? Object.fromEntries(deck.map((c) => [c, level])) : undefined,
  });
  const battle =
    version === CURRENT_RULES
      ? live
      : new Battle({ replay: { ...live.exportReplay(), version } });
  for (const tower of battle.entities) tower.active = false;
  const owner = battle.players.blue;
  owner.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", card), 9, 22).ok).toBe(
    true,
  );
  const parent = battle.entities.at(-1)!;
  parent.speed = 0;
  const target = () => {
    const enemy = battle["spawn"]("giant", "red", 9, 17);
    enemy.hp = 100000;
    enemy.speed = 0;
    enemy.active = false;
    return enemy;
  };
  return { battle, parent, owner, target };
}

for (const id of [...cards, "elixir-collector"] as const)
  it.each(["normal", "rage", "slow", "both"] as const)(
    id + " matches each production update at %s speed",
    (rate) => {
      const { battle, parent, owner, target } = setup(id);
      const plan = productionPlan(id, rate)!;
      if (plan.reach) target();
      if (rate === "rage" || rate === "both") parent.rage = { remaining: 150 };
      if (rate === "slow" || rate === "both") parent.slow = { remaining: 150 };
      // The summoner can act on deployment's final step. The Collector starts one step later.
      while (parent.deploy > (plan.child ? STEP + 1e-8 : 0)) battle.step();
      const actual = [];
      let lastId = battle.entities.at(-1)!.id;
      let onDeath = 0;
      for (let tick = 1; tick <= plan.duration * TICKS_PER_SECOND; tick++) {
        owner.elixir = 0;
        battle.step();
        const born = battle.entities.filter(
          (e) => e.id > lastId && e.card === plan.child,
        );
        for (const e of born) {
          lastId = e.id;
          e.active = false;
        }
        const count = plan.child ? born.length : Math.floor(owner.elixir);
        if (parent.hp <= 0) {
          expect(tick).toBe(plan.duration * TICKS_PER_SECOND);
          onDeath = count;
          break;
        }
        if (count) actual.push({ tick, count });
      }
      expect(actual).toEqual(plan.events);
      if (parent.lifetime) expect(onDeath).toBe(plan.onDeath);
      else {
        const before = battle.entities.length;
        battle["hurt"](parent, parent.hp);
        expect(battle.entities.length - before).toBe(plan.onDeath);
      }
    },
  );

it.each(cards)("uses the purchased %s level for each summon", (id) => {
  const child = summonProfile(id)!.child as CardId;
  const details = Object.fromEntries(
    cardDetails(id).stats.map((row) => [row.label, row.value]),
  );
  expect(details["Spawn hitpoints"]).toBe(String(CARD_MAP[child].hp));
  expect(details["Spawn damage per hit"]).toBe(String(CARD_MAP[child].damage));
  for (const level of [
    collection.upgrades[CARD_MAP[id].rarity].first + 1,
    11,
    16,
  ]) {
    const { battle, target } = setup(id, level);
    if (id === "goblin-hut") target();
    for (
      let i = 0;
      i < 100 && !battle.entities.some((e) => e.card === child);
      i++
    )
      battle.step();
    const unit = battle.entities.find((e) => e.card === child)!;
    const values = Object.fromEntries(collectionStats(id, level));
    expect(values["Spawn hitpoints"]).toBe(unit.maxHp);
    expect(values["Spawn damage per hit"]).toBe(unit.damage);
    const changes = upgradeStats(id, level - 1);
    expect(changes.find((row) => row.label === "Spawn hitpoints")?.after).toBe(
      unit.maxHp,
    );
    expect(
      changes.find((row) => row.label === "Spawn damage per hit")?.after,
    ).toBe(unit.damage);
  }
});

it("retains the extra Barbarian on the final tick only in archived tournament matches", () => {
  for (const [version, level, total] of [
    [136, undefined, 8],
    [136, 11, 7],
    [137, undefined, 7],
    [137, 11, 7],
  ] as const) {
    const { battle, parent } = setup("barbarian-hut", level, version);
    while (parent.hp > 0 && battle.tick < 940) battle.step();
    expect(battle.tick).toBe(total === 8 ? 930 : 929);
    expect(battle.entities.filter((e) => e.card === "barbarians")).toHaveLength(
      total,
    );
  }
  expect(productionPreview("barbarian-hut", "", 136)).toBe("");
  expect(productionPlan("knight")).toBeUndefined();
});

it("shows the Hut's paused and final states even when the nearest troop leaves", () => {
  const { battle, parent, target } = setup("goblin-hut");
  const status = () => productionStatus(parent, battle);
  expect(status()).toBeUndefined();
  while (parent.deploy > 0) battle.step();
  expect(status()?.phase).toBe("idle");
  const enemy = target();
  battle.step();
  expect(status()?.phase).toBe("running");
  enemy.y = 10;
  const fill = status()!.fill;
  for (let i = 0; i < 15; i++) battle.step();
  expect(status()).toMatchObject({ phase: "idle", fill });
  enemy.y = 17;
  parent.stun = 1;
  battle.step();
  expect(status()).toMatchObject({ phase: "paused", fill });
  parent.stun = 0;
  parent.hp = parent.decayStep! * 3;
  expect(status()?.phase).toBe("last");
  for (let i = 0; i < 3; i++) battle.step();
  expect(status()).toBeUndefined();
});

it("switches to the evolved Furnace clock during combat and restores the walking clock", () => {
  const { battle, parent } = setup("furnace");
  parent.evolved = true;
  while (parent.deploy > STEP + 1e-8) battle.step();
  const actual = [];
  for (let tick = 1; tick <= 900; tick++) {
    parent.attack = 1;
    const before = battle.entities.at(-1)!.id;
    battle.step();
    if (battle.entities.at(-1)!.id > before) actual.push({ tick, count: 1 });
  }
  expect(actual).toEqual(productionPlan("furnace", "normal", true)!.events);
  expect(productionStatus(parent, battle)?.phase).toBe("firing");
  parent.attack = 0;
  parent.move = 1;
  battle.step();
  expect(parent.quickSpawn).toBeUndefined();
  expect(productionStatus(parent, battle)?.phase).toBe("running");
});

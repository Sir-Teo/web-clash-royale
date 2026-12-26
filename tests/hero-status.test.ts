import { expect, it } from "vitest";
import { breakfastProgress, breakfastStages } from "../src/game/breakfast";
import { Battle } from "../src/game/engine";
import { heroStats, heroes, type Hero } from "../src/game/heroes";
import { heroStatus } from "../src/ui/hero-status";
import {
  collectionStats,
  heroDetails,
  upgradeStats,
} from "../src/ui/upgrade-stats";
import { stageCard } from "./fixtures/hand";

function advance(b: Battle, steps: number) {
  for (let i = 0; i < steps; i++) b.step();
}

function deployed(hero: Hero, queued = false) {
  const b = new Battle({ hero, ai: false, seed: 123 });
  const status = () => heroStatus(hero, b);
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", hero), 4, 22).ok).toBe(true);
  if (hero === "mega-minion") b["spawn"]("giant", "red", 4, 8, false, 0);
  if (!queued) advance(b, hero === "barbarian-barrel" ? 100 : 65);
  if (hero === "goblins") {
    for (const e of b.entities.filter((e) => e.hero)) b["hurt"](e, 10000);
    b.step();
  }
  for (const e of b.entities) {
    e.speed = 0;
    e.cooldown = 100;
  }
  const actor = b.abilityActor("blue", hero)!;
  const pay = () => {
    b.players.blue.elixir = 10;
    expect(b.activateAbility("blue", hero).ok).toBe(true);
  };
  return { b, actor, status, pay };
}

it.each(Array.from({ length: 14 }, (_, i) => i + 3))(
  "compares all breakfast tiers to the deployed level %i",
  (level) => {
    const stages = breakfastStages(level);
    expect(stages.map((s) => s.at)).toEqual([0, 23, 45, 67]);
    expect(stages.map((s) => s.gain)).toEqual([
      1,
      2,
      3,
      Math.min(20 - level, 5),
    ]);
    for (const stage of stages) {
      const { actor, b, pay, status } = deployed("mini-pekka");
      actor.age = stage.at || 1;
      actor.battleLevel = level;
      expect(b.breakfastBoost(actor)).toBe(stage.gain);
      pay();
      expect(status()?.label).toBe("Casting");
      advance(b, 6);
      expect(actor).toMatchObject({
        battleLevel: stage.level,
        damage: stage.damage,
        maxHp: stage.maxHp,
      });
      expect(status()).toMatchObject({
        label: "Boosted",
        badge: "Lv." + stage.level,
      });
    }
    const last = stages.at(-1)!;
    expect(
      Object.fromEntries(collectionStats("mini-pekka", level, "hero")),
    ).toMatchObject({
      "Max boost HP": last.maxHp,
      "Max boost damage": last.damage,
      "Max boost level": last.level,
    });
  },
);

it("counts a hit only before payment, tracks time to the next stage and stops at the cap", () => {
  const { actor, b, pay, status } = deployed("mini-pekka");
  actor.age = 0;
  expect(breakfastProgress(actor)).toMatchObject({
    gain: 1,
    remaining: 23000,
    next: 2,
    fraction: 0,
  });
  actor.age = 14.99;
  const enemy = b["spawn"]("giant", "red", actor.x, actor.y - 1, false, 0);
  b["releaseAttack"](actor, enemy, actor.damage);
  expect(breakfastProgress(actor)).toMatchObject({
    remaining: 10,
    gain: 1,
    next: 2,
  });
  pay();
  advance(b, 7);
  expect(status()?.badge).toBe("Lv.12");
  advance(b, 30);
  expect(status()).toBeUndefined();
  expect(breakfastProgress({ age: 67, battleLevel: 16 })).toEqual({
    gain: 4,
    next: 4,
    remaining: 0,
    fraction: 1,
  });
  expect(heroDetails("mini-pekka", undefined, 16)).toContain(
    "Levels · +1 / +2 / +3 / +4",
  );
  expect(
    upgradeStats("mini-pekka", 15, "hero").some((r) =>
      r.label.startsWith("Max boost"),
    ),
  ).toBe(false);
});

it.each([
  ["knight", "Shield"],
  ["wizard", "Flight"],
  ["bowler", "Setting up"],
  ["berserker", "Survival"],
  ["musketeer", "Turret HP"],
  ["dark-prince", "Rhino HP"],
  ["magic-archer", "Triple shot"],
  ["electro-wizard", "Surge"],
  ["mega-minion", "Warping"],
  ["goblins", "Next wave"],
  ["tombstone", "Queen HP"],
  ["ice-golem", "Snowstorm"],
  ["barbarian-barrel", "Rolling"],
  ["balloon", "Launching"],
] as const)(
  "tracks %s from payment to effect without changing the simulation",
  (id, label) => {
    const { b, pay, status } = deployed(id);
    expect(status()).toBeUndefined();
    pay();
    const ticks = Math.ceil((heroes[id].trigger * 30) / 1000);
    if (ticks) expect(status()?.label).toBe("Casting");
    advance(b, ticks);
    const before = structuredClone(b.entities);
    expect(status()?.label).toBe(label);
    expect(status()!.fraction).toBeGreaterThanOrEqual(0);
    expect(status()!.fraction).toBeLessThanOrEqual(1);
    expect(b.entities).toEqual(before);
  },
);

it("follows a prepaid reroll from the rolling barrel through the body and redeployment", () => {
  const { b, pay, status } = deployed("barbarian-barrel", true);
  pay();
  const stages = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const state = status();
    if (state) stages.add(state.label);
    b.step();
  }
  expect([...stages]).toEqual(["Queued", "Casting", "Rolling", "Redeploy"]);
  expect(status()).toBeUndefined();
});

it("ends the shield display immediately on a shield break", () => {
  const { b, actor, pay, status } = deployed("knight");
  pay();
  advance(b, 10);
  expect(status()?.label).toBe("Shield");
  b["hurt"](actor, actor.shield!);
  expect(actor.heroUntil).toBeGreaterThan(b.time);
  expect(status()).toBeUndefined();
});

it("keeps the blizzard visible after the Ice Golem falls, until the actual field expires", () => {
  const { b, actor, pay, status } = deployed("ice-golem");
  pay();
  advance(b, 10);
  b["hurt"](actor, actor.hp + 1);
  b.step();
  expect(status()?.label).toBe("Snowstorm");
  advance(b, 90);
  expect(status()).toBeUndefined();
});

it("shows the live spin clock and drops it on early termination", () => {
  const { b, actor, pay, status } = deployed("valkyrie");
  pay();
  expect(status()).toBeUndefined();
  b["spawn"]("giant", "red", actor.x, actor.y - 2, false, 0);
  advance(b, 5);
  expect(status()?.label).toBe("Whirlwind");
  actor.spinStops = heroStats.spinChain.ChainCount;
  b.step();
  expect(status()).toBeUndefined();
});

it("tracks the launch, landing and end of a throw after a target enters range", () => {
  const { b, actor, pay, status } = deployed("giant");
  pay();
  expect(status()).toBeUndefined();
  b["spawn"]("giant", "red", actor.x, actor.y - 2, false, 0);
  b.step();
  expect(status()?.label).toBe("Throw");
  advance(b, 14);
  expect(status()?.label).toBe("Landing");
  advance(b, 45);
  expect(status()).toBeUndefined();
});

it("takes the running snowman deadline after a slowed target is found", () => {
  const { b, actor, pay, status } = deployed("ice-wizard");
  pay();
  expect(status()).toBeUndefined();
  const target = b["spawn"]("giant", "red", actor.x, actor.y - 2, false, 0);
  b["markCold"](actor, target, 2);
  advance(b, 10);
  expect(status()?.label).toBe("Snowman");
  target.hp = 0;
  advance(b, 8);
  expect(status()!.fraction).toBeLessThan(0.5);
  advance(b, 70);
  expect(status()).toBeUndefined();
});

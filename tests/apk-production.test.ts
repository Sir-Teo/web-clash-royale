import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import manifest from "../reference/client/apk-production-manifest.json";
import settings from "../src/game/apk-production-settings.json";
import { Battle, STEP, type Entity, type Team } from "../src/game/engine";
import { cardsForRules, type CardId } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { cardDetails } from "../src/ui/card-details";
import { collectorProfile, summonProfile } from "../src/game/summon-clock";

function scene(card: CardId, team: Team = "blue") {
  const battle = new Battle({ seed: 12, ai: false });
  for (const tower of battle.entities) tower.active = false;
  const player = battle.players[team];
  player.hand[0] = card;
  player.elixir = 10;
  expect(battle.play(team, 0, 9, team === "blue" ? 22 : 10).ok).toBe(true);
  const parent = battle.entities.at(-1)!;
  parent.speed = 0;
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) battle.step();
  };
  const children = () => battle.entities.filter((e) => e.card === summonProfile(card)?.child && e.team === team);
  const destroy = (entity: Entity = parent) =>
    (battle as unknown as { hurt(target: Entity, damage: number): void }).hurt(entity, entity.maxHp);
  return { battle, player, parent, children, step, destroy };
}

it("pins the production tables and separates historical profiles and card details", () => {
  expect(createHash("sha256").update(readFileSync("src/game/apk-production-settings.json")).digest("hex"))
    .toBe(manifest.settingsSha256);
  expect(manifest.version).toBe("17.456.261206");
  for (const [id, stats] of Object.entries(settings.cards)) {
    expect(cardsForRules(70)[id as CardId]).toMatchObject(stats);
    expect(cardsForRules(69)[id as CardId]).not.toMatchObject(stats);
  }
  expect(combatTraits({ card: "witch" }, 70)).toMatchObject({ windup: 0.7, projectile: { speed: 10 } });
  expect(combatTraits({ card: "night-witch" }, 70).windup).toBe(0.75);
  expect(collectorProfile(69)).toEqual({ interval: 8.5, amount: 1, onDeath: 0 });
  expect(cardDetails("goblin-hut", 69).stats.map(s => s.label)).not.toContain("Activation range");
  expect(cardDetails("witch", 69).stats.map(s => s.value)).toContain("3 Skeletons");
});

it.each(["blue", "red"] as const)("gates the %s hut on enemies and resumes without banking spawns", team => {
  const { battle, step, parent, children } = scene("goblin-hut", team);
  const enemy = team === "blue" ? "red" : "blue";
  const sign = team === "blue" ? -1 : 1;
  const spawn = (card: CardId, side: Team, distance: number) => {
    (battle as any).spawn(card, side, parent.x, parent.y + sign * distance);
    const unit = battle.entities.at(-1)!;
    unit.speed = 0;
    unit.active = false;
    return unit;
  };
  spawn("knight", team, 2);
  spawn("cannon", enemy, 4);
  const target = spawn("minions", enemy, 8);
  step(180);
  expect(children()).toHaveLength(0);
  target.y = parent.y + sign * 5;
  step(1);
  expect(children()).toHaveLength(1);
  const spear = children()[0];
  expect(spear.deploy).toBe(0.5);
  expect((spear.y - parent.y) * sign).toBeCloseTo(1.2 * Math.cos(Math.PI / 9));
  target.y = parent.y + sign * 8;
  const left = parent.spawnTimer;
  step(90);
  expect(parent.spawnTimer).toBe(left);
  expect(children()).toHaveLength(1);
  target.y = parent.y + sign * 5;
  step(Math.round(left / STEP));
  expect(children()).toHaveLength(2);
});

it.each([
  ["goblin-hut", 1], ["barbarian-hut", 1], ["night-witch", 1], ["tombstone", 4],
] as const)("%s releases its final troops once, even when destroyed during setup", (card, count) => {
  const { parent, children, destroy } = scene(card);
  destroy();
  destroy();
  expect(parent.hp).toBe(0);
  expect(children()).toHaveLength(count);
  expect(children().every(child => child.deploy > 0)).toBe(true);
});

it("gives the Collector seven normal payments and one expiry payment", () => {
  const { battle, parent, player, step } = scene("elixir-collector");
  let payouts = 0;
  for (let i = 0; i < 112 / STEP; i++) {
    player.elixir = 0;
    step(1);
    if (player.elixir > 1) payouts++;
  }
  expect(battle.entities).not.toContain(parent);
  expect(payouts).toBe(8);
  expect(battle.audioEvents.filter(e => e.phase === "collect")).toHaveLength(8);
});

it.each([3, 9.9, 10])("caps a destroyed Collector at ten from %s", amount => {
  const { battle, destroy, player } = scene("elixir-collector");
  player.elixir = amount;
  destroy();
  destroy();
  expect(player.elixir).toBe(Math.min(10, amount + 1));
  expect(battle.audioEvents.filter(e => e.phase === "collect")).toHaveLength(1);
});

it.each(["blue", "red"] as const)("matches %s Witch inspector spacing to two complete waves", team => {
  const { battle, children, step } = scene("witch", team);
  const stats = Object.fromEntries(cardDetails("witch").stats.map(row => [row.label, row.value]));
  const births: number[] = [];
  let lastId = 0;
  while (battle.tick < 360 && births.length < 8) {
    step(1);
    for (const unit of children()) {
      if (unit.id <= lastId) continue;
      lastId = unit.id;
      births.push(battle.tick);
    }
  }
  expect(births).toHaveLength(8);
  expect(births.slice(0, 4)).toEqual(Array(4).fill(births[0]));
  expect(births.slice(4)).toEqual(Array(4).fill(births[0] + 7 / STEP));
  expect(stats).toMatchObject({ Spawns: "4 Skeletons", "Troop spacing": "0 s", "Wave interval": "7 s" });
  expect(cardDetails("witch", 69).stats.find(row => row.label === "Troop spacing")?.value).toBe("0.3 s");
});

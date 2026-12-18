import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { stageCard } from "./fixtures/hand";

function setup(card: "goblin-machine" | "goblin-giant" | "ram-rider" | "minion-giant", legacy = false) {
  const base = new Battle({ ai: false, seed: 5 });
  const b = legacy ? new Battle({ replay: { ...base.exportReplay(), version: 126 } }) : base;
  b.players.blue.elixir = b.players.red.elixir = 10;
  b.play("blue", stageCard(b, "blue", card), 4, 19);
  const actor = b.entities.at(-1)!;
  expect(actor.card).toBe(card);
  actor.speed = actor.deploy = 0;
  const tower = b.entities.find(e => e.team === "red" && e.kind === "tower" && !e.king)!;
  tower.x = actor.x;
  tower.y = actor.y - 4;
  tower.cooldown = 60;
  function until(check: () => boolean) {
    for (let i = 0; i < 200 && !check(); i++) b.step();
    expect(check()).toBe(true);
  }
  const shots = () => b.projectiles.filter(p => p.source === actor.id);
  return { b, actor, tower, until, shots };
}

it("loads a fixed rocket, then deals reduced tower damage on impact", () => {
  const { b, tower, until, shots } = setup("goblin-machine");
  const hp = tower.hp;
  until(() => shots().length === 1);
  expect(b.time).toBeCloseTo(2.5, 1);
  expect(shots()[0]).toMatchObject({ homing:false, damage:304, towerDamage:152, splash:1.5 });
  expect(tower.hp).toBe(hp);
  until(() => !shots().length);
  expect(tower.hp).toBe(hp - 152);
});

it("launches both backpack spears at a lone target", () => {
  const { tower, until, shots } = setup("goblin-giant");
  const hp = tower.hp;
  until(() => shots().length === 2);
  expect(shots().every(p => p.homing && p.target === tower.id)).toBe(true);
  expect(tower.hp).toBe(hp);
  until(() => !shots().length);
  expect(tower.hp).toBe(hp - 162);
});

it("applies the bola snare only after it reaches a troop", () => {
  const { b, actor, until, shots } = setup("ram-rider");
  b.play("red", stageCard(b, "red", "giant"), 4, 13);
  const giant = b.entities.at(-1)!;
  giant.y = actor.y - 3;
  giant.deploy = giant.speed = 0;
  until(() => !!shots().length);
  expect(giant.snaredUntil).toBeUndefined();
  until(() => !!giant.snaredUntil);
  expect(giant.snaredUntil! - b.time).toBeCloseTo(2, 1);
});

it("inherits homing and fires Minion Giant toxin from its own muzzle", () => {
  const { actor, tower, until, shots } = setup("minion-giant");
  const hp = tower.hp;
  until(() => !!shots().length);
  expect(shots()[0]).toMatchObject({ homing:true, speed:10, target:tower.id });
  expect(shots()[0].y).toBeCloseTo(actor.y - 1.7);
  expect(tower.hp).toBe(hp);
  until(() => !shots().length);
  expect(tower.hp).toBe(hp - actor.damage);
});

it("keeps instant rocket hits and the old Minion Giant profile for rules 126", () => {
  const { b, tower, shots } = setup("goblin-machine", true);
  const hp = tower.hp;
  b.step();
  expect(tower.hp).toBe(hp - 304);
  expect(shots()).toHaveLength(0);
  expect(setup("minion-giant", true).actor.nativeProjectileMuzzle).toBeUndefined();
});

it("lets troops move clear of the marked rocket position", () => {
  const { b, tower, actor, until, shots } = setup("goblin-machine");
  tower.y = 4;
  b.play("red", stageCard(b, "red", "giant"), 4, 13);
  const giant = b.entities.at(-1)!;
  giant.y = actor.y - 4;
  giant.deploy = giant.speed = 0;
  const hp = giant.hp;
  until(() => !!actor.mountAim);
  const marked = giant.x;
  giant.x += 5;
  until(() => !!shots().length);
  expect(shots()[0].tx).toBe(marked);
  until(() => !shots().length);
  expect(giant.hp).toBe(hp);
});

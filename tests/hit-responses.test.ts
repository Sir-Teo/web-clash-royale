import { describe, expect, it } from "vitest";
import type { CardId } from "../src/game/cards";
import { Battle, STEP, type Team } from "../src/game/engine";
import { infernoDamage } from "../src/game/inferno";
import { perspective, snapshot } from "../src/network/perspective";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

function arena(version: 94 | 95 = 95) {
  const options = { ai: false, seed: 59 };
  const battle = version === 94 ? archivedBattle(version, options) : new Battle(options);
  for (const tower of battle.entities) tower.active = false;
  function deploy(card: CardId, team: Team = "red", x = 5) {
    battle.players[team].elixir = 10;
    const slot = stageCard(battle, team, card);
    expect(battle.play(team, slot, x, team === "blue" ? 21 : 11).ok).toBe(true);
    return battle.entities.at(-1)!;
  }
  function impact(damage: number, style = "fireball", stun = 0) {
    battle.projectiles.push({
      id: 10000 + battle.projectiles.length, team: "blue", style, stun,
      x: 5, y: 11, tx: 5, ty: 11, damage, air: true, splash: 4,
      duration: STEP, remaining: STEP, source: 0, target: null,
    });
  }
  return { battle, deploy, impact };
}

describe("shield loss", () => {
  it.each(["inferno-tower", "inferno-dragon"] as const)(
    "%s keeps the same lock but its next pulse starts at base damage", card => {
      for (const version of [94, 95] as const) {
        const { battle, deploy } = arena(version);
        const target = deploy("dark-prince");
        const source = deploy(card, "blue");
        Object.assign(source, { deploy: 0, x: 5, y: 14 });
        Object.assign(target, { deploy: 0, stun: 9 });
        for (let i = 0; i < 150 && target.shield; i++) battle.step();
        expect(target.shield).toBe(0);
        expect(target.hp).toBe(target.maxHp);
        const stage = version === 94 ? 1 : 0;
        expect(source.inferno).toMatchObject({ stage, target: target.id });
        if (version === 95) expect(source.inferno!.elapsed).toBe(0);
        for (let i = 1; i < Math.round(source.interval / STEP); i++) battle.step();
        expect(target.hp).toBe(target.maxHp);
        battle.step();
        expect(target.hp).toBe(target.maxHp - infernoDamage(card, stage, version));
      }
    },
  );

  it("resets every beam on the broken shield, even between pulses, on both peers", () => {
    const { battle, deploy, impact } = arena();
    const target = deploy("guards");
    const beams = [deploy("inferno-dragon", "blue"), deploy("inferno-tower", "blue")];
    const other = deploy("inferno-dragon", "blue", 12);
    const separateTarget = deploy("dark-prince", "red", 12);
    for (const beam of [...beams, other]) {
      beam.inferno = { target: beam === other ? separateTarget.id : target.id, stage: 2, elapsed: 5, hitTimer: 0.18 };
    }
    impact(target.shield - 1);
    battle.step();
    expect(beams[0].inferno?.stage).toBe(2);
    impact(1);
    battle.step();
    for (const view of [snapshot(battle), perspective(snapshot(battle), "red")]) {
      for (const beam of beams)
        expect(view.entities.find(e => e.id === beam.id)?.inferno).toEqual({
          target: target.id, stage: 0, elapsed: 0, hitTimer: 0.18,
        });
      expect(view.entities.find(e => e.id === other.id)?.inferno?.stage).toBe(2);
    }
  });
});

describe("death spawn admission", () => {
  it.each([
    ["tombstone", "skeletons", 4],
    ["night-witch", "bats", 1],
    ["barbarian-hut", "barbarians", 1],
    ["goblin-hut", "spear-goblins", 1],
    ["golem", "golemite", 2],
    ["lava-hound", "lava-pup", 6],
    ["battle-ram", "barbarians", 2],
  ] as const)("%s children ignore a second hit only on their birth tick", (parent, child, count) => {
    for (const version of [94, 95] as const) {
      const { battle, deploy, impact } = arena(version);
      impact(deploy(parent).hp);
      impact(1, "zap", 0.5);
      battle.step();
      const units = battle.entities.filter(e => e.card === child);
      expect(units).toHaveLength(count);
      for (const unit of units) {
        expect(unit.hp).toBe(unit.maxHp - (version === 94 ? 1 : 0));
        expect(unit.stun).toBe(version === 94 ? 0.5 : 0);
      }
      impact(9999);
      battle.step();
      expect(battle.entities.some(e => e.card === child)).toBe(false);
    }
  });

  it("keeps clone HP, Mirror boosts and ID order across a same-tick barrel landing", () => {
    const { battle, deploy, impact } = arena();
    const ram = deploy("battle-ram");
    ram.clone = true;
    ram.mirrorBoost = true;
    impact(ram.hp);
    impact(0, "goblin-barrel");
    impact(9999);
    battle.step();
    const units = battle.entities.filter(e => e.kind === "troop");
    expect(units.map(e => e.card)).toEqual(["barbarians", "barbarians", "goblins", "goblins", "goblins"]);
    expect(units.slice(0, 2).every(e => e.hp === 1 && e.clone && e.mirrorBoost)).toBe(true);
    expect(units.every((unit, i) => !i || units[i - 1].id < unit.id)).toBe(true);
  });

  it("does not protect an ordinary wave from a living summoner", () => {
    const { battle, deploy, impact } = arena();
    const hut = deploy("barbarian-hut");
    hut.deploy = 0;
    impact(1);
    battle.step();
    const child = battle.entities.find(e => e.card === "barbarians")!;
    expect(child.hp).toBe(child.maxHp - 1);
  });
});

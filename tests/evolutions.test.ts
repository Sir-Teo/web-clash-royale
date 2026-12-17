import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { evo, evolutions, type Evolution } from "../src/game/evolutions";
import { stageCard } from "./fixtures/hand";

function deploy(id: Evolution) {
  const b = new Battle({ evolution: id, ai: false, seed: 22 });
  b.players.blue.evolutionCharge = evo.cycles[id];
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 4, 22).ok).toBe(true);
  const squad = b.entities.filter((e) => e.evolved);
  return { b, squad };
}

it.each(evolutions)(
  "counts successful %s plays and resets the entire evolved squad",
  (evolution) => {
    const b = new Battle({ evolution, ai: false });
    const p = b.players.blue;
    const cycles = evo.cycles[evolution];
    p.elixir = 0;
    expect(b.play("blue", stageCard(b, "blue", evolution), 4, 22).ok).toBe(
      false,
    );
    expect(p.evolutionCharge).toBeUndefined();
    for (let i = 0; i <= cycles; i++) {
      p.elixir = 10;
      const before = b.entities.length;
      expect(b.play("blue", stageCard(b, "blue", evolution), 4, 22).ok).toBe(
        true,
      );
      const spawned = b.entities.slice(before);
      expect(spawned).toHaveLength(
        evolution === "archers" ? 2 : evolution === "knight" ? 1 : 5,
      );
      expect(spawned.every((e) => !!e.evolved === (i === cycles))).toBe(true);
    }
    expect(p.evolutionCharge).toBe(0);
    expect(new Battle({ replay: b.exportReplay() }).evolution).toBe(evolution);
    expect(
      () => new Battle({ replay: { ...b.exportReplay(), version: 99 } }),
    ).toThrow(/Evolution/);
  },
);

it("fortifies the walking Knight but takes full damage during an attack", () => {
  const {
    b,
    squad: [knight],
  } = deploy("knight");
  for (let i = 0; i < 50; i++) b.step();
  const hp = knight.hp;
  b["hurt"](knight, 100);
  expect(knight.hp).toBe(hp - 40);
  knight.pendingAttack = { target: 1, remaining: 0.1, damage: 1 };
  b["hurt"](knight, 100);
  expect(knight.hp).toBe(hp - 140);
});
it("loads power shots at distance", () => {
  const {
    b,
    squad: [archer],
  } = deploy("archers");
  const tower = b.entities.find((e) => e.team === "red" && !e.king)!;
  archer.x = tower.x;
  archer.y = tower.y + 5.6;
  expect(archer.range).toBeCloseTo(6);
  for (let i = 0; i < 80 && !archer.pendingAttack; i++) b.step();
  expect(archer.pendingAttack?.damage).toBe(Math.floor(archer.damage * 1.25));
});
it("rages each attacking Barbarian on hit", () => {
  const {
    b,
    squad: [barb],
  } = deploy("barbarians");
  const tower = b.entities.find((e) => e.team === "red" && !e.king)!;
  barb.x = tower.x;
  barb.y = tower.y + 1.7;
  for (let i = 0; i < 100 && !barb.frenzyUntil; i++) b.step();
  expect(barb.frenzyUntil).toBeCloseTo(b.time + 5, 1);
});

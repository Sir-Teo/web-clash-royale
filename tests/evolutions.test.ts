import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { evo, firstForms, type Evolution } from "../src/game/evolutions";
import { stageCard } from "./fixtures/hand";

function deploy(id: Evolution) {
  const b = new Battle({ evolution: id, ai: false, seed: 22 });
  b.players.blue.evolutionCharge = evo.cycles[id];
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 4, 22).ok).toBe(true);
  const squad = b.entities.filter((e) => e.evolved);
  return { b, squad };
}

it.each(firstForms)(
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
      const initialCounts: Partial<Record<Evolution, number>> = {
        archers: 2,
        knight: 1,
        barbarians: 5,
        skeletons: 3,
        bats: 5,
        wizard: 1,
        valkyrie: 1,
        pekka: 1,
      };
      expect(spawned).toHaveLength(initialCounts[evolution]!);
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

it("delays duplication and caps a Skeleton group at eight", () => {
  const { b, squad } = deploy("skeletons");
  const tower = b.entities.find((e) => e.team === "red" && !e.king)!;
  tower.hp = tower.maxHp = 100000;
  for (let i = 0; i < 3; i++) {
    for (const e of b.entities.filter((e) => e.evolved))
      b["releaseAttack"](e, tower, 1);
    b.step();
    if (i === 0) expect(b.entities.filter((e) => e.evolved)).toHaveLength(3);
    b.step();
  }
  expect(
    b.entities.filter((e) => e.evolutionGroup === squad[0].id),
  ).toHaveLength(8);
});
it("heals Bats in two pulses with a fixed overheal cap", () => {
  const {
    b,
    squad: [bat],
  } = deploy("bats");
  const enemy = b.entities.find((e) => e.team === "red" && !e.king)!;
  const start = bat.hp;
  for (let i = 0; i < 3; i++) {
    b["releaseAttack"](bat, enemy, 1);
    for (let j = 0; j < 30; j++) b.step();
    if (!i) expect(bat.hp).toBe(start + 2 * evo.batHeal);
  }
  expect(bat.hp).toBe(start * 2);
});
it("bursts a broken Wizard shield only once", () => {
  const {
    b,
    squad: [wizard],
  } = deploy("wizard");
  const enemy = b.entities.find((e) => e.team === "red" && !e.king)!;
  wizard.x = enemy.x;
  wizard.y = enemy.y + 2;
  const hp = enemy.hp;
  b["hurt"](wizard, evo.shield);
  expect(enemy.hp).toBe(hp - evo.burst);
  b["hurt"](wizard, 10);
  expect(enemy.hp).toBe(hp - evo.burst);
});
it("delivers a soul to P.E.K.K.A after 700ms", () => {
  const {
    b,
    squad: [pekka],
  } = deploy("pekka");
  const hp = pekka.hp;
  b.play("red", stageCard(b, "red", "knight"), 4, 10);
  const knight = b.entities.find((e) => e.card === "knight")!;
  b["releaseAttack"](pekka, knight, knight.hp);
  for (let i = 0; i < 20; i++) b.step();
  expect(pekka.hp).toBe(hp);
  b.step();
  expect(pekka.hp).toBe(hp + evo.soulHealing[1]);
});
it("centers a short whirlwind on Valkyrie and pulls distant enemies", () => {
  const {
    b,
    squad: [valk],
  } = deploy("valkyrie");
  b.play("red", stageCard(b, "red", "knight"), 4, 10);
  const knight = b.entities.find((e) => e.card === "knight")!;
  knight.x = valk.x;
  knight.y = valk.y - 4;
  const y = knight.y;
  b["releaseAttack"](valk, knight, 1);
  expect(b.areas[0].vortexOwner).toBe(valk.id);
  for (let i = 0; i < 5; i++) b.step();
  expect(knight.y).toBeGreaterThan(y);
  expect(knight.hp).toBeLessThan(knight.maxHp);
  for (let i = 0; i < 12; i++) b.step();
  expect(b.areas).toHaveLength(0);
});

it("recreates an evolved deployment through normal rotation and replay", () => {
  const b = new Battle({
    ai: false,
    seed: 149,
    evolution: "archers",
    mode: "triple",
    deck: [
      "archers",
      "skeletons",
      "bats",
      "goblins",
      "ice-spirit",
      "zap",
      "fire-spirits",
      "spear-goblins",
    ],
  });
  for (
    let i = 0;
    i < 3000 && !b.winner && !b.entities.some((e) => e.evolved);
    i++
  ) {
    const hand = b.players.blue.hand;
    const slot = hand.includes("archers") ? hand.indexOf("archers") : 0;
    b.play("blue", slot, 4, 22);
    b.step();
  }
  expect(b.entities.filter((e) => e.evolved)).toHaveLength(2);
  const replay = new Battle({ replay: b.exportReplay() });
  while (replay.tick < b.tick && !replay.winner) replay.step();
  expect(replay.players.blue).toEqual(b.players.blue);
  expect(replay.entities).toEqual(b.entities);
});

import { evolutions } from "../src/game/evolutions";
import { CARD_MAP } from "../src/game/cards";

it.each(evolutions)(
  "activates %s and resolves combat without corrupting the board",
  (evolution) => {
    const b = new Battle({ evolution, seed: 404, ai: false });
    const p = b.players.blue;
    p.elixir = 10;
    p.evolutionCharge = evo.cycles[evolution];
    if (evolution === "mirror") p.lastPlayed = "knight";
    const spell =
      CARD_MAP[evolution].kind === "spell" && evolution !== "mirror";
    const result = b.play(
      "blue",
      stageCard(b, "blue", evolution),
      4,
      spell ? 10 : 21,
    );
    expect(result.ok, result.reason).toBe(true);
    expect(p.evolutionCharge).toBe(0);
    if (!spell) expect(b.entities.some((e) => e.evolved)).toBe(true);
    if (evolution === "zap" || evolution === "goblin-barrel")
      expect(b.projectiles).toHaveLength(2);
    if (evolution === "giant-snowball")
      expect(b.projectiles[0].evolved).toBe(true);
    b.players.red.elixir = 10;
    b.play("red", stageCard(b, "red", "knight"), 4, 11);
    b.play("red", stageCard(b, "red", "archers"), 4, 10);
    for (let i = 0; i < 550 && !b.winner; i++) {
      b.step();
      if (b.entities.some((e) => !Number.isFinite(e.x + e.y + e.hp + e.maxHp)))
        throw Error("Non-finite entity at " + b.tick);
    }
    expect(b.entities.length).toBeLessThan(200);
  },
);

it("drops a second barrel with fragile decoys in the opposite lane", () => {
  const b = new Battle({ evolution: "goblin-barrel", ai: false });
  b.players.blue.evolutionCharge = 2;
  b.play("blue", stageCard(b, "blue", "goblin-barrel"), 4, 10);
  for (
    let i = 0;
    i < 100 && b.projectiles.some((p) => p.style === "goblin-barrel");
    i++
  )
    b.step();
  const bodies = b.entities.filter(
    (e) => e.team === "blue" && e.kind === "troop",
  );
  expect(bodies.filter((e) => e.x > 9 && e.hp === 1)).toHaveLength(3);
  expect(bodies.filter((e) => e.x < 9 && e.hp > 1)).toHaveLength(3);
});

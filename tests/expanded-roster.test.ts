import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { CARDS, cardsForRules, STARTER_DECK } from "../src/game/cards";
import { EXTRA_CARDS } from "../src/game/extra-card-ids";
import roster from "../src/game/apk-extra-roster.json";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";

it.each(EXTRA_CARDS)("plays %s against a Giant in a live battle", (id) => {
  expect(cardsForRules(96)[id]).toBeUndefined();
  const c = CARDS.find((c) => c.id === id)!;
  expect(c).toEqual(roster.cards[id]);
  expect(cardDetails(id).stats.length).toBeGreaterThan(2);
  const deck = [id, ...STARTER_DECK.slice(1)];
  const b = new Battle({ deck, seed: 3, ai: false });
  b.players.blue.elixir = 10;
  b.players.red.elixir = 10;
  expect(b.play("red", stageCard(b, "red", "giant"), 4, 13).ok).toBe(true);
  expect(b.play("blue", stageCard(b, "blue", id), 4, 19).ok).toBe(true);
  expect(b.players.blue.elixir).toBe(10 - c.cost);
  if (id === "giant-snowball") expect(b.projectiles[0].style).toBe(id);
  else if (c.kind === "spell") expect(b.areas[0].card).toBe(id);
  else
    expect(
      b.entities.filter((e) => e.team === "blue" && e.kind !== "tower"),
    ).toHaveLength(c.count);
  for (let i = 0; i < 240; i++) b.step();
  for (const e of b.entities)
    expect([e.hp, e.x, e.y].every(Number.isFinite)).toBe(true);
});

it.each([
  ["goblin-cage", "goblin-brawler", 1],
  ["skeleton-barrel", "skeletons", 7],
  ["goblin-giant", "spear-goblins", 2],
  ["suspicious-bush", "bush-goblin", 2],
  ["goblin-drill", "goblins", 2],
  ["elixir-golem", "elixir-golem2", 2],
  ["phoenix", "phoenix-egg", 1],
] as const)("%s releases its children when destroyed", (id, child, count) => {
  const battle = new Battle({ ai: false, seed: 5 });
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(
    true,
  );
  const parent = battle.entities.find((e) => e.card === id)!;
  const before = battle.players.red.elixir;
  (battle as any).hurt(parent, parent.hp);
  const spawned = battle.entities.filter((e) => e.card === child);
  expect(spawned).toHaveLength(count);
  expect(spawned.every((e) => e.team === "blue" && e.hp > 0)).toBe(true);
  if (id === "elixir-golem") {
    for (const e of spawned) (battle as any).hurt(e, e.hp);
    const blobs = battle.entities.filter((e) => e.card === "elixir-golem4");
    expect(blobs).toHaveLength(4);
    for (const blob of blobs) (battle as any).hurt(blob, blob.hp);
    expect(battle.players.red.elixir).toBe(before + 4);
  }
  if (id === "phoenix") {
    for (let i = 0; i < 115; i++) battle.step();
    expect(battle.entities.some((e) => e.card === "phoenix-no-respawn")).toBe(
      true,
    );
  }
});

it.each(["electro-dragon", "electro-spirit"] as const)(
  "%s chains once per target and interrupts attacks",
  (id) => {
    const b = new Battle({ seed: 17, ai: false });
    for (const [team, card] of [
      ["blue", id],
      ["red", "barbarians"],
    ] as const) {
      b.players[team].elixir = 10;
      b.play(team, stageCard(b, team, card), 4, team === "blue" ? 19 : 13);
    }
    const enemies = b.entities.filter((e) => e.card === "barbarians");
    for (const [i, e] of enemies.entries())
      Object.assign(e, { y: 17, x: 3 + i * 0.6, active: false });
    for (let i = 0; i < 120 && !enemies.some((e) => e.stun); i++) b.step();
    expect(enemies.filter((e) => e.stun)).toHaveLength(
      id === "electro-dragon" ? 3 : 5,
    );
    for (const e of enemies.filter((e) => e.stun))
      expect(e.maxHp - e.hp).toBe(roster.cards[id].damage);
    if (id === "electro-spirit")
      expect(b.entities.some((e) => e.card === id)).toBe(false);
  },
);

it("Earthquake hits a building harder and leaves flying troops alone", () => {
  const b = new Battle({ seed: 17, ai: false });
  for (const [team, id, x] of [
    ["red", "cannon", 4],
    ["red", "baby-dragon", 6],
    ["blue", "earthquake", 5],
  ] as const) {
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, id), x, 11).ok).toBe(true);
  }
  b.step();
  const cannon = b.entities.find((e) => e.card === "cannon")!;
  const dragon = b.entities.find((e) => e.card === "baby-dragon")!;
  expect(cannon.maxHp - cannon.hp).toBe(286);
  expect(dragon.hp).toBe(dragon.maxHp);
});

it.each([
  "archer-queen",
  "monk",
  "little-prince",
  "skeleton-king",
  "goblinstein",
  "golden-knight",
  "mighty-miner",
  "boss-bandit",
  "barbarian-king",
] as const)("replays the %s ability without cycling the hand", (id) => {
  const deck = [id, ...STARTER_DECK.slice(1)];
  const b = new Battle({ deck, ai: false, seed: 4 });
  for (
    let i = 0;
    i < 600 &&
    (!b.players.blue.hand.includes(id) || b.players.blue.elixir < 10);
    i++
  ) {
    if (!b.players.blue.hand.includes(id) && b.players.blue.elixir >= 4)
      b.play("blue", 0, 6, 21);
    b.step();
  }
  expect(b.play("blue", b.players.blue.hand.indexOf(id), 4, 24).ok).toBe(true);
  for (let i = 0; i < 60; i++) b.step();
  const hand = [...b.players.blue.hand];
  expect(b.activateAbility("blue", id).ok).toBe(true);
  expect(b.activateAbility("blue", id).ok).toBe(false);
  expect(b.players.blue.hand).toEqual(hand);
  for (let i = 0; i < 90; i++) b.step();
  const replay = new Battle({ replay: b.exportReplay() });
  while (replay.tick < b.tick) replay.step();
  expect(replay.actions).toEqual(b.actions);
  expect(replay.entities).toEqual(b.entities);
});

it("Cannon Cart changes in place at half health without a second health pool", () => {
  const b = new Battle({ ai: false, seed: 5 });
  b.players.blue.elixir = 10;
  b.play("blue", stageCard(b, "blue", "cannon-cart"), 4, 22);
  const cart = b.entities.find((e) => e.card === "cannon-cart")!;
  (b as any).hurt(cart, cart.maxHp / 2 - 1);
  expect(cart.kind).toBe("troop");
  (b as any).hurt(cart, 2);
  expect(cart).toMatchObject({
    kind: "building",
    card: "broken-cannon",
    hp: cart.maxHp / 2 - 1,
    speed: 0,
    lifetime: 30,
  });
  for (let i = 0; i < 510; i++) b.step();
  expect(b.entities.some((e) => e.id === cart.id)).toBe(false);
});

it.each(["fisherman", "mega-knight", "boss-bandit"] as const)(
  "%s closes a four-tile gap on its own attack clock",
  (id) => {
    const b = new Battle({ ai: false, seed: 7 });
    for (const [team, card] of [
      ["blue", id],
      ["red", "giant"],
    ] as const) {
      b.players[team].elixir = 10;
      b.play(team, stageCard(b, team, card), 4, team === "blue" ? 23 : 13);
    }
    const actor = b.entities.find((e) => e.card === id)!;
    const giant = b.entities.find((e) => e.card === "giant")!;
    Object.assign(giant, { y: 19, speed: 0 });
    for (const tower of b.entities) if (tower.kind === "tower") tower.cooldown = 10;
    for (let i = 0; i < 45; i++) b.step();
    if (id === "boss-bandit") {
      expect(actor.specialTarget).toBeUndefined();
      expect(actor.bossNextDash).toBeGreaterThan(b.time);
      expect(giant.maxHp - giant.hp).toBe(491);
    } else {
      expect(actor.specialTarget).toBe(giant.id);
      expect(giant.hp).toBe(giant.maxHp);
    }
    for (let i = 0; i < 45; i++) b.step();
    if (id === "fisherman") expect(giant.y).toBeGreaterThan(21);
    else {
      expect(actor.y).toBeLessThan(21);
      expect(giant.hp).toBeLessThan(giant.maxHp);
    }
  },
);

it("Ronin parries a Knight once and takes damage during cooldown", () => {
  const b = new Battle({ ai: false, seed: 7 });
  for (const [team, card] of [
    ["blue", "ronin"],
    ["red", "knight"],
  ] as const) {
    b.players[team].elixir = 10;
    b.play(team, stageCard(b, team, card), 4, team === "blue" ? 23 : 13);
  }
  const actor = b.entities.find((e) => e.card === "ronin")!;
  const knight = b.entities.find((e) => e.card === "knight")!;
  (b as any).releaseAttack(knight, actor, 100);
  expect(knight.hp).toBe(knight.maxHp - 200);
  expect(actor.hp).toBe(actor.maxHp);
  (b as any).releaseAttack(knight, actor, 100);
  expect(actor.hp).toBe(actor.maxHp - 100);
});

it("Demolisher abandons troops for the tower at half health and explodes on contact", () => {
  const b = new Battle({ ai: false, seed: 7 });
  b.players.blue.elixir = 10;
  b.play("blue", stageCard(b, "blue", "goblin-demolisher"), 4, 21);
  const unit = b.entities.find((e) => e.card === "goblin-demolisher")!;
  const tower = b.entities.find(
    (e) => e.kind === "tower" && e.team === "red" && !e.king && e.x < 9,
  )!;
  Object.assign(unit, { x: tower.x, y: tower.y + 2 });
  (b as any).hurt(unit, unit.hp / 2);
  expect(unit.speed).toBe(2);
  for (let i = 0; i < 60; i++) b.step();
  expect(unit.hp).toBe(0);
  expect(tower.hp).toBeLessThan(tower.maxHp);
});

it("Rune Giant enchants two allies for every third attack until it falls", () => {
  const b = new Battle({ ai: false, seed: 7 });
  for (const card of ["rune-giant", "barbarians"] as const) {
    b.players.blue.elixir = 10;
    b.play("blue", stageCard(b, "blue", card), 4, 21);
  }
  for (let i = 0; i < 45; i++) b.step();
  const giant = b.entities.find((e) => e.card === "rune-giant")!;
  const allies = b.entities.filter((e) => e.runeSource === giant.id);
  expect(allies).toHaveLength(2);
  const tower = b.entities.find(
    (e) => e.kind === "tower" && e.team === "red" && !e.king,
  )!;
  for (let i = 1; i <= 3; i++) {
    (b as any).releaseAttack(allies[0], tower, 100);
    expect(tower.maxHp - tower.hp).toBe(i * 100 + (i === 3 ? 220 : 0));
  }
  (b as any).hurt(giant, giant.hp);
  expect(allies.every((e) => e.runeSource === undefined)).toBe(true);
});

it.each([false,true])("Vines selects three flyers and releases surviving targets (reinforced %s)", (reinforced) => {
  const b = new Battle({ ai: false, seed: 7 });
  for (const [team, card] of [
    ["red", "minion-horde"],
    ["blue", "vines"],
  ] as const) {
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, card), 4, 11).ok).toBe(true);
  }
  const units = b.entities.filter((e) => e.team === "red" && e.air);
  expect(units).toHaveLength(6);
  for (const unit of units) {
    unit.speed = 0;
    if (reinforced) unit.hp = unit.maxHp = 600;
  }
  const grounded = () => units.filter((e) => !e.air && e.hp > 0);
  for (let i = 1; i <= 104; i++) {
    b.step();
    if (i === 28) expect(grounded()).toHaveLength(1);
    if (i === 36) expect(grounded()).toHaveLength(2);
    if (i === 43) expect(grounded()).toHaveLength(3);
  }
  expect(grounded()).toHaveLength(0);
  expect(units.filter(e=>e.hp<=0)).toHaveLength(reinforced ? 0 : 3);
  expect(units.filter(e=>e.hp===e.maxHp)).toHaveLength(3);
  if (reinforced) expect(units.filter(e=>e.hp===600-306 && e.air)).toHaveLength(3);
});

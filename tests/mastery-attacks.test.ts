import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import type { CardId } from "../src/game/cards";
import { objectives } from "../src/game/mastery";
import { stageCard } from "./fixtures/hand";

const deck: CardId[] = [
  "princess",
  "dart-goblin",
  "flying-machine",
  "firecracker",
  "elixir-collector",
  "rage",
  "lumberjack",
  "mirror",
];
function game(cards = deck) {
  const b = new Battle({
    deck: cards,
    ai: false,
    seed: 73,
    trackMastery: true,
  });
  for (const e of b.entities) e.active = false;
  return b;
}

function play(b: Battle, id: CardId, copy = false) {
  b.players.blue.elixir = 10;
  if (copy) b.players.blue.lastPlayed = id;
  expect(
    b.play("blue", stageCard(b, "blue", copy ? "mirror" : id), 5, 23).ok,
  ).toBe(true);
}

function deploy(b: Battle, id: CardId, copy = false) {
  play(b, id, copy);
  const body = b.entities.at(-1)!;
  expect(body.card).toBe(id);
  Object.assign(body, { active: false, deploy: 0, cooldown: 10, speed: 0 });
  return body;
}

function target(b: Battle, x = 5) {
  const v = b["spawn"]("giant", "red", x, 19, false, 0);
  Object.assign(v, { active: false, speed: 0, hp: 100000, maxHp: 100000 });
  return v;
}

function settleShots(b: Battle) {
  for (let i = 0; i < 150 && b.projectiles.length; i++) b.step();
  expect(b.projectiles).toHaveLength(0);
}

for (const id of [
  "princess",
  "dart-goblin",
  "flying-machine",
  "firecracker",
] as const) {
  it(`requires landed ${id} attacks from a single deployment`, () => {
    const b = game();
    const actor = deploy(b, id);
    const enemy = target(b);
    const key = id + "/AttackSingleDeploy";
    const needed = objectives(id).find(
      (t) => t.kind === "AttackSingleDeploy",
    )!.single;
    const attack = () => {
      actor.x = 5;
      actor.y = 23;
      b["releaseAttack"](actor, enemy, actor.damage);
    };
    // Hit attempts against an invulnerable victim cannot count.
    enemy.invincibleUntil = 100;
    for (let i = 0; i < needed; i++) attack();
    settleShots(b);
    expect(enemy.hp).toBe(enemy.maxHp);
    expect(b.mastery!.counts.has(key)).toBe(false);
    enemy.invincibleUntil = undefined;
    const other = target(b, 5.4);
    for (let i = 0; i < needed - 1; i++) attack();
    settleShots(b);
    expect(enemy.hp + other.hp).toBeLessThan(enemy.maxHp + other.maxHp);
    expect(b.mastery!.counts.has(key)).toBe(false);
    const second = deploy(b, id);
    b["releaseAttack"](second, enemy, second.damage);
    settleShots(b);
    expect(b.mastery!.counts.has(key)).toBe(false);
    attack();
    expect(b.mastery!.counts.has(key)).toBe(false);
    b["hurt"](actor, actor.hp);
    settleShots(b);
    expect(b.mastery!.counts.get(key)).toBe(1);
  });
}

it("does not award mastery for a projectile whose target dies in flight", () => {
  const b = game();
  const actor = deploy(b, "dart-goblin");
  const enemy = target(b);
  for (let i = 0; i < 10; i++) b["releaseAttack"](actor, enemy, actor.damage);
  b["hurt"](enemy, enemy.hp);
  settleShots(b);
  expect(b.mastery!.counts.has("dart-goblin/AttackSingleDeploy")).toBe(false);
});

it("keeps a mirrored Princess volley on Mirror even after the original hits", () => {
  const b = game();
  const actor = deploy(b, "princess");
  const copy = deploy(b, "princess", true);
  const enemy = target(b);
  for (let i = 0; i < 7; i++) b["releaseAttack"](copy, enemy, copy.damage);
  b["releaseAttack"](actor, enemy, actor.damage);
  settleShots(b);
  expect(b.mastery!.counts.get("princess/DealDamage")).toBe(actor.damage);
  expect(b.mastery!.counts.has("princess/AttackSingleDeploy")).toBe(false);
  expect(b.mastery!.counts.get("mirror/SpendElixir")).toBeGreaterThan(0);
});

it.each([true, false])(
  "credits only the original Collector's production and death payout (copy %s)",
  (copy) => {
    const b = game();
    const pump = deploy(b, "elixir-collector", copy);
    b.players.blue.elixir = 0;
    b["collect"](pump, 1);
    b["hurt"](pump, pump.hp);
    expect(b.players.blue.elixir).toBeGreaterThan(1);
    expect(b.mastery!.counts.get("elixir-collector/GenerateElixir") ?? 0).toBe(
      copy ? 0 : b.players.blue.elixir,
    );
  },
);

it.each([true, false])(
  "keeps Rage active but excludes copied spell mastery (copy %s)",
  (copy) => {
    const b = game();
    const ally = deploy(b, "princess");
    play(b, "rage", copy);
    settleShots(b);
    for (let i = 0; i < 5; i++) b.step();
    expect(ally.rage?.remaining).toBeGreaterThan(0);
    const enemy = target(b);
    b["hitFrom"](ally, enemy, 25);
    expect(b.mastery!.counts.has("rage/EnrageUnits")).toBe(!copy);
    expect(b.mastery!.counts.has("rage/BuffedUnitsDealDamage")).toBe(!copy);
  },
);

it("keeps a cloned Lumberjack's zone out of the original card's mastery", () => {
  const b = game();
  const ally = deploy(b, "princess");
  const jack = deploy(b, "lumberjack");
  b.mastery!.bind(jack, "clone");
  jack.clone = true;
  b["hurt"](jack, jack.hp);
  settleShots(b);
  for (let i = 0; i < 5; i++) b.step();
  expect(ally.rage?.remaining).toBeGreaterThan(0);
  expect(b.mastery!.counts.has("lumberjack/EnrageUnits")).toBe(false);
});

it.each(["royal-ghost", "prince"] as const)(
  "does not credit copied %s attack effects to the original",
  (id) => {
    const b = game([id, ...deck.slice(1)]);
    const actor = deploy(b, id);
    const copy = deploy(b, id, true);
    const enemy = target(b);
    enemy.y = 22;
    const key =
      id + (id === "prince" ? "/HitAnythingWithCharge" : "/SneakAttack");
    for (const body of [copy, actor]) {
      if (id === "prince") body.chargeDistance = 5;
      b["releaseAttack"](body, enemy, body.damage * 2);
      expect(b.mastery!.counts.get(key) ?? 0).toBe(body === copy ? 0 : 1);
    }
  },
);

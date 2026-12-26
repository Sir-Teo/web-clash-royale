import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { evo, type Evolution } from "../src/game/evolutions";
import { CARD_MAP, type CardId } from "../src/game/cards";
import { CARD_EFFECT_RULES, CURRENT_RULES } from "../src/game/match-pacing";
import { evolutionStatus } from "../src/ui/evolution-status";
import { cardDetails } from "../src/ui/card-details";
import { collectionStats } from "../src/ui/upgrade-stats";
import { aimGuide } from "../src/render/evolution-guide";
import { stageCard } from "./fixtures/hand";

function setup(id: Evolution, level = 11) {
  const deck: CardId[] = [
    id,
    "goblins",
    "giant",
    "arrows",
    "fireball",
    "bats",
    "knight",
    "skeletons",
  ];
  const b = new Battle({
    deck,
    ai: false,
    seed: 2,
    evolution: id,
    levels: Object.fromEntries(deck.map((c) => [c, level])),
  });
  b.players.blue.evolutionCharge = evo.cycles[id];
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 9, 22).ok).toBe(true);
  const group = b.entities.filter((e) => e.evolved);
  const actor = group[0];
  const status = (e = actor) => evolutionStatus(e, b.time, b.rulesVersion);
  expect(status()).toBeUndefined();
  for (const unit of group) unit.deploy = 0;
  const rows = Object.fromEntries(collectionStats(id, level, "evo"));
  const zone = aimGuide(CARD_MAP[id], group, CURRENT_RULES);
  return { b, actor, group, status, zone, rows };
}

it("reads remaining sniper stock per unit, including the exact firing tick and exhausted state", () => {
  const { b, actor, status } = setup("musketeer");
  b["spawn"]("giant", "red", 9, 10, false, 0);
  expect(status()).toMatchObject({ kind: "sniper", count: 3, fill: 1 });
  b["tickEvolution"](actor);
  expect(status()).toMatchObject({
    count: 2,
    description: "2 sniper shots left, next in 1.1 s",
  });
  b.tick = 32;
  expect(status()?.description).toContain("0.1 s");
  b.tick++;
  expect(status()).toMatchObject({ count: 2, fill: 1 });
  b["tickEvolution"](actor);
  expect(status()?.description).toContain("1 sniper shot left,");
  b.tick += 33;
  b["tickEvolution"](actor);
  expect(status()).toMatchObject({
    count: 0,
    description: "0 sniper shots left",
  });
  expect(evolutionStatus(actor, b.time, CARD_EFFECT_RULES - 1)).toBeUndefined();
  for (const changes of [
    { hp: 0 },
    { capturedBy: 8 },
    { tunneling: true },
    { evolved: false },
  ]) {
    expect(status({ ...actor, ...changes })).toBeUndefined();
  }
});

it("tracks a net separately from the pellet volley, including waiting for a target and stun", () => {
  const { b, actor, status, zone } = setup("hunter");
  expect(zone).toMatchObject({ kind: "net", outer: 4 });
  b.tick = Math.round(actor.formAt! * 30);
  b["tickEvolution"](actor);
  expect(status()).toMatchObject({ fill: 1, description: "Net ready" });
  const target = b["spawn"]("baby-dragon", "red", 9, 18, false, 0);
  actor.stun = 0.1;
  b["tickEvolution"](actor);
  expect(b.projectiles).toHaveLength(0);
  expect(status()?.stopped).toBe(true);
  actor.stun = 0;
  b["tickEvolution"](actor);
  expect(b.projectiles).toHaveLength(1);
  expect(b.projectiles[0]).toMatchObject({
    net: true,
    target: target.id,
    stun: 3,
    speed: 10,
    delay: 0.2,
  });
  expect(status()).toMatchObject({ fill: 0, description: "Net in 5 s" });
  b.tick += 75;
  expect(status()?.fill).toBeCloseTo(0.5);
});

for (const level of [6, 11, 16]) {
  it(`matches every Hunter pellet and full volley to the level ${level} report`, () => {
    const { b, actor, rows } = setup("hunter", level);
    const target = b["spawn"]("giant", "red", 9, 19, false, 0);
    b["releaseAttack"](actor, target, actor.damage);
    expect(b.projectiles).toHaveLength(10);
    for (const p of b.projectiles) {
      expect(p).toMatchObject({
        pellet: true,
        damage: rows["Damage per pellet"],
      });
      expect(p.speed).toBeCloseTo(550 / 60);
      expect(Math.hypot(p.tx - p.x, p.ty - p.y)).toBeCloseTo(6.5);
    }
    expect(b.projectiles.at(-1)?.delay).toBe(0.2);
    expect(b.projectiles.reduce((total, p) => total + p.damage, 0)).toBe(
      rows["Full volley"],
    );
    if (level === 11) expect(rows["Full volley"]).toBe(840);
  });

  it(`separates the two spear timers and checks level ${level} spear damage`, () => {
    const { b, actor, group, status, rows, zone } = setup(
      "elite-barbarians",
      level,
    );
    expect(zone).toMatchObject({
      kind: "spear",
      inner: 3,
      outer: 4.5,
      points: group,
    });
    expect(group).toHaveLength(2);
    b.tick = Math.round(actor.formAt! * 30);
    const target = b["spawn"]("giant", "red", actor.x, actor.y - 3, false, 0);
    b["tickEvolution"](actor);
    expect(target.hp).toBe(target.maxHp);
    target.y -= 1;
    b["tickEvolution"](actor);
    expect(target.maxHp - target.hp).toBe(rows["Spear damage"]);
    expect(status()).toMatchObject({
      fill: 0,
      description: "Rage spear in 5 s",
    });
    expect(status(group[1])).toMatchObject({
      fill: 1,
      description: "Rage spear ready",
    });
    expect(b.areas).toHaveLength(4);
    expect(b.areas[0]).toMatchObject({ radius: 1, duration: 2 });
  });
}

it("uses the pulse cooldown even with no new targets and only reduces a troop once", () => {
  const { b, actor, status, zone } = setup("electro-giant");
  expect(zone).toMatchObject({ outer: 6 });
  const target = b["spawn"]("giant", "red", 9, 16, false, 0);
  b.tick = Math.round(actor.formAt! * 30);
  b["tickEvolution"](actor);
  expect(target.deleveled).toBe(true);
  const damage = target.damage;
  expect(status()).toMatchObject({
    description: "Level pulse in 6 s",
    fill: 0,
  });
  b.tick += 180;
  b["tickEvolution"](actor);
  expect(status()?.fill).toBe(0);
  expect(target.damage).toBe(damage);
});

it("only spends a Drill move near a Crown Tower and hides the meter during each relocation", () => {
  const { b, actor, status, zone } = setup("goblin-drill");
  expect(zone).toMatchObject({ kind: "drill", outer: 5 });
  actor.hp = actor.maxHp * 0.66;
  b["tickEvolution"](actor);
  expect(status()).toMatchObject({ count: 2 });
  const tower = b.entities.find(
    (e) => e.kind === "tower" && e.team === "red" && !e.king,
  )!;
  actor.x = tower.x;
  actor.y = tower.y + 2;
  for (const [threshold, remaining, children] of [
    [66, 1, 2],
    [33, 0, 1],
  ]) {
    actor.hp = actor.maxHp * (threshold / 100);
    const before = b.entities.length;
    b["tickEvolution"](actor);
    expect(b.entities.length - before).toBe(children);
    expect(actor.deploy).toBe(1);
    expect(status()).toBeUndefined();
    actor.deploy = 0;
    expect(status()).toMatchObject({ count: remaining });
  }
});

it("keeps modern net and pellet rows out of old replay windows", () => {
  const stats = (v: number, evo: boolean) =>
    Object.fromEntries(
      cardDetails("hunter", v, evo).stats.map((s) => [s.label, s.value]),
    );
  expect(stats(127, true)).not.toHaveProperty("Pellets per volley");
  expect(stats(CURRENT_RULES, false)).not.toHaveProperty("Net range");
  const details = stats(CURRENT_RULES, true);
  expect(details).not.toHaveProperty("Damage radius");
  expect(details).toMatchObject({
    "Full volley": "840",
    "Pellets per volley": "10",
    "Net stun": "3 s",
    "First net": "1 s",
  });
});

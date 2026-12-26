import { describe, expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { STARTER_DECK, type CardId } from "../src/game/cards";
import { deckLevels, levelAmount } from "../src/game/battle-levels";
import { copiedAmount, copyLevel, mirrorAmount } from "../src/game/mirror";
import { RIDER_AND_ABILITY_RULES } from "../src/game/match-pacing";
import effects from "../src/game/apk-card-effects.json" with { type: "json" };
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

function game(
  cards: CardId[],
  upgrades: Record<string, number>,
  archived = false,
) {
  const deck = [
    ...cards,
    ...STARTER_DECK.filter((c) => !cards.includes(c)),
  ].slice(0, 8);
  const options = {
    deck,
    levels: deckLevels(deck, upgrades),
    seed: 3,
    ai: false,
    trackMastery: true,
  };
  return archived
    ? archivedBattle(RIDER_AND_ABILITY_RULES, options)
    : new Battle(options);
}

function deploy(b: Battle, id: CardId, red = false) {
  const side = red ? "red" : "blue";
  b.players[side].elixir = 10;
  const index = b.entities.length;
  expect(b.play(side, stageCard(b, side, id), 9, red ? 12 : 20).ok).toBe(true);
  const body = b.entities[index];
  return body;
}
function advance(b: Battle, ticks: number) {
  for (let i = 0; i < ticks; i++) b.step();
}

describe("ranked secondary damage", () => {
  it.each(["barbarian-king", "goblinstein"] as const)(
    "uses the deployed level on the existing %s ability hits",
    (id) => {
      function hit(upgrades: number, archived = false) {
        const b = game([id], { [id]: upgrades }, archived);
        const enemy = deploy(b, "giant", true);
        const unit = deploy(b, id);
        for (const e of b.entities) {
          e.speed = 0;
          e.cooldown = 100;
          e.deploy = 0;
        }
        enemy.x = unit.x;
        enemy.y = unit.y - 0.4;
        b.players.blue.elixir = 10;
        expect(b.activateAbility("blue", id).ok).toBe(true);
        const hp = enemy.hp;
        for (let i = 0; i < 75 && enemy.hp === hp; i++) b.step();
        return hp - enemy.hp;
      }
      const base = hit(0, true);
      expect(base).toBeGreaterThan(0);
      expect(hit(0)).toBe(base);
      expect(hit(5, true)).toBe(base);
      for (const n of [1, 3, 5])
        expect(hit(n)).toBe(levelAmount(id, 11 + n, base));
    },
  );

  it("scales copied tower splash independently of the original card level", () => {
    function hit(mirror: number, drill: number, archived = false) {
      const b = game(
        ["goblin-drill", "mirror"],
        { mirror, "goblin-drill": drill },
        archived,
      );
      const tower = b.entities.find(
        (e) => e.team === "red" && e.kind === "tower" && !e.king,
      )!;
      b.players.blue.lastPlayed = "goblin-drill";
      const unit = deploy(b, "mirror");
      unit.x = tower.x + 2;
      unit.y = tower.y;
      const hp = tower.hp;
      for (let i = 0; i < 120 && tower.hp === hp; i++) b.step();
      return hp - tower.hp;
    }
    const base = Math.floor((effects.drill.TowerDamage * 256) / 100);
    expect(hit(0, 0, true)).toBe(levelAmount("goblin-drill", 6, base));
    for (const mirror of [0, 5, 10]) {
      const expected = copiedAmount(
        mirrorAmount(base, true),
        copyLevel(6 + mirror),
      );
      expect(hit(mirror, 0)).toBe(expected);
      expect(hit(mirror, 10)).toBe(expected);
    }
  });
});

describe("mastery ownership and hit type", () => {
  function impact(
    id: "mega-knight" | "electro-wizard",
    upgrades: number,
    mirror = false,
    protectedTarget = false,
  ) {
    const b = game([id, "mirror"], { [id]: upgrades, mirror: 5 });
    const enemy = deploy(b, "giant", true);
    b.players.blue.lastPlayed = id;
    const actor = deploy(b, mirror ? "mirror" : id);
    enemy.x = actor.x;
    enemy.y = actor.y - 1.5;
    enemy.speed = actor.speed = 0;
    if (protectedTarget) enemy.invincibleUntil = 100;
    advance(b, 45);
    return b.mastery!.counts.get(id + "/HitUnitsWithSpawn") ?? 0;
  }
  it("credits deployment damage at every upgraded level", () => {
    for (let level = 1; level <= 7; level++)
      expect(impact("mega-knight", level)).toBe(1);
  });
  it.each(["mega-knight", "electro-wizard"] as const)(
    "does not award a %s deployment hit for a copied card or a blocked hit",
    (id) => {
      expect(impact(id, 2)).toBe(1);
      expect(impact(id, 2, true)).toBe(0);
      expect(impact(id, 2, false, true)).toBe(0);
    },
  );
  it("only counts fully charged beam hits on eligible troops", () => {
    const b = game(["inferno-dragon"], {});
    const actor = deploy(b, "inferno-dragon");
    const giant = deploy(b, "giant", true);
    const tower = b.entities.find(
      (e) => e.team === "red" && e.kind === "tower",
    )!;
    actor.inferno = { stage: 2, elapsed: 10, hitTimer: 0, target: tower.id };
    b.mastery!.hit(tower, 50, actor, 1);
    actor.inferno.target = giant.id;
    b.mastery!.hit(giant, 50, actor, 1.4);
    expect(
      b.mastery!.counts.get("inferno-dragon/HitUnitsWithMaxStrength"),
    ).toBe(1);
  });
});

describe("knockback mastery", () => {
  function wave(b: Battle, count: number) {
    const target = deploy(b, "knight", true);
    Object.assign(target, { x: 9, y: 17, deploy: 0 });
    const targets = Array.from({ length: count }, (_, i) => ({
      ...target, id: 1000 + i, y: 17 - i * 0.4,
    }));
    b.entities.splice(b.entities.indexOf(target), 1, ...targets);
    return targets;
  }

  function resolveShots(b: Battle) {
    for (let n = 0; b.projectiles.length && n < 160; n++) b["updateProjectiles"]();
    expect(b.projectiles).toHaveLength(0);
  }

  it("keeps two live shooters separate and remembers the shooter after death", () => {
    const b = game(["bowler"], {});
    const first = deploy(b, "bowler");
    const second = deploy(b, "bowler");
    const targets = wave(b, 5);
    const counts = b.mastery!.counts;
    for (const shooter of [first, second, first]) {
      b["releaseAttack"](shooter, targets[0], shooter.damage);
      if (shooter === second) b.entities.splice(b.entities.indexOf(second), 1);
      resolveShots(b);
      for (const [i, v] of targets.entries()) v.y = 17 - i * 0.4;
      if (shooter === second) {
        expect(counts.get("bowler/KnockbackUnits")).toBe(10);
        expect(counts.has("bowler/KnockbackUnitsSingleDeploy")).toBe(false);
      }
    }
    expect(counts.get("bowler/KnockbackUnitsSingleDeploy")).toBe(1);
  });

  it("does not credit the original shooter for a mirrored projectile", () => {
    const b = game(["bowler", "mirror"], {});
    deploy(b, "bowler");
    const copy = deploy(b, "mirror");
    const targets = wave(b, 5);
    b["releaseAttack"](copy, targets[0], copy.damage);
    resolveShots(b);
    expect(targets[0].hp).toBeLessThan(targets[0].maxHp);
    expect(b.mastery!.counts.has("bowler/KnockbackUnits")).toBe(false);
  });

  it.each([false, true])("counts ten pushes only for a single original spell (mirror %s)", (mirror) => {
    const b = game(["log", "mirror"], {});
    if (mirror) {
      deploy(b, "log");
      resolveShots(b);
    }
    const targets = wave(b, 10);
    deploy(b, mirror ? "mirror" : "log");
    resolveShots(b);
    expect(targets.every((v) => v.hp < v.maxHp)).toBe(true);
    expect(b.mastery!.counts.get("log/KnockbackUnitsSingleDeploy") ?? 0).toBe(mirror ? 0 : 1);
  });
});

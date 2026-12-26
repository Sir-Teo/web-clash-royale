import { expect, it } from "vitest";
import { Battle, type Entity } from "../src/game/engine";
import type { CardId } from "../src/game/cards";
import { levelAmount } from "../src/game/battle-levels";
import { copiedAmount, mirrorAmount } from "../src/game/mirror";
import { evo, type Evolution } from "../src/game/evolutions";
import { cook } from "../src/game/tower-troops";
import { LEVEL_EFFECT_RULES } from "../src/game/match-pacing";
import { healthPackets } from "../src/game/status-health";
import { cardDetails } from "../src/ui/card-details";
import { collectionStats, upgradeStats } from "../src/ui/upgrade-stats";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

function game(
  level: number,
  evolution?: Evolution,
  archived = false,
  spiritLevel = level,
) {
  const deck: CardId[] = [
    "heal",
    "clone",
    "mirror",
    "battle-healer",
    "bats",
    "witch",
    "pekka",
    "knight",
  ];
  const levels = Object.fromEntries(
    deck.map((id) => [id, id === "heal" ? spiritLevel : level]),
  );
  const opts = {
    deck,
    levels,
    evolution,
    ai: false,
    seed: 22,
    trackMastery: true,
  };
  const b = archived
    ? archivedBattle(LEVEL_EFFECT_RULES, opts)
    : new Battle(opts);
  if (evolution) b.players.blue.evolutionCharge = evo.cycles[evolution];
  return b;
}
function deploy(b: Battle, id: CardId) {
  b.players.blue.elixir = 10;
  const first = b.entities.length;
  expect(b.play("blue", stageCard(b, "blue", id), 5, 22).ok).toBe(true);
  return b.entities[first];
}
function step(b: Battle, ticks: number) {
  for (let i = 0; i < ticks; i++) b.step();
}
function launch(b: Battle, spirit: Entity) {
  const ally = b["spawn"]("giant", "blue", 5, 20, false, 0);
  const target = b["spawn"]("giant", "red", 5, 20, false, 0);
  for (const e of b.entities) e.active = false;
  ally.hp -= 1000;
  const last = b.areas.at(-1)?.id ?? 0;
  b["releaseAttack"](spirit, target, spirit.damage);
  for (
    let i = 0;
    i < 35 && !b.areas.some((a) => a.card === "heal" && a.id > last);
    i++
  )
    b.step();
  expect(b.areas.some((a) => a.card === "heal" && a.id > last)).toBe(true);
  return ally;
}
it.each([6, 11, 16])(
  "scales each Heal Spirit pulse before totaling at level %i",
  (level) => {
    const b = game(level);
    const ally = launch(b, deploy(b, "heal"));
    const pulse = levelAmount("heal", level, 99);
    const stats = Object.fromEntries(collectionStats("heal", level));
    expect(stats["Healing per pulse"]).toBe(pulse);
    expect(stats["Total healing"]).toBe(pulse * 4);
    expect(
      healthPackets(ally, [], b.areas, b.entities, 1).map((p) => p.damage),
    ).toEqual(Array(4).fill(pulse));
    expect(b.mastery!.counts.has("heal/HealUnits")).toBe(false);
    step(b, 30);
    expect(ally.hp).toBe(ally.maxHp - 1000 + stats["Total healing"]);
    expect(b.mastery!.counts.get("heal/HealUnits")).toBe(1);
  },
);

it("uses Mirror's level for the copied leap, without crediting Heal Spirit", () => {
  const b = game(16, undefined, false, 3);
  b.players.blue.lastPlayed = "heal";
  const ally = launch(b, deploy(b, "mirror"));
  const pulse = copiedAmount(mirrorAmount(99, true), 17);
  expect(healthPackets(ally, [], b.areas, b.entities, 1)[0].damage).toBe(pulse);
  step(b, 30);
  expect(ally.hp).toBe(ally.maxHp - 1000 + pulse * 4);
  expect(b.mastery!.counts.has("heal/HealUnits")).toBe(false);
});

it("preserves a cloned spirit's own level after launch", () => {
  const b = game(16, undefined, false, 3);
  const spirit = deploy(b, "heal");
  spirit.active = false;
  deploy(b, "clone");
  step(b, 2);
  const clone = b.entities.find((e) => e.clone)!;
  expect(clone.levelSource).toBe("clone");
  const ally = launch(b, clone);
  step(b, 30);
  expect(ally.hp).toBe(ally.maxHp - 1000 + levelAmount("clone", 16, 99) * 4);
  expect(b.mastery!.counts.has("heal/HealUnits")).toBe(false);
});

it("counts a wounded recipient once per spirit, even if wounded after impact", () => {
  const b = game(11);
  const late = b["spawn"]("knight", "blue", 6, 20, false, 0);
  const first = launch(b, deploy(b, "heal"));
  step(b, 8);
  expect(b.mastery!.counts.get("heal/HealUnits")).toBe(1);
  late.hp--;
  const second = launch(b, deploy(b, "heal"));
  step(b, 30);
  expect(first.hp).toBe(first.maxHp - 1000 + 8 * 99);
  expect(second.hp).toBe(second.maxHp - 1000 + 4 * 99);
  expect(b.mastery!.counts.get("heal/HealUnits")).toBe(4);
});

it.each([6, 11, 16])(
  "shows Battle Healer totals after pulse rounding at level %i",
  (level) => {
    const b = game(level);
    const healer = deploy(b, "battle-healer");
    const ally = b["spawn"]("giant", "blue", 5, 21, false, 0);
    healer.deploy = 0;
    healer.speed = ally.speed = 0;
    ally.hp -= 1000;
    const stats = Object.fromEntries(collectionStats("battle-healer", level));
    for (const arrival of [true, false]) {
      const hp = ally.hp;
      b["healerBurst"](healer, arrival);
      step(b, 30);
      expect(ally.hp).toBe(
        hp + stats[arrival ? "Deploy healing" : "Healing per attack"],
      );
    }
    const restored = 1000 - (ally.maxHp - ally.hp);
    expect(b.mastery!.counts.get("battle-healer/HealAmount")).toBe(restored);
    healer.mirrorBoost = true;
    b["healerBurst"](healer, false);
    step(b, 30);
    expect(b.mastery!.counts.get("battle-healer/HealAmount")).toBe(restored);
  },
);

it.each([6, 11, 16])(
  "shows evolved health, cap and pulses at level %i",
  (level) => {
    for (const evolution of ["bats", "pekka", "witch"] as const) {
      const b = game(level, evolution);
      const unit = deploy(b, evolution);
      const start = unit.hp;
      const stats = Object.fromEntries(
        collectionStats(evolution, level, "evo"),
      );
      expect(stats.Hitpoints).toBe(start);
      expect(stats["Healing cap"]).toBe(unit.healingLimit);
      expect(
        Object.fromEntries(collectionStats(evolution, level))["Healing cap"],
      ).toBeUndefined();
      if (evolution === "witch") {
        const skel = b["spawn"]("skeletons", "blue", 5, 21, false, 0);
        skel.witchId = unit.id;
        b["hurt"](skel, skel.hp);
        step(b, 30);
        expect(unit.hp).toBe(start + stats["Healing per Skeleton"]);
        expect(b.mastery!.counts.has("battle-healer/HealAmount")).toBe(false);
      } else {
        const enemy = b["spawn"]("knight", "red", 5, 10, false, 0);
        enemy.hp = enemy.maxHp = 1000;
        b["releaseAttack"](unit, enemy, enemy.hp);
        step(b, 30);
        const amount =
          evolution === "bats"
            ? stats["Healing per pulse"] * 2
            : stats["Medium soul"];
        expect(unit.hp).toBe(start + amount);
      }
      if (level === 11) {
        const details = cardDetails(evolution, 133, true);
        expect(
          details.stats.find((s) => s.label === "Healing cap")?.value,
        ).toBe(stats["Healing cap"].toLocaleString("en-US"));
      }
    }
  },
);

it("keeps level 11 heals in ranked recordings through rules 132", () => {
  const b = game(16, undefined, true);
  const ally = launch(b, deploy(b, "heal"));
  step(b, 30);
  expect(ally.hp).toBe(ally.maxHp - 1000 + 396);
  for (const id of ["bats", "pekka"] as const) {
    const old = game(16, id, true);
    const unit = deploy(old, id);
    const target = old["spawn"]("knight", "red", 5, 10, false, 0);
    old["releaseAttack"](unit, target, target.hp);
    expect(unit.healingAmount).toBe(id === "bats" ? 38 : 320);
  }
});

it("only lists the Evolution healing gains on the corresponding upgrade", () => {
  expect(upgradeStats("bats", 11, "evo")).toContainEqual({
    label: "Healing per pulse",
    before: 38,
    after: 42,
  });
  expect(
    upgradeStats("bats", 11).some((s) => s.label.includes("Healing")),
  ).toBe(false);
});

it("uses the current level for the next hit after a Royal Chef boost", () => {
  const b = game(11, "bats");
  const bat = deploy(b, "bats");
  const king = b.entities.find((e) => e.team === "blue" && e.king)!;
  king.pancakeAt = 8;
  king.pancakeTarget = bat.id;
  const initialCap = bat.healingLimit!;
  cook(king, b.entities, 8);
  expect(bat.battleLevel).toBe(12);
  expect(bat.healingLimit).toBe(Math.round((initialCap * 281) / 256));
  const tower = b.entities.find((e) => e.team === "red" && !e.king)!;
  b["releaseAttack"](bat, tower, 1);
  expect(bat.healingAmount).toBe(levelAmount("bats", 12, evo.batHeal));
});

it("reduces the cap on an evolved troop when an Electro Giant removes a level", () => {
  const b = game(11, "bats");
  const bat = deploy(b, "bats");
  const giant = b["spawn"]("electro-giant", "red", bat.x, bat.y, false, 0);
  giant.evolved = true;
  giant.formAt = 0;
  const initialCap = bat.healingLimit!;
  b["advanceForm"](giant);
  expect(bat.battleLevel).toBe(10);
  expect(bat.healingLimit).toBe(Math.floor(initialCap / 1.1));
  b["releaseAttack"](bat, giant, 1);
  expect(bat.healingAmount).toBe(levelAmount("bats", 10, evo.batHeal));
});

it("sends a support spirit when a low-level push is missing one pulse of health", () => {
  const b = game(6);
  const ally = b["spawn"]("knight", "red", 14, 12, false, 0);
  ally.hp -= levelAmount("heal", 6, 99);
  b.players.red.hand = ["pekka", "heal", "giant", "fireball"];
  b.players.red.elixir = 1;
  b.think();
  expect(b.actions.at(-1)).toMatchObject({
    card: "heal",
    team: "red",
    x: 14,
    y: 10.5,
  });
});

it("replays a legal level 6 duel from launch and mid-heal checkpoints", () => {
  const deck: CardId[] = [
    "heal",
    "knight",
    "goblins",
    "archers",
    "bats",
    "arrows",
    "fireball",
    "giant",
  ];
  const levels = Object.fromEntries(deck.map((id) => [id, 6]));
  const b = new Battle({
    deck,
    enemyDeck: deck,
    levels,
    seed: 48,
    ai: false,
    trackMastery: true,
  });
  for (const team of ["blue", "red"] as const) {
    const slot = b.players[team].hand.indexOf("knight");
    expect(b.play(team, slot, 4, team === "blue" ? 18 : 14).ok).toBe(true);
  }
  step(b, 50);
  expect(b.play("blue", b.players.blue.hand.indexOf("heal"), 4, 19).ok).toBe(
    true,
  );
  step(b, 150);
  expect(b.mastery!.counts.get("heal/HealUnits")).toBe(1);

  const replay = new Battle({
    replay: JSON.parse(JSON.stringify(b.exportReplay())),
  });
  const pulse = levelAmount("heal", 6, 99);
  for (
    let i = 0;
    i < b.tick && !replay.projectiles.some((p) => p.style === "heal");
    i++
  )
    replay.step();
  expect(replay.projectiles.find((p) => p.style === "heal")?.healPerPulse).toBe(
    pulse,
  );
  const launch = replay.captureReplayCheckpoint();
  while (replay.tick < b.tick && !replay.areas.some((a) => a.card === "heal"))
    replay.step();
  step(replay, 9);
  expect(replay.areas.find((a) => a.card === "heal")?.healPerPulse).toBe(pulse);
  const midHeal = replay.captureReplayCheckpoint();
  for (const restore of [midHeal, launch]) {
    restore();
    step(replay, b.tick - replay.tick);
    expect(replay.entities).toEqual(b.entities);
  }
});

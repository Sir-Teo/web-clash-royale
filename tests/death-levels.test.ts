import { expect, it } from "vitest";
import { Battle, type Entity } from "../src/game/engine";
import { CARD_MAP, type CardId } from "../src/game/cards";
import { levelAmount } from "../src/game/battle-levels";
import { copiedAmount, mirrorAmount } from "../src/game/mirror";
import { cook } from "../src/game/tower-troops";
import { evo } from "../src/game/evolutions";
import { CURRENT_RULES } from "../src/game/match-pacing";
import { bombFuse } from "../src/render/bomb-fuses";
import { evolutionStatus } from "../src/ui/evolution-status";
import { cardDetails } from "../src/ui/card-details";
import { collectionStats, upgradeStats } from "../src/ui/upgrade-stats";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

const impacts = [
  ["balloon", "Death bomb damage", 240],
  ["giant-skeleton", "Death bomb damage", 688],
  ["bomb-tower", "Death bomb damage", 222],
  ["golem", "Death damage", 225],
  ["ice-golem", "Death damage", 84],
  ["goblin-demolisher", "Death damage", 404],
  ["phoenix", "Death damage", 163],
  ["skeleton-barrel", "Damage per drop", 163],
  ["lumberjack", "Bottle damage", 179],
] as const;

function scene(
  card: CardId,
  level?: number,
  version = CURRENT_RULES,
  mirrored = false,
) {
  const deck: CardId[] = [
    card,
    "mirror",
    "clone",
    "archers",
    "bats",
    "knight",
    "arrows",
    "zap",
  ];
  const levels = level
    ? Object.fromEntries(
        deck.map((id) => [id, mirrored && id === card ? 11 : level]),
      )
    : undefined;
  const options = { seed: 2, ai: false, levels, deck };
  const b =
    version === CURRENT_RULES
      ? new Battle(options)
      : archivedBattle(version, options);
  for (const tower of b.entities) tower.active = false;
  const player = b.players.blue;
  player.elixir = 10;
  if (mirrored) player.lastPlayed = card;
  expect(
    b.play("blue", stageCard(b, "blue", mirrored ? "mirror" : card), 9, 22).ok,
  ).toBe(true);
  const unit = b.entities.at(-1)!;
  unit.deploy = 0;
  return { b, unit };
}

function boost(b: Battle, unit: Entity) {
  const king = b.entities.find((e) => e.team === "blue" && e.king)!;
  king.pancakeAt = 9;
  king.pancakeTarget = unit.id;
  expect(cook(king, b.entities, 9, b.rulesVersion)).toBe(unit);
}

function detonate(b: Battle, unit: Entity) {
  const victim = b["spawn"]("giant", "red", unit.x, unit.y - 1, false, 0);
  victim.active = false;
  const hp = victim.hp;
  b["hurt"](unit, unit.hp);
  for (const e of b.entities) e.active = false;
  const shot = b.projectiles.find((p) => p.source === unit.id);
  if (shot) {
    const fuse = bombFuse(shot);
    if (unit.card === "lumberjack") expect(fuse).toBeUndefined();
    else expect(fuse).toEqual({ ticks: 90, seconds: "3.0", fraction: 1 });
    for (let i = 1; i < shot.duration * 30; i++) b.step();
    expect(victim.hp).toBe(hp);
    if (fuse)
      expect(bombFuse(shot)).toMatchObject({ ticks: 1, seconds: "0.1" });
    b.step();
    expect(b.projectiles).not.toContain(shot);
  }
  return hp - victim.hp;
}

it.each(impacts)(
  "%s matches the card window, leveled combat and the next upgrade",
  (id, label, base) => {
    expect(
      cardDetails(id).stats.find((row) => row.label === label)?.value,
    ).toBe(String(base));
    for (const level of [10, 11, 16]) {
      const { b, unit } = scene(id, level);
      const hit = detonate(b, unit);
      expect(hit).toBe(levelAmount(id, level, base));
      expect(Object.fromEntries(collectionStats(id, level))[label]).toBe(hit);
      expect(
        upgradeStats(id, level - 1).find((row) => row.label === label)?.after,
      ).toBe(hit);
    }
  },
);

it.each(impacts.filter(([id]) => id !== "bomb-tower"))(
  "%s snapshots the dying troop level and preserves the previous rules",
  (id, _label, base) => {
    for (const version of [137, 138]) {
      for (const level of [undefined, 11]) {
        const { b, unit } = scene(id, level, version);
        boost(b, unit);
        expect(unit.battleLevel).toBe(12);
        expect(detonate(b, unit)).toBe(
          version === 137 ? base : levelAmount(id, 12, base),
        );
      }
    }
  },
);

it.each(impacts)(
  "%s uses Mirror's level once, through level 17",
  (id, _label, base) => {
    const { b, unit } = scene(id, 16, CURRENT_RULES, true);
    expect(unit.mirrorBoost).toBe(true);
    expect(detonate(b, unit)).toBe(copiedAmount(mirrorAmount(base, true), 17));
  },
);

it("keeps a copied bomb at the reduced level even when the original deck level is different", () => {
  const { b, unit } = scene("giant-skeleton", 13, CURRENT_RULES, true);
  const giant = b["spawn"](
    "electro-giant",
    "red",
    unit.x,
    unit.y - 1,
    false,
    0,
  );
  giant.evolved = true;
  giant.formAt = 0;
  b["advanceForm"](giant);
  expect(unit.battleLevel).toBe(12);
  expect(detonate(b, unit)).toBe(copiedAmount(mirrorAmount(688, true), 13));
});

it("scales the Lumberjack bottle's Crown hit independently of troop damage", () => {
  const { b, unit } = scene("lumberjack");
  boost(b, unit);
  const target = b.entities.find(
    (e) => e.team === "red" && e.kind === "tower" && !e.king,
  )!;
  Object.assign(unit, { x: target.x, y: target.y });
  const hp = target.hp;
  b["hurt"](unit, unit.hp);
  const amount = Object.fromEntries(collectionStats("lumberjack", 12))[
    "Bottle Crown Tower damage"
  ];
  expect(b.projectiles[0]).toMatchObject({ towerDamage: amount, damage: 197 });
  for (let i = 0; i < 15; i++) b.step();
  expect(hp - target.hp).toBe(amount);
});

it.each(["golem", "lava-hound", "battle-ram", "skeleton-barrel"] as const)(
  "%s includes child stats at the parent's purchased level",
  (id) => {
    const { b, unit } = scene(id, 14);
    const before = b.entities.length;
    b["hurt"](unit, unit.hp);
    const values = Object.fromEntries(collectionStats(id, 14));
    const child = b.entities[before];
    expect(child.maxHp).toBe(values["Spawn hitpoints"]);
    expect(child.damage).toBe(values["Spawn damage per hit"]);
    if (id === "golem") {
      expect(values["Golemite death damage"]).toBe(
        levelAmount("golem", 14, 99),
      );
      boost(b, child);
      expect(detonate(b, child)).toBe(levelAmount("golem", 15, 99));
    }
  },
);

it("each evolved barrel drop consumes one pip and uses the level at that drop", () => {
  const id = "skeleton-barrel";
  const b = new Battle({
    seed: 2,
    ai: false,
    evolution: id,
    deck: [id, "mirror", "clone", "archers", "bats", "knight", "arrows", "zap"],
  });
  b.players.blue.evolutionCharge = evo.cycles[id];
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 9, 22).ok).toBe(true);
  const unit = b.entities.at(-1)!;
  unit.deploy = 0;
  const count = () => b.entities.filter((e) => e.card === "skeletons").length;
  const status = () => evolutionStatus(unit, b.time, b.rulesVersion);
  const victim = b["spawn"]("giant", "red", 9, 21, false, 0);
  expect(unit.maxHp).toBe(665);
  expect(
    Object.fromEntries(collectionStats(id, 11, "evo"))["First drop HP"],
  ).toBe(498);
  expect(unit.maxHp).toBe(
    Object.fromEntries(collectionStats(id, 11, "evo")).Hitpoints,
  );
  expect(CARD_MAP[id].hp).not.toBe(unit.maxHp);
  b["hurt"](unit, 166);
  expect(count()).toBe(0);
  expect(status()).toMatchObject({ count: 2 });
  b["hurt"](unit, 1);
  expect(count()).toBe(7);
  expect(victim.maxHp - victim.hp).toBe(163);
  expect(status()).toMatchObject({ count: 1 });
  boost(b, unit);
  victim.y = unit.y - 1;
  b["hurt"](unit, unit.hp);
  expect(count()).toBe(14);
  expect(victim.maxHp - victim.hp).toBe(163 + levelAmount(id, 12, 163));
  expect(status()).toBeUndefined();
});

it("uses Clone's level for the one-hitpoint Balloon's bomb", () => {
  const deck: CardId[] = [
    "balloon",
    "clone",
    "archers",
    "bats",
    "knight",
    "arrows",
    "zap",
    "mirror",
  ];
  const levels = Object.fromEntries(
    deck.map((id) => [id, id === "clone" ? 16 : 11]),
  );
  const b = new Battle({ seed: 2, ai: false, deck, levels });
  for (const card of ["balloon", "clone"] as const) {
    b.players.blue.elixir = 10;
    expect(b.play("blue", stageCard(b, "blue", card), 5, 22).ok).toBe(true);
  }
  b.step();
  b.step();
  const clone = b.entities.find((e) => e.clone)!;
  expect(clone).toMatchObject({ hp: 1, levelSource: "clone", battleLevel: 16 });
  expect(detonate(b, clone)).toBe(levelAmount("clone", 16, 240));
});

it("tracks the Mighty Miner bomb independently of his tunnel", () => {
  const { b, unit } = scene("mighty-miner");
  unit.x = 5;
  b.players.blue.elixir = 10;
  expect(b.activateAbility("blue", "mighty-miner").ok).toBe(true);
  for (let i = 0; i < 30 && !b.projectiles.length; i++) b.step();
  const bomb = b.projectiles.find((p) => p.style === "giant-skeleton-bomb")!;
  expect(bombFuse(bomb)).toEqual({ ticks: 30, seconds: "1.0", fraction: 1 });
  expect(bomb.damage).toBe(
    Object.fromEntries(collectionStats("mighty-miner", 11))["Bomb damage"],
  );
  for (let i = 0; i < 29; i++) b.step();
  expect(bombFuse(bomb)).toMatchObject({ ticks: 1, seconds: "0.1" });
  expect(unit.x).not.toBe(bomb.tx);
  b.step();
  expect(bombFuse(bomb)).toBeUndefined();
  expect(b.projectiles).not.toContain(bomb);
});

it.each(["prince", "dark-prince", "battle-ram"] as const)(
  "%s charges use the level shown in upgrades",
  (id) => {
    const table = Object.fromEntries(
      cardDetails(id).stats.map((s) => [s.label, s.value]),
    );
    const charge = Number(table["Charge damage"]);
    expect(charge).toBeGreaterThan(CARD_MAP[id].damage);
    expect(
      upgradeStats(id, 11).find((row) => row.label === "Charge damage"),
    ).toMatchObject({
      before: charge,
      after: levelAmount(id, 12, charge),
    });
  },
);

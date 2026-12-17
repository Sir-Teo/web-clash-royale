import { describe, expect, it } from "vitest";
import { STEP, type Team } from "../src/game/engine";
import { CARD_MAP, ARCHIVED_CARDS as CARDS, type CardId } from "../src/game/cards";
import { mirrorAmount } from "../src/game/mirror";
import { towerDamageForecast } from "../src/game/king-damage";
import { chargedAttackDamage } from "../src/game/charge";
import { cardDetails } from "../src/ui/card-details";
import { applySnapshot, snapshot } from "../src/network/perspective";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

function cast(card: CardId, team: Team = "blue", version: 87 | 88 = 88) {
  const b = archivedBattle(version, { seed: 92, ai: false });
  for (const e of b.entities) e.active = false;
  const target = b.entities.find(e => e.team !== team && e.king)!;
  const point = { x: 9, y: team === "blue" ? 22 : 10 };
  if (CARD_MAP[card].kind === "spell" && card !== "log") point.y = target.y;
  const p = b.players[team];
  p.lastPlayed = card;
  p.elixir = 10;
  expect(b.play(team, stageCard(b, team, "mirror"), point.x, point.y).ok, card).toBe(true);
  expect(p.elixir, card).toBe(9 - CARD_MAP[card].cost);
  return { b, target, point };
}

describe("level 12 Mirror", () => {
  it("maps every current single-hit stat back to an integer source before upgrading", () => {
    for (const card of Object.values(CARD_MAP)) {
      const waves = card.id === "arrows" ? 3 : 1;
      for (const value of [card.hp, card.damage / waves]) {
        const base = Math.ceil(value * 100 / 256);
        expect(Math.floor(base * 256 / 100), card.id).toBe(value);
        expect(mirrorAmount(value, true)).toBe(Math.floor(base * 281 / 100));
      }
    }
    const level = (v: number) => cardDetails("mirror", v).stats.find(s => s.label === "Copied card level");
    expect(level(87)).toBeUndefined();
    expect(level(88)?.value).toBe("12");
  });

  it.each(["blue", "red"] as const)("copies every legal %s card, including formations and delayed spawns", team => {
    for (const card of CARDS) {
      if (card.id === "mirror") continue;
      const { b } = cast(card.id, team);
      if (card.kind === "spell" && card.id !== "goblin-barrel" && card.id !== "graveyard") continue;
      for (let i = 0; i < 180 && b.entities.length === 6; i++) b.step();
      const spawned = b.entities.filter(e => e.kind !== "tower");
      expect(spawned.length, card.id).toBeGreaterThan(0);
      for (const e of spawned) {
        const base = CARD_MAP[e.card as CardId];
        expect(e.mirrorBoost, card.id).toBe(true);
        expect(e.maxHp, card.id).toBe(mirrorAmount(base.hp, true));
        expect(e.damage, card.id).toBe(mirrorAmount(base.damage, true));
        if (e.decayStep) expect(e.decayStep).toBe(e.maxHp / e.lifetime! * STEP);
      }
    }
  });

  it.each([
    ["fireball", 174], ["rocket", 375], ["zap", 53], ["arrows", 81],
    ["poison", 176], ["rage", 50], ["lightning", 290], ["freeze", 42],
    ["tornado", 50], ["log", 39],
  ] as const)("predicts %s Crown damage while keeping the ordinary cast cached separately", (card, total) => {
    const { b, target, point } = cast(card);
    if (card === "log") target.y = point.y - 7;
    const forecast = towerDamageForecast(target, [], [], b.entities);
    const regular = forecast.withSpell(card, "blue", point);
    const boosted = forecast.withSpell(card, "blue", point, true);
    const sum = (shots: typeof regular) => shots.reduce((n, p) => n + p.damage, 0);
    expect(sum(boosted)).toBe(total);
    expect(sum(regular)).toBeLessThan(total);
    expect(sum(forecast.withSpell(card, "blue", point))).toBe(sum(regular));
    const hp = target.hp;
    for (let i = 0; i < 300; i++) b.step();
    expect(hp - target.hp).toBe(total);
    if (card === "arrows") expect(boosted.map(p => p.damage)).toEqual([27, 27, 27]);
  });

  it.each(["witch", "goblin-hut", "furnace", "golem"] as const)("carries the level through %s summons and splits", card => {
    const { b } = cast(card);
    const parent = b.entities.at(-1)!;
    if (card === "golem") {
      (b as unknown as { hurt(e: typeof parent, damage: number): void }).hurt(parent, parent.hp);
    }
    if (card === "goblin-hut") {
      expect(b.play("red", stageCard(b, "red", "knight"), 4, 10).ok).toBe(true);
      Object.assign(b.entities.at(-1)!, { x: parent.x, y: parent.y - 3 });
    }
    const isChild = (e: typeof parent) => e.kind !== "tower" && e.team === parent.team && e !== parent;
    for (let i = 0; i < 300 && !b.entities.some(isChild); i++) b.step();
    const children = b.entities.filter(isChild);
    expect(children.length).toBeGreaterThan(0);
    for (const child of children) {
      expect(child.mirrorBoost).toBe(true);
      const base = CARD_MAP[child.card as CardId];
      expect(child.maxHp).toBe(mirrorAmount(base.hp, true));
      expect(child.damage).toBe(mirrorAmount(base.damage, true));
    }
  });

  it.each([true, false])("uses the Clone spell level in both views when the parent is mirrored = %s", mirrored => {
    const b = archivedBattle(88, { ai: false, seed: 92 });
    const p = b.players.red;
    const play = (card: CardId, repeat: boolean) => {
      p.elixir = 10;
      if (repeat) p.lastPlayed = card;
      const slot = stageCard(b, "red", repeat ? "mirror" : card);
      expect(b.play("red", slot, 5, 10).ok).toBe(true);
    };
    play("dark-prince", mirrored);
    play("clone", !mirrored);
    const guest = archivedBattle(88, { ai: false, seed: 92 });
    applySnapshot(guest, snapshot(b), "red");
    for (const view of [b, guest]) {
      for (let tick = 0; tick < 45 && !view.entities.some(e => e.clone); tick++) view.step();
      const prince = view.entities.find(e => e.card === "dark-prince" && !e.clone)!;
      const copy = view.entities.find(e => e.clone)!;
      expect(copy).toMatchObject({ card: "dark-prince", hp: 1, shield: 1 });
      expect(!!prince.mirrorBoost).toBe(mirrored);
      expect(!!copy.mirrorBoost).toBe(!mirrored);
      expect(copy.damage).toBe(mirrorAmount(CARD_MAP["dark-prince"].damage, !mirrored));
    }
  });

  it("upgrades charge and shield independently without changing old replays", () => {
    for (const version of [87, 88] as const) {
      const { b } = cast("dark-prince", "red", version);
      const prince = b.entities.at(-1)!;
      expect(prince.shield).toBe(version === 87 ? 240 : 264);
      prince.chargeDistance = 10;
      expect(chargedAttackDamage(prince, version)).toBe(version === 87 ? 532 : 584);
    }
  });
});

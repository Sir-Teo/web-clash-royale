import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-card-manifest.json";
import spirit from "../src/game/apk-spirit-settings.json";
import settings from "../src/game/apk-card-settings.json";
import { Battle } from "../src/game/engine";
import { CARD_MAP, ARCHIVED_CARDS as CARDS, cardsForRules, type CardId } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { deploymentPositions } from "../src/game/deployment";
import { applySnapshot, snapshot } from "../src/network/perspective";
import { cardDetails } from "../src/ui/card-details";

function match(version: 68 | 69) {
  const live = new Battle({ seed: 41, ai: false });
  return new Battle({ replay: { ...live.exportReplay(), version } });
}

describe("17.456.261206 card data", () => {
  it("reconstructs skipped revisions on demand and shares only unchanged definitions", () => {
    const beforeLog = cardsForRules(84);
    const beforeHealingTroop = cardsForRules(70);
    const beforeFurnaceTroop = cardsForRules(71);
    const afterFurnace = cardsForRules(72);
    expect(beforeLog.log.damage).toBe(509);
    expect(cardsForRules(85).log.damage).toBe(268);
    expect(cardsForRules(85)).toBe(cardsForRules(86));
    expect(beforeHealingTroop.heal.kind).toBe("spell");
    expect(beforeFurnaceTroop.heal.kind).toBe("troop");
    expect(beforeFurnaceTroop.furnace.kind).toBe("building");
    expect(afterFurnace.furnace.kind).toBe("troop");
    expect(afterFurnace.furnace).not.toHaveProperty("lifetime");
    expect(beforeFurnaceTroop.heal).toBe(afterFurnace.heal);
    expect(beforeHealingTroop.furnace).toBe(beforeFurnaceTroop.furnace);
    expect(cardsForRules(84)).toBe(beforeLog);
    expect(cardsForRules(70)).toBe(beforeHealingTroop);
    expect(cardsForRules(68)).toBe(cardsForRules(14));
    expect(cardsForRules(10)).toBe(cardsForRules(12));
    for (const version of [6, 7, 8, 9, 10, 13, 14])
      expect(cardsForRules(version)).not.toBe(cardsForRules(version - 1));
    expect(cardsForRules(13).knight).toBe(cardsForRules(14).knight);
    expect(cardsForRules(13).bomber).not.toBe(cardsForRules(14).bomber);
  });

  it("binds every playable ID to its checked row and isolates the Heal replacement", () => {
    expect(manifest.version).toBe("17.456.261206");
    expect(createHash("sha256").update(readFileSync("src/game/apk-card-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(Object.keys(manifest.tables)).toHaveLength(14);
    expect(Object.keys(manifest.rows).sort()).toEqual(CARDS.map(c => c.id).sort());
    expect(Object.keys(settings.cards)).toHaveLength(73);
    expect(manifest.replacements).toEqual({ heal: "HealSpirit" });
    expect(cardsForRules(69).heal).toMatchObject({ kind: "spell", cost: 3 });
    for (const [id, row] of Object.entries(settings.cards))
      expect(CARD_MAP[id as CardId], id).toMatchObject(row);
  });

  it.each(CARDS)("checks $id against its package rarity, price and count", card => {
    const id = card.id as keyof typeof manifest.rarities;
    expect(card.rarity).toBe(manifest.rarities[id]);
    const row = id === "heal" ? spirit.card : settings.cards[id];
    expect(card.cost).toBe(row.cost);
    expect(card.count).toBe(row.count);
  });

  it.each([
    ["barbarians", 716, 192, 1.4, 0.4],
    ["bomber", 304, 212, 1.8, 0.2],
    ["fire-spirits", 215, 215, 0.3, 0.2],
    ["goblins", 202, 125, 1.1, 0.6],
    ["skeletons", 81, 81, 1.1, 0.5],
    ["skeleton-army", 81, 81, 1.1, 0.5],
    ["spear-goblins", 133, 81, 1.6, 0.5],
  ] as const)("spawns %s with the level-11 body and release timing", (id, hp, damage, interval, windup) => {
    const battle = match(69);
    battle.players.blue.hand[0] = id;
    expect(battle.play("blue", 0, 4, 22).ok).toBe(true);
    const unit = battle.entities.find(e => e.card === id)!;
    expect(unit).toMatchObject({ hp, damage, interval });
    expect(combatTraits(unit).windup).toBe(windup);
  });

  it.each([
    ["fire-spirits", 2, 1],
    ["bomber", 3, 2],
    ["bomb-tower", 5, 4],
    ["goblin-hut", 5, 4],
    ["barbarian-hut", 7, 6],
  ] as const)("charges %s and its Mirror using the recording's prices", (id, old, current) => {
    for (const version of [68, 69] as const) {
      const b = match(version);
      const cost = version === 68 ? old : current;
      b.players.blue.hand[0] = id;
      b.players.blue.elixir = cost;
      expect(b.play("blue", 0, 4, 22).ok).toBe(true);
      expect(b.players.blue.elixir).toBe(0);
      expect(b.cardCost("blue", "mirror")).toBe(cost + 1);
      expect(cardDetails(id, version).stats.find(row => row.label === "Elixir")?.value).toBe(String(cost));
    }
  });

  it.each([
    ["barbarians", 4, 5], ["goblins", 3, 4], ["skeletons", 4, 3],
    ["fire-spirits", 3, 1], ["three-musketeers", 3, 3], ["goblin-gang", 6, 6],
  ] as const)("keeps the guest preview of %s aligned when the host changes rules", (id, old, current) => {
    const guest = match(69);
    for (const version of [68, 69] as const) {
      const host = match(version);
      host.players.red.elixir = 10;
      host.players.red.hand[0] = id;
      expect(host.play("red", 0, 14, 10).ok).toBe(true);
      applySnapshot(guest, snapshot(host), "red");
      const bodies = guest.entities.filter(e => e.kind === "troop");
      const preview = deploymentPositions(id, { x: 4, y: 22 }, "blue", undefined,
        guest.deploymentVersion, guest.nativeArmyViewMirrored);
      expect(bodies).toHaveLength(version === 68 ? old : current);
      expect(preview).toHaveLength(bodies.length);
      bodies.forEach(({ x, y }, index) => {
        expect(x).toBeCloseTo(preview[index].x, 10);
        expect(y).toBeCloseTo(preview[index].y, 10);
      });
    }
  });

  it("uses the explicit Musketeer and Barrel layouts, including the BarrelGoblin extension", () => {
    expect(deploymentPositions("three-musketeers", { x: 4, y: 22 })).toEqual([
      { x: 4, y: 21 }, { x: 3, y: 23 }, { x: 5, y: 23 },
    ]);
    const b = match(69);
    b.players.blue.hand[0] = "goblin-barrel";
    expect(b.play("blue", 0, 4, 10).ok).toBe(true);
    while (b.projectiles.length && b.tick < 120) b.step();
    const children = b.entities.filter(e => e.card === "goblins");
    expect(children.map(({ x, y }) => [x, y])).toEqual([[4, 9.5], [4.5, 10.5], [3.5, 10.5]]);
    for (const child of children) {
      expect(child.deploy).toBe(1.1);
      expect(combatTraits(child).windup).toBe(0.3);
    }
    expect(cardsForRules(68)["fire-spirits"].name).toBe("Fire Spirits");
    expect(CARD_MAP["fire-spirits"].name).toBe("Fire Spirit");
  });
});

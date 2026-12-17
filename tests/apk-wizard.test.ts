import { describe, expect, it } from "vitest";
import { Battle, STEP, type Team } from "../src/game/engine";
import { cardsForRules } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { nativeAttackRate } from "../src/game/attack-clock";
import { rageForRules } from "../src/game/rage";
import { cardDetails } from "../src/ui/card-details";
import { snapshot } from "../src/network/perspective";

function scene(team: Team, version: 86 | 87, id: "ice-wizard" | "electro-wizard" = "ice-wizard") {
  const replay = new Battle({ seed: 7, ai: false }).exportReplay();
  const b = new Battle({ replay: { ...replay, version } });
  const other = team === "blue" ? "red" : "blue";
  for (const tower of b.entities) tower.active = false;
  const play = (side: Team, card: typeof id | "knight" | "minions" | "guards") => {
    b.players[side].elixir = 10;
    const slot = card === id ? 0 : card === "knight" ? 1 : card === "minions" ? 2 : 3;
    b.players[side].hand[slot] = card;
    expect(b.play(side, slot, 9, side === "blue" ? 22 : 10).ok).toBe(true);
    return b.entities.find(e => e.card === card && e.team === side)!;
  };
  const wizard = play(team, id);
  const { x, y } = wizard;
  const target = play(other, "knight");
  const place = (e: typeof target, dx: number, dy = 0) =>
    Object.assign(e, { x: x + dx, y: y + dy, active: false, deploy: 0 });
  place(target, 2);
  return { b, wizard, target, other, play, place };
}

describe("wizard package profiles", () => {
  it.each(["blue", "red"] as const)("applies the %s arrival exactly once at deploy expiry", team => {
    const { b, wizard, target, other, play, place } = scene(team, 87);
    const air = place(play(other, "minions"), -2);
    const shield = place(play(other, "guards"), 0, 2);
    const tower = place(b.entities.find(e => e.king && e.team === other)!, 0, -2);
    const friend = place(play(team, "knight"), -2, -1);
    const edge = b.entities.filter(e => e.card === "minions")[1];
    place(edge, 3 + edge.radius);
    const hp = target.hp, shieldHp = shield.shield!;
    wizard.deploy = 2 * STEP;
    b.step();
    expect(target.hp).toBe(hp);
    b.step();
    expect(target.hp).toBe(hp - 84);
    expect(air.hp).toBe(air.maxHp - 84);
    expect(shield).toMatchObject({ hp: shield.maxHp, shield: shieldHp - 84 });
    expect(tower.hp).toBe(tower.maxHp);
    for (const e of [target, air, tower, shield])
      expect(e.slow?.remaining).toBe(2.5);
    expect(snapshot(b).entities.find(e => e.id === air.id)?.slow?.remaining).toBe(2.5);
    for (const e of [friend, edge]) {
      expect(e.slow).toBeUndefined();
      expect(e.hp).toBe(e.maxHp);
    }
    for (let i = 0; i < 6; i++) b.step();
    expect(target.hp).toBe(hp - 84);
    expect(target.slow?.remaining).toBeCloseTo(2.3, 8);
    expect(b.events.filter(e => e.type === "hit" && e.card === "ice-wizard")).toHaveLength(1);
  });

  it.each(["ice-wizard", "electro-wizard"] as const)("does not recast the %s area from a copy", id => {
    const { b, wizard, target } = scene("blue", 87, id);
    wizard.clone = true;
    wizard.deploy = STEP;
    b.step();
    expect(target.hp).toBe(target.maxHp);
    expect(target.stun).toBe(0);
    expect(target.slow).toBeUndefined();
  });

  it.each([86, 87] as const)("carries the correct projectile and clock through rules %i", version => {
    const { b, target, wizard } = scene("blue", version);
    const current = version === 87;
    wizard.deploy = STEP;
    b.step();
    expect(target.hp).toBe(target.maxHp - (current ? 84 : 0));
    expect(target.slow?.remaining).toBe(current ? 2.5 : undefined);
    for (let i = 0; i < 90 && !b.projectiles.length; i++) b.step();
    expect(b.projectiles[0]).toMatchObject({
      style: "ice-wizard", damage: current ? 89 : 76, splash: current ? 1.5 : 1,
      slow: current ? 2.5 : 2,
    });
    expect(nativeAttackRate(false, true, version)).toBe(current ? 0.7 : 0.64);
    expect(nativeAttackRate(true, true, version)).toBe(current ? 0.90 : 0.84);
    expect(rageForRules(version).spawnStep(false, true)).toBeCloseTo(STEP * (current ? 0.7 : 0.65), 10);
    expect(combatTraits({ card: "electro-wizard" }, version).windup).toBe(current ? 0.6 : 0.3);
    expect(cardsForRules(version)["electro-wizard"].damage).toBe(current ? 117 : 121);
    expect(cardDetails("ice-wizard", version).stats.some(s => s.label === "Deploy damage")).toBe(current);
  });
});

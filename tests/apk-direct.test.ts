import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-direct-manifest.json";
import apk from "../src/game/apk-direct-settings.json";
import { cardsForRules } from "../src/game/cards";
import { type Entity, type Team } from "../src/game/engine";
import {
  createKingSpellRace,
  towerDamageForecast,
} from "../src/game/king-damage";
import { createMatchFinisher } from "../src/game/match-finisher";
import {
  projectileDamagePackets,
  impactSteps,
} from "../src/game/projectile-impacts";
import { pendingSpellDamage } from "../src/game/spell-targeting";
import { perspective, snapshot } from "../src/network/perspective";
import { arrowOffsets } from "../src/render/arrow-volley";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

type Direct = keyof typeof apk.cards;
function setUp(version: 79 | 80, team: Team) {
  const b = archivedBattle(version, { seed: 702, ai: false });
  for (const t of b.entities) t.active = false;
  const king = b.entities.find((e) => e.team !== team && e.king)!;
  function cast(id: Direct) {
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, id), king.x, king.y).ok).toBe(true);
    return impactSteps(b.projectiles[0].remaining);
  }
  function step(n: number) {
    for (let i = 0; i < n; i++) b.step();
  }
  return { b, king, cast, step };
}

describe("package direct spells", () => {
  it("pins package settings and shares unchanged profiles", () => {
    expect(
      createHash("sha256")
        .update(readFileSync("src/game/apk-direct-settings.json"))
        .digest("hex"),
    ).toBe(manifest.settingsSha256);
    expect(cardsForRules(79).knight).toBe(cardsForRules(80).knight);
    expect(cardsForRules(79).fireball.damage).toBe(689);
    expect(apk.volley).toEqual({
      count: 10,
      waves: 3,
      gap: 0.2,
      impactRadius: 1.4,
    });
  });
  for (const team of ["blue", "red"] as const) {
    for (const version of [79, 80] as const) {
      const live = version === 80;
      for (const [id, body, tower, push] of [
        ["fireball", live ? 688 : 689, live ? 159 : 276, live ? 1 : 1.8],
        ["rocket", 1484, live ? 342 : 594, 1.8],
        ["zap", 192, live ? 48 : 77, 0],
        ["arrows", live ? 122 : 366, live ? 25 : 147, 0],
      ] as const)
        it(`${team} ${id} proposals, released shots, peers and contacts agree at rules ${version}`, () => {
          const { b, king, cast, step } = setUp(version, team);
          const waves = live && id === "arrows" ? 3 : 1;
          const forecast = towerDamageForecast(
            king,
            [],
            [],
            b.entities,
            undefined,
            version,
          ).withSpell(id, team, king);
          const first = cast(id);
          const actual = projectileDamagePackets(
            king,
            b.projectiles,
            b.entities,
          );
          const guest = perspective(snapshot(b), "red");
          const rotated = guest.entities.find((e) => e.id === king.id)!;
          const guestHits = projectileDamagePackets(
            rotated,
            guest.projectiles,
            guest.entities,
          );
          const expected = Array.from({ length: waves }, (_, i) => ({
            step: first + 6 * i,
            damage: tower,
          }));
          for (const packets of [forecast, actual, guestHits])
            expect(
              packets.map(({ step, damage }) => ({ step, damage })),
            ).toEqual(expected);
          expect(
            pendingSpellDamage(king, team, b.projectiles, [], b.entities),
          ).toBe(tower * waves);
          expect(b.projectiles).toHaveLength(waves);
          for (const p of b.projectiles) {
            expect(p.damage).toBe(body);
            expect(p.knockback).toBe(push);
            expect(p.towerDamage).toBe(live ? tower : undefined);
          }
          const hp = king.hp;
          step(first - 1);
          expect(king.hp).toBe(hp);
          for (let i = 0; i < waves; i++) {
            step(i ? 6 : 1);
            expect(king.hp).toBe(hp - (i + 1) * tower);
          }
        });
    }
    for (const hp of [25, 26, 50, 51, 75, 76])
      it(`${team} needs the right wave to finish a King on ${hp} HP`, () => {
        const { b, king, cast, step } = setUp(80, team);
        king.hp = hp;
        const race = createKingSpellRace(
          "arrows",
          team,
          king,
          [],
          [],
          b.entities,
        ).stepAt(king);
        const result = createMatchFinisher(
          team,
          b.entities,
          [],
          [],
          { blue: 0, red: 0 },
          20,
        ).outcomeAt("arrows", king);
        const first = cast("arrows");
        const lethal =
          hp > 75 ? Infinity : first + 6 * (Math.ceil(hp / 25) - 1);
        expect(race).toBe(lethal);
        expect(result?.step ?? Infinity).toBe(lethal);
        step(first + 12);
        expect(king.hp).toBe(Math.max(0, hp - 75));
        if (hp <= 75) expect(b.tick).toBe(lethal);
      });
  }
  it.each([1, 122, 123, 256])(
    "breaks a %i HP shield without carrying damage through the breaking wave",
    (shield) => {
      const { b, king, cast, step } = setUp(80, "blue");
      const troop = {
        ...king,
        king: false,
        id: 765,
        kind: "troop",
        shield,
        hp: 1000,
        maxHp: 1000,
        card: "knight",
        active: false,
      } as Entity;
      b.entities.push(troop);
      const first = cast("arrows");
      const loss = 122 * (3 - Math.ceil(shield / 122));
      expect(
        pendingSpellDamage(troop, "blue", b.projectiles, [], b.entities),
      ).toBe(shield + loss);
      step(first + 12);
      expect(troop.hp).toBe(1000 - loss);
    },
  );
  it("rechecks the radius for each wave", () => {
    const { b, king, cast, step } = setUp(80, "blue");
    const troop = {
      ...king,
      king: false,
      id: 766,
      kind: "troop",
      radius: 0.3,
      hp: 1000,
      maxHp: 1000,
      card: "knight",
      active: false,
      x: king.x + 4,
    } as Entity;
    b.entities.push(troop);
    step(cast("arrows"));
    expect(troop.hp).toBe(1000);
    troop.x = king.x + 3.7;
    step(6);
    expect(troop.hp).toBe(878);
    troop.x = king.x + 4;
    step(6);
    expect(troop.hp).toBe(878);
  });
  it("deploys Electro Wizard with a wider shock and zero Crown damage", () => {
    const { b, king, step } = setUp(80, "blue");
    b.players.blue.elixir = 10;
    expect(
      b.play("blue", stageCard(b, "blue", "electro-wizard"), 6, 22).ok,
    ).toBe(true);
    const wizard = b.entities.find((e) => e.card === "electro-wizard")!;
    Object.assign(king, { x: 6, y: 20 });
    const troop = {
      ...king,
      king: false,
      id: 762,
      kind: "troop",
      card: "knight",
      radius: 0.3,
      x: 9,
      y: 22,
      hp: 1000,
      maxHp: 1000,
    } as Entity;
    b.entities.push(troop);
    const hp = king.hp;
    for (let i = 0; i < 60 && troop.hp === 1000; i++) step(1);
    expect(wizard.deploy).toBeLessThanOrEqual(0);
    expect(troop.hp).toBe(808);
    expect(king.hp).toBe(hp);
    expect(king.stun).toBe(0.5);
  });
  it("shares wave geometry across casts and mirrors every mark", () => {
    const marks = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const offsets = arrowOffsets(i, true, "blue", true);
      expect(offsets).toBe(arrowOffsets(i + 3, true, "blue", true));
      expect(offsets).toHaveLength(10);
      expect(arrowOffsets(i, true, "red", true)).toEqual(
        offsets.map(({ x, y }) => ({ x: -x, y: -y })),
      );
      for (const { x, y } of offsets) {
        expect(Math.hypot(x, y)).toBeLessThan(3.5);
        marks.add(x + "," + y);
      }
    }
    expect(marks.size).toBe(30);
  });
});

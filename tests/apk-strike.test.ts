import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-strike-manifest.json";
import { cardsForRules } from "../src/game/cards";
import type { Battle, Entity, Team } from "../src/game/engine";
import { areaSpellTarget } from "../src/game/area-spell-targeting";
import {
  launchedKingDeadline,
  towerDamageForecast,
} from "../src/game/king-damage";
import {
  lightningDamageMap,
  lightningStrikeSteps,
} from "../src/game/lightning-strikes";
import { areaDamagePackets } from "../src/game/status-health";
import { createSpellDamageReservation } from "../src/game/spell-reservations";
import { snapshot, perspective } from "../src/network/perspective";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

function setup(team: Team, version = 82) {
  const b = archivedBattle(version, { seed: 6, ai: false });
  for (const e of b.entities) e.active = false;
  const king = b.entities.find((e) => e.team !== team && e.king)!;
  function spawn(hp: number, x = king.x) {
    (
      b as unknown as {
        spawn: (card: string, team: Team, x: number, y: number) => void;
      }
    ).spawn("knight", king.team, x, king.y);
    const body = b.entities.at(-1)!;
    Object.assign(body, { hp, deploy: 0, active: false, speed: 0 });
    return body;
  }
  function cast(id: "lightning" | "freeze", point: Entity = king) {
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, id), point.x, point.y).ok).toBe(
      true,
    );
    return b.areas.at(-1)!;
  }
  return { b, king, spawn, cast };
}
function advance(b: Battle, tick: number) {
  while (!b.winner && b.tick < tick) b.step();
  expect(b.tick).toBe(tick);
}

it("verifies the strike manifest and separates current and archived damage", () => {
  expect(
    createHash("sha256")
      .update(readFileSync("src/game/apk-strike-settings.json"))
      .digest("hex"),
  ).toBe(manifest.settingsSha256);
  expect(cardsForRules(81).lightning.damage).toBe(1378);
  expect(cardsForRules(81).freeze.damage).toBe(0);
  expect(cardsForRules(82).lightning.damage).toBe(1057);
  expect(cardsForRules(82).freeze.damage).toBe(148);
});

describe.each(["red", "blue"] as const)("strike timing for %s", (team) => {
  it.each([81, 82])(
    "selects once on each exact deadline including the last in rules %i",
    (version) => {
      const { b, king, spawn, cast } = setup(team, version);
      king.hp = 4000;
      const a = spawn(1800),
        c = spawn(1600),
        d = spawn(1400);
      const area = cast("lightning");
      const ticks = version === 82 ? [15, 30, 45] : [15, 29, 43];
      const damage = version === 82 ? 1057 : 1378;
      const tower = version === 82 ? 265 : 552;
      const forecast = lightningDamageMap(b.entities, b.areas);
      expect(forecast.get(king.id)?.[0].damage).toBe(tower);
      expect(forecast.get(a.id)?.[0].damage).toBe(damage);
      for (let t = 0; t < 45; t++) {
        expect(lightningStrikeSteps(area)).toEqual(
          ticks.filter((k) => k > t).map((k) => k - t),
        );
        b.step();
        expect(area.struck).toEqual(
          [king.id, a.id, c.id].slice(
            0,
            ticks.filter((k) => k <= t + 1).length,
          ),
        );
      }
      expect(b.areas).toHaveLength(0);
      expect([king.hp, a.hp, c.hp, d.hp]).toEqual([
        4000 - tower,
        1800 - damage,
        1600 - damage,
        1400,
      ]);
    },
  );

  it("freezes exactly the initial contacts, damaging shield and body only once", () => {
    const { b, king, spawn, cast } = setup(team);
    const guard = spawn(350),
      troop = spawn(500),
      late = spawn(500, king.x + 5);
    guard.shield = 1;
    const hp = king.hp;
    const area = cast("freeze");
    const reserve = createSpellDamageReservation(team, b.entities, [], b.areas);
    expect([reserve(guard), reserve(troop), reserve(king)]).toEqual([
      1, 148, 38,
    ]);
    expect(areaDamagePackets(king, b.areas)).toMatchObject([
      { step: 1, damage: 38 },
    ]);
    b.step();
    expect(king.active).toBe(true);
    expect(areaDamagePackets(king, b.areas)).toHaveLength(0);
    expect(perspective(snapshot(b), "red").areas?.[0]).toMatchObject({
      nativeStrikes: true,
      struck: area.struck,
    });
    expect(guard.shield).toBe(0);
    late.x = king.x;
    troop.x = king.x + 5;
    advance(b, 105);
    expect([king.hp, guard.hp, troop.hp, late.hp]).toEqual([
      hp - 38,
      350,
      352,
      500,
    ]);
    expect(late.stun).toBe(0);
    expect(troop.stun).toBeGreaterThan(0);
    expect(b.areas).toHaveLength(0);
    b.step();
    expect(troop.stun).toBe(0);
  });

  it("forecasts an immediate King finish, never reserving the hit twice", () => {
    const { b, king, cast } = setup(team);
    king.hp = 38;
    expect(areaSpellTarget("freeze", team, b.entities)?.lethalTower).toBe(
      king.id,
    );
    const forecast = towerDamageForecast(king, [], [], b.entities);
    expect(forecast.withSpell("freeze", team, king)).toMatchObject([
      { step: 1, damage: 38 },
    ]);
    cast("freeze");
    expect(launchedKingDeadline(king.team, b.entities, [], b.areas)).toBe(1);
    b.step();
    expect(b.winner).toBe(team);
  });

  it("updates Lightning priority after Freeze kills the blocker before the last strike", () => {
    const { b, king, spawn, cast } = setup(team);
    king.hp = 100;
    spawn(600);
    spawn(450);
    spawn(130);
    const lightning = cast("lightning");
    const forecast = towerDamageForecast(king, [], b.areas, b.entities);
    expect(forecast.baseline).toHaveLength(0);
    expect(
      forecast.withSpell("freeze", team, king).map((p) => [p.step, p.damage]),
    ).toEqual([
      [1, 38],
      [45, 265],
    ]);
    cast("freeze");
    advance(b, 44);
    expect(king.hp).toBe(62);
    b.step();
    expect(lightning.struck?.at(-1)).toBe(king.id);
    expect(b.winner).toBe(team);
  });
});

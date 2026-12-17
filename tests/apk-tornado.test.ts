import { describe, expect, it } from "vitest";
import { cardsForRules } from "../src/game/cards";
import { Battle, type Team } from "../src/game/engine";
import { launchedKingDeadline, towerDamageForecast } from "../src/game/king-damage";
import { projectAreaFrames } from "../src/game/tornado-pull";
import { areaDamagePackets } from "../src/game/status-health";
import { perspective, snapshot } from "../src/network/perspective";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

function setup(team: Team, version: 83 | 84 = 84) {
  const b = archivedBattle(version, { seed: 6, ai: false });
  for (const e of b.entities) e.active = false;
  const king = b.entities.find(e => e.king && e.team !== team)!;
  function cast({ x, y } = { x: king.x, y: king.y }) {
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, "tornado"), x, y).ok).toBe(true);
  }
  function spawn(x: number, y: number) {
    (b as unknown as { spawn(card: string, team: Team, x: number, y: number): void })
      .spawn("knight", king.team, x, y);
    const body = b.entities.at(-1)!;
    Object.assign(body, { active: false, deploy: 0, speed: 1 });
    return body;
  }
  return { b, king, cast, spawn };
}

it("keeps the archived Tornado interval and damage independent", () => {
  expect(cardsForRules(83).tornado).toMatchObject({ damage: 47, interval: 0.5 });
  expect(cardsForRules(84).tornado).toMatchObject({ damage: 84, interval: 0.55 });
});

describe.each(["red", "blue"] as const)("Tornado from %s", team => {
  it.each([83, 84] as const)("matches each live pull and hit through expiry in rules %i", version => {
    const { b, cast, spawn } = setup(team, version);
    const unit = spawn(5, 10);
    cast({ x: 10, y: 10 });
    const end = version === 84 ? 32 : 92;
    const frames = projectAreaFrames(unit, b.areas, end, undefined, version);
    const hits = [], pulls = [];
    for (const frame of frames) {
      const hp = unit.hp, x = unit.x;
      b.step();
      if (unit.x !== x) pulls.push(b.tick);
      if (unit.hp !== hp) hits.push([b.tick, hp - unit.hp]);
      expect(unit.x).toBeCloseTo(frame.position.x, 10);
      expect(unit.y).toBeCloseTo(frame.position.y, 10);
    }
    expect(b.areas).toHaveLength(0);
    expect(hits).toEqual(version === 84 ? [[2, 84], [18, 84]] :
      [16, 31, 46, 61, 76, 91].map(tick => [tick, 47]));
    if (version === 84) {
      expect(pulls).toEqual(Array.from({ length: 21 }, (_, i) => Math.ceil((i + 1) * 1.5)));
      expect(unit.x).toBeCloseTo(5 + 21 * 0.18, 10);
    }
  });

  it.each([83, 84] as const)("keeps live and proposed Crown damage identical in rules %i", version => {
    const { b, king, cast } = setup(team, version);
    const forecast = towerDamageForecast(king, [], [], b.entities, undefined, version);
    const hits = version === 83 ? [] : [[2, 23], [18, 23]];
    expect(forecast.withSpell("tornado", team, king).map(p => [p.step, p.damage])).toEqual(hits);
    const hp = king.hp;
    const original = { x: king.x, y: king.y };
    cast();
    const guest = perspective(snapshot(b), "red");
    expect(guest.areas?.[0].nativeTornado).toBe(version === 84 ? true : undefined);
    while (b.tick < 95) {
      expect(areaDamagePackets(king, b.areas).map(p => [p.step + b.tick, p.damage]))
        .toEqual(hits.filter(([tick]) => tick > b.tick));
      b.step();
      expect(king.hp).toBe(hp - hits.filter(([tick]) => tick <= b.tick).length * 23);
      expect(king).toMatchObject(original);
    }
    expect(king.active).toBe(version === 84);
  });

  it("resolves overlapping shield hits separately and stops damaging a departing target", () => {
    const { b, cast, spawn } = setup(team);
    const unit = spawn(6, 10);
    unit.shield = 1;
    const hp = unit.hp;
    cast({ x: 9, y: 10 });
    cast({ x: 9, y: 10 });
    b.step();
    b.step();
    expect(unit.shield).toBe(0);
    expect(unit.hp).toBe(hp - 84);
    unit.x = 1;
    while (b.tick < 34) b.step();
    expect(unit.hp).toBe(hp - 84);
  });

  it("counts both pulses when another spell must beat a launched Tornado", () => {
    const { b, cast, king } = setup(team);
    king.hp = 46;
    cast();
    while (b.tick < 18) {
      expect(launchedKingDeadline(king.team, b.entities, [], b.areas)).toBe(18 - b.tick);
      b.step();
    }
    expect(b.winner).toBe(team);
  });
});

it.each([23, 46, 47])("uses the regular AI timer for a %i HP King", hp => {
  const b = new Battle({ seed: 12, ai: true });
  for (const e of b.entities) e.active = false;
  const king = b.entities.find(e => e.king && e.team === "blue")!;
  king.hp = hp;
  b.players.red.hand = ["tornado", "pekka", "pekka", "pekka"];
  b.players.red.elixir = 3;
  while (!b.winner && b.tick < 95) b.step();
  expect(b.actions.map(a => [a.card, a.tick])).toEqual(hp > 46 ? [] : [["tornado", 74]]);
  expect(b.winner).toBe(hp > 46 ? null : "red");
  expect(b.tick).toBe(hp === 23 ? 76 : hp === 46 ? 92 : 95);
});

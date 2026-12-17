import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";
import { createHash } from "node:crypto";
import { attackFlight } from "../src/game/attack-flight";
import { combatTraits, KING_ACTIVATION_TIME } from "../src/game/combat";
import manifest from "../reference/client/apk-crown-manifest.json";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { csvRows } from "../scripts/lib/csv.mjs";
import { Battle } from "../src/game/engine";

const buildings = Object.fromEntries(
  csvRows(readFileSync("reference/logic/buildings.csv", "utf8"))
    .filter((row) => row.Name)
    .map((row) => [row.Name, row]),
);
const projectiles = Object.fromEntries(
  csvRows(readFileSync("reference/logic/projectiles.csv", "utf8"))
    .filter((row) => row.Name)
    .map((row) => [row.Name, row]),
);

describe("source-normalized Crown Tower health", () => {
  it("retains the shared scaling of archived rules 11–88", () => {
    const battle = archivedBattle(88, { seed: 71, ai: false });
    const king = battle.entities.find((e) => e.team === "blue" && e.king)!;
    const princess = battle.entities.find((e) =>
      e.team === "blue" && e.kind === "tower" && !e.king,
    )!;
    const sourceKing = buildings.KingTower;
    const sourcePrincess = buildings.PrincessTower;
    const scale = princess.maxHp / Number(sourcePrincess.Hitpoints);
    expect(scale).toBe(king.damage /
      Number(projectiles[sourceKing.Projectile].Damage));
    expect(princess.damage /
      Number(projectiles[sourcePrincess.Projectile].Damage)).toBe(scale);
    expect(king.maxHp).toBe(Math.round(Number(sourceKing.Hitpoints) * scale));
    expect(king.hp).toBe(king.maxHp);
  });

  it.each([10, 11, 88, 89] as const)("uses the recorded health curve for rules %i", version => {
    const b = archivedBattle(version, { seed: 71, ai: false });
    const hp = version === 10 || version >= 89 ? 4824 : 5232;
    expect(b.entities.filter(e => e.king).map(e => e.maxHp)).toEqual([hp, hp]);
    expect(b.entities.filter(e => !e.king).map(e => e.maxHp)).toEqual(Array(4).fill(3052));
  });

  it("reads both Crown upgrade curves and activation from verified settings", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-crown-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(KING_ACTIVATION_TIME).toBe(3.3);
    const battle = new Battle({ seed: 78, ai: false });
    for (const tower of battle.entities) {
      const king = tower.king;
      expect(tower).toMatchObject({
        hp: king ? 4824 : 3052, damage: 109, range: king ? 7 : 7.5,
        interval: king ? 1 : 0.8, radius: king ? 1.4 : 1, active: !king,
      });
      expect(combatTraits(tower)).toMatchObject({
        windup: king ? 0.5 : 0.8,
        projectile: { homing: true, speed: king ? 1000 / 60 : 10 },
      });
    }
  });

  it.each([88, 89] as const)("matches the predicted arrow flight from both halves in rules %i", version => {
    for (const team of ["blue", "red"] as const) {
      const b = archivedBattle(version, { seed: 71, ai: false });
      const tower = b.entities.find(e => e.team === team && e.lane === "left")!;
      for (const e of b.entities) e.active = e === tower;
      const enemy = team === "blue" ? "red" : "blue";
      b.players[enemy].elixir = 10;
      expect(b.play(enemy, stageCard(b, enemy, "giant"), 5, enemy === "blue" ? 22 : 10).ok).toBe(true);
      const target = b.entities.at(-1)!;
      Object.assign(target, { x: tower.x, y: tower.y + (team === "blue" ? -6.3 : 6.3), speed: 0, deploy: 0 });
      const forecast = attackFlight(tower, target, version)!;
      expect(forecast.speed).toBe(version === 88 ? 400 / 60 : 10);
      expect(forecast.duration).toBeCloseTo(version === 88 ? 0.9 : 0.6);
      for (let i = 0; i < 60 && !b.projectiles.length; i++) b.step();
      const shot = b.projectiles[0];
      expect(shot).toMatchObject({ speed: forecast.speed, source: tower.id, target: target.id, damage: 109 });
      expect(shot.duration).toBeCloseTo(forecast.duration);
      const release = b.tick;
      while (b.tick - release < 40 && target.hp === target.maxHp) b.step();
      expect(target.maxHp - target.hp).toBe(109);
      expect(b.tick - release).toBe(version === 88 ? 27 : 18);
    }
  });
});

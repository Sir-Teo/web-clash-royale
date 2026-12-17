import type { Entity } from "./battle-core";
import {
  ARCHIVED_CARD_MAP as CARD_MAP,
  LEGACY_BALLOON_STATS,
  LEGACY_BUILDING_STATS,
  LEGACY_CARD_STATS,
  LEGACY_CARD_VITALS,
} from "./cards";
import goblinHut from "./goblin-hut-data.json" with { type: "json" };
import tombstone from "./tombstone-data.json" with { type: "json" };
import furnace from "./furnace-data.json" with { type: "json" };
import barbarianHut from "./barbarian-hut-data.json" with { type: "json" };
import nightWitch from "./night-witch-data.json" with { type: "json" };

// Rules 64 introduced fixed-shape entities. Older recordings only had fields
// enabled by their rules, and several attack policies use presence as a flag.
const introduced: Partial<Record<keyof Entity, number>> = {
  burrow: 3,
  activation: 4,
  chargeDistance: 17,
  spawnIndex: 21,
  rangeRadiusFactor: 24,
  sightRange: 25,
  minimumRange: 26,
  nativeExtraTargets: 27,
  nativeAttackClock: 28,
  nativePrimaryScore: 29,
  nativePrimaryGeometry: 30,
  nativeDistantTargets: 32,
  nativeLane: 32,
  nativeSparkyPreload: 37,
  nativePendingRange: 38,
  nativeLostAttack: 39,
  nativeProjectileMuzzle: 40,
  nativeProjectileVolley: 41,
  nativeProjectileRange: 42,
  nativeProjectileStep: 43,
  nativeProjectileCrownDamage: 44,
  nativeAreaCrownDamage: 45,
  nativeBuffCrownDamage: 46,
  nativeRetainedPoison: 47,
  nativeBanditDash: 48,
  nativeBanditGoal: 49,
  nativeBanditStartup: 50,
  nativeBanditReentry: 51,
  nativeBanditRecovery: 52,
  nativeBanditCadence: 53,
  nativeBanditTransitions: 54,
  nativeBanditOrdinary: 55,
  nativeBanditTargetReset: 56,
  nativeStunPause: 64,
};

const initialDelay: Record<string, number> = {
  witch: 4,
  "night-witch": nightWitch.spawn.pause,
  "goblin-hut": goblinHut.spawnPause,
  tombstone: tombstone.spawnPause,
  furnace: furnace.spawnPause,
  "barbarian-hut": barbarianHut.spawnPause,
};

/** Project a freshly constructed entity into a pre-64 recording, before registration. */
export function replayEntity(source: Entity, version: number): Entity {
  const fields: Partial<Record<keyof Entity, unknown>> = {};
  for (const name in source) {
    const key = name as keyof Entity;
    if (version < (introduced[key] ?? 1)) continue;
    const value = source[key];
    if (value !== undefined || key === "lane" || key === "lifetime")
      fields[key] = value;
  }
  const e = fields as unknown as Entity;
  const id = e.card;
  if (id === "tower") {
    if (version < 11 && e.king) e.hp = e.maxHp = 4824;
    if (version < 15) e.radius = e.king ? 1.25 : 1.05;
    return e;
  }
  if (version < 21 && source.spawnIndex !== undefined)
    e.spawnTimer = initialDelay[id] ?? 4;
  if (version < 7) {
    const stats = LEGACY_CARD_STATS[id];
    if (stats) {
      e.range = stats.range;
      e.speed = stats.speed;
      e.interval = stats.interval;
    }
  }
  if (version < 8) {
    const stats = LEGACY_BUILDING_STATS[id];
    if (stats) {
      e.interval = stats.interval ?? e.interval;
      e.lifetime = stats.lifetime ?? e.lifetime;
    }
  }
  if (version < 9) {
    const stats = LEGACY_CARD_VITALS[id];
    if (!e.clone && stats?.hp !== undefined) e.hp = e.maxHp = stats.hp;
    e.damage = stats?.damage ?? e.damage;
  }
  if (id === "balloon") {
    if (version < 13) e.speed = LEGACY_CARD_STATS.balloon!.speed;
    if (version < 10) {
      e.damage = LEGACY_BALLOON_STATS.damage;
      e.range = LEGACY_BALLOON_STATS.range;
      e.interval = LEGACY_BALLOON_STATS.interval;
    }
  }
  if (version < 15) {
    e.radius =
      e.kind === "building"
        ? 0.8
        : e.hp > 3000
          ? 0.55
          : CARD_MAP[id].count > 2
            ? 0.25
            : 0.37;
  }
  return e;
}

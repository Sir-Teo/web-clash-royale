import type { Entity } from "./battle-core";
import { CARD_MAP } from "./cards";
import { heroStats } from "./heroes";

const { boosts, delay, interval, hit, first, power } = heroStats.breakfast;
export const breakfastCap = first + power.length - 1;

export function breakfastStats(start: number, gain: number) {
  const level = Math.min(breakfastCap, start + gain);
  const ratio = power[level - first] / power[11 - first];
  const base = CARD_MAP["mini-pekka"];
  return {
    level,
    maxHp: Math.round(base.hp * ratio),
    damage: Math.round(base.damage * ratio),
  };
}

// The first boost is available on deployment. The opening delay only
// applies to elapsed time, not the progress from successful strikes.
export function breakfastProgress(
  actor: Pick<Entity, "age" | "cooked" | "battleLevel">,
) {
  const age = Math.round(actor.age * 1000);
  const elapsed = Math.max(0, age - delay) + (actor.cooked ?? 0) * hit;
  const index = Math.min(Math.floor(elapsed / interval), boosts.length - 1);
  const available = breakfastCap - (actor.battleLevel ?? 11);
  const gain = Math.min(available, boosts[index]);
  const next = Math.min(available, boosts[index + 1] ?? gain);
  return {
    gain,
    next,
    fraction: next === gain ? 1 : (elapsed % interval) / interval,
    remaining:
      next === gain
        ? 0
        : Math.max(0, delay - age) + (index + 1) * interval - elapsed,
  };
}

export function breakfastStages(start: number) {
  return boosts.map((gain, i) => {
    const stats = breakfastStats(start, gain);
    return {
      ...stats,
      gain: stats.level - start,
      at: i ? (delay + i * interval) / 1000 : 0,
    };
  });
}

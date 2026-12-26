import {
  abilityCharges,
  championStats,
  skeletonCount,
  type Champion,
} from "../game/champions";
import type { Battle, Entity } from "../game/battle-core";
import { COMBAT_STEP } from "../game/match-pacing";
import settings from "../game/apk-interactions.json" with { type: "json" };
import effects from "../game/apk-card-effects.json" with { type: "json" };

export interface ChampionStatus {
  phase: "cast" | "effect" | "cooldown" | "waiting";
  label: string;
  badge: string;
  fraction: number;
}

function clock(
  phase: ChampionStatus["phase"],
  label: string,
  left: number,
  duration: number,
): ChampionStatus {
  const tenths = Math.max(1, Math.ceil(left * 10 - 1e-8));
  return {
    phase,
    label,
    badge: (tenths / 10).toFixed(1) + "s",
    fraction: Math.min(1, left / duration),
  };
}

// No local timers. Snapshots, practice rewinds and suspended casts all
// carry the deadlines needed to paint the player's current ability.
export function championStatus(
  id: Champion,
  unit: Entity,
  battle: Pick<Battle, "time" | "tick" | "entities">,
): ChampionStatus | undefined {
  const { time, tick } = battle;
  const used = unit.abilityUses ?? 0;
  if (!used) return;
  if (unit.triggerTick !== undefined && unit.triggerTick > tick)
    return clock(
      "cast",
      "Casting",
      (unit.triggerTick - tick) * COMBAT_STEP,
      settings.casts[id].trigger / 1000,
    );
  if (id === "boss-bandit") {
    if (unit.warpTick !== undefined && unit.warpTick > tick)
      return clock(
        "cast",
        "Escape",
        (unit.warpTick - tick) * COMBAT_STEP,
        settings.warp / 1000,
      );
    if (used < abilityCharges(id) && (unit.abilityReady ?? 0) > time)
      return clock(
        "cooldown",
        "Next use",
        unit.abilityReady! - time,
        championStats.cooldown,
      );
  }
  if (
    id === "little-prince" &&
    unit.guardianTick !== undefined &&
    unit.guardianTick > tick
  )
    return clock(
      "cast",
      "Guardian",
      (unit.guardianTick - tick) * COMBAT_STEP,
      settings.guardianDelay / 1000,
    );
  if (id === "golden-knight" && unit.chain) {
    const hits = unit.chain.visited.length;
    return hits || unit.chain.target !== undefined
      ? {
          phase: "effect",
          label: "Dash hits",
          badge: String(hits),
          fraction: hits / settings.golden.DashCount,
        }
      : { phase: "waiting", label: "Seeking target", badge: "…", fraction: 0 };
  }
  if (id === "mighty-miner" && unit.tunneling)
    return { phase: "effect", label: "Tunneling", badge: "…", fraction: 1 };
  if (id === "monk" && unit.protectedUntil && unit.protectedUntil > time)
    return clock(
      "effect",
      "Protected",
      unit.protectedUntil - time,
      settings.protection / 1000,
    );
  if (
    id === "archer-queen" &&
    unit.invisibleUntil &&
    unit.invisibleUntil > time
  )
    return clock(
      "effect",
      "Cloaked",
      unit.invisibleUntil - time,
      effects.queen.BuffTime / 1000,
    );
  if (
    id === "goblinstein" &&
    unit.linkUntil &&
    unit.linkUntil > time &&
    battle.entities.some((e) => e.id === unit.partnerId && e.hp > 0)
  )
    return clock(
      "effect",
      "Linked",
      unit.linkUntil - time,
      championStats.linkSeconds,
    );
  if (unit.castUntil && unit.castUntil > tick)
    return clock(
      "cast",
      "Recovering",
      (unit.castUntil - tick) * COMBAT_STEP,
      settings.casts[id].cast / 1000,
    );
}

export function soulHint(unit: Entity) {
  const souls = unit.souls ?? 0;
  return `${souls} of ${championStats.soulLimit} souls, summons ${skeletonCount(souls)} Skeletons`;
}

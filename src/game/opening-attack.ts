import { attackRadius, minimumAttackDistance, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { combatTraits } from "./combat";
import { deploymentRadius, mortarMinimum } from "./deployment";
import type { Entity, Point, Team } from "./engine";
import { COMBAT_STEP } from "./match-pacing";
import { primaryCandidateVisibleWithScore, primaryViewerProfile } from "./primary-geometry";
import { comparePrimaryScores, primaryTargetScore } from "./primary-score";
import { impactSteps } from "./projectile-impacts";
import { nativeSightRange } from "./sight-range";
import type { Card } from "./cards";
import { hasProjectileMuzzle } from "./projectile-muzzle";

// Stationary, unmodified opening shot. Acquisition starts one tick after
// deployment. Callers account for any travel before spawn or after release.
export function openingAttack(
  card: "miner" | "goblins" | "mortar" | "x-bow",
  team: Team, stats: Card, deploy: number, version: number,
) {
  const radius = deploymentRadius(card, version);
  const body = {
    card, team, radius, range: stats.range, x: 0, y: 0,
    minimumRange: card === "mortar" ? mortarMinimum(version) : undefined,
    nativeProjectileMuzzle: (card === "mortar" || card === "x-bow") && hasProjectileMuzzle(card, undefined, version)
      ? true as const : undefined,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    sightRange: nativeSightRange({ card, radius }, undefined, version),
    nativePrimaryScore: true as const,
    nativePrimaryGeometry: true as const,
  };
  const traits = combatTraits({ card, barrelGoblin: card === "goblins" ? true : undefined }, version);
  const steps = impactSteps(deploy) + 1 + impactSteps(Math.min(stats.interval, traits.windup));
  const profile = primaryViewerProfile(body, version);
  const ownRadius = attackRadius(body);
  function acquires(point: Point, target: Entity, visible: readonly Entity[]) {
    body.x = point.x;
    body.y = point.y;
    let best: Entity | undefined;
    let score = Infinity;
    for (const enemy of visible) {
      const next = primaryTargetScore(body, enemy);
      if (comparePrimaryScores(body, next, score) >= 0) continue;
      if (body.minimumRange !== undefined &&
          Math.hypot(body.x - enemy.x, body.y - enemy.y) < minimumAttackDistance(body, enemy)) continue;
      if (primaryCandidateVisibleWithScore(body, enemy, body.sightRange, profile, next, ownRadius)) {
        best = enemy;
        score = next;
      }
    }
    return best === target;
  }
  return { body, traits, steps, seconds: steps * COMBAT_STEP, acquires };
}

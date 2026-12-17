import body from "./apk-body-settings.json" with { type: "json" };
import { CURRENT_RULES, DEATH_RULES } from "./match-pacing";
import type { Entity } from "./engine";
import { attackRadius } from "./attack-range";
import { cardsForRules } from "./cards";
import { acquisitionSight } from "./sight-range";
import { comparePrimaryScores, primaryTargetScore } from "./primary-score";
import score from "./primary-score-data.json" with { type: "json" };
import archived from "./primary-geometry-data.json" with { type: "json" };

type Viewer = Pick<
  Entity,
  | "card"
  | "king"
  | "team"
  | "x"
  | "y"
  | "radius"
  | "range"
  | "sightRange"
  | "rangeRadiusFactor"
  | "minimumRange"
  | "nativePrimaryScore"
  | "nativePrimaryGeometry"
>;
type Candidate = Pick<
  Entity,
  "x" | "y" | "radius" | "kind" | "targetScoreBias"
>;
const squared = (value: number) => (value * score.sourceUnitsPerTile) ** 2;

export interface PrimaryViewerProfile {
  rear: number;
  side: number;
}

// Both package generations extend sight only for Crown Towers. Attack
// range and the Mortar's inner bound remain independent of acquisition.
export const CROWN_SIGHT_EXTRA = body.crownSightExtra;
const stationary = { rear: 0, side: 0 };
const moving = { rear: 1, side: 0 };

type Clips = Partial<Record<Entity["card"], PrimaryViewerProfile>>;
const clips: Clips = body.clips;
const previous: Clips = archived.clips;

export function primaryViewerProfile(
  viewer: Pick<Entity, "card" | "king">,
  version = CURRENT_RULES,
): PrimaryViewerProfile {
  const id = viewer.card;
  if (id === "tower" || cardsForRules(version)[id].kind === "building") return stationary;
  if (version < DEATH_RULES && previous[id]) return previous[id];
  return clips[id] ?? moving;
}

export function primaryCandidateVisibleWithScore(
  viewer: Viewer,
  target: Candidate,
  sight: number,
  profile: PrimaryViewerProfile | undefined,
  adjusted: number,
  ownAttackRadius: number,
) {
  if (!viewer.nativePrimaryGeometry)
    return (
      Math.hypot(viewer.x - target.x, viewer.y - target.y) <=
      sight + target.radius
    );
  const extra = target.kind === "tower" ? CROWN_SIGHT_EXTRA : 0;
  const reach = sight + target.radius + extra;
  const minimum = viewer.minimumRange ?? 0;
  if (minimum > 0) {
    const inner =
      viewer.rangeRadiusFactor === 0
        ? minimum
        : Math.abs(minimum + ownAttackRadius - target.radius);
    if (comparePrimaryScores(viewer, adjusted, squared(inner)) < 0)
      return false;
  }
  if (comparePrimaryScores(viewer, adjusted, squared(reach)) > 0) return false;
  const dx = target.x - viewer.x,
    dy = target.y - viewer.y;
  const behind = viewer.team === "blue" ? dy : -dy;
  // Translation noise is far below one native coordinate unit (0.001 tile).
  if (profile!.rear > 0 && behind > Math.max(0, reach - profile!.rear) + 1e-9)
    return false;
  if (
    profile!.side > 0 &&
    Math.abs(dx) > Math.max(0, reach - profile!.side) + 1e-9
  )
    return false;
  return true;
}

/** Fresh candidate geometry only. Health/team/air eligibility, existing locks
 * and distant fallback remain the caller's separate policies. */
export function primaryCandidateVisible(viewer: Viewer, target: Candidate) {
  const sight = acquisitionSight(viewer);
  if (!viewer.nativePrimaryGeometry)
    return (
      Math.hypot(viewer.x - target.x, viewer.y - target.y) <=
      sight + target.radius
    );
  return primaryCandidateVisibleWithScore(
    viewer,
    target,
    sight,
    primaryViewerProfile(viewer),
    primaryTargetScore(viewer, target),
    attackRadius(viewer),
  );
}

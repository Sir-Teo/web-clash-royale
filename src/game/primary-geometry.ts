import death from "./apk-death-settings.json" with { type: "json" };
import { CURRENT_RULES, FURNACE_RULES, DEATH_RULES } from "./match-pacing";
import type { Entity } from "./engine";
import { attackRadius } from "./attack-range";
import { combatTraits } from "./combat";
import { acquisitionSight } from "./sight-range";
import { comparePrimaryScores, primaryTargetScore } from "./primary-score";
import score from "./primary-score-data.json" with { type: "json" };
import source from "./primary-geometry-data.json" with { type: "json" };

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

import combatData from "./combat-data.json" with { type: "json" };

const PROFILES = source.profiles as Record<string, PrimaryViewerProfile>;
const PROFILE_BY_CARD: Record<string, PrimaryViewerProfile> = Object.create(null);
for (const [key, traits] of Object.entries(combatData as Record<string, { source: string }>)) {
  PROFILE_BY_CARD[key] = PROFILES[traits.source];
}
PROFILE_BY_CARD.heal = PROFILE_BY_CARD["ice-spirit"];
const LIVE_PROFILES: Record<string, PrimaryViewerProfile> = { ...PROFILE_BY_CARD, ...death.sight };
const KING_PROFILE = PROFILE_BY_CARD["king-tower"];
const PRINCESS_PROFILE = PROFILE_BY_CARD["princess-tower"];

export function primaryViewerProfile(
  viewer: Pick<Entity, "card" | "king">,
  version = CURRENT_RULES,
): PrimaryViewerProfile {
  if (viewer.card === "furnace" && version >= FURNACE_RULES) return PROFILE_BY_CARD.musketeer;
  if (viewer.card === "tower")
    return viewer.king ? KING_PROFILE : PRINCESS_PROFILE;
  return (version >= DEATH_RULES ? LIVE_PROFILES : PROFILE_BY_CARD)[viewer.card] ?? PROFILES[combatTraits(viewer, version).source];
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
  const extra =
    target.kind === "tower"
      ? source.crownSightExtra
      : target.kind === "building"
        ? source.buildingSightExtra
        : 0;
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

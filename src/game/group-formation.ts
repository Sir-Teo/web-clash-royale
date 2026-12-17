import type { Point, Team } from "./engine";
import { createFormation } from "./native-formation";
import { spawnLane } from "./distant-targets";
import source from "./group-formation-data.json" with { type: "json" };

import apk from "./apk-card-settings.json" with { type: "json" };
import { APK_CARD_RULES, CURRENT_RULES } from "./match-pacing";

type Formation = ReturnType<typeof createFormation>;
const archived: Record<string, Formation> = {};
const current: Record<string, Formation> = {};
for (const [id, profile] of Object.entries(source.cards)) {
  const count = apk.cards[id as keyof typeof apk.cards].count;
  const radius = apk.radii[id as keyof typeof apk.radii] ?? profile.radius;
  archived[id] = createFormation(profile, source.sourceUnitsPerTile);
  current[id] = profile.count === count && profile.radius === radius
    ? archived[id]
    : createFormation({ ...profile, count, radius }, source.sourceUnitsPerTile);
}

/** Physical source lane and account-parity orientation. Guest previews recover
 * canonical X before lane lookup and reflect offsets before caller clamps. */
export function groupFormation(
  card: string,
  center: Point,
  team: Team,
  viewMirrored?: true,
  rulesVersion = CURRENT_RULES,
): Point[] | undefined {
  const live = rulesVersion >= APK_CARD_RULES;
  if (live && card === "three-musketeers") {
    const direction = team === "red" ? -1 : 1;
    return apk.musketeers.map(([dx, dy]) => ({
      x: center.x + direction * dx / source.sourceUnitsPerTile,
      y: center.y + direction * dy / source.sourceUnitsPerTile,
    }));
  }
  const formation = (live ? current : archived)[card];
  if (!formation) return;
  const lane = spawnLane(viewMirrored ? 18 - center.x : center.x);
  return formation(center, team, viewMirrored, lane === 1 ? 1 : 0);
}

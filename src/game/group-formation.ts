import type { Point, Team } from "./engine";
import { nativeFormationOffset } from "./native-formation";
import { spawnLane } from "./distant-targets";
import source from "./group-formation-data.json" with { type: "json" };

import apk from "./apk-card-settings.json" with { type: "json" };
import { APK_CARD_RULES, CURRENT_RULES } from "./match-pacing";

type Profile = { count: number; radius: number; angleShift: number };
const current: Record<string, Profile> = {};
for (const [id, profile] of Object.entries(source.cards)) {
  current[id] = {
    ...profile,
    count: apk.cards[id as keyof typeof apk.cards].count,
    radius: apk.radii[id as keyof typeof apk.radii] ?? profile.radius,
  };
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
  const profiles: Record<string, Profile> = live ? current : source.cards;
  const profile = profiles[card];
  if (!profile) return;
  const lane = spawnLane(viewMirrored ? 18 - center.x : center.x);
  return Array.from({ length: profile.count }, (_, index) => {
    const offset = nativeFormationOffset(
      index,
      profile.count,
      profile.radius,
      profile.angleShift,
      team === "red",
      lane === 1 ? 1 : 0,
    );
    return {
      x:
        center.x +
        (viewMirrored ? -offset.x : offset.x) / source.sourceUnitsPerTile,
      y: center.y + offset.y / source.sourceUnitsPerTile,
    };
  });
}

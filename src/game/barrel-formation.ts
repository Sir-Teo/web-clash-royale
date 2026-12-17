import type { Point, Team } from "./engine";
import { nativeFormationOffset } from "./native-formation";
import { spawnLane } from "./distant-targets";
import { APK_CARD_RULES, CURRENT_RULES } from "./match-pacing";
import apk from "./apk-card-settings.json" with { type: "json" };
import source from "./barrel-formation-data.json" with { type: "json" };

import archived from "./goblin-barrel-data.json" with { type: "json" };

export const barrelDeployTime = (version: number) =>
  version >= APK_CARD_RULES ? apk.barrel.deploy : archived.spawnDeployTime;

/** Native factory position requests. The caller applies browser edge clamps;
 * complete native spawn collision adjustment remains a separate policy. */
export function barrelFormation(center: Point, team: Team, version = CURRENT_RULES): Point[] {
  if (version < 33) {
    const spread = archived.landingRadius / 3;
    return Array.from({ length: archived.spawnCount }, (_, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / archived.spawnCount;
      return { x: center.x + Math.cos(angle) * spread, y: center.y + Math.sin(angle) * spread };
    });
  }
  if (version >= APK_CARD_RULES)
    return apk.barrel.offsets.map(([dx, dy]) => ({
      x: center.x + dx / source.sourceUnitsPerTile,
      y: center.y + (team === "red" ? -dy : dy) / source.sourceUnitsPerTile,
    }));
  const lane = spawnLane(center.x);
  return Array.from({ length: source.count }, (_, index) => {
    const offset = nativeFormationOffset(
      index,
      source.count,
      source.radius,
      source.angleShift,
      team === "red",
      lane === 1 ? 1 : 0,
    );
    return {
      x: center.x + offset.x / source.sourceUnitsPerTile,
      y: center.y + offset.y / source.sourceUnitsPerTile,
    };
  });
}

/** Apply the same arena bounds to predicted and spawned Barrel children. */
export function barrelLanding(center: Point, team: Team, version: number): Point[] {
  const positions = barrelFormation(center, team, version);
  for (const point of positions) {
    point.x = Math.max(0.6, Math.min(17.4, point.x));
    point.y = Math.max(0.8, Math.min(31.2, point.y));
  }
  return positions;
}

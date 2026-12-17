import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { COMBAT_STEP } from "./match-pacing";
import { pendingAfter } from "./projectile-impacts";
import { freezeCastComplete } from "./freeze";

/** Include the opposite river bank before a push enters the defended half. */
export function approachingBuildingThreat(
  team: Team,
  entities: readonly Entity[],
) {
  return entities.some(
    (entity) =>
      entity.team !== team &&
      entity.kind === "troop" &&
      entity.hp > 0 &&
      (team === "red" ? entity.y <= 18 : entity.y >= 14),
  );
}

/** Known hostile effects that can damage or interrupt a new building. */
export function buildingSpellDanger(
  point: Point,
  radius: number,
  { team, projectiles, areas }: {
    team: Team;
    projectiles: readonly Projectile[];
    areas: readonly AreaEffect[];
  },
  wait = 0,
) {
  for (const p of projectiles) {
    if (p.team !== team && !p.decorative && p.splash > 0 &&
        (p.damage > 0 || p.stun > 0) && pendingAfter(p, wait) &&
        Math.hypot(point.x - p.tx, point.y - p.ty) <= p.splash + radius) return true;
  }
  for (const area of areas) {
    if (area.team === team || area.remaining <= wait * COMBAT_STEP + 1e-8 || freezeCastComplete(area)) continue;
    if ((area.card === "freeze" || area.card === "poison" ||
         area.card === "graveyard" || area.card === "lightning") &&
        Math.hypot(point.x - area.x, point.y - area.y) <= area.radius + radius) return true;
  }
  return false;
}

import { mirrorAmount } from "./mirror";
import { COMBAT_STEP, CURRENT_RULES } from "./match-pacing";
import type { Point } from "./engine";
import { cardsForRules } from "./cards";
import { attackReach } from "./attack-range";
import { openingAttack } from "./opening-attack";
import { healthAtStrike, healthPackets } from "./status-health";
import { impactSteps } from "./projectile-impacts";
import {
  landingField, unsafeLanding,
  type LandingContext, type LandingTarget,
} from "./landing-targeting";
import { barrelDeployTime, barrelLanding } from "./barrel-formation";
import barrel from "./goblin-barrel-data.json" with { type: "json" };

export type { LandingTarget as BarrelTarget } from "./landing-targeting";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Read-only quiet-field opportunities using the actual three-child factory. */
export function barrelTarget(context: LandingContext): LandingTarget | undefined {
  const field = landingField(context);
  if (!field) return;
  const { enemies, visible, targets, hasPrincess } = field;
  const { team, entities, projectiles, areas } = context;
  const version = context.rulesVersion ?? CURRENT_RULES;
  const cards = cardsForRules(version);
  const goblin = cards.goblins;
  const deploy = barrelDeployTime(version);
  const landing = openingAttack("goblins", team, goblin, deploy, version);
  const { body } = landing;
  const hit = mirrorAmount(goblin.damage, context.boosted);
  const hp = mirrorAmount(goblin.hp, context.boosted);
  const origin = { x: 9, y: team === "red" ? 2 : 30 };
  let best: LandingTarget | undefined;
  let bestHealth = 0, bestExposure = 0, bestTravel = 0;
  for (const target of targets) {
    const point = { x: target.x, y: target.y };
    if (
      !context.legal(point) ||
      projectiles.some(
        (p) =>
          p.team === team &&
          p.style === "goblin-barrel" &&
          p.remaining > 0 &&
          distance(point, { x: p.tx, y: p.ty }) <=
            target.radius + barrel.landingRadius,
      )
    )
      continue;
    const travel = distance(origin, point) / barrel.speed;
    const cutoff = impactSteps(travel) + landing.steps;
    const ready = cutoff * COMBAT_STEP;
    if (context.remaining + 1e-8 < ready) continue;
    const positions = barrelLanding(point, team, version);
    if (positions.some(p => distance(p, target) > attackReach(body, target) ||
        !landing.acquires(p, target, visible) ||
        unsafeLanding(p, travel, body.radius, context))) continue;
    const packets = healthPackets(target, projectiles, areas, entities, ready);
    const health = healthAtStrike(target, packets, cutoff);
    if (health <= 0 || (target.king && !target.active && hasPrincess && health > hit)) continue;
    let exposure = 0;
    for (const enemy of enemies) {
      if (
        enemy.damage <= 0 ||
        !enemy.active ||
        (enemy.card !== "tower" && cards[enemy.card].buildingsOnly)
      )
        continue;
      let covered = 0;
      const reach = attackReach(enemy, body) + enemy.speed;
      for (const p of positions) if (distance(p, enemy) <= reach) covered++;
      if (covered) {
        // A single-target defender fires once; splash can threaten the group.
        const splash = enemy.card !== "tower" && cards[enemy.card].splash;
        exposure += (enemy.damage / enemy.interval) * (splash ? covered : 1);
      }
    }
    const survivors = health <= hit ? 1 : 2;
    const budget = (barrel.spawnCount - survivors + 1) * hp;
    // Keep enough of the group alive for a full attack cycle under fire.
    // A first strike before the deadline alone does not make a lane safe.
    if (exposure * (deploy + goblin.interval) >= budget) continue;
    const score =
      target.kind === "tower" && health <= hit
        ? 7
        : target.kind === "tower" && health <= hit * 2
          ? 5
          : target.card === "elixir-collector"
            ? 4.5
            : 3;
    if (best && (best.score - score || health - bestHealth ||
        exposure - bestExposure || travel - bestTravel) >= 0) continue;
    best = { point, target: target.id, score };
    bestHealth = health;
    bestExposure = exposure;
    bestTravel = travel;
  }
  return best;
}

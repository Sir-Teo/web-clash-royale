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
import { deploymentTime } from "./deployment";
import { minerCrownDamage } from "./crown-damage";
import miner from "./miner-data.json" with { type: "json" };

export type { LandingTarget as MinerTarget } from "./landing-targeting";
// Preserve ring and direction order so mirror ties break identically.
const offsets = [2, 2.5, 3].flatMap(ring => Array.from({ length: 8 }, (_, index) => {
  const angle = index * Math.PI / 4;
  return { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring };
}));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Quiet-field tunnel opportunities. This reads current threats, not future AI
 * choices, and never advances combat, clocks or random state. */
export function minerTarget(context: LandingContext): LandingTarget | undefined {
  const field = landingField(context);
  if (!field) return;
  const { enemies, visible, targets, hasPrincess } = field;
  const { team, entities, projectiles, areas } = context;
  const version = context.rulesVersion ?? CURRENT_RULES;
  const cards = cardsForRules(version);
  const card = cards.miner;
  const damage = mirrorAmount(card.damage, context.boosted);
  const hp = mirrorAmount(card.hp, context.boosted);
  const landing = openingAttack("miner", team, card, deploymentTime("miner", version), version);
  const { body } = landing;
  const origin = { x: 9, y: team === "red" ? 3 : 29 };
  let best: LandingTarget | undefined;
  let bestHealth = 0, bestExposure = 0, bestCoverage = 0, bestTravel = 0;
  for (const target of targets) {
    const hit =
      target.kind === "tower"
        ? minerCrownDamage(damage, version)
        : damage;
    const reach = attackReach(body, target);
    const red = team === "red";
    const centerX = red ? target.x : 18 - target.x;
    const centerY = red ? target.y : 32 - target.y;
    // Every legal landing is within reach of this target. The triangle
    // inequality bounds all arrival times, so one ordered forecast suffices.
    const latest = (impactSteps((distance(origin, target) + reach) / miner.travelSpeed) +
      landing.steps) * COMBAT_STEP;
    let packets: ReturnType<typeof healthPackets> | undefined;
    for (const offset of offsets) {
      const x = Math.max(0.7, Math.min(17.3, centerX + offset.x));
      const y = Math.max(0.7, Math.min(31.3, centerY + offset.y));
      const point = { x: red ? x : 18 - x, y: red ? y : 32 - y };
      if (distance(point, target) > reach || !context.legal(point) ||
          !landing.acquires(point, target, visible)) continue;
      const travel = distance(origin, point) / miner.travelSpeed;
      const cutoff = impactSteps(travel) + landing.steps;
      if (context.remaining + 1e-8 < cutoff * COMBAT_STEP) continue;
      packets ??= healthPackets(target, projectiles, areas, entities, latest);
      const health = healthAtStrike(target, packets, cutoff);
      if (health <= 0) continue;
      if (target.king && !target.active && hasPrincess && health > hit)
        continue;
      if (unsafeLanding(point, travel, body.radius, context)) continue;
      let exposure = 0,
        kingCoverage = 0;
      for (const enemy of enemies) {
        if (enemy.king && distance(point, enemy) <= attackReach(enemy, body))
          kingCoverage++;
        if (
          enemy.damage <= 0 ||
          !enemy.active ||
          (enemy.card !== "tower" && cards[enemy.card].buildingsOnly)
        )
          continue;
        // A nearby moving defender gets one second of reaction allowance.
        if (
          distance(point, enemy) <=
          attackReach(enemy, body) + enemy.speed
        ) {
          exposure += enemy.damage / enemy.interval;
          if (enemy.damage >= hp) exposure = Infinity;
        }
      }
      const swings = Math.min(5, Math.ceil(health / hit));
      if (exposure * (landing.seconds + (swings - 1) * card.interval) > hp) continue;
      const score =
        target.kind === "tower" && health <= hit
          ? 8
          : target.kind === "tower" && health <= hit * 3
            ? 5
            : target.card === "elixir-collector"
              ? 4.5
              : 2.5;
      // Keep the first exact tie, matching a stable sort.
      if (best && (best.score - score || health - bestHealth ||
          exposure - bestExposure || kingCoverage - bestCoverage || travel - bestTravel) >= 0)
        continue;
      best = { point, target: target.id, score };
      bestHealth = health;
      bestExposure = exposure;
      bestCoverage = kingCoverage;
      bestTravel = travel;
    }
  }
  return best;
}

import { canAfford, COMBAT_STEP, CURRENT_RULES, MAX_ELIXIR } from "./match-pacing";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { cardsForRules, type CardId } from "./cards";
import { deploymentTime } from "./deployment";
import { healthAtStrike, healthPackets } from "./status-health";
import { impactSteps } from "./projectile-impacts";
import { attackReach, minimumAttackDistance } from "./attack-range";
import { openingAttack } from "./opening-attack";
import { projectileFlight } from "./attack-flight";
import { mirrorAmount, mirrorBoost } from "./mirror";
import {
  approachingBuildingThreat,
  buildingSpellDanger,
} from "./building-investment";

export const isSiegeCard = (card: CardId) =>
  card === "x-bow" || card === "mortar";
interface SiegeContext {
  rulesVersion?: number;
  team: Team;
  cards: readonly { id: CardId; played: CardId; cost: number | null }[];
  remaining: number;
  elixir: number;
  overtime: boolean;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (card: CardId, point: Point) => boolean;
}
export interface SiegePlan {
  id: CardId;
  point: Point;
  target: number;
  requiredElixir: number;
}

/** Versioned siege geometry; no entities, clocks or RNG are advanced. */
export function siegePlan(context: SiegeContext): SiegePlan | undefined {
  const { team, entities, projectiles, areas, legal, rulesVersion: version = CURRENT_RULES } = context;
  if (approachingBuildingThreat(team, entities)) return;
  // Inside the normal investment cutoff, require a funded finish at the
  // current positions. Only whole combat ticks fit before the buzzer.
  const late = context.remaining < 12;
  const deadline = Math.floor((context.remaining + 1e-8) / COMBAT_STEP);
  const budget = late ? context.elixir : MAX_ELIXIR;
  const choices = [];
  for (const { id, played, cost } of context.cards) {
    if (!isSiegeCard(played) || cost === null || !canAfford(budget, cost + 2)) continue;
    if (entities.some(e => e.team === team && e.card === played && e.hp > 0)) continue;
    choices.push({ id, played, requiredElixir: cost + 2 });
  }
  if (!choices.length) return;
  if (choices.length > 1) choices.sort((a, b) => a.requiredElixir - b.requiredElixir);
  if (
    !entities.some(
      (entity) => entity.team === team && entity.king && entity.hp > 0,
    )
  )
    return;
  const enemies = entities.filter(
    (entity) =>
      entity.team !== team &&
      entity.hp > 0 &&
      !entity.air &&
      !(entity.deploy <= 0 && entity.burrow?.phase === "hidden"),
  );
  const crowns = enemies.filter((entity) => entity.kind === "tower");
  const kingReward = context.overtime
    ? 1
    : 1 + crowns.filter((entity) => !entity.king).length;
  crowns.sort(
    (a, b) =>
      a.hp / (a.king ? kingReward : 1) - b.hp / (b.king ? kingReward : 1),
  );
  for (const choice of choices) {
    const card = choice.played;
    const stats = cardsForRules(version)[card];
    const shot = openingAttack(card, team, stats, deploymentTime(card, version), version);
    const { body } = shot;
    if (late && shot.steps >= deadline) continue;
    const interval = impactSteps(stats.interval);
    const damage = mirrorAmount(stats.damage, mirrorBoost(choice.id, version));
    for (const crown of crowns) {
      const reach = attackReach(body, crown);
      const minimum = minimumAttackDistance(body, crown);
      // Tower positions are fixed. One packet list covers every site, even
      // when the launch point changes. Outside the finish window, only
      // damage already due by the opening shot can invalidate an investment.
      const incoming = projectiles.length || areas.length || crown.poison;
      const horizon = late ? deadline : shot.steps + impactSteps(reach / shot.traits.projectile!.speed);
      const packets = incoming
        ? healthPackets(crown, projectiles, areas, entities, horizon * COMBAT_STEP)
        : undefined;
      let latest = deadline;
      if (late) {
        const hp = packets ? healthAtStrike(crown, packets, deadline) : crown.hp + (crown.shield ?? 0);
        if (hp <= 0) continue;
        latest -= (Math.ceil(hp / damage) - 1) * interval;
        if (latest <= shot.steps) continue;
      }
      const column = team === "red" ? crown.x : 18 - crown.x;
      const columns = [
        ...new Set(
          [column, column - 2.5, column + 2.5, 3.5, 14.5].map((x) =>
            Math.max(0.7, Math.min(17.3, x)),
          ),
        ),
      ];
      // The second row is available only after the lane's Princess falls.
      for (const y of [14, 18])
        for (const x of columns) {
          const point = team === "red" ? { x, y } : { x: 18 - x, y: 32 - y };
          const distance = Math.hypot(point.x - crown.x, point.y - crown.y);
          if (
            distance > reach || distance < minimum ||
            !legal(card, point) ||
            buildingSpellDanger(point, body.radius, team, projectiles, areas) ||
            !shot.acquires(point, crown, enemies)
          ) continue;
          if (late || packets?.length) {
            const flight = projectileFlight(body, crown, shot.traits, version)!;
            const first = shot.steps + impactSteps(flight.duration);
            if (late ? first > latest : healthAtStrike(crown, packets!, first) <= 0) continue;
          }
          return { id: choice.id, point, target: crown.id, requiredElixir: choice.requiredElixir };
        }
    }
  }
}

import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { cardsForRules, type CardId } from "./cards";
import { deploymentRadius } from "./deployment";
import { attackReach, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { approachingBuildingThreat } from "./building-investment";
import { healthPackets } from "./status-health";
import { impactSteps } from "./projectile-impacts";
import primary from "./primary-score-data.json" with { type: "json" };
import { CURRENT_RULES } from "./match-pacing";
import { graveyardRules, graveyardX, graveyardY } from "./graveyard";
import { comparePrimaryTargets } from "./primary-score";
import scheduled from "./apk-graveyard-settings.json" with { type: "json" };

const hazards = new Set<AreaEffect["card"]>([
  "freeze",
  "poison",
  "graveyard",
  "lightning",
  "tornado",
  "ice-golem",
]);
// Repeated positions have the same acquisition test. The earliest action at
// each position is also the only one needed for the first-hit estimate.
const sites = scheduled.spawns.filter(
  (point, index, all) =>
    all.findIndex(
      (other) => point.x === other.x && point.forward === other.forward,
    ) === index,
);

interface GraveyardContext {
  rulesVersion?: number;
  team: Team;
  cards: readonly { id: CardId; played: CardId; cost: number | null }[];
  remaining: number;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (card: CardId, point: Point) => boolean;
}
export interface GraveyardPlan {
  id: CardId;
  point: Point;
  target: number;
  requiredElixir: number;
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Reject a competing target at any scheduled site. Older rules use a
 * worst-case bound over the original disk without reading the random stream. */
export function graveyardPlan(
  context: GraveyardContext,
): GraveyardPlan | undefined {
  let choice: GraveyardContext["cards"][number] | undefined;
  for (const card of context.cards) {
    if (
      card.played === "graveyard" &&
      card.cost !== null &&
      card.cost + 2 <= 10 &&
      (!choice || card.cost < choice.cost!)
    )
      choice = card;
  }
  if (!choice) return;
  const {
    team,
    entities,
    projectiles,
    areas,
    rulesVersion = CURRENT_RULES,
  } = context;
  const graveyard = graveyardRules(rulesVersion);
  const fixed = "spawns" in graveyard;
  const pending = projectiles.length > 0 || areas.length > 0;
  // Allow the source duration plus walking/deployment time before investing.
  if (
    context.remaining < graveyard.duration + 5 ||
    approachingBuildingThreat(team, entities) ||
    areas.some(
      (area) =>
        area.team === team && area.card === "graveyard" && area.remaining > 0,
    )
  )
    return;
  const cards = cardsForRules(rulesVersion);
  const enemies: Entity[] = [],
    visible: Entity[] = [],
    crowns: Entity[] = [];
  let king: Entity | undefined;
  for (const e of entities) {
    if (e.team === team || e.hp <= 0) continue;
    enemies.push(e);
    if (e.air || (e.deploy <= 0 && e.burrow?.phase === "hidden")) continue;
    visible.push(e);
    if (e.kind !== "tower") continue;
    if (e.king) king = e;
    else crowns.push(e);
  }
  if (!crowns.length && king) crowns.push(king);
  if (crowns.length > 1) crowns.sort((a, b) => a.hp - b.hp);
  const skeleton = cards.skeletons,
    radius = deploymentRadius("skeletons", rulesVersion);
  const body = {
    radius,
    range: skeleton.range,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
  };
  for (const crown of crowns) {
    // Shift toward the outside of the lane to keep every spawn away
    // from the King, while keeping the later arrivals close to the tower.
    const edge = fixed ? 2 : 0.7;
    const point = crown.king
      ? { x: crown.x, y: crown.y }
      : {
          x: crown.x < 9 ? edge : 18 - edge,
          y: crown.y + (fixed ? 0.5 : -1) * (team === "red" ? 1 : -1),
        };
    if (
      !context.legal(choice.played, point) ||
      distance(point, crown) > graveyard.radius
    )
      continue;
    const reach = attackReach(body, crown);
    let setup = Infinity;
    if (fixed) {
      const actor = { x: 0, y: 0, nativePrimaryScore: true as const };
      let safe = true;
      for (const site of sites) {
        actor.x = graveyardX(point.x, site.x);
        actor.y = graveyardY(point.y, site.forward, team);
        for (const enemy of visible) {
          if (
            enemy.id !== crown.id &&
            comparePrimaryTargets(actor, enemy, crown) <= 0
          ) {
            safe = false;
            break;
          }
        }
        if (!safe) break;
        if (
          !(pending || crown.poison) ||
          site.at + graveyard.spawnDeployTime + skeleton.interval >= setup
        )
          continue;
        const walk =
          Math.max(0, distance(actor, crown) - reach) / skeleton.speed;
        setup = Math.min(
          setup,
          site.at + graveyard.spawnDeployTime + walk + skeleton.interval,
        );
      }
      if (!safe) continue;
    } else {
      const toCrown = distance(point, crown);
      if (
        visible.some((enemy) => {
          if (enemy.id === crown.id) return false;
          const toEnemy = distance(point, enemy);
          const gap =
            toEnemy ** 2 -
            toCrown ** 2 -
            ((enemy.targetScoreBias ?? 0) - (crown.targetScoreBias ?? 0)) /
              primary.sourceUnitsPerTile ** 2 -
            2 * graveyard.radius * distance(enemy, crown);
          return (
            gap <=
            (Math.max(0, enemy.radius - crown.radius) + 0.1) *
              (toEnemy + toCrown + 2 * graveyard.radius)
          );
        })
      )
        continue;
      const walk =
        Math.max(0, toCrown + graveyard.radius - reach) / skeleton.speed;
      setup =
        graveyard.spawnInitialDelay +
        graveyard.spawnDeployTime +
        walk +
        skeleton.interval;
    }
    // Guarded disks are poor investments; towers are the intended pressure.
    if (
      enemies.some(
        (enemy) =>
          enemy.kind !== "tower" &&
          enemy.active &&
          enemy.damage > 0 &&
          !cards[enemy.card as CardId]?.buildingsOnly &&
          distance(point, enemy) <=
            graveyard.radius + attackReach(enemy, body) + enemy.speed,
      )
    )
      continue;
    if (
      projectiles.some(
        (p) =>
          p.team !== team &&
          !p.decorative &&
          p.splash > 0 &&
          (p.damage > 0 || p.stun > 0) &&
          p.remaining + (p.delay ?? 0) >= graveyard.spawnInitialDelay &&
          distance(point, { x: p.tx, y: p.ty }) <=
            graveyard.radius + p.splash + radius,
      ) ||
      areas.some(
        (area) =>
          area.team !== team &&
          area.remaining >= graveyard.spawnInitialDelay &&
          !area.freezeOnCast &&
          hazards.has(area.card) &&
          distance(point, area) <= graveyard.radius + area.radius + radius,
      )
    )
      continue;
    let committed = 0;
    if (pending || crown.poison) {
      const horizon = impactSteps(setup);
      for (const packet of healthPackets(
        crown,
        projectiles,
        areas,
        entities,
        setup,
      ))
        if (packet.step <= horizon)
          committed += packet.healing ? -packet.damage : packet.damage;
    }
    if (committed >= crown.hp + (crown.shield ?? 0)) continue;
    return {
      id: choice.id,
      point,
      target: crown.id,
      requiredElixir: choice.cost! + 2,
    };
  }
}

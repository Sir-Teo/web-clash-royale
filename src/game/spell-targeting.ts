import { projectileCrownDamage } from "./crown-damage";
import { aiBodyValue } from "./ai-body-value";
import { CARD_MAP, type CardId } from "./cards";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { directSpellFlight } from "./combat";
import { impactSteps } from "./projectile-impacts";
import { createSpellPullPaths } from "./spell-pull-paths";
import { createSpellApproachPaths } from "./spell-approach-paths";
import { createWindupHealth } from "./windup-health";
import type { WindupHealthFrame } from "./tornado-pull";
import rocket from "./rocket-data.json" with { type: "json" };
import { createKingSpellRace, kingRacePriority } from "./king-damage";
import type { MatchFinisher } from "./match-finisher";
import { lightningSpellTarget } from "./lightning-targeting";
import { logSpellTarget } from "./log-targeting";
import { createSpellDamageReservation } from "./spell-reservations";
export { pendingSpellDamage } from "./spell-reservations";

const DIRECT_SPELLS = new Set<CardId>([
  "fireball",
  "arrows",
  "zap",
  "rocket",
  "lightning",
  "log",
]);
export const isDamageSpell = (card: CardId) => DIRECT_SPELLS.has(card);
export interface SpellTarget extends Point {
  score: number;
  value: number;
  lethalTower?: number;
  protectsKing?: boolean;
  kingThreatStep?: number;
  matchDecisionStep?: number;
}
export const spellContains = (a: Point, b: Point, radius: number) =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < radius ** 2;
export const hiddenSpellTarget = (e: Entity) =>
  e.deploy <= 0 && e.burrow?.phase === "hidden";

export const spellPointKey = (x: number, y: number) =>
  Math.round(x * 1000) * 32768 + Math.round(y * 1000);

/** Shared legal centers for damage and area spells. */
export function spellCandidatePoints(
  entities: readonly Entity[],
  radius: number,
): Point[] {
  const points = new Map<number, Point>();
  const add = (x: number, y: number) => {
    const px = x < 0.5 ? 0.5 : x > 17.5 ? 17.5 : x;
    const py = y < 0.7 ? 0.7 : y > 31.3 ? 31.3 : y;
    points.set(spellPointKey(px, py), { x: px, y: py });
  };
  for (let i = 0; i < entities.length; i++) add(entities[i].x, entities[i].y);
  // Midpoints can cover a pair that cannot both be hit from either body.
  // Deduplication bounds the common case of tightly packed swarms.
  for (let i = 0; i < entities.length; i++)
    for (let j = i + 1; j < entities.length; j++) {
      const a = entities[i],
        b = entities[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const limit = 2 * radius + a.radius + b.radius;
      if (dx * dx + dy * dy < limit * limit)
        add((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
    }
  return [...points.values()];
}

/** Current positions plus known Tornado pulls; no simulation or random draws.
 * Unit value is measured per body (so swarms aren't counted as whole cards).
 * A pending friendly blast reserves damage at its fixed destination.
 */
export function damageSpellTarget(
  card: CardId,
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[] = [],
  areas: readonly AreaEffect[] = [],
  cost = CARD_MAP[card].cost,
  kingDeadline = Infinity,
  finisher?: MatchFinisher,
  rulesVersion = 56,
): SpellTarget | undefined {
  if (card === "log")
    return logSpellTarget(
      team,
      entities,
      projectiles,
      areas,
      cost,
      kingDeadline,
      finisher,
      rulesVersion,
    );
  if (card === "lightning")
    return lightningSpellTarget(
      team,
      entities,
      projectiles,
      areas,
      cost,
      kingDeadline,
      finisher,
    );
  if (!isDamageSpell(card)) return;
  const rules = CARD_MAP[card],
    radius = rules.radius!;
  const enemies = entities.filter(
    (e) =>
      e.team !== team &&
      e.hp > 0 &&
      !hiddenSpellTarget(e) &&
      !e.dash &&
      (!e.air || rules.hitsAir),
  );
  const enemyKing = enemies.find((e) => e.king);
  const race =
    !finisher && Number.isFinite(kingDeadline) && enemyKing
      ? createKingSpellRace(card, team, enemyKing, projectiles, areas, entities)
      : undefined;
  const castStep = (point: Point) =>
    impactSteps(directSpellFlight(card, team, point).duration);
  // This corner bounds the flight time of every legal aim point. Paths cover
  // the whole flight, including a Rocket arriving after the pull expires.
  const pathSteps = castStep({ x: 0.5, y: team === "red" ? 31.3 : 0.7 }) + 3;
  const motionPath =
    createSpellPullPaths(areas, pathSteps) ??
    createSpellApproachPaths(entities, areas, projectiles, pathSteps);
  const reservedDamage = createSpellDamageReservation(
    team,
    entities,
    projectiles,
    areas,
    motionPath,
  );
  const targets = enemies
    .map((entity) => {
      const reserved = reservedDamage(entity);
      return {
        entity,
        hp: Math.max(0, entity.hp + (entity.shield ?? 0) - reserved),
        shield: Math.max(0, (entity.shield ?? 0) - reserved),
      };
    })
    .filter((t) =>
      finisher?.reordersLightning || (finisher && t.entity.kind === "tower")
        ? true
        : t.entity.king && race
          ? race.baseline >= kingDeadline
          : t.hp > 1e-6,
    );
  if (!targets.length) return;
  const points = spellCandidatePoints(
    targets.map((t) => t.entity),
    radius,
  );
  const motions = new Map<Entity, readonly Point[]>();
  const lives = new Map<Entity, readonly WindupHealthFrame[]>();
  const health = motionPath
    ? createWindupHealth(projectiles, entities)
    : undefined;
  if (motionPath)
    for (const { entity } of targets) {
      const path = motionPath(entity);
      if (path) {
        motions.set(entity, path);
        lives.set(
          entity,
          health!.survival(entity, motionPath.frames(entity)!, areas),
        );
      }
    }
  if (motions.size) {
    const led = targets.map(({ entity }) => {
      const path = motions.get(entity);
      let point: Point = entity;
      if (path)
        for (let i = 0; i < 6; i++) {
          const next = path[Math.min(castStep(point), path.length) - 1];
          if (Math.hypot(next.x - point.x, next.y - point.y) < 1e-6) break;
          point = next;
        }
      return { ...entity, ...point };
    });
    const known = new Set<number>();
    for (let i = 0; i < points.length; i++)
      known.add(spellPointKey(points[i].x, points[i].y));
    for (const point of spellCandidatePoints(led, radius)) {
      const k = spellPointKey(point.x, point.y);
      if (!known.has(k)) {
        known.add(k);
        points.push(point);
      }
    }
  }
  // Precompute point-independent value once, keeping the candidate scan cheap
  // even on a board near the troop population limit.
  const evaluated = targets.map(({ entity: e, hp, shield }) => {
    const packet = projectileCrownDamage(
      card,
      e,
      rules.damage,
      card === "rocket" ? rocket.crownTowerDamageFraction : 0.4,
    );
    const damage = shield > 0 ? Math.min(shield, packet) : packet;
    if (e.kind === "tower")
      return {
        entity: e,
        path: motions.get(e),
        survival: lives.get(e),
        radius: radius + e.radius,
        value: hp <= damage + 1e-6 ? 0 : (Math.min(damage, hp) / e.maxHp) * 2,
        penalty: hp > damage + 1e-6 && e.king && !e.active ? cost + 8 : 0,
        lethal: hp > 1e-6 && hp <= damage + 1e-6,
      };
    const bodyCost = aiBodyValue(e);
    const removal = hp > 1e-6 && hp <= damage + 1e-6 ? 0.35 : 0;
    const defense = (team === "red" ? e.y < 15 : e.y > 17) ? 1.2 : 1;
    return {
      entity: e,
      path: motions.get(e),
      survival: lives.get(e),
      radius: radius + e.radius,
      value:
        bodyCost *
        Math.min(
          1,
          Math.min(damage, hp) / (e.maxHp + (e.maxShield ?? 0)) + removal,
        ) *
        defense,
      penalty: 0,
      lethal: false,
    };
  });
  let best: SpellTarget | undefined;
  for (const point of points) {
    let value = 0,
      penalty = 0,
      kingStep = Infinity,
      lethalTower: Entity | undefined;
    const step = motions.size ? castStep(point) : 0;
    for (const target of evaluated) {
      const position = target.path?.[step - 1] ?? target.entity;
      if (
        !spellContains(point, position, target.radius) ||
        target.survival?.[step - 1]?.afterAlive === false
      )
        continue;
      if (target.entity.king && race) {
        const step = race.stepAt(point);
        if (step < race.baseline) {
          lethalTower = target.entity;
          kingStep = step;
          continue;
        }
        value += target.value;
        penalty += target.penalty;
        continue;
      }
      value += target.value;
      penalty += target.penalty;
      if (
        (!finisher || (!finisher.tracksCrowns && !target.entity.king)) &&
        target.lethal &&
        (!lethalTower || target.entity.king)
      )
        lethalTower = target.entity;
    }
    // Near a match deadline, the forecast exclusively sets lethal priority. A
    // queued earlier victory must not fall back to the regulation kill score.
    const match = finisher?.evaluate(card, point, cost, value);
    const score =
      match?.score ??
      (lethalTower?.king && race
        ? kingRacePriority(kingStep, kingDeadline) -
          cost +
          Math.min(100, value) -
          penalty
        : lethalTower
          ? (lethalTower.king ? 10_000 : 40) - cost + value - penalty
          : 3 + 2 * (value - cost * 0.8) - penalty);
    if (!match && !lethalTower && (value < cost * 0.8 || score <= 0)) continue;
    if (!best || score > best.score + 1e-8)
      best = {
        ...point,
        score,
        value,
        ...(match ? { matchDecisionStep: match.matchDecisionStep } : {}),
        ...(lethalTower ? { lethalTower: lethalTower.id } : {}),
      };
  }
  return best;
}

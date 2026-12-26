import { CURRENT_RULES } from "./match-pacing";
import {
  appendDirectShots,
  directHit,
  directSpellDuration,
  directWaves,
  waveGap,
} from "./direct-spells";
import { createKingDefense, kingDefenseScore, type KingDefense } from "./king-defense";
import { aiBodyValue } from "./ai-body-value";
import { CARD_MAP, cardsForRules, type CardId } from "./cards";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { impactSteps } from "./projectile-impacts";
import { createSpellPullPaths } from "./spell-pull-paths";
import { createSpellApproachPaths } from "./spell-approach-paths";
import { createWindupHealth } from "./windup-health";
import type { WindupHealthFrame } from "./tornado-pull";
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

function waveDamage(packet: number, shield: number, hits: number) {
  if (shield <= 0 || packet <= 0) return packet * hits;
  return (
    Math.min(shield, packet * hits) +
    Math.max(0, hits - Math.ceil(shield / packet)) * packet
  );
}

function troopValue(
  damage: number,
  hp: number,
  max: number,
  cost: number,
  defense: number,
) {
  const removal = hp > 1e-6 && hp <= damage + 1e-6 ? 0.35 : 0;
  return cost * Math.min(1, Math.min(damage, hp) / max + removal) * defense;
}

/** A cheap reset can save the King even when the attacker's HP barely changes.
 * Use the same projectile order as combat, including hits on the arrival tick. */
function zapRescue(
  defense: KingDefense,
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  cost: number,
  version: number,
  boosted: boolean,
): SpellTarget | undefined {
  if (!defense.threats.length) return;
  const zap = cardsForRules(version).zap;
  const threats = defense.threats.map(({ attacker }) => attacker);
  const arrival = impactSteps(directSpellDuration("zap", team, threats[0], version));
  if (arrival >= defense.baseline) return;

  let best: SpellTarget | undefined;
  for (const point of spellCandidatePoints(threats, zap.radius!)) {
    const shots = [...projectiles];
    appendDirectShots(shots, -1, zap, team, point, version, boosted);
    const deathStep = createKingDefense(
      team, entities, shots, areas, defense.endingStep, version, defense.tick,
    ).baseline;
    if (deathStep <= defense.baseline) continue;
    const result = { baseline: defense.baseline, deathStep, improves: true, worsens: false };
    const score = kingDefenseScore(result, cost, 0);
    if (!best || score > best.score) {
      best = { ...point, score, value: 0, protectsKing: true, kingThreatStep: defense.baseline };
      if (!Number.isFinite(deathStep)) break;
    }
  }
  return best;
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
  rulesVersion = CURRENT_RULES,
  boosted = false,
  kingDefense?: KingDefense,
  tick = 0,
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
      boosted,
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
      rulesVersion,
      boosted,
    );
  if (!isDamageSpell(card)) return;
  const rules = cardsForRules(rulesVersion)[card],
    radius = rules.radius!;
  const enemies: Entity[] = [];
  let enemyKing: Entity | undefined;
  let hasApproachRunner = false;
  let kingId: number | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.hp <= 0) continue;
    if (e.king && e.team === team) kingId = e.id;
    if (
      !hasApproachRunner &&
      (e.card === "hog-rider" || e.card === "balloon") &&
      e.deploy <= 0 &&
      e.stun <= 0 &&
      !e.pendingAttack
    )
      hasApproachRunner = true;
    if (
      e.team !== team &&
      !hiddenSpellTarget(e) &&
      !e.dash &&
      (!e.air || rules.hitsAir)
    ) {
      enemies.push(e);
      if (enemyKing === undefined && e.king) enemyKing = e;
    }
  }
  if (enemies.length === 0) return;
  // Skip the defensive projection when no attack can reach our King.
  const canInterrupt = card === "zap" && kingId !== undefined &&
    (kingDefense ? kingDefense.threats.length > 0 : enemies.some(e =>
      e.inferno?.target === kingId || e.pendingAttack?.target === kingId ||
      (e.pendingAttack && (e.nativeExtraTargets || e.pendingAttack.retargetedByStun)),
    ));
  const rescue = canInterrupt
    ? zapRescue(
        kingDefense ?? createKingDefense(team, entities, projectiles, areas, finisher?.baseline?.step, rulesVersion, tick),
        team, entities, projectiles, areas, cost, rulesVersion, boosted,
      )
    : undefined;
  if (rescue) kingDeadline = Math.min(kingDeadline, rescue.kingThreatStep!);
  const race =
    !finisher && Number.isFinite(kingDeadline) && enemyKing
      ? createKingSpellRace(
          card,
          team,
          enemyKing,
          projectiles,
          areas,
          entities,
          rulesVersion,
          boosted,
        )
      : undefined;
  // Zap has the same arrival tick at every distance. If a direct hit on
  // the enemy King loses the race, no midpoint can improve on this rescue.
  // Overtime and tiebreaks still need the full tower search below.
  if (rescue && !finisher &&
      (!race || !enemyKing || race.stepAt(enemyKing) > kingDeadline)) return rescue;
  const waves = directWaves(card, rulesVersion);
  const gap = waves > 1 ? impactSteps(waveGap(rulesVersion)) : 0;
  const castStep = (point: Point) =>
    impactSteps(directSpellDuration(card, team, point, rulesVersion));
  let hasTornado = false;
  for (let i = 0; i < areas.length; i++) {
    if (areas[i].card === "tornado" && areas[i].remaining > 0) {
      hasTornado = true;
      break;
    }
  }
  // This corner bounds the flight time of every legal aim point. Paths cover
  // the whole flight, including a Rocket arriving after the pull expires.
  let motionPath:
    | ReturnType<typeof createSpellPullPaths>
    | ReturnType<typeof createSpellApproachPaths>;
  if (hasTornado || hasApproachRunner) {
    const pathSteps =
      castStep({ x: 0.5, y: team === "red" ? 31.3 : 0.7 }) +
      (waves - 1) * gap +
      3;
    motionPath =
      (hasTornado ? createSpellPullPaths(areas, pathSteps) : undefined) ??
      (hasApproachRunner
        ? createSpellApproachPaths(entities, areas, projectiles, pathSteps, rulesVersion)
        : undefined);
  }
  const reservedDamage = createSpellDamageReservation(
    team,
    entities,
    projectiles,
    areas,
    motionPath,
  );
  const isRed = team === "red";
  const targetEntities: Entity[] = [];
  const evaluated: {
    entity: Entity;
    x: number;
    y: number;
    path: readonly Point[] | undefined;
    survival: readonly WindupHealthFrame[] | undefined;
    waveValues?: number[];
    radiusSq: number;
    value: number;
    penalty: number;
    lethal: boolean;
  }[] = [];
  let health: ReturnType<typeof createWindupHealth> | undefined;
  let hasMotions = false;
  let totalMaxValue = 0;
  let hasAnyLethal = false;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const reserved = reservedDamage(e);
    const hp = Math.max(0, e.hp + (e.shield ?? 0) - reserved);
    const keep =
      finisher?.reordersLightning || (finisher && e.kind === "tower")
        ? true
        : e.king && race
          ? race.baseline >= kingDeadline
          : hp > 1e-6;
    if (!keep) continue;
    const shield = Math.max(0, (e.shield ?? 0) - reserved);
    let path: readonly Point[] | undefined;
    let survival: readonly WindupHealthFrame[] | undefined;
    if (motionPath) {
      path = motionPath(e);
      if (path) {
        hasMotions = true;
        health ??= createWindupHealth(projectiles, entities);
        survival = health.survival(e, motionPath.frames(e)!, areas);
      }
    }
    const packet = directHit(rules, e, rulesVersion, boosted);
    const damage = waveDamage(packet, shield, waves);
    const r = radius + e.radius;
    targetEntities.push(e);
    if (e.kind === "tower") {
      const value =
        hp <= damage + 1e-6 ? 0 : (Math.min(damage, hp) / e.maxHp) * 2;
      const lethal = hp > 1e-6 && hp <= damage + 1e-6;
      totalMaxValue += value;
      if (lethal) hasAnyLethal = true;
      evaluated.push({
        entity: e,
        x: e.x,
        y: e.y,
        path,
        survival,
        radiusSq: r * r,
        value,
        penalty: hp > damage + 1e-6 && e.king && !e.active ? cost + 8 : 0,
        lethal,
      });
    } else {
      const bodyCost = aiBodyValue(e, rulesVersion);
      const defense = (isRed ? e.y < 15 : e.y > 17) ? 1.2 : 1;
      const max = e.maxHp + (e.maxShield ?? 0);
      const value = troopValue(damage, hp, max, bodyCost, defense);
      // Only moving troops can take a partial volley. Reuse their shield
      // and kill values across all candidate centers.
      let waveValues: number[] | undefined;
      if (path && waves > 1) {
        waveValues = [0];
        for (let n = 1; n < waves; n++)
          waveValues.push(
            troopValue(
              waveDamage(packet, shield, n),
              hp,
              max,
              bodyCost,
              defense,
            ),
          );
        waveValues.push(value);
      }
      totalMaxValue += value;
      evaluated.push({
        entity: e,
        x: e.x,
        y: e.y,
        path,
        survival,
        radiusSq: r * r,
        value,
        waveValues,
        penalty: 0,
        lethal: false,
      });
    }
  }
  if (!evaluated.length) return rescue;
  if (!finisher && !hasAnyLethal && !race && totalMaxValue < cost * 0.8) return rescue;
  const points = spellCandidatePoints(targetEntities, radius);
  if (hasMotions) {
    const led = evaluated.map(({ entity, path }) => {
      let point: Point = entity;
      if (path)
        for (let i = 0; i < 6; i++) {
          const next =
            path[
              Math.min(
                castStep(point) + Math.floor(waves / 2) * gap,
                path.length,
              ) - 1
            ];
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
  // Separation after a pull can move a target across the rim of a volley.
  // Discount hits that rely on clipping the edge of a moving body.
  const centerVolley = waves > 1 && hasTornado && areas.some(a => a.nativeTornado);
  let best = rescue;
  const evalLen = evaluated.length;
  for (let pi = 0; pi < points.length; pi++) {
    const point = points[pi];
    const px = point.x;
    const py = point.y;
    let value = 0,
      penalty = 0,
      kingStep = Infinity,
      lethalTower: Entity | undefined;
    if (hasMotions) {
      const step = castStep(point);
      const stepIdx = step - 1;
      for (let ti = 0; ti < evalLen; ti++) {
        const target = evaluated[ti];
        if (target.waveValues) {
          let hits = 0, edgeHits = 0;
          for (let wave = 0; wave < waves; wave++) {
            const index = stepIdx + wave * gap;
            const position = target.path![index];
            const dx = px - position.x,
              dy = py - position.y;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq < target.radiusSq && target.survival?.[index]?.afterAlive !== false) {
              hits++;
              if (centerVolley && distanceSq > radius * radius) edgeHits++;
            }
          }
          value += target.waveValues[hits];
          if (edgeHits) penalty += target.waveValues[hits] * edgeHits / (2 * hits);
          continue;
        }
        const position = target.path?.[stepIdx] ?? target.entity;
        const dx = px - position.x;
        const dy = py - position.y;
        if (
          dx * dx + dy * dy >= target.radiusSq ||
          target.survival?.[stepIdx]?.afterAlive === false
        )
          continue;
        if (target.entity.king && race) {
          const rStep = race.stepAt(point);
          if (rStep < race.baseline) {
            lethalTower = target.entity;
            kingStep = rStep;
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
    } else {
      for (let ti = 0; ti < evalLen; ti++) {
        const target = evaluated[ti];
        const dx = px - target.x;
        const dy = py - target.y;
        if (dx * dx + dy * dy >= target.radiusSq) continue;
        if (target.entity.king && race) {
          const rStep = race.stepAt(point);
          if (rStep < race.baseline) {
            lethalTower = target.entity;
            kingStep = rStep;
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
    }
    // Near a match deadline, the forecast exclusively sets lethal priority. A
    // queued earlier victory must not fall back to the regulation kill score.
    const match = finisher?.evaluate(card, point, cost, value, boosted);
    if (rescue && match && match.matchDecisionStep >= kingDeadline) continue;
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
    if (!best || score > best.score + 1e-8) {
      best = {
        ...point,
        score,
        value,
        ...(match ? { matchDecisionStep: match.matchDecisionStep } : {}),
        ...(lethalTower ? { lethalTower: lethalTower.id } : {}),
      };
    }
  }
  return best;
}

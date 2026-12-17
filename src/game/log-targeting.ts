import { mirrorAmount } from "./mirror";
import { CURRENT_RULES, LOG_RULES } from "./match-pacing";
import { logForRules, logHit, logTowerDamage, reflectedLogTowerDamage, rollingRange } from "./log-roll";
import { aiBodyValue } from "./ai-body-value";
import { CARD_MAP, cardsForRules } from "./cards";
import type { AreaEffect, Entity, Projectile, Team } from "./engine";
import { createKingSpellRace, kingRacePriority } from "./king-damage";
import {
  logCandidatePoints,
  logSpellProjectile,
} from "./log-flight";
import type { MatchFinisher } from "./match-finisher";
import { impactSteps, projectileDamagePackets } from "./projectile-impacts";
import { createSpellPullPaths } from "./spell-pull-paths";
import { createSpellDamageReservation } from "./spell-reservations";
import { hiddenSpellTarget, type SpellTarget } from "./spell-targeting";

/** Value the rolling corridor against fixed bodies or their known pull paths. */
export function logSpellTarget(
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  cost = CARD_MAP.log.cost,
  kingDeadline = Infinity,
  finisher?: MatchFinisher,
  rulesVersion = CURRENT_RULES,
  boosted = false,
): SpellTarget | undefined {
  const enemies: Entity[] = [];
  let king: Entity | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (
      e.team !== team &&
      e.hp > 0 &&
      !e.air &&
      !e.dash &&
      !hiddenSpellTarget(e)
    ) {
      enemies.push(e);
      if (king === undefined && e.king) king = e;
    }
  }
  const race =
    king && !finisher
      ? createKingSpellRace("log", team, king, projectiles, areas, entities, rulesVersion, boosted)
      : undefined;
  const log = logForRules(rulesVersion);
  const launchStep = impactSteps(log.launchMinimumDistance / log.launchSpeed);
  const horizon =
    launchStep + impactSteps(log.rollingRange / log.rollingSpeed) + 3;
  const paths =
    rulesVersion >= 56 ? createSpellPullPaths(areas, horizon) : undefined;
  const reserve = createSpellDamageReservation(
    team,
    entities,
    projectiles,
    areas,
    paths,
  );
  const logDamage = mirrorAmount(cardsForRules(rulesVersion).log.damage, boosted);
  const towerDamage = boosted ? reflectedLogTowerDamage : rulesVersion >= LOG_RULES ? logTowerDamage : undefined;
  const targets: {
    entity: Entity;
    path: readonly { x: number; y: number }[] | undefined;
    hp: number;
    value: number;
    lethal: boolean;
    penalty: number;
    x: number;
    y: number;
    xLimit: number;
    yPad: number;
  }[] = [];
  const bodies: Entity[] = [];
  let hasPaths = false;
  for (let i = 0; i < enemies.length; i++) {
    const entity = enemies[i];
    const reserved = reserve(entity);
    const hp = Math.max(0, entity.hp + (entity.shield ?? 0) - reserved);
    if (
      !(
        hp > 1e-6 ||
        finisher?.reordersLightning ||
        (finisher && entity.kind === "tower") ||
        (entity.king &&
          race &&
          Number.isFinite(kingDeadline) &&
          race.baseline >= kingDeadline)
      )
    )
      continue;
    const shield = Math.max(0, (entity.shield ?? 0) - reserved);
    const packet = logHit(entity, logDamage, towerDamage);
    const damage = shield > 0 ? Math.min(shield, packet) : packet;
    const lethal = hp > 1e-6 && hp <= damage + 1e-6;
    const value =
      entity.kind === "tower"
        ? lethal
          ? 0
          : (Math.min(damage, hp) / entity.maxHp) * 2
        : aiBodyValue(entity, rulesVersion) *
          Math.min(
            1,
            Math.min(damage, hp) / (entity.maxHp + (entity.maxShield ?? 0)) +
              (lethal ? 0.35 : 0),
          ) *
          ((team === "red" ? entity.y < 15 : entity.y > 17) ? 1.2 : 1);
    const path = paths?.(entity);
    if (path) hasPaths = true;
    targets.push({
      entity,
      path,
      hp,
      value,
      lethal,
      penalty: hp > damage && entity.king && !entity.active ? cost + 8 : 0,
      x: entity.x,
      y: entity.y,
      xLimit: log.collisionHalfWidth + entity.radius,
      yPad: log.collisionRadius + entity.radius,
    });
    bodies.push(entity);
  }
  let candidateList: { x: number; y: number }[];
  if (!hasPaths) {
    // logCandidatePoints already deduplicates to 3-decimal precision.
    candidateList = logCandidatePoints(team, bodies, rulesVersion);
  } else {
    const candidates = new Map<string, { x: number; y: number }>();
    const addCandidates = (positions: readonly Entity[], future = false) => {
      for (const point of logCandidatePoints(team, positions, rulesVersion)) {
        const precision = future ? 1 : 3;
        const key = `${future ? "future:" : ""}${point.x.toFixed(precision)},${point.y.toFixed(precision)}`;
        if (!candidates.has(key)) candidates.set(key, point);
      }
    };
    addCandidates(bodies);
    // A bounded set of simultaneous snapshots supplies future lanes and legal
    // launches. Every candidate is checked against the complete contact path.
    for (const step of [launchStep, 30, 45, 60, 90, horizon])
      addCandidates(
        bodies.map((body) => {
          const point = paths?.(body)?.[step - 1];
          return point ? { ...body, ...point } : body;
        }),
        true,
      );
    candidateList = [...candidates.values()];
  }
  const isBlue = team === "blue";
  const direction = isBlue ? -1 : 1;
  let best: SpellTarget | undefined;
  for (let ci = 0; ci < candidateList.length; ci++) {
    const point = candidateList[ci];
    const px = point.x;
    const py = point.y;
    const landing = py + direction * log.launchMinimumDistance;
    const range = rollingRange(team, landing, log.rollingRange);
    const end = landing + direction * range;
    const minY = landing < end ? landing : end;
    const maxY = landing > end ? landing : end;
    const validCorridor = range > 0;
    const proposed = hasPaths ? logSpellProjectile(team, point, rulesVersion, -1, boosted) : undefined;
    let value = 0,
      penalty = 0,
      kingStep = Infinity;
    let lethalTower: Entity | undefined;
    for (let ti = 0; ti < targets.length; ti++) {
      const target = targets[ti];
      if (target.path) {
        if (
          !projectileDamagePackets(
            target.entity,
            [proposed!],
            entities,
            target.path,
          ).length
        )
          continue;
      } else {
        if (!validCorridor) continue;
        const dx = target.x - px;
        if (
          (dx < 0 ? -dx : dx) >= target.xLimit ||
          target.y < minY - target.yPad ||
          target.y > maxY + target.yPad
        )
          continue;
      }
      value += target.value;
      penalty += target.penalty;
      if (target.entity.king && race) {
        const step = race.stepAt(point);
        if (step < race.baseline) {
          lethalTower = target.entity;
          kingStep = step;
        }
      } else if (
        target.entity.kind === "tower" &&
        target.lethal &&
        (!finisher || (!finisher.tracksCrowns && !target.entity.king)) &&
        !lethalTower?.king
      )
        lethalTower = target.entity;
    }
    const match = finisher?.evaluate("log", point, cost, value, boosted);
    const score =
      match?.score ??
      (lethalTower
        ? (lethalTower.king
            ? kingRacePriority(kingStep, kingDeadline) -
              Math.min(1, kingStep * 0.001)
            : 40) -
          cost +
          Math.min(lethalTower.king ? 0.1 : 100, value) -
          penalty
        : 3 + 2 * (value - cost * 0.8) - penalty);
    if (!match && !lethalTower && (value < cost * 0.8 || score <= 0)) continue;
    if (!best || score > best.score + 1e-8)
      best = {
        ...point,
        score,
        value,
        ...(lethalTower ? { lethalTower: lethalTower.id } : {}),
        ...(match
          ? { matchDecisionStep: match.matchDecisionStep }
          : lethalTower?.king
            ? { matchDecisionStep: kingStep }
            : {}),
      };
  }
  return best;
}

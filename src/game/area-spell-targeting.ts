import { aiBodyValue as bodyValue } from "./ai-body-value";
import { CARD_MAP, type CardId } from "./cards";
import { poisonTickDamage } from "./poison-damage";
import type { AreaEffect, Entity, Projectile, Team } from "./engine";
import poison from "./poison-data.json" with { type: "json" };
import { supportSpellTarget } from "./support-spell-targeting";
import { freezeTargetWasHit } from "./freeze";
import { tornadoSpellTarget } from "./tornado-targeting";
import {
  createKingDefense,
  kingDefenseScore,
  type KingDefense,
} from "./king-defense";
import { createKingSpellRace, kingRacePriority } from "./king-damage";
import type { MatchFinisher } from "./match-finisher";
import { createSpellDamageReservation } from "./spell-reservations";
import {
  hiddenSpellTarget,
  spellCandidatePoints,
  spellContains,
  type SpellTarget,
} from "./spell-targeting";

const health = (e: Entity) => Math.max(0, Math.min(1, e.hp / e.maxHp));
const AREA_SPELLS = new Set<CardId>([
  "rage",
  "freeze",
  "poison",
  "heal",
  "clone",
  "tornado",
]);
export const isAreaSpell = (card: CardId) => AREA_SPELLS.has(card);
const covered = (
  e: Entity,
  card: AreaEffect["card"],
  team: Team,
  areas: readonly AreaEffect[],
  remaining = 0.5,
) =>
  areas.some(
    (a) =>
      a.card === card &&
      a.team === team &&
      a.remaining > remaining &&
      (freezeTargetWasHit(a, e.id) ?? spellContains(a, e, a.radius + e.radius)),
  );
const near = (a: Entity, b: Entity, extra = 0) =>
  spellContains(a, b, a.range + a.radius + b.radius + extra);
const canHit = (a: Entity, b: Entity) => {
  if (a.kind === "tower") return true;
  const card = CARD_MAP[a.card as CardId];
  return (
    (!card.buildingsOnly || b.kind !== "troop") && (!b.air || !!card.hitsAir)
  );
};

/** Current-position support heuristics; no simulation or random draws. */
export function areaSpellTarget(
  card: CardId,
  team: Team,
  entities: readonly Entity[],
  areas: readonly AreaEffect[] = [],
  projectiles: readonly Projectile[] = [],
  cost = CARD_MAP[card].cost,
  kingDeadline = Infinity,
  finisher?: MatchFinisher,
  kingDefense?: KingDefense,
): SpellTarget | undefined {
  if (card === "tornado")
    return tornadoSpellTarget(
      team,
      entities,
      areas,
      projectiles,
      cost,
      kingDefense,
      finisher,
    );
  if (card === "heal" || card === "clone")
    return supportSpellTarget(card, team, entities, areas, projectiles, cost);
  if (card !== "rage" && card !== "freeze" && card !== "poison") return;
  const reservedDamage =
    card === "poison"
      ? createSpellDamageReservation(team, entities, projectiles, areas)
      : undefined;
  const friends: Entity[] = [];
  const enemies: Entity[] = [];
  let enemyKing: Entity | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.hp <= 0) continue;
    if (e.team === team) {
      if (e.deploy <= 0 && !hiddenSpellTarget(e)) friends.push(e);
    } else {
      enemies.push(e);
      if (enemyKing === undefined && e.king) enemyKing = e;
    }
  }
  const race =
    !finisher && card === "poison" && Number.isFinite(kingDeadline) && enemyKing
      ? createKingSpellRace(card, team, enemyKing, projectiles, areas, entities)
      : undefined;
  const radius = CARD_MAP[card].radius!;
  const defense =
    card === "freeze"
      ? (kingDefense ?? createKingDefense(team, entities, projectiles, areas))
      : undefined;
  const kingThreats =
    defense && defense.threats.length > 0
      ? new Set(defense.threats.map((a) => a.attacker.id))
      : undefined;
  const targets: {
    entity: Entity;
    x: number;
    y: number;
    radiusSq: number;
    value: number;
    penalty: number;
    lethal: boolean;
  }[] = [];
  const targetEntities: Entity[] = [];
  const pushTarget = (
    entity: Entity,
    value: number,
    penalty: number,
    lethal: boolean,
  ) => {
    const r = radius + entity.radius;
    targets.push({
      entity,
      x: entity.x,
      y: entity.y,
      radiusSq: r * r,
      value,
      penalty,
      lethal,
    });
    targetEntities.push(entity);
  };
  if (card === "rage") {
    for (let i = 0; i < friends.length; i++) {
      const e = friends[i];
      if (
        e.kind !== "troop" ||
        e.stun > 1 ||
        (e.rage?.remaining ?? 0) > 0.5 ||
        covered(e, "rage", team, areas) ||
        areas.some(
          (a) =>
            a.team !== team &&
            a.card === "freeze" &&
            a.remaining > 0.5 &&
            (freezeTargetWasHit(a, e.id) ?? spellContains(a, e, a.radius + e.radius)),
        )
      )
        continue;
      const advancing = team === "red" ? e.y >= 10 : e.y <= 22;
      let engaged = advancing;
      if (!engaged) {
        for (let j = 0; j < enemies.length; j++) {
          const foe = enemies[j];
          if (!hiddenSpellTarget(foe) && canHit(e, foe) && near(e, foe, 1)) {
            engaged = true;
            break;
          }
        }
      }
      if (!engaged) continue;
      pushTarget(e, bodyValue(e) * (0.25 + 0.75 * health(e)), 0, false);
    }
  } else if (card === "freeze") {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const urgentKingAttacker = kingThreats ? kingThreats.has(e.id) : false;
      if (
        e.deploy > 0 ||
        !!e.dash ||
        (e.stun > 0.3 && !urgentKingAttacker) ||
        covered(e, "freeze", team, areas, 0.3) ||
        (e.kind === "tower" && !e.active)
      )
        continue;
      let support = 0;
      if (!urgentKingAttacker) {
        for (let j = 0; j < friends.length; j++) {
          const friend = friends[j];
          if (canHit(e, friend) && near(friend, e, 1) && near(e, friend, 1))
            support += bodyValue(friend) * (0.25 + 0.75 * health(friend));
        }
        if (support < 2) continue;
      }
      pushTarget(e, bodyValue(e) * (0.5 + 0.5 * health(e)), 0, false);
    }
  } else {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const alreadyCovered = covered(e, "poison", team, areas);
      if (
        hiddenSpellTarget(e) ||
        (alreadyCovered &&
          !(e.king && race) &&
          !(finisher && e.kind === "tower")) ||
        (!finisher && e.king && race && race.baseline < kingDeadline)
      )
        continue;
      if (finisher && alreadyCovered && e.kind === "tower") {
        // Keep the center for a possible useful refresh, without counting
        // an existing cloud's tower damage again as ordinary spell value.
        pushTarget(e, 0, 0, false);
        continue;
      }
      const reserved = reservedDamage!(e);
      const hp = Math.max(0, e.hp + (e.shield ?? 0) - reserved);
      let shield = Math.max(0, (e.shield ?? 0) - reserved);
      if (
        hp <= 1e-6 &&
        !(e.king && race) &&
        !(finisher && e.kind === "tower") &&
        !finisher?.reordersLightning
      )
        continue;
      let fighting = false;
      if (e.kind === "troop") {
        for (let j = 0; j < friends.length; j++) {
          if (near(e, friends[j])) {
            fighting = true;
            break;
          }
        }
      }
      const dwell =
        e.kind !== "troop"
          ? poison.duration
          : fighting
            ? 4
            : Math.min(3, (2 * radius) / Math.max(0.1, e.speed));
      const ticks = Math.floor(dwell / poison.damageInterval);
      const packet = poisonTickDamage(e);
      let damage = 0;
      for (let t = 0; t < ticks; t++) {
        const hit = shield > 0 ? Math.min(shield, packet) : packet;
        damage += hit;
        shield = Math.max(0, shield - hit);
      }
      const lethal = e.kind === "tower" && hp > 1e-6 && hp <= damage + 1e-6;
      const defenseMul = (team === "red" ? e.y < 15 : e.y > 17) ? 1.2 : 1;
      const value =
        e.kind === "tower"
          ? lethal
            ? 0
            : (Math.min(damage, hp) / e.maxHp) * 2
          : bodyValue(e) *
            Math.min(
              1,
              Math.min(damage, hp) / (e.maxHp + (e.maxShield ?? 0)) +
                (hp > 1e-6 && hp <= damage ? 0.35 : 0),
            ) *
            defenseMul;
      pushTarget(
        e,
        value,
        e.kind === "tower" && e.king && !e.active && !lethal
          ? CARD_MAP.poison.cost + 8
          : 0,
        lethal,
      );
    }
  }
  if (!targets.length) return;
  let best: SpellTarget | undefined;
  const candidatePoints = spellCandidatePoints(targetEntities, radius);
  const tLen = targets.length;
  for (let pi = 0; pi < candidatePoints.length; pi++) {
    const point = candidatePoints[pi];
    const px = point.x;
    const py = point.y;
    let value = 0,
      penalty = 0,
      king = false,
      protectsKing = false,
      kingStep = Infinity,
      lethalTower: number | undefined;
    for (let ti = 0; ti < tLen; ti++) {
      const t = targets[ti];
      const dx = px - t.x;
      const dy = py - t.y;
      if (dx * dx + dy * dy >= t.radiusSq) continue;
      if (t.entity.king && race) {
        const step = race.stepAt(point);
        if (step < race.baseline) {
          lethalTower = t.entity.id;
          king = true;
          kingStep = step;
          continue;
        }
        value += t.value;
        penalty += t.penalty;
        continue;
      }
      value += t.value;
      penalty += t.penalty;
      if (
        (!finisher || (!finisher.tracksCrowns && !t.entity.king)) &&
        t.lethal &&
        (lethalTower === undefined || t.entity.king)
      ) {
        lethalTower = t.entity.id;
        king = !!t.entity.king;
      }
    }
    const rescue = defense?.evaluate("freeze", point);
    if (rescue?.worsens) continue;
    protectsKing = !!rescue?.improves;
    const threshold =
      card === "rage"
        ? (5 * cost) / CARD_MAP.rage.cost
        : cost * (card === "poison" ? 0.8 : 1);
    // Keep emergency protection below a winning King hit, above ordinary
    // support value. Bound the crowd bonus so that priority cannot invert.
    const match =
      card === "poison"
        ? finisher?.evaluate(card, point, cost, value)
        : undefined;
    const score =
      match?.score ??
      (lethalTower !== undefined
        ? (king && race
            ? kingRacePriority(kingStep, kingDeadline)
            : king
              ? 10_000
              : 40) -
          cost -
          poison.duration * 0.1 +
          (king && race ? Math.min(100, value) : value) -
          penalty
        : protectsKing
          ? kingDefenseScore(rescue!, cost, value)
          : 3 + 2 * (value - threshold) - penalty);
    if (
      lethalTower === undefined &&
      !protectsKing &&
      !match &&
      (value < threshold || score <= 0)
    )
      continue;
    if (!best || score > best.score + 1e-8)
      best = {
        ...point,
        score,
        value,
        ...(match ? { matchDecisionStep: match.matchDecisionStep } : {}),
        ...(lethalTower !== undefined ? { lethalTower } : {}),
        ...(protectsKing
          ? { protectsKing: true, kingThreatStep: defense!.baseline }
          : {}),
      };
  }
  return best;
}

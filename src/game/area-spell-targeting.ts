import { mirrorAmount } from "./mirror";
import { CURRENT_RULES, SPIRIT_RULES, RAGE_RULES, STRIKE_RULES, POISON_RULES } from "./match-pacing";
import { aiBodyValue as bodyValue } from "./ai-body-value";
import bottle from "./apk-rage-settings.json" with { type: "json" };
import { CARD_MAP, cardsForRules, type CardId } from "./cards";
import { poisonTickDamage } from "./poison-damage";
import type { AreaEffect, Entity, Projectile, Team } from "./engine";
import { poisonForRules, poisonRules } from "./poison-clock";
import { supportSpellTarget } from "./support-spell-targeting";
import { freezeDamage, freezeTargetWasHit } from "./freeze";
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
  "clone",
  "tornado",
]);
export const isAreaSpell = (card: CardId, version = CURRENT_RULES) =>
  card === "heal" ? version < SPIRIT_RULES : AREA_SPELLS.has(card);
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
  rulesVersion = CURRENT_RULES,
  boosted = false,
): SpellTarget | undefined {
  if (card === "heal" && rulesVersion >= SPIRIT_RULES) return;
  if (card === "tornado")
    return tornadoSpellTarget(
      team,
      entities,
      areas,
      projectiles,
      cost,
      kingDefense,
      finisher,
      rulesVersion,
      boosted,
    );
  if (card === "heal" || card === "clone")
    return supportSpellTarget(card, team, entities, areas, projectiles, cost, rulesVersion);
  if (card !== "rage" && card !== "freeze" && card !== "poison") return;
  const burst = card === "rage" && rulesVersion >= RAGE_RULES;
  const poison = poisonForRules(rulesVersion);
  const stacking = rulesVersion >= POISON_RULES;
  const frost = card === "freeze" && rulesVersion >= STRIKE_RULES;
  const damaging = card === "poison" || burst || frost;
  const reservedDamage =
    damaging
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
    !finisher && damaging && Number.isFinite(kingDeadline) && enemyKing
      ? createKingSpellRace(card, team, enemyKing, projectiles, areas, entities, rulesVersion, boosted)
      : undefined;
  const rules = cardsForRules(rulesVersion)[card];
  const radius = rules.radius!;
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
        (burst && projectiles.some(p => p.style === "rage-bottle" && p.team === team &&
          p.remaining > 0 && spellContains(p, e, radius + e.radius))) ||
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
      pushTarget(e, bodyValue(e, rulesVersion) * (0.25 + 0.75 * health(e)), 0, false);
    }
    if (burst) {
      for (const e of enemies) {
        if (e.dash) continue;
        const reserved = reservedDamage!(e);
        const hp = e.hp + (e.shield ?? 0) - reserved;
        const tower = e.kind === "tower";
        if (hp <= 1e-6 && !(tower && (finisher || (e.king && race)))) continue;
        const packet = mirrorAmount(tower ? bottle.towerDamage : rules.damage, boosted);
        const shield = (e.shield ?? 0) - reserved;
        const damage = shield > 0 ? Math.min(packet, shield) : packet;
        const lethal = tower && hp > 0 && hp <= damage;
        // Use the same units as the five-elixir push threshold. A burst
        // that clears its own cost can also justify a cast without allies.
        const value = tower
          ? 2 * Math.min(damage, Math.max(0, hp)) / e.maxHp
          : 5 / rules.cost * bodyValue(e, rulesVersion) *
            (hp <= damage ? 1 : damage / (e.maxHp + (e.maxShield ?? 0)));
        pushTarget(e, value, e.king && !e.active && !lethal ? rules.cost + 8 : 0, lethal);
      }
    }
  } else if (card === "freeze") {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (frost && e.kind === "tower") {
        const hp = e.hp - reservedDamage!(e);
        const lethal = hp > 0 && hp <= freezeDamage(e, boosted);
        if (lethal || (e.king && !e.active)) {
          pushTarget(e, 0, e.king && !e.active && !lethal ? rules.cost + 8 : 0, lethal);
          continue;
        }
      }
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
            support += bodyValue(friend, rulesVersion) * (0.25 + 0.75 * health(friend));
        }
        if (support < 2) continue;
      }
      pushTarget(e, bodyValue(e, rulesVersion) * (0.5 + 0.5 * health(e)), 0, false);
    }
  } else {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      // Reserve every tower tick. Walking troops can leave, so avoid a
      // second cast on the same group without a confirmed extra payoff.
      const alreadyCovered = (!stacking || e.kind === "troop") && covered(e, "poison", team, areas);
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
            : Math.min(3, (2 * radius) / Math.max(0.1, e.speed * (stacking ? poisonRules.speedMultiplier : 1)));
      const ticks = Math.floor(dwell / poison.damageInterval);
      const packet = poisonTickDamage(e, stacking, boosted);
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
          : bodyValue(e, rulesVersion) *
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
  const threshold = card === "rage" ? 5 * cost / rules.cost : cost * (card === "poison" ? 0.8 : 1);
  if (!defense && !finisher && !race) {
    // Even one perfect center cannot beat the sum over all bodies. Avoid
    // constructing and scoring pairwise centers on low-value boards.
    let maximum = 0;
    for (const t of targets) {
      if (t.lethal) { maximum = Infinity; break; }
      maximum += t.value;
    }
    if (maximum < threshold) return;
  }
  let best: SpellTarget | undefined;
  const candidatePoints = spellCandidatePoints(targetEntities, radius);
  // A group can separate before the first contact. For equally valuable
  // Poison aims, leave the most room for the outermost target to move.
  const centerPoison = card === "poison" && stacking;
  let bestMargin = -Infinity;
  const tLen = targets.length;
  for (let pi = 0; pi < candidatePoints.length; pi++) {
    const point = candidatePoints[pi];
    const px = point.x;
    const py = point.y;
    let margin = Infinity;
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
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq >= t.radiusSq) continue;
      if (centerPoison) margin = Math.min(margin, t.radiusSq - distanceSq);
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
    const rescue = defense?.evaluate("freeze", point, boosted);
    if (rescue?.worsens) continue;
    protectsKing = !!rescue?.improves;
    // Keep emergency protection below a winning King hit, above ordinary
    // support value. Bound the crowd bonus so that priority cannot invert.
    const match =
      damaging
        ? finisher?.evaluate(card, point, cost, centerPoison ? 0 : value, boosted)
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
          (burst ? bottle.deploy : frost ? 0 : poison.duration) * 0.1 +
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
    if (!best || score > best.score + 1e-8 ||
        (centerPoison && Math.abs(score - best.score) <= 1e-8 && margin > bestMargin)) {
      bestMargin = margin;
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
  }
  return best;
}

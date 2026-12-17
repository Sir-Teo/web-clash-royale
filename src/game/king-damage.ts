import { proposedTornado } from "./tornado-clock";
import { freezeDamage } from "./freeze";
import { STRIKE_RULES, CURRENT_RULES, POISON_RULES, TORNADO_RULES } from "./match-pacing";
import { cardsForRules, type CardId } from "./cards";
import { directHit, directSpellDuration, directWaves, waveGap } from "./direct-spells";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import {
  projectileDamagePackets,
  damagePacketOrder,
  impactSteps,
  type DamagePacket,
} from "./projectile-impacts";
import { poisonForRules } from "./poison-clock";
import {
  currentLightningDamage,
  createMovingLightningPlan,
} from "./windup-health";
import { logSpellContains, logSpellProjectile } from "./log-flight";
import { areaDamagePackets } from "./status-health";
import {
  createLightningFollowup,
  hasFriendlyLightning,
  isLightningFollowup,
} from "./lightning-followup";

export function kingDeathStep(
  target: Entity,
  packets: readonly DamagePacket[],
): number {
  return towerDamageState(target, packets).deathStep;
}

export function towerDamageState(
  target: Entity,
  packets: readonly DamagePacket[],
  throughStep = Infinity,
) {
  let hp = target.hp,
    shield = target.shield ?? 0;
  if (hp <= 0) return { hp, shield, deathStep: 0 };
  const len = packets.length;
  if (len === 0) return { hp, shield, deathStep: Infinity };
  if (len === 1) {
    const packet = packets[0];
    if (packet.step <= throughStep) {
      if (shield > 0) shield = Math.max(0, shield - packet.damage);
      else hp -= packet.damage;
      if (hp <= 0) return { hp, shield, deathStep: packet.step };
    }
    return { hp, shield, deathStep: Infinity };
  }
  let sorted = true;
  for (let i = 1; i < len; i++) {
    if (damagePacketOrder(packets[i - 1], packets[i]) > 0) {
      sorted = false;
      break;
    }
  }
  const ordered = sorted ? packets : [...packets].sort(damagePacketOrder);
  for (let i = 0; i < len; i++) {
    const packet = ordered[i];
    if (packet.step > throughStep) break;
    if (shield > 0) shield = Math.max(0, shield - packet.damage);
    else hp -= packet.damage;
    if (hp <= 0) return { hp, shield, deathStep: packet.step };
  }
  return { hp, shield, deathStep: Infinity };
}

export function launchedKingDeadline(
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[] = [],
): number {
  let king: Entity | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.team === team && e.king && e.hp > 0) {
      king = e;
      break;
    }
  }
  if (!king) return Infinity;
  let hasEnemyLightning = false;
  let hasEnemyArea = !!king.poison;
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (a.team !== team && a.remaining > 0) {
      if (a.card === "lightning") hasEnemyLightning = true;
      else if (a.nativeTornado || a.card === "poison" || (a.card === "freeze" && a.nativeStrikes && !a.struck)) hasEnemyArea = true;
    }
  }
  if (projectiles.length === 0 && !hasEnemyLightning && !hasEnemyArea)
    return Infinity;
  const shots = projectileDamagePackets(king, projectiles, entities);
  const currentArea = hasEnemyArea ? areaDamagePackets(king, areas) : [];
  const currentLightning = hasEnemyLightning
    ? (currentLightningDamage(entities, areas, projectiles).get(king.id) ?? [])
    : [];
  if (
    shots.length === 0 &&
    currentArea.length === 0 &&
    currentLightning.length === 0
  )
    return Infinity;
  const baseline =
    currentArea.length === 0 && currentLightning.length === 0
      ? shots
      : shots.length === 0 && currentLightning.length === 0
        ? currentArea
        : [...shots, ...currentArea, ...currentLightning];
  return kingDeathStep(king, baseline);
}

/** Cache by arrival step, keeping future damage scans outside the candidate
 * point loop. Poison refreshes one clock; King positions remain stationary. */
export function towerDamageForecast(
  target: Entity,
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  entities?: readonly Entity[],
  lightningPackets?: ReadonlyMap<number, readonly DamagePacket[]>,
  version = CURRENT_RULES,
) {
  const poison = poisonForRules(version);
  const shots = projectileDamagePackets(target, projectiles, entities);
  const currentArea = areaDamagePackets(target, areas);
  const currentLightning = entities
    ? ((
        lightningPackets ?? currentLightningDamage(entities, areas, projectiles)
      ).get(target.id) ?? [])
    : [];
  const withoutLightning = [...shots, ...currentArea];
  const baseline = [...withoutLightning, ...currentLightning];
  const cache = new Map<string, DamagePacket[]>();
  const lightningCache = new Map<readonly DamagePacket[], DamagePacket[]>();
  const empty: readonly DamagePacket[] = [];
  const lightningPlans: ReturnType<typeof createMovingLightningPlan>[] = [];
  const followups = new Map<
    string,
    ReturnType<typeof createLightningFollowup>
  >();
  return {
    baseline,
    withoutLightning,
    withSpell(card: CardId, team: Team, point: Point, boosted = false): readonly DamagePacket[] {
      const keyCard = boosted ? "mirror-" + card : card;
      if (team === target.team) return baseline;
      if (
        entities &&
        isLightningFollowup(card) &&
        hasFriendlyLightning(team, areas)
      ) {
        let forecast = followups.get(keyCard);
        if (!forecast) {
          forecast = createLightningFollowup(
            card,
            team,
            entities,
            projectiles,
            areas,
            version, boosted,
          );
          followups.set(keyCard, forecast);
        }
        return forecast(point).get(target.id) ?? baseline;
      }
      if (card === "log") {
        if (!logSpellContains(team, point, target, version)) return baseline;
        const hits = projectileDamagePackets(
          target,
          [logSpellProjectile(team, point, version, -1, boosted)],
          entities,
        );
        if (!hits.length) return baseline;
        const key = `${keyCard}:${hits[0].step}`;
        let result = cache.get(key);
        if (!result) {
          result = [
            ...baseline,
            ...hits.map((hit) => ({ ...hit, order: projectiles.length })),
          ];
          cache.set(key, result);
        }
        return result;
      }
      if (card === "lightning") {
        if (!entities) return baseline;
        const lightningPlan = lightningPlans[boosted ? 1 : 0] ??= createMovingLightningPlan(
          team,
          entities,
          undefined,
          projectiles,
          areas,
          version,
          boosted,
        );
        const hits =
          lightningPlan.project(point).packets.get(target.id) ?? empty;
        let result = lightningCache.get(hits);
        if (!result) {
          result = [...withoutLightning, ...hits];
          lightningCache.set(hits, result);
        }
        return result;
      }
      const rules = cardsForRules(version)[card];
      const radius = rules.radius ?? 0;
      if (
        Math.hypot(point.x - target.x, point.y - target.y) >=
        radius + target.radius
      )
        return baseline;
      if (card === "tornado") {
        if (version < TORNADO_RULES) return baseline;
        let result = cache.get(keyCard);
        if (!result) {
          const hits = areaDamagePackets(target, [...areas, proposedTornado(team, point, version, boosted)]);
          result = [...shots, ...currentLightning, ...hits];
          cache.set(keyCard, result);
        }
        return result;
      }
      if (card === "freeze") {
        if (version < STRIKE_RULES) return baseline;
        let result = cache.get(keyCard);
        if (!result) {
          result = [...baseline, { step: 1, damage: freezeDamage(target, boosted), phase: -1, born: 0, order: areas.length }];
          cache.set(keyCard, result);
        }
        return result;
      }
      const step =
        card === "poison"
          ? 0
          : impactSteps(directSpellDuration(card, team, point, version));
      const key = `${keyCard}:${step}`;
      const known = cache.get(key);
      if (known !== undefined) return known;
      const packets =
        card === "poison"
          ? areaDamagePackets(target, [
              ...areas,
              {
                id: -1,
                card: "poison",
                ...(boosted && { mirrorBoost: true as const }),
                ...(version >= POISON_RULES ? { stackingPoison: true as const } : {}),
                team,
                x: point.x,
                y: point.y,
                radius: poison.radius,
                remaining: poison.duration,
                duration: poison.duration,
              },
            ])
          : [...currentArea];
      if (card !== "poison") {
        const damage = directHit(rules, target, version, boosted);
        const waves = directWaves(card, version);
        const gap = waves > 1 ? impactSteps(waveGap(version)) : 0;
        for (let wave = 0; wave < waves; wave++) {
          packets.push({ step: step + wave * gap, damage, phase: 1, born: 0, order: projectiles.length + wave });
        }
      }
      const result = [...shots, ...currentLightning, ...packets];
      cache.set(key, result);
      return result;
    },
  };
}

export function createKingSpellRace(
  card: CardId,
  team: Team,
  target: Entity,
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  entities?: readonly Entity[],
  version = CURRENT_RULES,
  boosted = false,
) {
  const forecast = towerDamageForecast(target, projectiles, areas, entities, undefined, version);
  const cache = new Map<readonly DamagePacket[], number>();
  const death = (packets: readonly DamagePacket[]) => {
    let step = cache.get(packets);
    if (step === undefined) {
      step = kingDeathStep(target, packets);
      cache.set(packets, step);
    }
    return step;
  };
  return {
    baseline: death(forecast.baseline),
    stepAt: (point: Point) => death(forecast.withSpell(card, team, point, boosted)),
  };
}

export const kingRacePriority = (step: number, deadline: number) =>
  step < deadline ? 10_000 : step === deadline ? 9_500 : 8_000;

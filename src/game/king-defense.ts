import { withPendingRage } from "./rage";
import bottle from "./apk-rage-settings.json" with { type: "json" };
import { CURRENT_RULES, RAGE_RULES, STRIKE_RULES } from "./match-pacing";
import { CARD_MAP, cardsForRules } from "./cards";
import { canPauseAttack } from "./attack-stun";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { attackFlight } from "./attack-flight";
import { leveledAreaDuration } from "./combat";
import { kingDeathStep, towerDamageForecast } from "./king-damage";
import {
  impactSteps,
  projectileDamagePackets,
  type DamagePacket,
} from "./projectile-impacts";
import { projectAreaFrames, projectTornadoWindup, type WindupProjection } from "./tornado-pull";
import { minerCrownDamage } from "./crown-damage";
import { infernoKingPackets } from "./inferno-forecast";
import { createWindupHealth } from "./windup-health";
import tornado from "./tornado-data.json" with { type: "json" };
import { electroExtraTarget } from "./electro-bolts";

/** Complete current attack packet, including both Executioner passes and the
 * rules-43 first-update delay. Melee precedes projectiles. */
export function pendingKingPackets(
  attacker: Entity,
  king: Entity,
  projection: WindupProjection,
  order: number,
  entities: readonly Entity[] = [king],
  primary: Entity = king,
  version = CURRENT_RULES,
): DamagePacket[] {
  const release = projection.releaseStep;
  if (release === undefined || !attacker.pendingAttack) return [];
  const actor = { ...attacker, ...projection.position };
  primary = projection.retarget ?? primary;
  if (projection.squadAttack) actor.melee = projection.squadAttack.melee;
  const damage =
    attacker.card === "miner"
      ? minerCrownDamage(attacker.pendingAttack.damage, version)
      : projection.squadAttack?.damage ?? attacker.pendingAttack.damage;
  if (actor.card === "electro-wizard" && actor.nativeExtraTargets) {
    const extra = electroExtraTarget(actor, primary, entities);
    return [primary, extra].filter((victim) => victim?.id === king.id)
      .map(() => ({ step: release, damage, phase: 0.75, born: 0, order }));
  }
  const targetsKing = primary.id === king.id;
  const splash = !targetsKing && actor.card !== "tower" ? (cardsForRules(version)[actor.card].splash ?? 0) : 0;
  const flight = attackFlight(actor, primary, version);
  if (!flight) {
    const center = actor.card === "dark-prince" ? primary : actor;
    if (!targetsKing && (!splash ||
        Math.hypot(center.x - king.x, center.y - king.y) > splash + king.radius))
      return [];
    return [{ step: release, damage, phase: 0.75, born: 0, order }];
  }
  const rolling = actor.card === "bowler" || actor.card === "executioner";
  if (!targetsKing && !rolling && !splash) return [];
  const shot: Projectile = {
    id: -1,
    team: actor.team,
    source: actor.id,
    x: rolling ? actor.x : flight.start.x,
    y: rolling ? actor.y : flight.start.y,
    tx: flight.end.x,
    ty: flight.end.y,
    target: rolling ? null : primary.id,
    damage,
    remaining: flight.duration,
    duration: flight.duration,
    splash: rolling ? 0 : splash,
    air: true,
    style: actor.card,
    stun: 0,
    flight: flight.start,
    speed: flight.speed,
    homing: !rolling && targetsKing,
    rollHits: [],
  };
  return projectileDamagePackets(king, [shot]).map((packet) => ({
    ...packet,
    step: release + packet.step - 1 + (actor.nativeProjectileStep ? 1 : 0),
    // Combat creates pending shots before children born in projectile updates.
    born: release - 0.25,
    order,
  }));
}

export interface KingDefenseResult {
  baseline: number;
  deathStep: number;
  improves: boolean;
  worsens: boolean;
}
export function kingDefenseScore(
  result: KingDefenseResult,
  cost: number,
  value: number,
) {
  return (
    9_000 -
    cost +
    (Number.isFinite(result.deathStep)
      ? Math.min(80, result.deathStep - result.baseline)
      : 100) +
    Math.min(10, value)
  );
}

const EMPTY_ATTEMPTS: {
  attacker: Entity;
  target: Entity;
  order: number;
  channel: boolean;
  packets: DamagePacket[];
}[] = [];

/** One read-only context per decision: released damage plus every eligible
 * current King windup or uninterrupted Inferno lock. No new attacks or separation
 * is run; channels use the shared two-second defensive horizon. */
export function createKingDefense(
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[] = [],
  areas: readonly AreaEffect[] = [],
  knownEndingStep = Infinity,
  version = CURRENT_RULES,
) {
  areas = withPendingRage(areas, projectiles);
  let king: Entity | undefined;
  let opposingKing: Entity | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.hp > 0 && e.king) {
      if (e.team === team) {
        if (!king) king = e;
      } else if (!opposingKing) {
        opposingKing = e;
      }
    }
  }
  let tracksLightning = false;
  let hasEnemyHazard = false;
  let hasFriendlyHazard = false;
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (a.remaining <= 0) continue;
    const hazard = a.card === "poison" || a.card === "lightning" ||
      (a.card === "freeze" && a.nativeStrikes && !a.struck);
    if (a.team !== team) {
      if (a.card === "lightning") tracksLightning = true;
      if (hazard) hasEnemyHazard = true;
    } else if (hazard) {
      hasFriendlyHazard = true;
    }
  }
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (p.remaining <= 0 || p.damage <= 0 || p.decorative) continue;
    if (p.team !== team) hasEnemyHazard = true;
    else hasFriendlyHazard = true;
  }
  let health: ReturnType<typeof createWindupHealth> | undefined;
  const getHealth = () =>
    (health ??= createWindupHealth(projectiles, entities));
  let lumberjacks: Entity[] | undefined;
  let attempts: typeof EMPTY_ATTEMPTS = EMPTY_ATTEMPTS;
  if (king) {
    for (let index = 0; index < entities.length; index++) {
      const attacker = entities[index];
      if (version >= RAGE_RULES && attacker.card === "lumberjack" &&
          attacker.team !== team && attacker.hp > 0 && (hasFriendlyHazard || attacker.poison))
        (lumberjacks ??= []).push(attacker);
      if (
        attacker.team === team ||
        attacker.hp <= 0 ||
        !attacker.active ||
        attacker.deploy > 0 ||
        (attacker.stun > 0 && !canPauseAttack(attacker)) ||
        attacker.dash ||
        (attacker.deploy <= 0 && attacker.burrow?.phase === "hidden")
      )
        continue;
      const pending = attacker.pendingAttack;
      const channel =
        (attacker.card === "inferno-tower" ||
          attacker.card === "inferno-dragon") &&
        attacker.inferno?.target === king.id &&
        attacker.target === king.id;
      const nativeElectro =
        attacker.card === "electro-wizard" && attacker.nativeExtraTargets;
      const needsPrimary = nativeElectro || pending?.retargetedByStun;
      if (
        !channel &&
        (!pending ||
          (!needsPrimary && pending.target !== king.id) ||
          pending.damage <= 0 ||
          pending.remaining > 1)
      )
        continue;
      let target: Entity | undefined = king;
      if (needsPrimary) {
        target = undefined;
        const pt = pending?.target;
        if (pt !== undefined) {
          for (let j = 0; j < entities.length; j++) {
            const ent = entities[j];
            if (ent.id === pt && ent.hp > 0) {
              target = ent;
              break;
            }
          }
        }
      }
      if (!target) continue;
      const h = getHealth();
      const projection = projectTornadoWindup(
        attacker,
        target,
        areas,
        undefined,
        h,
        entities,
        version,
      );
      const order = projectiles.length + index;
      if (attempts === EMPTY_ATTEMPTS) attempts = [];
      attempts.push({
        attacker,
        target,
        order,
        channel,
        packets: channel
          ? infernoKingPackets(
              attacker,
              king,
              areas,
              order,
              h,
              undefined,
              version,
            )
          : pendingKingPackets(attacker, king, projection, order, entities, target, version),
      });
    }
  }
  const opposingDeath =
    opposingKing && (hasFriendlyHazard || opposingKing.poison)
      ? kingDeathStep(
          opposingKing,
          towerDamageForecast(opposingKing, projectiles, areas, entities)
            .baseline,
        )
      : Infinity;
  const endingStep =
    knownEndingStep < opposingDeath ? knownEndingStep : opposingDeath;
  if (!king || (!lumberjacks && attempts.length === 0)) {
    const baseline =
      king && (hasEnemyHazard || king.poison)
        ? kingDeathStep(
            king,
            towerDamageForecast(king, projectiles, areas, entities).baseline,
          )
        : Infinity;
    const idleResult: KingDefenseResult = {
      baseline,
      deathStep: baseline,
      improves: false,
      worsens: false,
    };
    return {
      baseline,
      endingStep,
      attempts: EMPTY_ATTEMPTS,
      threats: EMPTY_ATTEMPTS,
      evaluate: (
        _card: "freeze" | "tornado",
        _point: Point,
      ): KingDefenseResult => idleResult,
    };
  }
  // The shared health context below supplies the King's Lightning packets.
  const released =
    hasEnemyHazard || king.poison
      ? towerDamageForecast(king, projectiles, areas, entities, new Map())
      : { baseline: [] as DamagePacket[], withoutLightning: [] as DamagePacket[] };
  const h = getHealth();
  const deathWith = (
    pending: DamagePacket[],
    projectionAreas = areas,
    proposedIndex?: number,
  ) => {
    // An already released shot or Lightning strike may kill a Lumberjack
    // even if the proposed Freeze stops his swing. The bottle is a new
    // projectile and starts advancing on the step after the killing hit.
    if (lumberjacks) {
      for (const body of lumberjacks) {
        const frames = projectAreaFrames(body, projectionAreas, 60);
        const health = h.survival(body, frames, projectionAreas);
        const index = health.findIndex(frame => !frame.afterAlive);
        if (index < 0) continue;
        const point = frames[index].position;
        if (Math.hypot(point.x - king.x, point.y - king.y) >= bottle.cards.rage.radius + king.radius)
          continue;
        pending = [...pending, {
          step: index + 1 + impactSteps(bottle.deploy), damage: bottle.towerDamage,
          phase: 1, born: index + 1, order: body.id,
        }];
      }
    }
    // A surviving hit before a pulse changes current HP and can redirect it.
    // Evaluate the original and proposed timelines independently; same-step
    // Combat and projectile packets remain after Lightning's area phase.
    const packets = tracksLightning
      ? [
          ...released.withoutLightning,
          ...(h
            .lightning(
              projectionAreas,
              60,
              proposedIndex,
              new Map([[king.id, pending]]),
            )
            .get(king.id) ?? []),
        ]
      : released.baseline;
    return kingDeathStep(
      king,
      packets.length === 0
        ? pending
        : pending.length === 0
          ? packets
          : [...packets, ...pending],
    );
  };
  const allAttemptPackets: DamagePacket[] = [];
  for (let i = 0; i < attempts.length; i++) {
    const pkts = attempts[i].packets;
    for (let j = 0; j < pkts.length; j++) allAttemptPackets.push(pkts[j]);
  }
  const baseline = deathWith(allAttemptPackets);
  const atRisk = Number.isFinite(baseline) && baseline <= endingStep;
  const threats = atRisk
    ? attempts.filter((a) => a.packets.some((p) => p.step <= baseline))
    : EMPTY_ATTEMPTS;
  const cache = new Map<string, KingDefenseResult>();
  const freezeDuration = leveledAreaDuration("freeze", version);
  const evaluate = (
    card: "freeze" | "tornado",
    point: Point,
  ): KingDefenseResult => {
    const health = h;
    const clouds =
      card === "freeze"
        ? [
            ...areas,
            {
              id: -1,
              card: "freeze" as const,
              team,
              x: point.x,
              y: point.y,
              radius: CARD_MAP.freeze.radius!,
              duration: freezeDuration,
              remaining: freezeDuration,
              ...(version >= 63 ? { freezeOnCast: true as const } : {}),
              ...(version >= STRIKE_RULES ? { nativeStrikes: true as const } : {}),
            },
          ]
        : areas;
    const pending = attempts.map((a) =>
      a.channel
        ? infernoKingPackets(
            a.attacker,
            king,
            clouds,
            a.order,
            health,
            card === "tornado" ? point : undefined,
            version,
          )
        : pendingKingPackets(
            a.attacker,
            king,
            projectTornadoWindup(
              a.attacker,
              a.target,
              clouds,
              card === "tornado" ? point : undefined,
              health,
              entities,
              version,
            ),
            a.order,
            entities,
            a.target,
            version,
          ),
    );
    const key = pending
      .map((packets) => packets.map((p) => p.step).join(","))
      .join("/");
    // Pulls may move a death bottle without changing any attack step.
    const known = lumberjacks && card === "tornado" ? undefined : cache.get(key);
    if (known) return known;
    const projectionAreas =
      card === "tornado"
        ? [
            ...areas,
            {
              id: -1,
              card: "tornado" as const,
              team,
              x: point.x,
              y: point.y,
              radius: tornado.radius,
              duration: tornado.duration,
              remaining: tornado.duration,
              hitAt: 0,
            },
          ]
        : clouds;
    const deathStep = deathWith(
      pending.flat(),
      projectionAreas,
      card === "tornado" ? projectionAreas.length - 1 : undefined,
    );
    const result = {
      baseline,
      deathStep,
      improves: atRisk && deathStep > baseline,
      worsens: deathStep < baseline,
    };
    if (!lumberjacks || card !== "tornado") cache.set(key, result);
    return result;
  };
  return { baseline, endingStep, attempts, threats, evaluate };
}
export type KingDefense = ReturnType<typeof createKingDefense>;

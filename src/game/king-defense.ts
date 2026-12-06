import { CARD_MAP } from "./cards";
import { canPauseAttack } from "./attack-stun";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { attackFlight } from "./attack-flight";
import { leveledAreaDuration } from "./combat";
import { kingDeathStep, towerDamageForecast } from "./king-damage";
import {
  projectileDamagePackets,
  type DamagePacket,
} from "./projectile-impacts";
import { projectTornadoWindup, type WindupProjection } from "./tornado-pull";
import miner from "./miner-data.json" with { type: "json" };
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
): DamagePacket[] {
  const release = projection.releaseStep;
  if (release === undefined || !attacker.pendingAttack) return [];
  const actor = { ...attacker, ...projection.position };
  primary = projection.retarget ?? primary;
  const damage =
    attacker.card === "miner"
      ? Math.round(
          attacker.pendingAttack.damage * miner.crownTowerDamageFraction,
        )
      : attacker.pendingAttack.damage;
  if (actor.card === "electro-wizard" && actor.nativeExtraTargets) {
    const extra = electroExtraTarget(actor, primary, entities);
    return [primary, extra].filter((victim) => victim?.id === king.id)
      .map(() => ({ step: release, damage, phase: 0.75, born: 0, order }));
  }
  const targetsKing = primary.id === king.id;
  const splash = !targetsKing && actor.card !== "tower" ? (CARD_MAP[actor.card].splash ?? 0) : 0;
  const flight = attackFlight(actor, primary);
  if (!flight) {
    if (!targetsKing && (!splash ||
        Math.hypot(actor.x - king.x, actor.y - king.y) > splash + king.radius))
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
  version = 23,
) {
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
    if (a.team !== team) {
      if (a.card === "lightning") tracksLightning = true;
      if (a.card === "poison" || a.card === "lightning") hasEnemyHazard = true;
    } else if (a.card === "poison" || a.card === "lightning") {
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
  let attempts: typeof EMPTY_ATTEMPTS = EMPTY_ATTEMPTS;
  if (king) {
    for (let index = 0; index < entities.length; index++) {
      const attacker = entities[index];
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
          : pendingKingPackets(attacker, king, projection, order, entities, target),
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
  if (!king || attempts.length === 0) {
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
            ),
            a.order,
            entities,
            a.target,
          ),
    );
    const key = pending
      .map((packets) => packets.map((p) => p.step).join(","))
      .join("/");
    const known = cache.get(key);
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
    cache.set(key, result);
    return result;
  };
  return { baseline, endingStep, attempts, threats, evaluate };
}
export type KingDefense = ReturnType<typeof createKingDefense>;

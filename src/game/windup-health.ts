import { mirrorAmount } from "./mirror";
import { pushesAllTroops } from "./log-roll";
import { freezeDamage } from "./freeze";
import { advanceDeploy, decayDamage } from "./building-clock";
import { advanceAreaClock, stormDue } from "./area-clock";
import { spiritHealing, spiritPulseDue } from "./spirit-healing";
import { canPauseAttack } from "./attack-stun";
import { COMBAT_STEP, HEAL_PER_TICK, combatTraits } from "./combat";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import {
  damagePacketOrder,
  projectileDamagePackets,
  type DamagePacket,
} from "./projectile-impacts";
import {
  projectAreaFrames,
  resolveWindup,
  type WindupFrame,
  type WindupHealthEvaluator,
  type WindupHealthFrame,
} from "./tornado-pull";
import { healthPackets, type HealthPacket } from "./status-health";
import { poisonTickDamage } from "./poison-damage";
import {
  createLightningPlan,
  lightningDamageMap,
  lightningStrikeSteps,
  projectLightningDamage,
} from "./lightning-strikes";
import heal from "./heal-data.json" with { type: "json" };
import { advancePoison, applyPoison, poisonPulse } from "./poison-clock";
import { clonePoison } from "./replay-checkpoint";
import { tornadoHitDue, tornadoDamage } from "./tornado-clock";
import { CURRENT_RULES } from "./match-pacing";
import { lightningRules } from "./strike-spells";

const unaffected: WindupHealthFrame = Object.freeze({
  beforeAlive: true,
  afterAlive: true,
  interrupt: false,
  slow: 0,
});

/** Same area/status/projectile ordering for health traces and final windup
 * survival. Raw packets let Lightning rank all potential targets together. */
function healthProjection(
  attacker: Entity,
  frames: readonly WindupFrame[],
  originalAreas: readonly AreaEffect[],
  projectiles: readonly Projectile[],
  entities: readonly Entity[],
  strikes: readonly DamagePacket[] = [],
  collect = false,
) {
  const packets = projectiles.length
    ? projectileDamagePackets(attacker, projectiles, entities, frames.map(f => f.position))
    : [];
  if (!packets.length && !originalAreas.length && !attacker.lifetime &&
      !attacker.poison && !attacker.heal && attacker.hp > 0) {
    return {
      statuses: new Array<WindupHealthFrame>(frames.length).fill(unaffected),
      events: [] as HealthPacket[],
    };
  }
  if (packets.length > 1) packets.sort(damagePacketOrder);
  const areas = originalAreas.map((a) => ({ ...a }));
  let hp = attacker.hp,
    shield = attacker.shield ?? 0;
  let healing = attacker.heal ? { ...attacker.heal } : undefined;
  const carrier = { poison: clonePoison(attacker.poison) };
  let poisonLevels: boolean[] | undefined;
  let cursor = 0,
    deploy = attacker.deploy;
  const events: HealthPacket[] = [];
  const hidden = attacker.deploy <= 0 && attacker.burrow?.phase === "hidden";
  const hurt = (damage: number, bypass = false, bypassHidden = false, bypassDash = false) => {
    if (hp <= 0 || (!bypass && ((!bypassDash && attacker.dash) || (hidden && !bypassHidden)))) return;
    if (shield > 0 && !bypass) shield = Math.max(0, shield - damage);
    else hp = Math.max(0, hp - damage);
  };
  const record = (
    step: number,
    damage: number,
    phase: number,
    order: number,
    bypass = false,
    bypassHidden = false,
    bypassDash = false,
  ) => {
    if (collect)
      events.push({
        step,
        damage,
        phase,
        order,
        born: 0,
        ...(bypass ? { bypassShield: true } : {}),
        ...(bypassHidden ? { bypassHidden: true } : {}),
        ...(bypassDash ? { bypassDash: true } : {}),
      });
    hurt(damage, bypass, bypassHidden, bypassDash);
  };
  const result: WindupHealthFrame[] = [];
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index];
    const step = index + 1;
    let beforeStun = 0;
    areas.forEach((area, areaIndex) => {
      if (area.remaining <= 0) return;
      const position = frame.areaPositions[areaIndex];
      const inside =
        hp > 0 &&
        Math.hypot(position.x - area.x, position.y - area.y) <
          area.radius + attacker.radius;
      const age = area.duration - area.remaining;
      if (area.card === "lightning") {
        for (const hit of strikes) {
          if (hit.step !== step || hit.order !== areaIndex || hp <= 0) continue;
          hurt(hit.damage);
          if (hp > 0 && !attacker.dash && !hidden) beforeStun = lightningRules(CURRENT_RULES).stunDuration;
        }
      }
      if (step === 1 && inside && area.card === "freeze" && area.nativeStrikes &&
          !area.struck && area.team !== attacker.team && !attacker.dash)
        record(step, freezeDamage(attacker, area.mirrorBoost), -1, areaIndex, false, true);
      if (area.card === "heal" && area.struck) {
        if (spiritPulseDue(area, age) && hp > 0 && area.struck.includes(attacker.id)) {
          if (collect) events.push({ step, damage: mirrorAmount(spiritHealing.amount, area.mirrorBoost), healing: true,
            phase: -0.5, born: 0, order: areaIndex });
          hp = Math.min(attacker.maxHp, hp + mirrorAmount(spiritHealing.amount, area.mirrorBoost));
        }
      } else if (area.card === "poison") {
        if (poisonPulse(area, age) && inside && !hidden && area.team !== attacker.team)
          applyPoison(carrier, area);
      } else if (area.card === "heal" && age + 1e-8 >= (area.hitAt ?? 0)) {
        area.hitAt = (area.hitAt ?? 0) + heal.areaHitInterval;
        if (
          inside &&
          area.team === attacker.team &&
          attacker.kind === "troop"
        ) {
          healing ??= { remaining: 0, elapsed: 0 };
          healing.remaining = heal.buffDuration;
        }
      }
      if (area.storm && stormDue(age,"damage") && inside && area.team !== attacker.team &&
          !attacker.dash && !hidden && !attacker.banner)
        record(step, attacker.kind === "tower" ? area.storm.towerDamage : area.storm.damage, -1, areaIndex);
      if (area.card === "tornado" && tornadoHitDue(area, age) && inside &&
          area.team !== attacker.team && (area.nativeTornado || attacker.kind === "troop") && !hidden)
        record(step, tornadoDamage(attacker, area), -1, areaIndex);
      advanceAreaClock(area);
    });
    if (healing) {
      healing.remaining = Math.max(0, healing.remaining - COMBAT_STEP);
      healing.elapsed += COMBAT_STEP;
      if (hp > 0 && healing.elapsed + 1e-8 >= heal.healInterval) {
        healing.elapsed -= heal.healInterval;
        if (collect)
          events.push({
            step,
            damage: HEAL_PER_TICK,
            healing: true,
            phase: -0.5,
            born: 0,
            order: -1,
          });
        hp = Math.min(attacker.maxHp, hp + HEAL_PER_TICK);
      }
      if (healing.remaining < 1e-8 || hp <= 0) healing = undefined;
    }
    if (carrier.poison && hp > 0) {
      const stacked = carrier.poison.source !== undefined;
      const hits = advancePoison(carrier, poisonLevels ??= []);
      for (let i = 0; i < hits && hp > 0; i++)
        record(step, poisonTickDamage(attacker, stacked, poisonLevels[i]), 0, -1, false,
          !!attacker.nativeRetainedPoison, !!attacker.nativeBanditDash);
    }
    if (deploy > 0) deploy = advanceDeploy(attacker, deploy);
    else if (attacker.lifetime)
      record(
        step,
        decayDamage(attacker, hp),
        0.5,
        -1,
        true,
      );
    const beforeAlive = hp > 0;
    let interrupt = false,
      afterStun = 0,
      slow = 0;
    while (cursor < packets.length && packets[cursor].step === step) {
      const packet = packets[cursor++];
      if (hp <= 0) continue;
      if (collect) events.push(packet);
      hurt(packet.damage, false, packet.bypassHidden);
      if (hp <= 0) continue;
      const shot = projectiles[packet.order];
      const push =
        shot.style === "log" ||
        shot.style === "log-launch" ||
        (shot.style === "bowler" && !shot.splash) ||
        (shot.splash > 0 && !!shot.knockback);
      if (push && attacker.kind === "troop" && (pushesAllTroops(shot) || !combatTraits(attacker).ignoresKnockback))
        interrupt = true;
      if (shot.splash > 0 && shot.stun) afterStun = Math.max(afterStun, shot.stun);
      if (shot.splash > 0 && shot.slow) slow = Math.max(slow, shot.slow);
    }
    result.push({
      beforeAlive,
      ...(beforeStun > 0 ? { beforeStun } : {}),
      afterAlive: hp > 0,
      ...(afterStun > 0 ? { afterStun } : {}),
      interrupt,
      slow,
    });
  }
  return { statuses: result, events: events.sort(damagePacketOrder) };
}

/** Known health/control changes until this current attack releases. Positions
 * follow projected pulls; no future attacks, death effects or separation run.
 * The survival method reads the full supplied horizon for spell impacts. */
export function createWindupHealth(
  projectiles: readonly Projectile[],
  entities: readonly Entity[],
) {
  const cache = new Map<string, ReturnType<typeof projectLightningDamage>>();
  const normalize = (areas: readonly AreaEffect[]) =>
    JSON.stringify(
      areas.map((a) => (a.card === "freeze" ? { card: "freeze" } : a)),
    );
  type HealthPath = {
    frames?: WindupFrame[];
    position: Point;
    areas: readonly AreaEffect[];
    events?: HealthPacket[];
  };
  const backgrounds = new Map<string, Map<Entity, HealthPath>>();
  const projectLightning = (
    areas: readonly AreaEffect[],
    through = 60,
    proposedIndex?: number,
    additional: ReadonlyMap<number, readonly HealthPacket[]> = new Map(),
  ) => {
    const key = `${through}/${normalize(areas)}/${JSON.stringify([...additional])}`;
    let forecast = cache.get(key);
    if (!forecast) {
      const proposed =
        proposedIndex === areas.length - 1 &&
        areas[proposedIndex]?.card === "tornado"
          ? areas[proposedIndex]
          : undefined;
      const backgroundAreas = proposed ? areas.slice(0, -1) : areas;
      const backgroundKey = JSON.stringify(
        backgroundAreas.map((a) =>
          a.card === "freeze" || a.card === "lightning" ? { card: a.card } : a,
        ),
      );
      let background = backgrounds.get(backgroundKey);
      if (!background) {
        background = new Map();
        backgrounds.set(backgroundKey, background);
      }
      const movingBackground = backgroundAreas.some(
        (a) => a.card === "tornado",
      );
      const paths = new Map<Entity, HealthPath>();
      const dataFor = (body: Entity) => {
        let data = paths.get(body);
        if (data) return data;
        let base = background.get(body);
        if (!base) {
          base = {
            ...(movingBackground
              ? { frames: projectAreaFrames(body, backgroundAreas, 60) }
              : {}),
            position: { x: body.x, y: body.y },
            areas: backgroundAreas,
          };
          background.set(body, base);
        }
        const affected =
          proposed &&
          body.team !== proposed.team &&
          (proposed.nativeTornado || body.kind === "troop") &&
          !(body.deploy <= 0 && body.burrow?.phase === "hidden") &&
          (base.frames
            ? base.frames
                .slice(0, through)
                .some(
                  (frame) =>
                    Math.hypot(
                      frame.position.x - proposed.x,
                      frame.position.y - proposed.y,
                    ) <
                    proposed.radius + body.radius,
                )
            : Math.hypot(body.x - proposed.x, body.y - proposed.y) <
              proposed.radius + body.radius);
        if (affected) {
          const bodyFrames = projectAreaFrames(body, areas, through);
          data = { frames: bodyFrames, position: base.position, areas };
        } else data = base;
        paths.set(body, data);
        return data;
      };
      forecast = projectLightningDamage(
        entities,
        areas,
        (body) => {
          const data = dataFor(body);
          data.events ??= data.frames
            ? healthProjection(
                body,
                data.frames,
                data.areas,
                projectiles,
                entities,
                [],
                true,
              ).events
            : healthPackets(body, projectiles, data.areas, entities, 2);
          const extra = additional.get(body.id);
          return extra?.length
            ? [...data.events, ...extra].sort(damagePacketOrder)
            : data.events;
        },
        (body, step, area) => {
          const data = dataFor(body);
          return data.frames?.[step - 1].areaPositions[area] ?? data.position;
        },
        through,
      );
      cache.set(key, forecast);
    }
    return forecast;
  };
  const lightning = (...args: Parameters<typeof projectLightning>) =>
    projectLightning(...args).packets;
  // Spell impacts can arrive after a current attack has already released.
  // Keep their survival horizon independent of the windup-only shortcut.
  const survival = (
    body: Entity,
    frames: readonly WindupFrame[],
    areas: readonly AreaEffect[],
  ) => {
    const strikes = areas.some(
      (a) => a.card === "lightning" && a.team !== body.team && a.remaining > 0,
    )
      ? (lightning(areas, Math.min(60, frames.length)).get(body.id) ?? [])
      : [];
    return healthProjection(body, frames, areas, projectiles, entities, strikes)
      .statuses;
  };
  const evaluate: WindupHealthEvaluator = (
    attacker,
    frames,
    areas,
    proposedIndex,
  ) => {
    const baseline = healthProjection(
      attacker,
      frames,
      areas,
      projectiles,
      entities,
    ).statuses;
    if (!areas.some((a) => a.card === "lightning" && a.team !== attacker.team))
      return baseline;
    const target = entities.find((e) => e.id === attacker.pendingAttack?.target);
    const windupEnd = (statuses: readonly WindupHealthFrame[]) => {
      const attempt = target
        ? resolveWindup(attacker, target, frames, statuses, entities) : undefined;
      return attempt?.releaseStep ?? attempt?.cancelledStep ?? frames.length;
    };
    let statuses = baseline;
    let previous = 0, through = windupEnd(statuses);
    while (through > previous) {
      const nearby = areas.some(
        (area, index) =>
          area.card === "lightning" &&
          area.team !== attacker.team &&
          lightningStrikeSteps(area).some(
            (step) =>
              step > previous && step <= through &&
              Math.hypot(
                frames[step - 1].areaPositions[index].x - area.x,
                frames[step - 1].areaPositions[index].y - area.y,
              ) <
                area.radius + attacker.radius,
          ),
      );
      if (!nearby) break;
      const strikes = lightning(areas, through, proposedIndex).get(attacker.id) ?? [];
      statuses = healthProjection(
        attacker, frames, areas, projectiles, entities, strikes,
      ).statuses;
      if (!canPauseAttack(attacker) || through >= frames.length || !strikes.length) break;
      // Only a new delay can expose the current windup to another pulse.
      previous = through;
      through = windupEnd(statuses);
    }
    return statuses;
  };
  return Object.assign(evaluate, { lightning, projectLightning, survival });
}

/** Released Lightning follows current pulls; boards without Tornado retain
 * the fixed-position projection and its existing fast path. */
export function currentLightningDamage(
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  projectiles: readonly Projectile[] = [],
) {
  return areas.some((a) => a.card === "tornado" && a.remaining > 0)
    ? createWindupHealth(projectiles, entities).lightning(areas)
    : lightningDamageMap(entities, areas, projectiles);
}

/** Proposed Lightning shares current pull and health paths with its baseline. */
export function createMovingLightningPlan(
  team: Team,
  entities: readonly Entity[],
  area?: AreaEffect,
  projectiles: readonly Projectile[] = [],
  areas: readonly AreaEffect[] = [],
  version = CURRENT_RULES,
  boosted = false,
) {
  const context = areas.some((a) => a.card === "tornado" && a.remaining > 0)
    ? createWindupHealth(projectiles, entities)
    : undefined;
  return createLightningPlan(
    team,
    entities,
    area,
    projectiles,
    areas,
    context ? (clouds) => context.projectLightning(clouds) : undefined,
    version,
    boosted,
  );
}

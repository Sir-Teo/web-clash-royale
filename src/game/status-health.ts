import { tornadoDamage, tornadoRules } from "./tornado-clock";
import { freezeDamage } from "./freeze";
import { advanceDeploy, decayDamage } from "./building-clock";
import { spiritHealing, spiritPulseAmount } from "./spirit-healing";
import { poisonRules, type PoisonStatus } from "./poison-clock";
import { poisonTickDamage } from "./poison-damage";
import { COMBAT_STEP, HEAL_PER_TICK } from "./combat";
import type { AreaEffect, Entity, Projectile } from "./engine";
import {
  projectileDamagePackets,
  damagePacketOrder,
  type DamagePacket,
} from "./projectile-impacts";
import poison from "./poison-data.json" with { type: "json" };
import heal from "./heal-data.json" with { type: "json" };

export interface HealthPacket extends DamagePacket {
  healing?: boolean;
  bypassShield?: boolean;
  bypassDash?: boolean;
}

export function healthAtStrike(
  target: Entity, packets: readonly HealthPacket[], cutoff: number,
) {
  let committed = 0;
  for (const packet of packets) {
    if (packet.step > cutoff) break;
    committed += packet.healing ? -packet.damage : packet.damage;
  }
  return target.hp + (target.shield ?? 0) - committed;
}

/** Released damage and current status clocks at fixed positions. */
export function healthPackets(
  target: Entity,
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  entities: readonly Entity[],
  horizon: number,
): HealthPacket[] {
  const projPackets = projectileDamagePackets(target, projectiles, entities);
  const areaPackets = areaDamagePackets(target, areas);
  const packets: HealthPacket[] =
    areaPackets.length === 0
      ? projPackets
      : projPackets.length === 0
        ? areaPackets
        : [...projPackets, ...areaPackets];

  const last = Math.ceil((horizon - 1e-8) / COMBAT_STEP);
  let clouds: { remaining: number; duration: number; hitAt: number }[] | null =
    null;
  if (target.kind === "troop" && areas.length > 0) {
    const tx = target.x;
    const ty = target.y;
    const tr = target.radius;
    for (let i = 0; i < areas.length; i++) {
      const a = areas[i];
      if (a.card === "heal" && a.struck) {
        if (!a.struck.includes(target.id)) continue;
        const age = a.duration - a.remaining;
        // Schedule only actual pulses, without a per-step simulation or a copy.
        for (let at = a.hitAt ?? spiritHealing.interval; at <= a.duration + 1e-8; at += spiritHealing.interval) {
          const step = Math.ceil((at - age - 1e-8) / COMBAT_STEP);
          if (step > last) break;
          packets.push({ step, damage: spiritPulseAmount(a), healing: true,
            phase: -0.5, born: 0, order: i });
        }
        continue;
      }
      if (
        a.card === "heal" &&
        a.team === target.team &&
        a.remaining > 0 &&
        Math.hypot(a.x - tx, a.y - ty) < a.radius + tr
      ) {
        (clouds ??= []).push({
          remaining: a.remaining,
          duration: a.duration,
          hitAt: a.hitAt ?? 0,
        });
      }
    }
  }
  if (clouds !== null || target.heal !== undefined || target.lifetime) {
    let statusRemaining = target.heal ? target.heal.remaining : 0;
    let statusElapsed = target.heal ? target.heal.elapsed : 0;
    let hasStatus = target.heal !== undefined;
    let deploy = target.deploy;
    let remainingHp = target.hp;
    for (let step = 1; step <= last; step++) {
      if (clouds !== null) {
        for (let i = 0; i < clouds.length; i++) {
          const cloud = clouds[i];
          if (cloud.remaining <= 0) continue;
          if (cloud.duration - cloud.remaining + 1e-8 >= cloud.hitAt) {
            cloud.hitAt += heal.areaHitInterval;
            if (!hasStatus) {
              hasStatus = true;
              statusElapsed = 0;
            }
            statusRemaining = heal.buffDuration;
          }
          const rem = cloud.remaining - COMBAT_STEP;
          cloud.remaining = rem < 1e-8 ? 0 : rem;
        }
      }
      if (hasStatus) {
        statusRemaining = Math.max(0, statusRemaining - COMBAT_STEP);
        statusElapsed += COMBAT_STEP;
        if (statusElapsed + 1e-8 >= heal.healInterval) {
          statusElapsed -= heal.healInterval;
          packets.push({
            step,
            damage: HEAL_PER_TICK,
            healing: true,
            phase: -0.5,
            born: 0,
            order: -1,
          });
        }
        if (statusRemaining < 1e-8) hasStatus = false;
      }
      if (deploy > 0) deploy = advanceDeploy(target, deploy);
      else if (target.lifetime) {
        const damage = decayDamage(target, remainingHp);
        remainingHp -= damage;
        packets.push({
          step,
          damage,
          bypassShield: true,
          phase: 0.5,
          born: 0,
          order: -1,
        });
      }
    }
  }
  if (packets.length === 0) return packets;
  let outLen = 0;
  for (let i = 0; i < packets.length; i++) {
    if (packets[i].step <= last) packets[outLen++] = packets[i];
  }
  packets.length = outLen;
  if (outLen > 1) packets.sort(damagePacketOrder);
  return packets;
}

const ticks = (seconds: number) => Math.ceil((seconds - 1e-8) / COMBAT_STEP);
const poisonPeriod = ticks(poisonRules.damageInterval);
const poisonTail = ticks(poisonRules.buffDuration);

// Fixed contacts refresh faster than they expire. Only the first contact,
// last refresh and existing timer matter, even for an eight-second cloud.
function stackPackets(
  target: Entity,
  packets: HealthPacket[],
  status?: PoisonStatus,
  first = 0,
  last = 0,
  boosted = status?.mirrorBoost,
) {
  const left = status ? ticks(status.remaining) : 0;
  if (status && first > left) {
    stackPackets(target, packets, status);
    status = undefined;
  }
  const until = last ? last + poisonTail - 1 : left;
  const due = status ? ticks(poisonRules.damageInterval - status.elapsed) : first + poisonPeriod - 1;
  for (let step = Math.max(1, due); step <= until; step += poisonPeriod) {
    const packet: HealthPacket = {
      step, damage: poisonTickDamage(target, true, boosted), phase: 0, born: 0, order: -1,
    };
    if (target.nativeRetainedPoison) packet.bypassHidden = true;
    if (target.nativeBanditDash) packet.bypassDash = true;
    packets.push(packet);
  }
}

export function areaDamagePackets(
  target: Entity,
  areas: readonly AreaEffect[],
): HealthPacket[] {
  let clouds: { remaining: number; duration: number; hitAt: number }[] | null =
    null;
  const packets: HealthPacket[] = [];
  const stacked = target.poison?.source !== undefined;
  let horizon = target.poison && !stacked ? target.poison.remaining : 0;
  // Most targets have one active source. Allocate scratch space only on overlap.
  let refreshed: PoisonStatus | undefined;
  let others: PoisonStatus[] | undefined;
  if (areas.length > 0) {
    const tx = target.x;
    const ty = target.y;
    const tr = target.radius;
    for (let i = 0; i < areas.length; i++) {
      const a = areas[i];
      if (a.nativeTornado && a.team !== target.team && a.remaining > 0 && !target.dash &&
          !(target.deploy <= 0 && target.burrow?.phase === "hidden") &&
          Math.hypot(a.x - tx, a.y - ty) < a.radius + tr) {
        const age = a.duration - a.remaining;
        const interval = a.wind?.interval ?? tornadoRules.damageInterval;
        for (let at = a.damageAt ?? tornadoRules.areaHitInterval; at <= a.duration + 1e-8; at += interval)
          packets.push({ step: Math.max(1, ticks(at - age)), damage: tornadoDamage(target, a),
            phase: -1, born: 0, order: i });
        continue;
      }
      if (a.card === "freeze" && a.nativeStrikes && !a.struck && !target.dash &&
          a.team !== target.team && a.remaining > 0 && Math.hypot(a.x - tx, a.y - ty) < a.radius + tr) {
        packets.push({ step: 1, damage: freezeDamage(target, a.mirrorBoost), phase: -1,
          born: 0, order: i, bypassHidden: true });
        continue;
      }
      if (
        a.card === "poison" &&
        a.team !== target.team &&
        a.remaining > 0 &&
        Math.hypot(a.x - tx, a.y - ty) < a.radius + tr
      ) {
        if (a.stackingPoison) {
          const age = a.duration - a.remaining;
          const due = a.hitAt ?? poisonRules.areaHitInterval;
          const first = Math.max(1, ticks(due - age));
          let last = ticks(a.remaining);
          if (target.burrow?.phase === "hidden") {
            // A deploying Tesla can receive the status before burrowing.
            if (target.deploy <= 0) continue;
            const end = age + Math.min(last, ticks(target.deploy)) * COMBAT_STEP;
            const pulses = Math.floor((end - due + 1e-8) / poisonRules.areaHitInterval);
            last = ticks(due + pulses * poisonRules.areaHitInterval - age);
          }
          if (first > last) continue;
          let status = target.poison;
          while (status && status.source !== a.id) status = status.next;
          if (status) {
            if (!refreshed) refreshed = status;
            else (others ??= []).push(status);
          }
          stackPackets(target, packets, status, first, last, a.mirrorBoost);
          continue;
        }
        (clouds ??= []).push({
          remaining: a.remaining,
          duration: a.duration,
          hitAt: a.hitAt ?? 0,
        });
        const h = a.remaining + poison.buffDuration;
        if (h > horizon) horizon = h;
      }
    }
  }
  if (stacked) {
    for (let p = target.poison; p; p = p.next)
      if (p !== refreshed && !others?.includes(p)) stackPackets(target, packets, p);
  }
  if (packets.length > 1) packets.sort(damagePacketOrder);
  if (clouds === null && (!target.poison || stacked)) return packets;
  let hasStatus = target.poison !== undefined;
  let statusRemaining = target.poison ? target.poison.remaining : 0;
  let statusElapsed = target.poison ? target.poison.elapsed : 0;
  let deploy = target.deploy;
  const maxStep = Math.ceil((horizon + COMBAT_STEP) / COMBAT_STEP);
  const tickDmg = poisonTickDamage(target, false);
  const retained = !!target.nativeRetainedPoison;
  const banditDash = !!target.nativeBanditDash;
  const hiddenPhase = target.burrow?.phase === "hidden";
  for (let step = 1; step <= maxStep; step++) {
    if (clouds !== null) {
      for (let i = 0; i < clouds.length; i++) {
        const cloud = clouds[i];
        if (cloud.remaining <= 0) continue;
        if (cloud.duration - cloud.remaining + 1e-8 >= cloud.hitAt) {
          cloud.hitAt += poison.areaHitInterval;
          if (!retained || deploy > 0 || !hiddenPhase) {
            if (!hasStatus) {
              hasStatus = true;
              statusElapsed = 0;
            }
            statusRemaining = poison.buffDuration;
          }
        }
        const rem = cloud.remaining - COMBAT_STEP;
        cloud.remaining = rem < 1e-8 ? 0 : rem;
      }
    }
    if (!hasStatus) {
      if (deploy > 0) deploy = advanceDeploy(target, deploy);
      continue;
    }
    statusRemaining = Math.max(0, statusRemaining - COMBAT_STEP);
    statusElapsed += COMBAT_STEP;
    if (statusElapsed + 1e-8 >= poison.damageInterval) {
      statusElapsed -= poison.damageInterval;
      const pkt: HealthPacket = {
        step,
        damage: tickDmg,
        phase: 0,
        born: 0,
        order: -1,
      };
      if (retained) pkt.bypassHidden = true;
      if (banditDash) pkt.bypassDash = true;
      packets.push(pkt);
    }
    if (statusRemaining < 1e-8) hasStatus = false;
    if (deploy > 0) deploy = advanceDeploy(target, deploy);
  }
  return packets;
}

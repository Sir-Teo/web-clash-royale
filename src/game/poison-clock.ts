import cloud from "./apk-cloud-settings.json" with { type: "json" };
import archived from "./poison-data.json" with { type: "json" };
import type { AreaEffect, Entity } from "./battle-core";
import { COMBAT_STEP, POISON_RULES } from "./match-pacing";

export interface PoisonStatus {
  remaining: number;
  elapsed: number;
  source?: number;
  mirrorBoost?: true;
  next?: PoisonStatus;
}

export const poisonRules = {
  ...cloud.poison,
  ...cloud.cards.poison,
  damageInterval: cloud.cards.poison.interval,
};
export const poisonForRules = (version: number) =>
  version >= POISON_RULES ? poisonRules : archived;

// Rules 83 sample on reaching the deadline. Older recordings applied their
// first contact at the start of tick one and shared a single status clock.
export function poisonPulse(area: AreaEffect, age: number): boolean {
  const rules = area.stackingPoison ? poisonRules : archived;
  const first = area.stackingPoison ? rules.areaHitInterval : 0;
  const due = area.hitAt ?? first;
  if (age + (area.stackingPoison ? COMBAT_STEP : 0) + 1e-8 < due) return false;
  area.hitAt = due + rules.areaHitInterval;
  return true;
}

type Carrier = Pick<Entity, "poison">;
export function applyPoison(body: Carrier, area: AreaEffect) {
  const source = area.stackingPoison ? area.id : undefined;
  const remaining = area.stackingPoison ? poisonRules.buffDuration : archived.buffDuration;
  let last: PoisonStatus | undefined;
  for (let p = body.poison; p; p = p.next) {
    if (p.source === source) {
      p.remaining = remaining;
      return;
    }
    last = p;
  }
  const status: PoisonStatus = { remaining, elapsed: 0 };
  if (source !== undefined) status.source = source;
  if (area.mirrorBoost) status.mirrorBoost = true;
  if (last) last.next = status;
  else body.poison = status;
}

// Retain packet order across expiry. A shield can break on a normal hit
// just before a boosted one reaches the body. Reuse the caller's scratch.
export function advancePoison(body: Carrier, levels: boolean[]) {
  let hits = 0;
  let previous: PoisonStatus | undefined;
  for (let p = body.poison; p; p = p.next) {
    p.remaining -= COMBAT_STEP;
    p.elapsed += COMBAT_STEP;
    const interval = p.source !== undefined ? poisonRules.damageInterval : archived.damageInterval;
    if (p.elapsed + 1e-8 >= interval) {
      p.elapsed -= interval;
      levels[hits++] = !!p.mirrorBoost;
    }
    if (p.remaining < 1e-8) {
      if (!previous) body.poison = p.next;
      else if (p.next) previous.next = p.next;
      else delete previous.next;
    } else previous = p;
  }
  return hits;
}

// The damage clocks stack. Movement uses one slowdown while any cast remains.
export function poisonSlowRemaining(body: Carrier) {
  let left = 0;
  for (let p = body.poison; p; p = p.next)
    if (p.source !== undefined && p.remaining > left) left = p.remaining;
  return left;
}

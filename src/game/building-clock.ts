import type { Entity } from "./battle-core";
import { COMBAT_STEP } from "./match-pacing";

type Clock = Pick<Entity, "decayStep" | "lifetime" | "maxHp">;

// A positive residue after 30 or 105 ticks used to cost an extra frame.
// Only buildings with a resolved decay step use the corrected boundaries.
export function advanceDeploy(body: Clock, remaining: number) {
  const next = remaining - COMBAT_STEP;
  return body.decayStep !== undefined && next < 1e-8 ? 0 : next;
}

export function decayDamage(body: Clock, hp: number) {
  const step = body.decayStep;
  if (step === undefined) return (body.maxHp / body.lifetime!) * COMBAT_STEP;
  return hp > step && hp - step < 1e-8 ? hp : step;
}

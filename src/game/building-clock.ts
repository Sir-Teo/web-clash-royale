import type { Entity } from "./battle-core";
import { CLONE_RULES, COMBAT_STEP, CURRENT_RULES, DEPLOY_CLOCK_RULES } from "./match-pacing";

type Clock = Pick<Entity, "clone" | "decayStep" | "lifetime" | "maxHp">;

// A positive residue can cost a full combat tick. Preserve older replay clocks.
export function advanceDeploy(body: Clock, remaining: number, version = CURRENT_RULES) {
  const next = remaining - COMBAT_STEP;
  if (next >= 1e-8) return next;
  if (version >= DEPLOY_CLOCK_RULES || body.decayStep !== undefined ||
      (body.clone && version >= CLONE_RULES)) return 0;
  return next;
}

export function decayDamage(body: Clock, hp: number) {
  const step = body.decayStep;
  if (step === undefined) return (body.maxHp / body.lifetime!) * COMBAT_STEP;
  return hp > step && hp - step < 1e-8 ? hp : step;
}

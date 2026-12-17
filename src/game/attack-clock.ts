import wizards from "./apk-wizard-settings.json" with { type: "json" };
import { CURRENT_RULES, RAGE_RULES, WIZARD_RULES } from "./match-pacing";
import bottle from "./apk-rage-settings.json" with { type: "json" };
import type { Entity } from "./engine";
import clock from "./attack-clock-data.json" with { type: "json" };
import rage from "./rage-data.json" with { type: "json" };
import iceWizard from "./ice-wizard-data.json" with { type: "json" };

// The two independent native captures agree for both Infernos and all
// ordinary attackers. Resample once, outside the battle and forecast loops.
const { normal, slow, rage: boosted, both } = clock.deltasMs;
const archivedRates = [normal, slow, boosted, both].map(delta => delta / clock.stepMs);
// Apply each multiplier in the native 50 ms domain, truncating after each.
const fast = Math.trunc(normal * bottle.speedMultiplier);
const rates = [normal, slow, fast, Math.trunc(fast * iceWizard.hitSpeedMultiplier)]
  .map(delta => delta / clock.stepMs);
const coldRates = [normal, Math.trunc(normal * wizards.slowMultiplier),
  fast, Math.trunc(fast * wizards.slowMultiplier)].map(delta => delta / clock.stepMs);
export function nativeAttackRate(raged: boolean, slowed: boolean, version = CURRENT_RULES) {
  const table = version >= WIZARD_RULES ? coldRates : version >= RAGE_RULES ? rates : archivedRates;
  return table[(raged ? 2 : 0) + (slowed ? 1 : 0)];
}

/** Resample the shared native integer update; older bodies retain their exact
 * decimal multiplication order. Movement and deployment use separate clocks. */
export function attackClockRate(
  body: Pick<Entity, "nativeAttackClock">,
  raged: boolean,
  slowed: boolean,
  version = CURRENT_RULES,
) {
  if (!body.nativeAttackClock)
    return (
      (raged ? rage.hitSpeedMultiplier : 1) *
      (slowed ? iceWizard.hitSpeedMultiplier : 1)
    );
  return nativeAttackRate(raged, slowed, version);
}

/** Historical forecasts multiplied step, Rage and slow from left to right. */
export function attackClockDelta(
  body: Pick<Entity, "nativeAttackClock">,
  step: number,
  raged: boolean,
  slowed: boolean,
  version = CURRENT_RULES,
) {
  return body.nativeAttackClock
    ? step * nativeAttackRate(raged, slowed, version)
    : step *
        (raged ? rage.hitSpeedMultiplier : 1) *
        (slowed ? iceWizard.hitSpeedMultiplier : 1);
}

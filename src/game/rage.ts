import wizards from "./apk-wizard-settings.json" with { type: "json" };
import type { AreaEffect, Projectile } from "./engine";
import iceWizard from "./ice-wizard-data.json" with { type: "json" };
import { impactSteps } from "./projectile-impacts";
import { COMBAT_STEP, CURRENT_RULES, RAGE_RULES, WIZARD_RULES } from "./match-pacing";
import current from "./apk-rage-settings.json" with { type: "json" };
import archived from "./rage-data.json" with { type: "json" };

// Summons use a continuous clock. Keep step * Rage * slow in this order
// for replay precision, independently of the integer attack clock.
function profile(source: typeof current | typeof archived, speed: number, slow = iceWizard.spawnSpeedMultiplier) {
  const boosted = COMBAT_STEP * speed;
  const both = boosted * slow, slowedStep = COMBAT_STEP * slow;
  return {
    ...source,
    slowMultiplier: slow,
    spawnStep(raged: boolean, slowed: boolean) {
      return raged ? (slowed ? both : boosted) : (slowed ? slowedStep : COMBAT_STEP);
    },
  };
}
const prior = profile(current, current.speedMultiplier);
const live = profile(current, current.speedMultiplier, wizards.slowMultiplier);
const legacy = profile(archived, archived.spawnSpeedMultiplier);
export function rageForRules(version = CURRENT_RULES) {
  return version >= WIZARD_RULES ? live : version >= RAGE_RULES ? prior : legacy;
}

// A bottle lands after the area phase. A negative initial age delays its
// first pulse until the next step without allocating a separate event queue.
export function withPendingRage(areas: readonly AreaEffect[], shots: readonly Projectile[]) {
  let result: AreaEffect[] | undefined;
  for (const p of shots) {
    if (p.style !== "rage-bottle" || p.remaining <= 0 || p.damage <= 0) continue;
    const duration = p.source ? current.durations.lumberjack : current.durations.rage;
    (result ??= [...areas]).push({
      id: p.id, team: p.team, card: "rage", x: p.tx, y: p.ty, radius: p.splash,
      duration, remaining: duration + impactSteps(p.remaining) * COMBAT_STEP,
      rageAffectsStructures: true,
    });
  }
  return result ?? areas;
}

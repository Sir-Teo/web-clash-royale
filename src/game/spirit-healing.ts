import { COMBAT_STEP } from "./match-pacing";
import type { AreaEffect } from "./battle-core";
import spirit from "./apk-spirit-settings.json" with { type: "json" };

export const spiritHealing = spirit.healing;

// Keep the deadline on the original clock. Quarter seconds alternate between
// eight and seven simulation ticks, with the last pulse on the expiry step.
export function spiritPulseDue(area: AreaEffect, age: number) {
  const next = area.hitAt ?? spiritHealing.interval;
  if (age + COMBAT_STEP + 1e-8 < next) return false;
  area.hitAt = next + spiritHealing.interval;
  return true;
}

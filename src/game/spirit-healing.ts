import { mirrorAmount } from "./mirror";
import { COMBAT_STEP } from "./match-pacing";
import type { AreaEffect } from "./battle-core";
import spirit from "./apk-spirit-settings.json" with { type: "json" };

export const spiritHealing = spirit.healing;
export const spiritPulses = spiritHealing.duration / spiritHealing.interval;

// Ranked shots carry the source's value past its death. Older recordings
// and tournament battles only need the original Mirror flag.
export function spiritPulseAmount(area: AreaEffect) {
  return area.healPerPulse ?? mirrorAmount(spiritHealing.amount, area.mirrorBoost);
}

// Keep the deadline on the original clock. Quarter seconds alternate between
// eight and seven simulation ticks, with the last pulse on the expiry step.
export function spiritPulseDue(area: AreaEffect, age: number) {
  const next = area.hitAt ?? spiritHealing.interval;
  if (age + COMBAT_STEP + 1e-8 < next) return false;
  area.hitAt = next + spiritHealing.interval;
  return true;
}

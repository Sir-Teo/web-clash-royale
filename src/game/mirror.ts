import arena from "./apk-card-settings.json" with { type: "json" };
import mirror from "./apk-mirror-settings.json" with { type: "json" };
import { MIRROR_RULES } from "./match-pacing";

export const baseLevel = String(arena.level);
export const copiedLevel = String(mirror.level);

// Every package body uses integer Common stats. At 256% the floor is
// injective. Recover the exact source integer before scaling a single hit,
// never a volley total, a reduced Crown hit, or an already boosted value.
export function mirrorAmount(amount: number, boosted: boolean | undefined) {
  if (!boosted) return amount;
  const base = Math.ceil(amount * 100 / arena.commonPercent);
  return Math.floor(base * mirror.powerPercent / 100);
}

export const mirrorBoost = (played: string, version: number) =>
  played === "mirror" && version >= MIRROR_RULES;

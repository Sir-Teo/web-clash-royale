import arena from "./apk-card-settings.json" with { type: "json" };
import mirror from "./apk-mirror-settings.json" with { type: "json" };
import { MIRROR_RULES } from "./match-pacing";

export const baseLevel = String(arena.level);
export const copiedLevel = String(mirror.level);
export const copyLevel = (level: number) => level + mirror.offset;

// A copied hit arrives at the tournament Mirror level. Recover its source
// stat where possible. Reduced Crown damage can already have been rounded.
export function copiedAmount(hit: number, level: number) {
  const power = mirror.power[level - 1];
  const base = Math.ceil(hit * 100 / mirror.powerPercent);
  return Math.floor(base * mirror.powerPercent / 100) === hit
    ? Math.floor(base * power / 100)
    : Math.round(hit * power / mirror.powerPercent);
}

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

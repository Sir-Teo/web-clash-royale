import expanded from "./apk-unit-audio.json" with { type: "json" };
import sounds from "./apk-audio.json" with { type: "json" };
import { APK_CARD_RULES, CURRENT_RULES, FURNACE_RULES, SPIRIT_RULES, SQUAD_RULES } from "./match-pacing";

const ui = sounds["ui-battle-general"];
export const handSounds = {
  select: ui.select[0],
  unaffordable: ui.unaffordable[0],
  invalid: "bad_drop_03",
};

/** Score cues are ordered by total crowns, not random variants. */
export function crownSound(total: number, version = CURRENT_RULES) {
  if (total === 1 && version < APK_CARD_RULES) return "1st_crown_01";
  return ui.crown[Math.min(total, 3) - 1];
}

type Samples = Readonly<Partial<Record<string, readonly string[]>>>;

export function packageSamples(card: string, version: number): Samples | undefined {
  if (Object.hasOwn(expanded, card)) return expanded[card as keyof typeof expanded];
  if (card === "three-musketeers" && version >= SQUAD_RULES) return sounds["three-musketeers"];
  if (card === "furnace" && version >= FURNACE_RULES) return sounds.furnace;
  if (card === "heal" && version >= SPIRIT_RULES) return sounds.heal;
}

// Browser mix. Choose a variant from the event seed without touching simulation RNG.
export function packageCue(card: string, phase: string, files: readonly string[], seed: number) {
  const index = (Math.imul(seed ^ (seed >>> 16), 0x7feb352d) >>> 0) % files.length;
  return {
    group: card + "-" + phase, file: files[index], delay: 0, volume: 0.35,
    pitch: 1, maximum: card === "three-musketeers" && phase === "spawn" ? 1 : 3, repeat: 0,
  };
}

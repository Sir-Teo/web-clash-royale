import sounds from "./apk-audio.json" with { type: "json" };
import { FURNACE_RULES, SPIRIT_RULES, SQUAD_RULES } from "./match-pacing";

type Samples = Readonly<Partial<Record<string, readonly string[]>>>;

export function packageSamples(card: string, version: number): Samples | undefined {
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

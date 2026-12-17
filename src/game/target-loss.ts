import type { CombatTraits } from "./combat";
import source from "./target-loss-data.json" with { type: "json" };
export type TargetLossMode = "point" | "self";
/** Eligibility is bound to source self-center/primary-Homing and native requests. */
const modes = source.modes as Partial<Record<string, TargetLossMode>>;
export function targetLossMode({ source: sourceName }: CombatTraits): TargetLossMode | undefined {
  return modes[sourceName];
}

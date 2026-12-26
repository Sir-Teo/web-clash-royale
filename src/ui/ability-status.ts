export interface AbilityStatus {
  phase: "cast" | "effect" | "cooldown" | "waiting";
  label: string;
  badge: string;
  fraction: number;
}

export function clock(
  phase: AbilityStatus["phase"],
  label: string,
  left: number,
  duration: number,
): AbilityStatus {
  const tenths = Math.max(1, Math.ceil(left * 10 - 1e-8));
  return {
    phase,
    label,
    badge: (tenths / 10).toFixed(1) + "s",
    fraction: Math.min(1, left / duration),
  };
}

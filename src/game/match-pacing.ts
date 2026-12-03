export type MatchPacing = "standard" | "friendly";

export const REGULATION_SECONDS = 180;
export const DOUBLE_ELIXIR_AT = REGULATION_SECONDS - 60;
export const TRIPLE_ELIXIR_AT = REGULATION_SECONDS + 60;

export function battleEndTime(pacing?: MatchPacing) {
  const overtime = pacing === "standard" ? 60 : pacing === "friendly" ? 180 : 120;
  return REGULATION_SECONDS + overtime;
}

export function validMatchPacing(pacing: unknown, mode: string, version: number) {
  return (
    pacing === undefined ||
    (version >= 59 &&
      mode === "classic" &&
      (pacing === "standard" || pacing === "friendly"))
  );
}

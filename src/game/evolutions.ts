import data from "./apk-evolutions.json" with { type: "json" };

export const firstForms: readonly Evolution[] = [
  "knight",
  "archers",
  "barbarians",
  "skeletons",
  "bats",
  "wizard",
  "valkyrie",
  "pekka",
] as const;
export type Evolution = keyof typeof data.cycles;
export const evolutions = Object.keys(data.cycles) as Evolution[];
export function isEvolution(id: unknown): id is Evolution {
  return evolutions.some((card) => card === id);
}
export { data as evo };

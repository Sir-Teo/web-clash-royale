import data from "./apk-evolutions.json" with { type: "json" };

export const evolutions = [
  "knight",
  "archers",
  "barbarians",
  "skeletons",
  "bats",
  "wizard",
  "valkyrie",
  "pekka",
] as const;
export type Evolution = (typeof evolutions)[number];
export function isEvolution(id: unknown): id is Evolution {
  return evolutions.some((card) => card === id);
}
export { data as evo };

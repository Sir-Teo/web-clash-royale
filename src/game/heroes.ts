import heroes from "./apk-heroes.json" with { type: "json" };
export { heroes };
export type Hero = keyof typeof heroes;
export function isHero(id: unknown): id is Hero {
  return typeof id === "string" && Object.hasOwn(heroes, id);
}

import { mirrorAmount } from "./mirror";
import strike from "./apk-strike-settings.json" with { type: "json" };
import type { Entity, AreaEffect } from "./engine";

export function freezeCastComplete(area: AreaEffect): boolean {
  return area.freezeOnCast === true && area.struck !== undefined;
}

export function freezeTargetWasHit(area: AreaEffect, id: number): boolean | undefined {
  return area.freezeOnCast ? area.struck?.includes(id) : undefined;
}

export const freezeDamage = (target: Pick<Entity, "kind">, boosted = false) =>
  mirrorAmount(target.kind === "tower" ? strike.freeze.towerDamage : strike.cards.freeze.damage, boosted);

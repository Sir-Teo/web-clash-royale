import type { AreaEffect } from "./engine";

export function freezeCastComplete(area: AreaEffect): boolean {
  return area.freezeOnCast === true && area.struck !== undefined;
}

export function freezeTargetWasHit(area: AreaEffect, id: number): boolean | undefined {
  return area.freezeOnCast ? area.struck?.includes(id) : undefined;
}

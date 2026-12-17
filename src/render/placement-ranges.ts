import { cardsForRules, type CardId } from "../game/cards";
import { deploymentRadius, mortarMinimum } from "../game/deployment";
import {
  attackReach,
  minimumAttackDistance,
  NATIVE_RANGE_RADIUS_FACTOR,
} from "../game/attack-range";

/** A target's body may overlap the building's outer/inner boundary. */
export function placementRanges(id: CardId, version: number) {
  const card = cardsForRules(version)[id];
  let outer = card.radius ?? (card.kind === "building" ? card.range : 0.8);
  let inner = id === "mortar" ? mortarMinimum(version) : 0;
  if (card.kind === "building") {
    const body = {
      range: card.range,
      radius: deploymentRadius(id, version),
      rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
      minimumRange: inner,
    };
    if (version >= 24 && card.radius === undefined && card.range > 0)
      outer = attackReach(body, { radius: 0 });
    if (version >= 26 && inner > 0)
      inner = minimumAttackDistance(body, { radius: 0 });
  }
  return { outer, inner };
}

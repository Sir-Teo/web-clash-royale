import type { Entity } from "./engine";
import { CURRENT_RULES, RIVER_JUMP_RULES } from "./match-pacing";
import motion from "./apk-movement-settings.json" with { type: "json" };

export const NORTH_BANK = 14.8;
export const SOUTH_BANK = 17.2;
export const BRIDGE_HALF_WIDTH = 0.95;
export const bridgeCenter = (x: number) => x < 9 ? 4 : 14;
export const onBridge = (x: number) => Math.abs(x - bridgeCenter(x)) <= BRIDGE_HALF_WIDTH;
export const overWater = (x: number, y: number) =>
  y > NORTH_BANK && y < SOUTH_BANK && !onBridge(x);

export const riverJump = motion.jump;
export function canJumpRiver(card: Entity["card"], version = CURRENT_RULES) {
  return card === "hog-rider" ||
    (version >= RIVER_JUMP_RULES && (card === "prince" || card === "dark-prince"));
}

/** Shared approach policy for actual movement and straight-line interception. */
export function needsBridge(
  body: Pick<Entity, "card" | "air" | "y">, targetY: number, version = CURRENT_RULES,
) {
  if (body.air) return false;
  const y = body.y;
  return ((y < NORTH_BANK && targetY > 16) ||
    (y > SOUTH_BANK && targetY < 16) ||
    (y >= NORTH_BANK && y <= SOUTH_BANK)) && !canJumpRiver(body.card, version);
}

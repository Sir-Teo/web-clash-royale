import { advanceMovement } from "./movement";
import { COMBAT_STEP, ELIXIR_EPSILON, MAX_ELIXIR } from "./match-pacing";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { cardsForRules, type CardId } from "./cards";
import {
  deployedBody,
  deploymentPositions,
  deploymentRadius,
  deploymentTime,
} from "./deployment";
import { deploymentYBounds } from "./placement-bounds";
import { attackReach, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { approachingBuildingThreat } from "./building-investment";
import { freezeCastComplete } from "./freeze";

export const isArmyCard = (card: CardId) =>
  card === "golem" || card === "lava-hound" || card === "three-musketeers";
interface ArmyContext {
  team: Team;
  rulesVersion: number;
  cards: readonly { id: CardId; played: CardId; cost: number | null }[];
  remaining: number;
  elixir: number;
  elixirRate: number;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (card: CardId, point: Point) => boolean;
}
export interface ArmyPlan {
  id: CardId;
  point: Point;
  target: number;
  requiredElixir: number;
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const ARMY_ROWS = [9, 11.5, 6.5, 13.5] as const;

// A delayed splash may land after the formation has begun walking. Reject
// distant shots cheaply before tracing the same bridge path as the engine.
function exposedToShot(pos: Point, p: Projectile, radius: number, ready: number,
  card: CardId, air: boolean, speed: number, crown: Point, reach: number) {
  const limit = p.splash + radius;
  const dx = pos.x - p.tx, dy = pos.y - p.ty;
  const d2 = dx * dx + dy * dy;
  if (d2 <= limit * limit * (1 + 1e-12) && Math.hypot(dx, dy) <= limit) return true;
  const seconds = (p.delay ?? 0) + p.remaining - ready;
  if (seconds <= 0 || p.homing || !speed || d2 > (limit + speed * (seconds + COMBAT_STEP)) ** 2)
    return false;
  const body = { x: pos.x, y: pos.y, card, air, speed, move: 0 };
  // Fixed-aim spell flights last only a few seconds. Bound malformed inputs.
  const ticks = Math.min(180, Math.ceil(seconds / COMBAT_STEP));
  for (let i = 0; i < ticks; i++) {
    if ((body.x - crown.x) ** 2 + (body.y - crown.y) ** 2 <= reach * reach) break;
    advanceMovement(body, crown);
  }
  return (body.x - p.tx) ** 2 + (body.y - p.ty) ** 2 <= limit * limit;
}

function isArmyAreaHazard(card: AreaEffect["card"], air: boolean): boolean {
  return (
    card === "freeze" ||
    card === "poison" ||
    card === "lightning" ||
    card === "tornado" ||
    card === "ice-golem" ||
    (!air && card === "graveyard")
  );
}

/** Save for a costly push instead of endlessly cycling its cheaper support. */
export function armyPlan(context: ArmyContext): ArmyPlan | undefined {
  const { cards, team, entities, projectiles, areas, rulesVersion } = context;
  let hasArmy = false;
  for (let i = 0; i < cards.length; i++) {
    if (isArmyCard(cards[i].played)) {
      hasArmy = true;
      break;
    }
  }
  if (!hasArmy) return;
  if (approachingBuildingThreat(team, entities)) return;
  const princesses: Entity[] = [];
  let enemyKing: Entity | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.team !== team && e.kind === "tower" && e.hp > 0) {
      if (e.king) enemyKing = e;
      else princesses.push(e);
    }
  }
  const targets = princesses.length
    ? princesses
    : enemyKing
      ? [enemyKing]
      : [];
  if (targets.length === 2 && targets[1].hp < targets[0].hp) {
    const tmp = targets[0];
    targets[0] = targets[1];
    targets[1] = tmp;
  } else if (targets.length > 2) {
    targets.sort((a, b) => a.hp - b.hp);
  }
  const roster = cardsForRules(rulesVersion);
  const choices: (typeof cards)[number][] = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (!isArmyCard(card.played) || card.cost === null || card.cost > MAX_ELIXIR)
      continue;
    const unit = deployedBody(card.played, rulesVersion);
    let existing = 0;
    for (let j = 0; j < entities.length; j++) {
      const entity = entities[j];
      if (
        entity.team === team &&
        entity.card === unit &&
        entity.hp > 0 &&
        !entity.clone
      )
        existing++;
    }
    if (
      existing <
      (card.played === "three-musketeers" ? roster[card.played].count : 1)
    )
      choices.push(card);
  }
  if (choices.length > 1) choices.sort((a, b) => a.cost! - b.cost!);
  const isRed = team === "red";
  for (let ci = 0; ci < choices.length; ci++) {
    const choice = choices[ci];
    const requiredElixir = Math.min(MAX_ELIXIR, choice.cost! + 2);
    const missing = Math.max(0, requiredElixir - context.elixir - ELIXIR_EPSILON);
    const saving = missing > 0 ? missing / context.elixirRate : 0;
    const unit = deployedBody(choice.played, rulesVersion);
    const stats = roster[unit];
    const radius = deploymentRadius(unit, rulesVersion);
    const deploySec = deploymentTime(choice.played, rulesVersion);
    const fixedOverhead = deploySec + stats.interval + 3;
    const body = {
      range: stats.range,
      radius,
      rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    };
    for (let ti = 0; ti < targets.length; ti++) {
      const crown = targets[ti];
      const column = isRed ? crown.x : 18 - crown.x;
      const reach = attackReach(body, crown);
      let blocked = false;
      for (let ri = 0; ri < ARMY_ROWS.length; ri++) {
        // Only move a push up to the bridge to dodge a hazard. Never use
        // the extra row to bypass the normal funding and travel allowance.
        if (!blocked && ri === ARMY_ROWS.length - 1) break;
        const y = ARMY_ROWS[ri];
        const py = isRed ? y : 32 - y;
        for (let xi = 0; xi < 3; xi++) {
          const rawX =
            xi === 0 ? column : xi === 1 ? column - 2.5 : column + 2.5;
          const cx = rawX < 0.7 ? 0.7 : rawX > 17.3 ? 17.3 : rawX;
          const point = { x: isRed ? cx : 18 - cx, y: py };
          if (!context.legal(choice.played, point)) continue;
          const positions = deploymentPositions(
            choice.played,
            point,
            team,
            undefined,
            rulesVersion,
            undefined,
            deploymentYBounds(choice.played, entities, team, point.x, undefined, rulesVersion),
          );
          // One attack interval and three seconds for bridge/path overhead are a
          // conservative timing allowance, not a prediction of the whole fight.
          let approach = 0;
          for (let pi = 0; pi < positions.length; pi++) {
            const d = distance(positions[pi], crown) - reach;
            const t = d > 0 ? d / stats.speed : 0;
            if (t > approach) approach = t;
          }
          if (context.remaining < saving + fixedOverhead + approach) continue;
          let hazardous = false;
          for (let pi = 0; pi < positions.length && !hazardous; pi++) {
            const pos = positions[pi];
            for (let j = 0; j < projectiles.length; j++) {
              const p = projectiles[j];
              if (
                p.team !== team &&
                !p.decorative &&
                p.remaining > 0 &&
                p.splash > 0 &&
                (p.air || !stats.air) &&
                (p.damage > 0 || p.stun > 0)
              ) {
                if (exposedToShot(pos, p, radius, saving + deploySec, unit,
                    !!stats.air, stats.speed, crown, reach)) {
                  hazardous = true;
                  break;
                }
              }
            }
            if (hazardous) break;
            for (let j = 0; j < areas.length; j++) {
              const area = areas[j];
              if (
                area.team !== team &&
                area.remaining > 0 &&
                !freezeCastComplete(area) &&
                isArmyAreaHazard(area.card, !!stats.air)
              ) {
                const dx = pos.x - area.x;
                const dy = pos.y - area.y;
                const lim = area.radius + radius;
                if (
                  dx * dx + dy * dy <= lim * lim * (1 + 1e-12) &&
                  Math.hypot(dx, dy) <= lim
                ) {
                  hazardous = true;
                  break;
                }
              }
            }
          }
          if (hazardous) {
            blocked = true;
            continue;
          }
          // Nine-elixir Three Musketeers keep one, and a ten-elixir Mirror is
          // still payable. Other choices retain the usual two-elixir reserve.
          return {
            id: choice.id,
            point,
            target: crown.id,
            requiredElixir,
          };
        }
      }
    }
  }
}

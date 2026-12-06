import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { CARD_MAP, type CardId } from "./cards";
import {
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

const ARMY_ROWS = [9, 11.5, 6.5] as const;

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
  const choices: (typeof cards)[number][] = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (!isArmyCard(card.played) || card.cost === null || card.cost > 10)
      continue;
    const unit =
      card.played === "three-musketeers" ? "musketeer" : card.played;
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
      (card.played === "three-musketeers" ? CARD_MAP[card.played].count : 1)
    )
      choices.push(card);
  }
  if (choices.length > 1) choices.sort((a, b) => a.cost! - b.cost!);
  const isRed = team === "red";
  for (let ci = 0; ci < choices.length; ci++) {
    const choice = choices[ci];
    const requiredElixir = Math.min(10, choice.cost! + 2);
    const missing = Math.max(0, requiredElixir - context.elixir - 1e-6);
    const saving = missing > 0 ? missing / context.elixirRate : 0;
    const unit =
      choice.played === "three-musketeers" ? "musketeer" : choice.played;
    const stats = CARD_MAP[unit];
    const radius = deploymentRadius(unit);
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
      for (let ri = 0; ri < 3; ri++) {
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
            deploymentYBounds(choice.played, entities, team, point.x),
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
                const dx = pos.x - p.tx;
                const dy = pos.y - p.ty;
                const lim = p.splash + radius;
                if (
                  dx * dx + dy * dy <= lim * lim * (1 + 1e-12) &&
                  Math.hypot(dx, dy) <= lim
                ) {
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
          if (hazardous) continue;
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

import type { Entity, Team } from "./engine";

const distance = (a: Entity, b: Entity) => Math.hypot(a.x - b.x, a.y - b.y);

/** Visible troop pressure on living Crown Towers, without simulation or RNG. */
export function defensiveThreats(
  team: Team,
  entities: readonly Entity[],
): Entity[] {
  const towers = entities.filter(
    (e) => e.team === team && e.kind === "tower" && e.hp > 0,
  );
  const arrival = (e: Entity, tower: Entity) => {
    const gap = Math.max(
      0,
      distance(e, tower) - e.range - e.radius - tower.radius,
    );
    return (
      Math.max(0, e.deploy) +
      Math.max(0, e.stun) +
      (gap === 0 ? 0 : gap / Math.max(0.1, e.speed))
    );
  };
  const threats: {
    entity: Entity;
    score: number;
    target: number | undefined;
    lethalKing: boolean;
    lethalTower: boolean;
    pressure: number;
  }[] = [];
  for (const entity of entities) {
    if (
      entity.team === team ||
      entity.kind !== "troop" ||
      entity.hp <= 0 ||
      !(team === "red" ? entity.y < 15 : entity.y > 17)
    )
      continue;
    let target: Entity | undefined;
    let eta = Infinity;
    for (const tower of towers) {
      const candidate = arrival(entity, tower);
      if (tower.id === entity.target) {
        target = tower;
        eta = candidate;
        break;
      }
      if (!target || (candidate - eta || tower.id - target.id) < 0) {
        target = tower;
        eta = candidate;
      }
    }
    let score = 0;
    let lethalKing = false,
      lethalTower = false;
    if (target) {
      const dps = entity.damage / Math.max(0.1, entity.interval);
      const occupied =
        entity.target === null || entity.target === target.id
          ? undefined
          : entities.find(
              (e) =>
                e.id === entity.target &&
                e.team === team &&
                e.kind !== "tower" &&
                e.hp > 0,
            );
      // An attacker already fighting a defender must first finish that fight.
      if (occupied) eta += Math.min(6, occupied.hp / Math.max(1, dps));
      const health = Math.sqrt(
        Math.max(0, Math.min(1, entity.hp / entity.maxHp)),
      );
      const vulnerability =
        1 + 2 * (1 - Math.max(0, Math.min(1, target.hp / target.maxHp)));
      score =
        (dps * health * vulnerability * (target.king ? 1.5 : 1)) /
        (1 + eta / 2);
      if (eta < 1 && target.hp <= entity.damage) {
        lethalKing = !!target.king;
        lethalTower = !target.king;
      }
    }
    threats.push({
      entity,
      score,
      target: target?.id,
      lethalKing,
      lethalTower,
      pressure: 0,
    });
  }
  for (const threat of threats) {
    let pressure = 0,
      urgency = 0;
    for (const neighbor of threats) {
      if (threat.target === undefined || neighbor.target !== threat.target)
        continue;
      // Local support fades to zero at three tiles. This is not a chain
      // joining every attacker in a lane into one distant push.
      const dx = threat.entity.x - neighbor.entity.x;
      const dy = threat.entity.y - neighbor.entity.y;
      if (Math.abs(dx) >= 3 || Math.abs(dy) >= 3) continue;
      const weight = Math.max(0, 1 - Math.hypot(dx, dy) / 3);
      pressure += neighbor.score * weight;
      // Losing the same Princess Tower is one emergency, not one per body.
      if (neighbor.lethalTower) urgency = Math.max(urgency, 500 * weight);
    }
    threat.pressure = pressure + urgency;
  }
  return threats
    .sort(
      (a, b) =>
        Number(b.lethalKing) - Number(a.lethalKing) ||
        b.pressure - a.pressure ||
        b.score - a.score ||
        (team === "red" ? a.entity.y - b.entity.y : b.entity.y - a.entity.y) ||
        a.entity.id - b.entity.id,
    )
    .map(({ entity }) => entity);
}

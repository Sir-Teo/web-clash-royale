import { areaSpellTarget, isAreaSpell } from "./area-spell-targeting";
import { damageSpellTarget, isDamageSpell, type SpellTarget } from "./spell-targeting";
import { defensiveThreats } from "./defensive-threats";
import { buildingLureTarget } from "./building-lure";
import { collectorTarget } from "./collector-targeting";
import { spawnerPlan } from "./spawner-targeting";
import { siegePlan, isSiegeCard } from "./siege-targeting";
import { minerTarget } from "./miner-targeting";
import { barrelTarget } from "./barrel-targeting";
import { graveyardPlan } from "./graveyard-targeting";
import { armyPlan, isArmyCard } from "./army-targeting";
import { meleeInterceptTarget } from "./melee-intercept";
import { minerInterceptTarget } from "./miner-intercept";
import { finishesKingBefore } from "./king-spell-race";
import { createKingDefense } from "./king-defense";
import { launchedKingDeadline } from "./king-damage";
import { createMatchFinisher, MATCH_DAMAGE_HORIZON } from "./match-finisher";
import { REGULATION_SECONDS } from "./match-pacing";
import { hasFriendlyLightning } from "./lightning-followup";
import { CARD_MAP, type CardId } from "./cards";
import type { Battle, Point } from "./battle-core";

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** Run one red-team AI decision tick against a battle instance. */
export function thinkAI(battle: Battle) {
  const p = battle.players.red;
  const hand = p.hand.map((id, slot) => ({
    id,
    slot,
    played: battle.cardForPlay("red", id) ?? id,
    cost: battle.cardCost("red", id),
    c: CARD_MAP[battle.cardForPlay("red", id) ?? id],
  }));
  const affordable = hand.filter((v) => v.cost !== null && v.cost <= p.elixir + 1e-6);
  if (!affordable.length) return;
  const kingDeadline = affordable.some(
    (a) => isDamageSpell(a.played) || a.played === "poison",
  )
    ? launchedKingDeadline("red", battle.entities, battle.projectiles, battle.areas)
    : Infinity;
  const finisher =
    (battle.time >= REGULATION_SECONDS ||
      battle.remaining <= MATCH_DAMAGE_HORIZON ||
      hasFriendlyLightning("red", battle.areas)) &&
    affordable.some(
      (a) =>
        isDamageSpell(a.played) ||
        a.played === "poison" ||
        a.played === "freeze" ||
        a.played === "tornado",
    )
      ? createMatchFinisher(
          "red",
          battle.entities,
          battle.projectiles,
          battle.areas,
          { blue: battle.players.blue.crowns, red: battle.players.red.crowns },
          battle.remaining,
          battle.time >= REGULATION_SECONDS,
          !battle.pacing,
        )
      : undefined;
  const kingDefense = affordable.some(
    (a) => a.played === "freeze" || a.played === "tornado",
  )
    ? createKingDefense(
        "red",
        battle.entities,
        battle.projectiles,
        battle.areas,
        finisher?.baseline?.step,
        battle.rulesVersion,
      )
    : undefined;
  const spellTargets = new Map<CardId, SpellTarget | undefined>(
    affordable
      .filter((a) => a.c.kind === "spell")
      .map((a) => [
        a.id,
        isDamageSpell(a.played)
          ? damageSpellTarget(
              a.played,
              "red",
              battle.entities,
              battle.projectiles,
              battle.areas,
              a.cost ?? a.c.cost,
              kingDeadline,
              finisher,
              battle.rulesVersion,
            )
          : areaSpellTarget(
              a.played,
              "red",
              battle.entities,
              battle.areas,
              battle.projectiles,
              a.cost ?? a.c.cost,
              kingDeadline,
              finisher,
              kingDefense,
            ),
      ]),
  );
  const protection = affordable
    .filter((a) => a.played === "freeze" || a.played === "tornado")
    .map((a) => spellTargets.get(a.id))
    .filter((target): target is SpellTarget => !!target?.protectsKing)
    .sort((a, b) => b.score - a.score)[0];
  if (protection) {
    // A lethal hit can still lose the match when its flight ends too late.
    // Compare the known pending attack only when an affordable defense exists.
    const deadline = protection.kingThreatStep ?? Infinity;
    for (const a of affordable) {
      const target = spellTargets.get(a.id);
      const king =
        target?.lethalTower === undefined
          ? undefined
          : battle.entities.find((e) => e.id === target.lethalTower && e.king);
      if (
        target &&
        (target.matchDecisionStep !== undefined
          ? target.matchDecisionStep >= deadline
          : king &&
            !finishesKingBefore(
              a.played,
              "red",
              king,
              target,
              battle.projectiles,
              battle.areas,
              deadline,
              battle.entities,
            ))
      )
        spellTargets.set(a.id, {
          ...target,
          score: Math.min(target.score, protection.score - 1),
        });
    }
  }
  // Preserve the baseline policy for additional archive spells until they
  // have dedicated targeting heuristics. Mirror uses its resolved card.
  const optimizedSpell = (id: CardId) => isDamageSpell(id) || isAreaSpell(id);
  const hasSpellTarget = [...spellTargets.values()].some(Boolean);
  const threats = defensiveThreats("red", battle.entities);
  let threat = threats[0];
  let buildingLures = new Map<CardId, Point | undefined>();
  for (const enemy of threats) {
    const lures = new Map(
      affordable
        .filter((a) => a.c.kind === "building" && a.played !== "elixir-collector")
        .map((a) => [
          a.id,
          buildingLureTarget(
            a.played,
            "red",
            enemy,
            battle.entities,
            (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
          ),
        ]),
    );
    if (enemy === threat) buildingLures = lures;
    // Preserve useful spell choices and pressure order. Without a spell or
    // an affordable air response, defend the next supported push instead.
    if (
      hasSpellTarget ||
      affordable.some(
        (a) =>
          a.c.kind !== "spell" &&
          a.played !== "elixir-collector" &&
          !a.c.buildingsOnly &&
          (!enemy.air || a.c.hitsAir),
      ) ||
      [...lures.values()].some(Boolean)
    ) {
      threat = enemy;
      buildingLures = lures;
      break;
    }
  }
  if (!threat && p.elixir < 6 && battle.mode !== "training" && !hasSpellTarget)
    return;
  const reinforcement = !threat
    ? spawnerPlan({
        team: "red",
        cards: hand,
        remaining: battle.remaining,
        overtime: battle.time >= REGULATION_SECONDS,
        entities: battle.entities,
        projectiles: battle.projectiles,
        areas: battle.areas,
        legal: (card, point) => battle.canPlace("red", card, point.x, point.y).ok,
      })
    : undefined;
  const currentPlacementPolicy = battle.rulesVersion >= 56;
  const siege =
    !threat && currentPlacementPolicy
      ? siegePlan({
          team: "red",
          cards: hand,
          remaining: battle.remaining,
          overtime: battle.time >= REGULATION_SECONDS,
          entities: battle.entities,
          projectiles: battle.projectiles,
          areas: battle.areas,
          legal: (card, point) =>
            battle.canPlace("red", card, point.x, point.y).ok,
        })
      : undefined;
  const graveyardPressure =
    !threat && currentPlacementPolicy
      ? graveyardPlan({
          team: "red",
          cards: hand,
          remaining: battle.remaining,
          entities: battle.entities,
          projectiles: battle.projectiles,
          areas: battle.areas,
          legal: (card, point) =>
            battle.canPlace("red", card, point.x, point.y).ok,
        })
      : undefined;
  const army =
    !threat && currentPlacementPolicy
      ? armyPlan({
          team: "red",
          rulesVersion: battle.rulesVersion,
          cards: hand,
          remaining: battle.remaining,
          elixir: p.elixir,
          elixirRate: battle.multiplier / 2.8,
          entities: battle.entities,
          projectiles: battle.projectiles,
          areas: battle.areas,
          legal: (card, point) =>
            battle.canPlace("red", card, point.x, point.y).ok,
        })
      : undefined;
  const pressurePlan = [reinforcement, siege, graveyardPressure, army]
    .filter((plan) => plan !== undefined)
    .sort((a, b) => a.requiredElixir - b.requiredElixir)[0];
  const collectors = new Map(
    affordable
      .filter((a) => a.played === "elixir-collector")
      .map((a) => [
        a.id,
        collectorTarget({
          team: "red",
          elixir: p.elixir,
          cost: a.cost!,
          remaining: battle.remaining,
          overtime: battle.time >= REGULATION_SECONDS,
          entities: battle.entities,
          projectiles: battle.projectiles,
          areas: battle.areas,
          legal: (point) =>
            battle.canPlace("red", a.played, point.x, point.y).ok,
        }),
      ]),
  );
  const miners = new Map(
    !threat && currentPlacementPolicy
      ? affordable
          .filter((a) => a.played === "miner")
          .map(
            (a) =>
              [
                a.id,
                minerTarget({
                  team: "red",
                  elixir: p.elixir,
                  cost: a.cost!,
                  remaining: battle.remaining,
                  entities: battle.entities,
                  projectiles: battle.projectiles,
                  areas: battle.areas,
                  legal: (point) =>
                    battle.canPlace("red", a.played, point.x, point.y).ok,
                }),
              ] as const,
          )
      : [],
  );
  const barrels = new Map(
    !threat && currentPlacementPolicy
      ? affordable
          .filter((a) => a.played === "goblin-barrel")
          .map(
            (a) =>
              [
                a.id,
                barrelTarget({
                  team: "red",
                  elixir: p.elixir,
                  cost: a.cost!,
                  remaining: battle.remaining,
                  entities: battle.entities,
                  projectiles: battle.projectiles,
                  areas: battle.areas,
                  legal: (point) =>
                    battle.canPlace("red", a.played, point.x, point.y).ok,
                }),
              ] as const,
          )
      : [],
  );
  if (
    pressurePlan &&
    p.elixir + 1e-6 < pressurePlan.requiredElixir &&
    !hasSpellTarget &&
    ![...collectors.values()].some(Boolean) &&
    ![...miners.values(), ...barrels.values()].some(
      (target) => target && (target.score > 4 || pressurePlan === army),
    )
  )
    return;
  const scored = affordable
    .map((a) => {
      const jitter = battle.random() * 2;
      let score = jitter;
      const target = spellTargets.get(a.id);
      if (a.played === "elixir-collector")
        score = collectors.get(a.id) ? 4 + jitter * 0.1 : -Infinity;
      else if (
        pressurePlan?.id === a.id &&
        p.elixir + 1e-6 >= pressurePlan.requiredElixir
      )
        score = 4 + jitter * 0.1;
      else if (!threat && currentPlacementPolicy && a.played === "miner")
        score = miners.get(a.id)
          ? miners.get(a.id)!.score + jitter * 0.1
          : -Infinity;
      else if (
        !threat &&
        currentPlacementPolicy &&
        a.played === "goblin-barrel"
      )
        score = barrels.get(a.id)
          ? barrels.get(a.id)!.score + jitter * 0.1
          : -Infinity;
      else if (!threat && currentPlacementPolicy && a.played === "graveyard")
        score = -Infinity;
      else if (!threat && currentPlacementPolicy && isArmyCard(a.played))
        score = -Infinity;
      else if (!threat && currentPlacementPolicy && isSiegeCard(a.played))
        score = -Infinity;
      else if (a.c.kind === "spell") {
        if (optimizedSpell(a.played))
          score = target ? target.score + jitter * 0.1 : -Infinity;
        else if (threat) {
          const nearby = threats.filter(
            (e) => dist(e, threat) < (a.c.radius ?? 2.5),
          );
          score += nearby.length > 2 ? 6 : -5;
          if (threat.hp < a.c.damage) score += 2;
        } else score -= 7;
      } else if (buildingLures.get(a.id))
        // A distraction buys time, but a direct air counter is preferable.
        score = 0.5 + jitter * 0.1;
      else if (threat) {
        score += a.c.buildingsOnly ? -3 : 3;
        if (threat.air && !a.c.hitsAir) score -= 8;
        if (
          a.c.splash &&
          threats.filter(
            (enemy) =>
              (!enemy.air || a.c.hitsAir) &&
              dist(enemy, threat) <= a.c.splash! + enemy.radius,
          ).length >= 3
        )
          score += 3;
        if (a.c.kind === "building") score += 2;
      } else {
        if (
          a.c.kind !== "troop" &&
          (currentPlacementPolicy || a.played !== "mortar")
        )
          score -= 7;
        if (a.c.buildingsOnly) score += 2;
      }
      return { ...a, score, target };
    })
    .sort((a, b) => b.score - a.score);
  const a = scored[0];
  if (a.score < 0) return;
  const lane = threat ? threat.x : battle.random() < 0.5 ? 4 : 14;
  let x = lane + (battle.random() - 0.5) * 1.4,
    y = threat ? clamp(threat.y + 1.3, 4, 13.8) : a.c.buildingsOnly ? 3.5 : 9;
  if (a.c.kind === "spell") {
    const graveyardPoint =
      a.played === "graveyard" && pressurePlan?.id === a.id
        ? pressurePlan.point
        : undefined;
    const target =
      graveyardPoint ??
      barrels.get(a.id)?.point ??
      a.target ??
      (!optimizedSpell(a.played)
        ? (threat ??
          battle.entities.find(
            (e) => e.team === "blue" && e.kind === "tower" && !e.king && e.hp > 0,
          ))
        : undefined);
    if (!target) return;
    x = target.x;
    y = target.y;
  }
  const pressurePoint =
    a.c.kind === "building" && pressurePlan?.id === a.id
      ? pressurePlan.point
      : undefined;
  if (a.c.kind === "building") {
    const lure = buildingLures.get(a.id);
    const economy = collectors.get(a.id);
    x =
      economy?.x ??
      pressurePoint?.x ??
      lure?.x ??
      (a.played === "mortar" ? lane : 9);
    y =
      economy?.y ??
      pressurePoint?.y ??
      lure?.y ??
      (a.played === "mortar" ? 14 : 10);
  }
  const tunnel = miners.get(a.id);
  if (tunnel) {
    x = tunnel.point.x;
    y = tunnel.point.y;
  }
  const armyPoint =
    a.c.kind === "troop" && pressurePlan?.id === a.id
      ? pressurePlan.point
      : undefined;
  if (armyPoint) {
    x = armyPoint.x;
    y = armyPoint.y;
  }
  const intercept =
    threat && a.c.kind === "troop"
      ? a.played === "miner" && currentPlacementPolicy
        ? minerInterceptTarget(
            "red",
            threat,
            battle.entities,
            (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
            battle.areas,
          )
        : meleeInterceptTarget(
            a.played,
            "red",
            threat,
            battle.entities,
            (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
            battle.areas,
          )
      : undefined;
  if (intercept) {
    x = intercept.x;
    y = intercept.y;
  }
  if (
    a.c.kind !== "spell" &&
    !intercept &&
    !pressurePoint &&
    !tunnel &&
    !armyPoint
  ) {
    // A building can still occupy the preferred tile when the deck cycles.
    // Try nearby legal tiles instead of wasting every subsequent decision.
    const point = [
      [0, 0],
      [-2.5, 0],
      [2.5, 0],
      [0, -2.5],
      [-2.5, -2.5],
      [2.5, -2.5],
    ]
      .map(([dx, dy]) => ({
        x: clamp(x + dx, 0.5, 17.5),
        y: clamp(y + dy, 0.8, 14.2),
      }))
      .find((point) => battle.canPlace("red", a.played, point.x, point.y).ok);
    if (!point) return;
    x = point.x;
    y = point.y;
  }
  battle.play("red", a.slot, x, y);
}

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
  const rawHand = p.hand;
  const handLen = rawHand.length;
  const hand = new Array<{
    id: CardId;
    slot: number;
    played: CardId;
    cost: number | null;
    c: (typeof CARD_MAP)[CardId];
  }>(handLen);
  const affordable: typeof hand = [];
  let hasDamageOrPoison = false;
  let hasFreezeOrTornado = false;
  let hasSpell = false;
  let hasNonCollectorBuilding = false;
  let hasCollector = false;
  let hasMiner = false;
  let hasBarrel = false;
  for (let slot = 0; slot < handLen; slot++) {
    const id = rawHand[slot];
    const played = battle.cardForPlay("red", id) ?? id;
    const cost = battle.cardCost("red", id);
    const c = CARD_MAP[played];
    const entry = { id, slot, played, cost, c };
    hand[slot] = entry;
    if (cost !== null && cost <= p.elixir + 1e-6) {
      affordable.push(entry);
      if (c.kind === "spell") {
        hasSpell = true;
        if (isDamageSpell(played) || played === "poison")
          hasDamageOrPoison = true;
        if (played === "freeze" || played === "tornado")
          hasFreezeOrTornado = true;
        if (played === "goblin-barrel") hasBarrel = true;
      } else if (c.kind === "building") {
        if (played === "elixir-collector") hasCollector = true;
        else hasNonCollectorBuilding = true;
      } else if (played === "miner") {
        hasMiner = true;
      }
    }
  }
  if (affordable.length === 0) return;
  const kingDeadline = hasDamageOrPoison
    ? launchedKingDeadline("red", battle.entities, battle.projectiles, battle.areas)
    : Infinity;
  const finisher =
    (hasDamageOrPoison || hasFreezeOrTornado) &&
    (battle.time >= REGULATION_SECONDS ||
      battle.remaining <= MATCH_DAMAGE_HORIZON ||
      hasFriendlyLightning("red", battle.areas))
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
  const kingDefense = hasFreezeOrTornado
    ? createKingDefense(
        "red",
        battle.entities,
        battle.projectiles,
        battle.areas,
        finisher?.baseline?.step,
        battle.rulesVersion,
      )
    : undefined;
  let spellTargets: Map<CardId, SpellTarget | undefined> | undefined;
  let hasSpellTarget = false;
  let protection: SpellTarget | undefined;
  if (hasSpell) {
    spellTargets = new Map();
    for (let i = 0; i < affordable.length; i++) {
      const a = affordable[i];
      if (a.c.kind !== "spell") continue;
      const target = isDamageSpell(a.played)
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
          );
      spellTargets.set(a.id, target);
      if (target) {
        hasSpellTarget = true;
        if (
          (a.played === "freeze" || a.played === "tornado") &&
          target.protectsKing &&
          (!protection || target.score > protection.score)
        ) {
          protection = target;
        }
      }
    }
  }
  if (protection && spellTargets) {
    // A lethal hit can still lose the match when its flight ends too late.
    // Compare the known pending attack only when an affordable defense exists.
    const deadline = protection.kingThreatStep ?? Infinity;
    for (let i = 0; i < affordable.length; i++) {
      const a = affordable[i];
      const target = spellTargets.get(a.id);
      if (!target) continue;
      const king =
        target.lethalTower === undefined
          ? undefined
          : battle.entities.find((e) => e.id === target.lethalTower && e.king);
      if (
        target.matchDecisionStep !== undefined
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
            )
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
  const threats = defensiveThreats("red", battle.entities);
  let threat = threats[0];
  let buildingLures: Map<CardId, Point | undefined> | undefined;
  for (let ti = 0; ti < threats.length; ti++) {
    const enemy = threats[ti];
    let lures: Map<CardId, Point | undefined> | undefined;
    let hasLure = false;
    if (hasNonCollectorBuilding) {
      lures = new Map();
      for (let i = 0; i < affordable.length; i++) {
        const a = affordable[i];
        if (a.c.kind !== "building" || a.played === "elixir-collector") continue;
        const lure = buildingLureTarget(
          a.played,
          "red",
          enemy,
          battle.entities,
          (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
        );
        lures.set(a.id, lure);
        if (lure) hasLure = true;
      }
    }
    if (enemy === threat) buildingLures = lures;
    // Preserve useful spell choices and pressure order. Without a spell or
    // an affordable air response, defend the next supported push instead.
    let hasCounter = hasSpellTarget || hasLure;
    if (!hasCounter) {
      for (let i = 0; i < affordable.length; i++) {
        const a = affordable[i];
        if (
          a.c.kind !== "spell" &&
          a.played !== "elixir-collector" &&
          !a.c.buildingsOnly &&
          (!enemy.air || a.c.hitsAir)
        ) {
          hasCounter = true;
          break;
        }
      }
    }
    if (hasCounter) {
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
  let pressurePlan:
    | typeof reinforcement
    | typeof siege
    | typeof graveyardPressure
    | typeof army = reinforcement;
  if (siege && (!pressurePlan || siege.requiredElixir < pressurePlan.requiredElixir))
    pressurePlan = siege;
  if (
    graveyardPressure &&
    (!pressurePlan || graveyardPressure.requiredElixir < pressurePlan.requiredElixir)
  )
    pressurePlan = graveyardPressure;
  if (army && (!pressurePlan || army.requiredElixir < pressurePlan.requiredElixir))
    pressurePlan = army;
  let collectors: Map<CardId, Point | undefined> | undefined;
  let hasCollectorTarget = false;
  if (hasCollector) {
    collectors = new Map();
    for (let i = 0; i < affordable.length; i++) {
      const a = affordable[i];
      if (a.played !== "elixir-collector") continue;
      const target = collectorTarget({
        team: "red",
        elixir: p.elixir,
        cost: a.cost!,
        remaining: battle.remaining,
        overtime: battle.time >= REGULATION_SECONDS,
        entities: battle.entities,
        projectiles: battle.projectiles,
        areas: battle.areas,
        legal: (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
      });
      collectors.set(a.id, target);
      if (target) hasCollectorTarget = true;
    }
  }
  let miners: Map<CardId, ReturnType<typeof minerTarget>> | undefined;
  let hasHighMinerOrBarrel = false;
  if (!threat && currentPlacementPolicy && hasMiner) {
    miners = new Map();
    for (let i = 0; i < affordable.length; i++) {
      const a = affordable[i];
      if (a.played !== "miner") continue;
      const target = minerTarget({
        team: "red",
        elixir: p.elixir,
        cost: a.cost!,
        remaining: battle.remaining,
        entities: battle.entities,
        projectiles: battle.projectiles,
        areas: battle.areas,
        legal: (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
      });
      miners.set(a.id, target);
      if (target && (target.score > 4 || pressurePlan === army))
        hasHighMinerOrBarrel = true;
    }
  }
  let barrels: Map<CardId, ReturnType<typeof barrelTarget>> | undefined;
  if (!threat && currentPlacementPolicy && hasBarrel) {
    barrels = new Map();
    for (let i = 0; i < affordable.length; i++) {
      const a = affordable[i];
      if (a.played !== "goblin-barrel") continue;
      const target = barrelTarget({
        team: "red",
        elixir: p.elixir,
        cost: a.cost!,
        remaining: battle.remaining,
        entities: battle.entities,
        projectiles: battle.projectiles,
        areas: battle.areas,
        legal: (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
      });
      barrels.set(a.id, target);
      if (target && (target.score > 4 || pressurePlan === army))
        hasHighMinerOrBarrel = true;
    }
  }
  if (
    pressurePlan &&
    p.elixir + 1e-6 < pressurePlan.requiredElixir &&
    !hasSpellTarget &&
    !hasCollectorTarget &&
    !hasHighMinerOrBarrel
  )
    return;
  let bestEntry: (typeof affordable)[number] | undefined;
  let bestScore = -Infinity;
  let bestTarget: SpellTarget | undefined;
  for (let i = 0; i < affordable.length; i++) {
    const a = affordable[i];
    const jitter = battle.random() * 2;
    let score = jitter;
    const target = spellTargets?.get(a.id);
    if (a.played === "elixir-collector")
      score = collectors?.get(a.id) ? 4 + jitter * 0.1 : -Infinity;
    else if (
      pressurePlan?.id === a.id &&
      p.elixir + 1e-6 >= pressurePlan.requiredElixir
    )
      score = 4 + jitter * 0.1;
    else if (!threat && currentPlacementPolicy && a.played === "miner")
      score = miners?.get(a.id)
        ? miners.get(a.id)!.score + jitter * 0.1
        : -Infinity;
    else if (
      !threat &&
      currentPlacementPolicy &&
      a.played === "goblin-barrel"
    )
      score = barrels?.get(a.id)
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
        let nearby = 0;
        const r = a.c.radius ?? 2.5;
        for (let k = 0; k < threats.length; k++)
          if (dist(threats[k], threat) < r) nearby++;
        score += nearby > 2 ? 6 : -5;
        if (threat.hp < a.c.damage) score += 2;
      } else score -= 7;
    } else if (buildingLures?.get(a.id))
      // A distraction buys time, but a direct air counter is preferable.
      score = 0.5 + jitter * 0.1;
    else if (threat) {
      score += a.c.buildingsOnly ? -3 : 3;
      if (threat.air && !a.c.hitsAir) score -= 8;
      if (a.c.splash) {
        let splashHits = 0;
        for (let k = 0; k < threats.length; k++) {
          const enemy = threats[k];
          if (
            (!enemy.air || a.c.hitsAir) &&
            dist(enemy, threat) <= a.c.splash + enemy.radius
          )
            splashHits++;
        }
        if (splashHits >= 3) score += 3;
      }
      if (a.c.kind === "building") score += 2;
    } else {
      if (
        a.c.kind !== "troop" &&
        (currentPlacementPolicy || a.played !== "mortar")
      )
        score -= 7;
      if (a.c.buildingsOnly) score += 2;
    }
    if (!bestEntry || score > bestScore) {
      bestEntry = a;
      bestScore = score;
      bestTarget = target;
    }
  }
  const a = bestEntry!;
  if (bestScore < 0) return;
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
      barrels?.get(a.id)?.point ??
      bestTarget ??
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
    const lure = buildingLures?.get(a.id);
    const economy = collectors?.get(a.id);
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
  const tunnel = miners?.get(a.id);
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

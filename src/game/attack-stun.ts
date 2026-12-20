import { attackRadius, attackReach, minimumAttackDistance } from "./attack-range";
import { CURRENT_RULES } from "./match-pacing";
import { cardsForRules, CARD_MAP } from "./cards";
import { chargeRange } from "./charge";
import type { Entity } from "./engine";
import { pendingAttackInRange } from "./pending-range";
import { primaryCandidateVisibleWithScore, primaryViewerProfile } from "./primary-geometry";
import { comparePrimaryScores, primaryTargetScore } from "./primary-score";
import { acquisitionSight } from "./sight-range";

export function hasOrdinaryStunPause(card: Entity["card"]) {
  return card === "tower" ||
    (CARD_MAP[card].damage > 0 && card !== "sparky" && card !== "inferno-dragon" &&
      card !== "inferno-tower" && card !== "bandit");
}

export function canPauseAttack(body: Entity, version = CURRENT_RULES) {
  return body.nativeStunPause && (!body.pendingAttack ||
    body.pendingAttack.damage <= body.damage || !Number.isFinite(chargeRange(body.card, version)));
}

/** Re-score legal targets at recovery, without borrowing the old attack's
 * extended projectile reach for a different target. */
export function resumeAttackTarget(body: Entity, candidates: readonly Entity[], version = CURRENT_RULES) {
  const card = body.card === "tower" ? undefined : cardsForRules(version)[body.card];
  const sight = acquisitionSight(body);
  const profile = body.nativePrimaryGeometry ? primaryViewerProfile(body, version) : undefined;
  const ownRadius = attackRadius(body);
  let best: Entity | undefined;
  let bestScore = Infinity;
  for (const candidate of candidates) {
    if (candidate.team === body.team || candidate.hp <= 0 ||
        (candidate.deploy <= 0 && candidate.burrow?.phase === "hidden") ||
        (candidate.air && card && !card.hitsAir) ||
        (card?.buildingsOnly && candidate.kind === "troop"))
      continue;
    const distance = Math.hypot(candidate.x - body.x, candidate.y - body.y);
    if ((body.minimumRange !== undefined &&
        distance < minimumAttackDistance(body, candidate, body.minimumRange)) ||
        (candidate.id === body.pendingAttack?.target && body.nativePendingRange
          ? !pendingAttackInRange(body, candidate) : distance > attackReach(body, candidate)))
      continue;
    const score = primaryTargetScore(body, candidate);
    if (comparePrimaryScores(body, score, bestScore) < 0 &&
        primaryCandidateVisibleWithScore(body, candidate, sight, profile, score, ownRadius)) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

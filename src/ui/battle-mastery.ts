import {
  upgradeInfo,
  type Inventory,
  type MasteryChange,
} from "../game/collection";
import { masteryProgress } from "../game/mastery";

// Snapshot the settled result. One battle can cross several cumulative
// thresholds, even when its final score is partway into another tier.
export function battleMastery(
  changes: readonly MasteryChange[],
  bag: Inventory,
) {
  const ids = new Set(changes.map((change) => change.id));
  const cards = Array.from(ids, (id) => {
    const { level } = upgradeInfo(bag, id);
    const progress = masteryProgress(id, level, bag);
    const tasks = changes
      .filter((change) => change.id === id)
      .map((change) => {
        const row = progress.rows.find((row) => row.kind === change.kind)!;
        const tiers = row.tiers.map((tier, index) => ({
          ...tier,
          label: row.kind === "WinMatches" ? "Mastery" : "Tier " + (index + 1),
        }));
        const earned = tiers.filter(
          (tier) => change.before < tier.goal && tier.goal <= change.after,
        );
        const target =
          tiers.find((tier) => tier.goal > change.after) ??
          tiers[tiers.length - 1];
        return { ...change, title: row.title, target, earned };
      });
    return { id, level, progress, tasks };
  });
  return {
    cards,
    gold: changes.reduce((total, change) => total + change.gold, 0),
  };
}

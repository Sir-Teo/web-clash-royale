import defense from "./apk-defense-settings.json" with { type: "json" };
import apk from "./apk-death-settings.json" with { type: "json" };
import balloon from "./balloon-bomb-data.json" with { type: "json" };
import giant from "./giant-skeleton-data.json" with { type: "json" };
import golem from "./golem-data.json" with { type: "json" };
import lava from "./lava-hound-data.json" with { type: "json" };
import ice from "./ice-golem-data.json" with { type: "json" };
import spirit from "./ice-spirit-data.json" with { type: "json" };
import { CURRENT_RULES, DEATH_RULES, DEFENSE_RULES } from "./match-pacing";

function split(card: "golemite" | "lava-pup", profile: typeof apk.splits.golem) {
  const { count, radius } = profile;
  // Preserve child order for targeting ties. Compute the ring once per ruleset.
  const offsets = Array.from({ length: count }, (_, i) => {
    if (count === 2) return { x: i ? radius : -radius, y: 0 };
    const angle = (i * Math.PI * 2) / count;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
  return { ...profile, card, offsets };
}

function archivedBlast({ damage, pushback, radius, hitsAir }: typeof golem.golem.death) {
  return { damage: Math.round(damage * 1.1 ** 5), knockback: pushback, radius, air: hitsAir };
}

const current = {
  bombs: apk.bombs, blasts: apk.blasts, ice: apk.ice, freeze: apk.freeze,
  golem: split("golemite", apk.splits.golem),
  "lava-hound": split("lava-pup", apk.splits["lava-hound"]),
};
const archived = {
  bombs: {
    balloon: {
      damage: Math.round(balloon.bomb.sourceDamage * 1.1 ** 5), delay: balloon.bomb.delay,
      radius: balloon.bomb.radius, air: balloon.bomb.hitsAir, knockback: 0,
    },
    "giant-skeleton": {
      damage: Math.round(giant.bomb.sourceDamage * 1.1 ** 5), delay: giant.bomb.deployTime,
      radius: giant.bomb.radius, air: giant.bomb.hitsAir, knockback: giant.bomb.pushback,
    },
  },
  blasts: { golem: archivedBlast(golem.golem.death), golemite: archivedBlast(golem.golemite.death) },
  ice: { damage: Math.round(ice.deathDamage * 218 / 100), radius: ice.deathRadius,
    duration: ice.deathAreaDuration, slow: ice.slowDuration },
  freeze: spirit.freezeDuration,
  golem: split("golemite", { count: golem.golem.deathSpawn.count,
    radius: golem.golem.deathSpawn.radius / 2, deploy: golem.golemite.sourceDeployTime }),
  "lava-hound": split("lava-pup", { ...lava.hound.deathSpawn, deploy: lava.pup.sourceDeployTime }),
};
const original = {
  ...archived,
  bombs: { ...archived.bombs, balloon: { damage: 240, delay: 0.8, radius: 2.2, air: false, knockback: 0 } },
};

export const deathEffects = (version = CURRENT_RULES) =>
  version >= DEATH_RULES ? current : version >= 20 ? archived : original;

export function deathBombFor(card: string, version = CURRENT_RULES) {
  if (card === "bomb-tower" && version >= DEFENSE_RULES) return defense.bomb;
  if (card === "giant-skeleton" || card === "balloon") return deathEffects(version).bombs[card];
}

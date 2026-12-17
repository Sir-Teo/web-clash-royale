import { CURRENT_RULES, SPECIAL_RULES } from "./match-pacing";
import apk from "./apk-special-settings.json" with { type: "json" };
import ranges from "./projectile-range-data.json" with { type: "json" };
import bowler from "./bowler-data.json" with { type: "json" };
import axe from "./executioner-data.json" with { type: "json" };
import sparky from "./sparky-data.json" with { type: "json" };

const current = {
  bowler: { fields: apk.ranges.bowler, radius: apk.boulderRadius,
    speed: apk.combat.bowler.projectileSpeed, knockback: apk.boulderPushback },
  executioner: { fields: apk.ranges.executioner, radius: apk.cards.executioner.splash,
    speed: apk.combat.executioner.projectileSpeed, knockback: 0 },
  axeVisualTime: apk.axeVisualTime,
  sparky: { ...apk.sparky, pushback: 0 },
};
const archived = {
  bowler: { fields: ranges.ranges.Bowler, radius: bowler.projectile.radius,
    speed: bowler.projectile.speed, knockback: bowler.projectile.knockback },
  executioner: { fields: ranges.ranges.AxeMan, radius: axe.projectile.radius,
    speed: axe.projectile.speed, knockback: 0 },
  axeVisualTime: axe.projectile.visualTime,
  sparky: { load: sparky.sourceLoadTime, recoil: 0, pushback: sparky.pushback },
};

export const specialAttacks = (version = CURRENT_RULES) => version >= SPECIAL_RULES ? current : archived;

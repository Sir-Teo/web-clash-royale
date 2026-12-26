import type { Entity } from "../game/battle-core";
import {
  hunterNet,
  levelPulse,
  rageSpear,
  relocation,
  sniper,
} from "../game/evolution-aim";
import { CARD_EFFECT_RULES } from "../game/match-pacing";

type Body = Pick<
  Entity,
  | "card"
  | "evolved"
  | "hp"
  | "deploy"
  | "stun"
  | "capturedBy"
  | "tunneling"
  | "formAt"
  | "shots"
>;

// The simulation records an absolute deadline. A full bar means the clock has
// expired. A net or spear still needs an eligible target before it fires.
export function evolutionStatus(e: Body, now: number, version: number) {
  if (
    version < CARD_EFFECT_RULES ||
    !e.evolved ||
    e.hp <= 0 ||
    e.deploy > 0 ||
    e.capturedBy !== undefined ||
    e.tunneling
  )
    return;
  const remaining = Math.max(0, (e.formAt ?? 0) - now);
  const tenths = Math.ceil((remaining - 1e-8) * 10);
  const stopped = e.stun > 0;
  const clock = (
    kind: "net" | "spear" | "pulse",
    name: string,
    cooldown: number,
  ) => ({
    kind,
    stopped,
    fill: Math.max(0, Math.min(1, 1 - remaining / cooldown)),
    description: name + (tenths > 0 ? " in " + tenths / 10 + " s" : " ready"),
  });
  const stock = (kind: "sniper" | "drill" | "barrel", name: string, capacity: number) => {
    const count = Math.max(0, capacity - (e.shots ?? 0));
    const loading = kind === "sniper" && count > 0 && tenths > 0;
    return {
      kind,
      stopped,
      count,
      capacity,
      fill: loading ? Math.max(0, 1 - remaining / sniper.interval) : 1,
      description:
        count +
        " " +
        name +
        (count === 1 ? "" : "s") +
        " left" +
        (loading ? ", next in " + tenths / 10 + " s" : ""),
    };
  };
  switch (e.card) {
    case "musketeer":
      return stock("sniper", "sniper shot", sniper.rounds);
    case "skeleton-barrel":
      return stock("barrel", "Skeleton drop", 2);
    case "goblin-drill":
      return stock("drill", "relocation", relocation.thresholds.length);
    case "hunter":
      return clock("net", "Net", hunterNet.cooldown);
    case "elite-barbarians":
      return clock("spear", "Rage spear", rageSpear.cooldown);
    case "electro-giant":
      return clock("pulse", "Level pulse", levelPulse.cooldown);
  }
}

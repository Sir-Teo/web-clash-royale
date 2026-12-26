import type { Entity } from "../game/battle-core";
import { cookingRate, towers, type TowerTroop } from "../game/tower-troops";

const { chef, duchess } = towers;
const delay = chef.StartCookingDelay / 1000;
const flight = chef.PancakeThrowDuration / 1000;
const delivery = flight + chef.PancakeThrowDelay / 1000;

// The same timing notes appear in the picker, reward receipt and deck inspection.
export function towerDetails(id: TowerTroop) {
  if (id === "duchess")
    return [
      `${duchess.charges} daggers · ${duchess.recharge}s per refill charge`,
      `Each tower reloads separately. Stun pauses the refill.`,
    ];
  if (id !== "chef") return [];
  const seconds = (idle: number) =>
    Number(
      (
        chef.ContributionNeeded /
        (chef.ContributionBaseline + idle * chef.ContributionIdle)
      ).toFixed(1),
    );
  return [
    `Shared cook time · ${seconds(2)}s with both towers idle, ${seconds(1)}s with one idle, ${seconds(0)}s with neither idle`,
    `Starts after ${delay}s · ${delivery}s to serve · Requires at least ${chef.MinCurrentHpPercentageThreshold}% HP`,
  ];
}

export function daggerStatus(tower: Entity) {
  const count = tower.daggers ?? 0;
  const full = count >= duchess.charges;
  const paused = !full && tower.stun > 0;
  const partial = full ? 0 : (tower.reload ?? 0) / duchess.recharge;
  return {
    count,
    partial,
    paused,
    description:
      `${count} of ${duchess.charges} daggers` +
      (paused ? ", reload paused" : ""),
  };
}

// Read the projected King, not the recorded player's loadout. Red-side replays
// rotate entities and keep the original loadouts for playback.
export function chefStatus(
  king: Entity,
  units: readonly Entity[],
  time: number,
) {
  if (king.pancakeAt !== undefined) {
    const target = units.find((u) => u.id === king.pancakeTarget && u.hp > 0);
    if (!target)
      return {
        phase: "lost",
        fraction: 0,
        label: "Miss",
        description: "Pancake target lost",
      };
    const left = king.pancakeAt - time;
    return {
      phase: "serving",
      fraction: 1,
      label: "+1",
      description: "Royal Chef serving a pancake",
      progress: 1 - left / flight,
      target,
    };
  }
  const cooked = king.cooking ?? 0;
  if (cooked + 1e-8 >= chef.ContributionNeeded)
    return {
      phase: "ready",
      fraction: 1,
      label: "Ready",
      description: "Pancake ready, waiting for an eligible troop",
    };
  const start = Math.max(0, delay - time);
  const seconds = Math.ceil(
    start +
      (chef.ContributionNeeded - cooked) / cookingRate(king.team, units) -
      1e-8,
  );
  return {
    phase: start ? "waiting" : "cooking",
    fraction: cooked / chef.ContributionNeeded,
    label: `${seconds}s`,
    description: `Pancake in about ${seconds} seconds at current speed`,
  };
}

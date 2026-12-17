import { describe, expect, it } from "vitest";
import { barrelTarget } from "../src/game/barrel-targeting";
import { Battle, STEP, type Team } from "../src/game/engine";
import type { LandingContext } from "../src/game/landing-targeting";
import { minerTarget } from "../src/game/miner-targeting";
import { impactSteps } from "../src/game/projectile-impacts";
import { snapshot } from "../src/network/perspective";
import { stageCard } from "./fixtures/hand";

for (const team of ["red", "blue"] as const) {
  for (const card of ["miner", "goblin-barrel"] as const) {
    describe(team + " " + card, () => {
      const forecast = card === "miner" ? minerTarget : barrelTarget;
      const actor = card === "miner" ? "miner" : "goblins";
      for (const boosted of [false, true]) {
        it.each(["tower", "collector"])(
          (boosted ? "Mirror" : "regular") + " accepts the last possible %s strike and rejects one tick less",
          kind => {
            const battle = new Battle({ seed: 12, ai: false });
            const foe: Team = team === "red" ? "blue" : "red";
            const player = battle.players[team];
            player.elixir = 7;
            player.lastPlayed = card;
            const selected = boosted ? "mirror" : card;
            const slot = stageCard(battle, team, selected);
            let target = battle.entities.find(e => e.team === foe && e.lane === "right")!;
            if (kind === "collector") {
              (battle as any).spawn("elixir-collector", foe, 1.5, foe === "blue" ? 30.5 : 1.5);
              target = battle.entities.at(-1)!;
            } else target.hp = 1000;
            const context: LandingContext = {
              team, boosted, rulesVersion: battle.rulesVersion,
              elixir: player.elixir, cost: battle.cardCost(team, selected)!,
              entities: battle.entities, areas: battle.areas, projectiles: battle.projectiles,
              remaining: 180, legal: point => battle.canPlace(team, card, point.x, point.y).ok,
            };
            const before = snapshot(battle);
            const plan = forecast(context)!;
            expect(plan.target).toBe(target.id);
            const { x, y } = plan.point;
            // Hold the landing point fixed. Another side of the same tower
            // can have a shorter flight time.
            context.legal = p => p.x === x && p.y === y;
            const flight = card === "miner"
              ? Math.hypot(x - 9, y - (team === "red" ? 3 : 29)) / (650 / 60)
              : Math.hypot(x - 9, y - (team === "red" ? 2 : 30)) / (400 / 60);
            const first = impactSteps(flight) + (card === "miner" ? 46 : 43);
            expect(forecast({ ...context, remaining: first * STEP })).toEqual(plan);
            expect(forecast({ ...context, remaining: (first - 1) * STEP })).toBeUndefined();
            expect(snapshot(battle)).toEqual(before);
            expect(battle.play(team, slot, x, y).ok).toBe(true);
            const hits = () => battle.events.filter(e => e.type === "hit" && e.card === actor);
            for (let i = 0; i < first - 1; i++) battle.step();
            expect(hits()).toHaveLength(0);
            battle.step();
            const damage = card === "goblin-barrel" ? (boosted ? 137 : 125)
              : kind === "tower" ? (boosted ? 43 : 39) : (boosted ? 213 : 194);
            expect(hits()[0]).toMatchObject({ x: target.x, y: target.y, value: damage });
          },
        );
      }
    });
  }
}

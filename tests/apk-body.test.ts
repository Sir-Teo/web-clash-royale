import { expect, it } from "vitest";
import manifest from "../reference/client/apk-body-manifest.json";
import body from "../src/game/apk-body-settings.json";
import { CARD_MAP } from "../src/game/cards";
import { deploymentRadius, deploymentTime } from "../src/game/deployment";
import { Battle } from "../src/game/engine";
import { perspective, snapshot } from "../src/network/perspective";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

it("covers every troop and child with the package mass, radius and deploy time", () => {
  const troops = Object.values(CARD_MAP).filter(c => c.kind === "troop");
  expect(Object.keys(body.mass).sort()).toEqual(troops.map(c => c.id).sort());
  for (const { id } of troops) {
    const key = id as keyof typeof body.mass;
    expect(body.mass[key], id).toBeGreaterThan(0);
    expect(deploymentRadius(id), id).toBe(manifest.collisionRadii[key]);
    expect(deploymentTime(id), id).toBe(id === "golem" ? 3 : id === "princess" ? 1.2 : 1);
  }
  for (const { id } of Object.values(CARD_MAP)) {
    if (id !== "princess") expect(deploymentTime(id), id).toBe(deploymentTime(id, 91));
  }
});

it.each(["blue", "red"] as const)("keeps the %s Princess inactive during the extra deploy time", team => {
  const options = { seed: 5, ai: false };
  const live = new Battle(options);
  const prior = archivedBattle(91, options);
  for (const b of [live, prior]) {
    const delay = b === live ? 1.2 : 1;
    const y = team === "blue" ? 22 : 10;
    expect(b.play(team, stageCard(b, team, "princess"), 4, y).ok).toBe(true);
    const unit = b.entities.find(e => e.card === "princess")!;
    expect(unit.deploy).toBe(delay);
    expect(perspective(snapshot(b), team).entities.find(e => e.id === unit.id)?.deploy).toBe(delay);
    expect(cardDetails("princess", b.rulesVersion).stats.find(s => s.label === "Deploy time")?.value)
      .toBe(delay + " s");
    for (let i = 0; i < 35; i++) b.step();
    expect(unit.deploy > 0).toBe(b === live);
    if (b === live) expect(unit.y).toBe(y);
    b.step();
    expect(unit.deploy).toBeLessThanOrEqual(0);
  }
});

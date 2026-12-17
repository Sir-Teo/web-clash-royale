import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Entity } from "../src/game/engine";
import { destructionPlan, landingEffect } from "../src/render/destruction";
import { RiverCrossing } from "../src/render/river-jump";
import { riverJump } from "../src/game/river";
import { cardDetails } from "../src/ui/card-details";
import definitions from "../src/render/destruction-data.json";

const hog = (team: "blue" | "red", y: number) =>
  ({
    id: team === "blue" ? 8 : 9,
    card: "hog-rider",
    team,
    x: 4,
    y,
    hp: 100,
    deploy: 0,
    move: 0,
  }) as Entity;

describe("native Hog Rider river landing", () => {
  it("binds the retained three-emitter, 70-particle landing composition", async () => {
    const { csvRows } = await import("../scripts/lib/csv.mjs");
    const row = csvRows(
      readFileSync("reference/logic/characters.csv", "utf8"),
    ).find((r: any) => r.Name === "HogRider")!;
    expect(row.LandingEffect).toBe(riverJump.landing);
    expect(definitions.landings["hog-rider"].source).toBe(row.LandingEffect);
    expect(landingEffect("hog-rider")).toBe("land:hog-rider");
    expect(landingEffect("knight")).toBeUndefined();
    const particles = destructionPlan("land:hog-rider", 42);
    expect(particles).toHaveLength(70);
    expect(particles.some((p) => p.ground)).toBe(true);
    expect(particles.some((p) => !p.ground)).toBe(true);
    expect(destructionPlan("land:hog-rider", 42, "red")).toEqual(particles);
  });

  it.each([93, 94])("follows each bank, ignores pauses, deployments, seeks and teleports in rules %i", version => {
    for (const team of ["blue", "red"] as const) {
      const rider = hog(team, 16);
      rider.x = version === 93 ? 4 : 7;
      const crossing = new RiverCrossing(version);
      rider.deploy = 1;
      expect(crossing.advance(rider, 29, 0)).toBeUndefined();
      expect(crossing.height).toBe(0);
      rider.deploy = 0;
      crossing.advance(rider, 29, 0);
      expect(crossing.height).toBeCloseTo(2.2);
      const bank = team === "blue" ? 14.8 : 17.2;
      rider.y = team === "blue" ? 15 : 17;
      crossing.advance(rider, 29, 0.1);
      rider.y = team === "blue" ? 14.6 : 17.4;
      rider.move = 0.1;
      const burst = crossing.advance(rider, 29, 0.2)!;
      expect(burst).toMatchObject({ effect: "land:hog-rider", x: rider.x, y: bank });
      expect(burst.age).toBeCloseTo(0.05);
      expect(crossing.height).toBe(0);
      expect(crossing.advance(rider, 29, 0.2)).toBeUndefined();
      expect(new RiverCrossing(version).advance(rider, 29, 0.3)).toBeUndefined();
      rider.y = team === "blue" ? 22 : 10;
      crossing.advance(rider, 29, 0.3);
      rider.move++;
      rider.y = bank;
      expect(crossing.advance(rider, 29, 0.4)).toBeUndefined();
      expect(crossing.height).toBe(0);
    }
  });

  it.each(["prince", "dark-prince", "hog-rider"] as const)("keeps %s on the planks and supports a return jump", card => {
    const rider = { ...hog("blue", 16), card };
    const crossing = new RiverCrossing(94);
    crossing.advance(rider, 42, 0);
    expect(crossing.height).toBe(0);
    rider.y = 14;
    rider.move = 1;
    expect(crossing.advance(rider, 42, 1)).toBeUndefined();
    rider.x = 7;
    rider.y = 16;
    crossing.advance(rider, 42, 2);
    expect(crossing.height).toBeCloseTo(2.2);
    rider.y = 18;
    rider.move = 2;
    expect(crossing.advance(rider, 42, 3)).toMatchObject({ x: 7, y: 17.2 });
    expect(cardDetails(card, 94).stats).toContainEqual(expect.objectContaining({
      label: "Jump speed", value: "2.67 tiles/s",
    }));
    expect(cardDetails(card, 93).stats.some(row => row.label === "Jump speed")).toBe(false);
  });
});

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import manifest from "../reference/client/apk-graveyard-manifest.json";
import { Battle, type Team } from "../src/game/engine";
import { cardsForRules, STARTER_DECK } from "../src/game/cards";
import { perspective, snapshot } from "../src/network/perspective";
import { placementRanges } from "../src/render/placement-ranges";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

const schedule = [
  [66, -3.5, 0],
  [81, -2.5, 2.5],
  [99, 0, -3.5],
  [114, 3.5, 0],
  [132, 2.5, -2.5],
  [147, -3.5, 0],
  [165, 0, -3.5],
  [180, -2.5, -2.5],
  [195, 3.5, 0],
  [213, 0, 3.5],
  [228, 2.5, 2.5],
  [246, -2.5, 2.5],
] as const;
const births = (b: Battle) =>
  b.events.filter((e) => e.effect === "graveyard-appear");
function setup(seed = 1) {
  const b = archivedBattle(81, { seed, ai: false });
  for (const e of b.entities) e.active = false;
  return b;
}
function cast(b: Battle, team: Team, x: number, y: number) {
  b.players[team].elixir = 10;
  expect(b.play(team, stageCard(b, team, "graveyard"), x, y).ok).toBe(true);
}
function advance(b: Battle, to: number) {
  while (b.tick < to && !b.winner) b.step();
  expect(b.tick).toBe(to);
}

describe("Graveyard action sequence", () => {
  it("keeps imported data, placement and inspector on the same rules", () => {
    const digest = createHash("sha256")
      .update(readFileSync("src/game/apk-graveyard-settings.json"))
      .digest("hex");
    expect(digest).toBe(manifest.settingsSha256);
    expect(Object.keys(manifest.tables)).toContain(
      "csv_logic/characters/graveyard_rework.toml",
    );
    expect(cardsForRules(81).skeletons).toBe(cardsForRules(80).skeletons);
    for (const version of [80, 81]) {
      expect(placementRanges("graveyard", version).outer).toBe(
        version === 80 ? 5 : 4,
      );
      const stats = Object.fromEntries(
        cardDetails("graveyard", version).stats.map((s) => [s.label, s.value]),
      );
      if (version === 80)
        expect(stats).toMatchObject({
          "First spawn": "1.5 s",
          "Spawn interval": "0.5 s",
          Duration: "10 s",
        });
      else
        expect(stats).toMatchObject({
          "First spawn": "2.2 s",
          "Last spawn": "8.2 s",
          Duration: "9 s",
          Skeletons: "12",
          "Deploy time": "0.5 s",
        });
    }
  });
  for (const team of ["red", "blue"] as const)
    for (const [x, y] of [
      [5, 11],
      [13, 21],
      [9, 16],
      [0.5, 0.7],
      [17.5, 31.3],
    ]) {
      it(`runs the exact 12 actions from ${x}, ${y} for ${team}`, () => {
        const b = setup();
        cast(b, team, x, y);
        const area = b.areas[0];
        expect(area).toMatchObject({ duration: 9, radius: 4, spawnIndex: 0 });
        expect(area).not.toHaveProperty("spawnRandomState");
        expect(area).not.toHaveProperty("hitAt");
        for (let i = 0; i < schedule.length; i++) {
          const [tick, dx, forward] = schedule[i];
          advance(b, tick - 1);
          expect(births(b)).toHaveLength(i);
          b.step();
          expect(area.spawnIndex).toBe(i + 1);
          expect(births(b)[i]).toMatchObject({
            team,
            card: "skeletons",
            time: tick / 30,
            x: Math.min(17.5, Math.max(0.5, x + (x > 9 ? -dx : dx))),
            y: Math.min(
              31.3,
              Math.max(0.7, y + (team === "blue" ? -forward : forward)),
            ),
          });
          expect(b.entities.at(-1)).toMatchObject({
            team,
            card: "skeletons",
            deploy: 0.5,
          });
        }
        advance(b, 269);
        expect(b.areas).toHaveLength(1);
        advance(b, 270);
        expect(b.areas).toHaveLength(0);
        expect(births(b)).toHaveLength(12);
        expect(
          b.audioEvents.filter(
            (e) => e.profile === "graveyard" && e.phase === "summon",
          ),
        ).toHaveLength(12);
      });
    }
  it("keeps two independent cursors and rotates each birth without random draws", () => {
    const b = setup();
    const random = vi.spyOn(b, "random");
    cast(b, "blue", 5, 11);
    advance(b, 30);
    cast(b, "red", 13, 21);
    advance(b, 100);
    const guest = perspective(snapshot(b), "red");
    expect(guest.areas.map((a) => a.spawnIndex)).toEqual([3, 1]);
    advance(b, 300);
    expect(guest.areas.map((a) => a.spawnIndex)).toEqual([3, 1]);
    const points = births(b);
    expect(points).toHaveLength(24);
    const red = points.filter((e) => e.team === "red");
    points
      .filter((e) => e.team === "blue")
      .forEach((e, i) => {
        expect(red[i].x + e.x).toBe(18);
        expect(red[i].y + e.y).toBe(32);
        expect(red[i].time - e.time).toBeCloseTo(1);
      });
    expect(random).not.toHaveBeenCalled();
  });
  it("restores the next action at a replay checkpoint before repeated positions", () => {
    const deck = ["graveyard", ...STARTER_DECK.slice(1)];
    let b: Battle;
    for (let seed = 1; seed <= 100; seed++) {
      b = new Battle({ seed, deck, ai: false });
      if (b.players.blue.hand.includes("graveyard")) break;
    }
    advance(b!, 90);
    expect(
      b!.play("blue", b!.players.blue.hand.indexOf("graveyard"), 4, 9).ok,
    ).toBe(true);
    advance(b!, 400);
    const replay = new Battle({ replay: b!.exportReplay() });
    advance(replay, 230);
    expect(replay.areas[0].spawnIndex).toBe(5);
    const restore = replay.captureReplayCheckpoint();
    for (let pass = 0; pass < 2; pass++) {
      advance(replay, 400);
      expect(births(replay)).toEqual(births(b!));
      expect(replay.entities).toEqual(b!.entities);
      restore();
      expect(replay.areas[0].spawnIndex).toBe(5);
    }
  });
});

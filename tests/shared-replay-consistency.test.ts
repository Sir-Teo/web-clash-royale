import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Battle, type Replay } from "../src/game/engine";
import type { RecordEntry } from "../src/game/profile";
import { exportReplayFile, readSharedReplay } from "../src/game/replay-file";

function record(
  replay: Replay,
  winner: RecordEntry["winner"],
  crowns: [number, number],
): RecordEntry {
  return {
    id: 1,
    date: "2026-10-24T12:00:00Z",
    mode: replay.mode,
    winner,
    crowns,
    replay,
  };
}

function share(entry: RecordEntry) {
  return readSharedReplay(exportReplayFile(entry, "Sender"));
}

describe("shared replay consistency", () => {
  it.each(["legacy", "combat-v2", "combat-v3", "combat-v4"])(
    "accepts the original %s recording",
    async (fixture) => {
      const { replay, state } = JSON.parse(
        readFileSync(`tests/fixtures/${fixture}-replay.json`, "utf8"),
      );
      const entry = record(replay, state.winner, [
        state.players.blue.crowns,
        state.players.red.crowns,
      ]);
      expect((await share(entry))?.ending).toBe("natural");
    },
  );

  it("rejects extra frames after the battle has already ended", async () => {
    const b = new Battle({ seed: 198 });
    while (!b.winner && b.tick < 9000) b.step();
    expect(b.winner).toBeTruthy();
    const entry = record(b.exportReplay(), b.winner!, [
      b.players.blue.crowns,
      b.players.red.crowns,
    ]);
    expect((await share(entry))?.ending).toBe("natural");
    entry.replay.duration += 100;
    await expect(share(entry)).rejects.toThrow(/duration/);
  });

  it("checks both coordinates against the actual caster, even on the final tick from the other side", async () => {
    const b = new Battle({
      seed: 1,
      ai: false,
      mode: "seven",
      deck: [
        "archer-queen",
        "ice-spirit",
        "skeletons",
        "electro-spirit",
        "heal",
        "bats",
        "goblins",
        "spear-goblins",
      ],
    });
    for (let i = 0; i < 120; i++) b.step();
    expect(
      b.play("blue", b.players.blue.hand.indexOf("archer-queen"), 14.5, 27.5)
        .ok,
    ).toBe(true);
    for (let i = 0; i < 60; i++) b.step();
    expect(b.activateAbility("blue", "archer-queen").ok).toBe(true);
    const entry = record(
      { ...b.exportReplay(), perspective: "red" },
      "blue",
      [0, 0],
    );
    const action = entry.replay.actions.at(-1)!;
    expect(action.tick).toBe(entry.replay.duration);
    expect((await share(entry))?.ending).toBe("interrupted");

    const { x, y } = action;
    action.x = 3.5;
    await expect(share(entry)).rejects.toThrow(/plays/);
    action.x = x;
    action.y = 9;
    await expect(share(entry)).rejects.toThrow(/plays/);
    // Derived locations may differ by a few floating-point units between browsers.
    action.y = y + 1e-12;
    expect((await share(entry))?.ending).toBe("interrupted");
  });
});

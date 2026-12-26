import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { CURRENT_RULES, ROLL_RULES } from "../src/game/match-pacing";
import { perspective, snapshot } from "../src/network/perspective";
import { createReplayPlayback } from "./rebuild-replay";

it.each([ROLL_RULES, CURRENT_RULES])(
  "rotates a rolling effect's launch point and owner in replay rules %s",
  (version) => {
    const b = new Battle({
      seed: 1,
      ai: false,
      mode: "seven",
      deck: [
        "barbarian-barrel",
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
      b.play("blue", b.players.blue.hand.indexOf("barbarian-barrel"), 3.5, 24.5)
        .ok,
    ).toBe(true);
    for (let i = 0; i < 6; i++) b.step();
    const { battle, source } = createReplayPlayback(
      { ...b.exportReplay(), version, perspective: "red" },
      b.tick,
    );
    const area = battle.areas[0];
    expect(area.team).toBe("red");
    expect(area.roll).toMatchObject({ owner: "red", originY: 7.5 });
    expect(area.roll).not.toHaveProperty("turnY");
    expect(area.roll).not.toBe(source!.areas[0].roll);
    const restored = perspective(snapshot(battle), "red").areas![0];
    expect(restored.roll).toEqual(source!.areas[0].roll);
    area.roll!.originY = 0;
    expect(source!.areas[0].roll!.originY).toBe(24.5);
  },
);

it("rotates a deflected roll independently of the side that owns it", () => {
  const board = snapshot(new Battle({ ai: false, seed: 1 }));
  board.areas = [
    {
      id: 10,
      card: "barbarian-barrel",
      x: 9,
      y: 19,
      team: "red",
      radius: 1,
      duration: 2,
      remaining: 1,
      roll: { owner: "blue", launch: 0.5, originY: 22, turnY: 17 },
    },
  ];
  const view = perspective(board, "red");
  expect(view.areas![0]).toMatchObject({
    team: "blue",
    y: 13,
    roll: { owner: "red", originY: 10, turnY: 15 },
  });
  const back = perspective(view, "red");
  expect(back.areas).toEqual(board.areas);
});

it.each([undefined, 5.25])(
  "rotates the throw and poison source when the launch x is %s",
  (from) => {
    const b = new Battle({ ai: false, seed: 1 });
    const target = b["spawn"]("knight", "red", 4, 10, false, 0);
    target.poisonTeam = "blue";
    target.hurl = {
      caster: 9,
      team: "blue",
      direction: 1,
      launch: 12,
      damage: 40,
      ...(from !== undefined ? { from } : {}),
    };
    const board = snapshot(b);
    const view = perspective(board, "red");
    const displayed = view.entities.find((e) => e.id === target.id)!;
    expect(displayed.poisonTeam).toBe("red");
    expect(displayed.hurl).toMatchObject({
      caster: 9,
      team: "red",
      direction: -1,
      launch: 12,
      damage: 40,
    });
    expect(displayed.hurl).not.toBe(target.hurl);
    if (from === undefined) expect(displayed.hurl).not.toHaveProperty("from");
    else expect(displayed.hurl!.from).toBe(18 - from);
    const restored = perspective(view, "red").entities.find(
      (e) => e.id === target.id,
    )!;
    expect(restored.hurl).toEqual(target.hurl);
    expect(restored.poisonTeam).toBe(target.poisonTeam);
  },
);

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Battle, STEP, type Mode } from "../src/game/engine";
import { EMOTE_COOLDOWN, EMOTE_SOUND_COOLDOWN_MS } from "../src/game/emotes";
import { canAfford, CURRENT_RULES, matchTimeline } from "../src/game/match-pacing";
import { CHEST_SLOTS } from "../src/game/profile";
import { announcementAt, battleClock } from "../src/ui/announcements";
import { snapshot } from "../src/network/perspective";
import { ReplayTimeline } from "../src/replay-playback-core";

const cheap = [
  "skeletons",
  "bats",
  "goblins",
  "zap",
  "ice-spirit",
  "ice-golem",
  "spear-goblins",
  "fire-spirits",
];
function match(mode: Mode = "classic") {
  return new Battle({
    seed: 42,
    ai: false,
    mode,
    deck: cheap,
    enemyDeck: cheap,
  });
}

describe("17.456.261206 battle tables", () => {
  it("pins battle settings, chest capacity and reaction timers", () => {
    const manifest = JSON.parse(
      readFileSync("reference/client/apk-battle-manifest.json", "utf8"),
    );
    expect(manifest.enabledHitRules).toEqual([
      "LOGIC_INFERNO_RESET_ON_SHIELD_LOST", "LOGIC_DEATH_SPAWN_IMMUNE_FIRST_TICK",
    ]);
    expect(manifest.version).toBe("17.456.261206");
    expect(Object.keys(manifest.tables)).toHaveLength(7);
    expect(
      createHash("sha256")
        .update(readFileSync("src/game/apk-battle-settings.json"))
        .digest("hex"),
    ).toBe(manifest.settingsSha256);
    expect(CHEST_SLOTS).toBe(4);
    expect([EMOTE_COOLDOWN, EMOTE_SOUND_COOLDOWN_MS]).toEqual([2, 3000]);
  });

  it.each([
    ["classic", 6], ["training", 6], ["double", 0],
    ["triple", 0], ["ramp", 3], ["seven", 0],
  ] as const)(
    "deals two legal, reproducible %s openers",
    (mode, opening) => {
      const deck = [...cheap.slice(0, 6), "mirror", "elixir-collector"];
      for (let seed = 1; seed <= 80; seed++) {
        const b = new Battle({ seed, mode, ai: false, deck, enemyDeck: deck });
        expect(b.rulesVersion).toBe(CURRENT_RULES);
        for (const p of Object.values(b.players)) {
          expect(p.elixir).toBe(opening);
          expect(p.hand).toHaveLength(4);
          expect(p.queue).toEqual(
            expect.arrayContaining(["mirror", "elixir-collector"]),
          );
          expect([...p.hand, ...p.queue].sort()).toEqual([...deck].sort());
        }
        expect(new Battle({ replay: b.exportReplay() }).players).toEqual(
          b.players,
        );
      }
    },
  );

  it.each([
    ["classic", 0, 28, 1],
    ["training", 0, 28, 1],
    ["classic", 3600, 14, 2],
    ["classic", 5400, 14, 2],
    ["classic", 7200, 9.3, 3],
    ["double", 0, 14, 2],
    ["double", 7200, 14, 2],
    ["triple", 0, 9.3, 3],
    ["seven", 0, 4, 7],
    ["ramp", 0, 28, 1],
    ["ramp", 1800, 14, 2],
    ["ramp", 3600, 9.3, 3],
    ["ramp", 5400, 7, 4],
    ["ramp", 7200, 5.6, 5],
  ] as const)(
    "fills a %s bar at tick %i in %ds",
    (mode, tick, seconds, multiplier) => {
      const b = match(mode);
      b.tick = tick;
      b.players.blue.elixir = 0;
      expect(b.multiplier).toBe(multiplier);
      expect(b.elixirRate).toBeCloseTo(10 / seconds, 10);
      const steps = Math.round(seconds / STEP);
      for (let i = 1; i < steps; i++) b.step();
      expect(b.players.blue.elixir).toBeCloseTo(10 - 10 / steps, 10);
      b.step();
      expect(b.players.blue.elixir).toBeCloseTo(10, 10);
      b.step();
      expect(b.players.blue.elixir).toBe(10);
    },
  );

  it.each([
    [3599, 28, 14],
    [7199, 14, 9.3],
  ])(
    "integrates the interval starting at tick %i once",
    (tick, before, after) => {
      const b = match();
      b.tick = tick;
      b.step();
      expect(b.players.red.elixir).toBeCloseTo(6 + (STEP * 10) / before, 12);
      expect(b.events.filter((event) => event.type === "phase")).toHaveLength(
        1,
      );
      b.step();
      expect(b.players.red.elixir).toBeCloseTo(
        6 + STEP * 10 * (1 / before + 1 / after),
        12,
      );
    },
  );

  it.each([
    ["classic", 3599, 30],
    ["classic", 3600, 15],
    ["classic", 7199, 15],
    ["classic", 7200, 11],
    ["double", 0, 15],
    ["double", 7200, 15],
    ["triple", 0, 11],
    ["seven", 0, 2],
    ["ramp", 1799, 30],
    ["ramp", 1800, 15],
    ["ramp", 3600, 11],
    ["ramp", 5400, 8],
    ["ramp", 7200, 6],
  ] as const)(
    "locks only the %s slot played at tick %i for %i ticks",
    (mode, tick, ticks) => {
      const b = match(mode);
      b.tick = tick;
      b.players.blue.elixir = 8;
      expect(b.play("blue", 0, 4, 22).ok).toBe(true);
      expect(b.drawTicksLeft("blue", 0)).toBe(ticks);
      expect(b.play("blue", 1, 12, 22).ok).toBe(true);
      for (let i = 1; i < ticks; i++) b.step();
      const before = structuredClone(snapshot(b));
      expect(b.play("blue", 0, 4, 22).ok).toBe(false);
      expect(snapshot(b)).toEqual(before);
      b.step();
      expect(b.play("blue", 0, 4, 22).ok).toBe(true);
    },
  );

  it.each(["triple", "ramp", "seven"] as const)(
    "announces only real rate changes in %s and rejects pre-90 imports",
    (mode) => {
      const battle = match(mode);
      expect(() => new Battle({ replay: { ...battle.exportReplay(), version: 89 } }))
        .toThrow(/mode/);
      for (const tick of [3600, 7200]) {
        battle.tick = tick;
        const cue = announcementAt(battle);
        if (mode === "ramp") {
          expect(cue?.overrides.TID_X2_ELIXIR).toBe(tick === 3600 ? "X3 Elixir" : "X5 Elixir");
        } else {
          expect(cue?.name).toBe("print_60secondsLeft_overtime");
          expect(cue?.overrides).toEqual({});
        }
      }
      battle.tick = 5400;
      expect(battleClock(battle)).toEqual({ overtime: true, remaining: 120 });
      expect(announcementAt(battle)?.overrides.TID_60S).toBe("+120s");
    },
  );

  it.each(["standard", "friendly", undefined] as const)(
    "uses two minutes of overtime for %s Classic",
    (pacing) => {
      const b = new Battle({ seed: 42, ai: false, pacing });
      b.tick = 5400;
      expect(battleClock(b)).toEqual({ overtime: true, remaining: 120 });
      expect(announcementAt(b)?.overrides.TID_60S).toBe("+120s");
      b.tick = 7200;
      expect(announcementAt(b)?.overrides.TID_X2_ELIXIR).toBe("X3 Elixir");
      b.tick = 8998;
      b.entities.find((e) => e.team === "red" && !e.king)!.hp--;
      b.step();
      expect(b.winner).toBeNull();
      b.step();
      expect([b.tick, b.winner, b.reason]).toEqual([
        9000,
        "blue",
        "Tiebreaker",
      ]);
    },
  );

  it("keeps Double at 2× through the final minute and retains old Double recordings", () => {
    const live = match("double");
    const old = new Battle({ replay: { ...live.exportReplay(), version: 67 } });
    expect(old.players.red.elixir).toBe(5);
    live.tick = old.tick = 7200;
    expect(announcementAt(live)?.name).toBe("print_60secondsLeft_overtime");
    expect(announcementAt(old)?.overrides.TID_X2_ELIXIR).toBe("X3 Elixir");
    expect([live.multiplier, old.multiplier]).toEqual([2, 3]);
  });

  it("restores an in-progress draw when rewinding across a checkpoint", () => {
    const b = match();
    for (let i = 0; i < 90; i++) {
      if (i === 55) expect(b.play("red", 1, 4, 10).ok).toBe(true);
      b.step();
    }
    const timeline = new ReplayTimeline(
      b.exportReplay(),
      (options) => new Battle(options),
    );
    for (const [tick, left] of [
      [90, 0],
      [60, 25],
      [84, 1],
      [85, 0],
      [60, 25],
    ]) {
      timeline.seek(tick);
      expect(timeline.display("red").drawTicksLeft("blue", 1)).toBe(left);
      expect(timeline.display("blue").drawTicksLeft("blue", 1)).toBe(0);
    }
  });
});

it.each([
  ["classic", 119], ["classic", 239], ["ramp", 59], ["ramp", 119],
  ["ramp", 179], ["ramp", 239], ["triple", 0], ["seven", 0],
] as const)("forecasts passive elixir funding against live %s steps at %i seconds", (mode, start) => {
  const b = match(mode);
  b.tick = start * 30;
  const timeline = matchTimeline(mode);
  const p = b.players.red;
  p.elixir = 6;
  const wait = timeline.ticksToAfford(b.tick, p.elixir, 10);
  expect(timeline.ticksToAfford(b.tick, p.elixir, 6)).toBe(0);
  expect(timeline.ticksToAfford(b.tick, p.elixir, 11)).toBe(Infinity);
  for (let i = 1; i < wait; i++) b.step();
  expect(canAfford(p.elixir, 10)).toBe(false);
  b.step();
  expect(canAfford(p.elixir, 10)).toBe(true);
});

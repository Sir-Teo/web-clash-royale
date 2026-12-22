import { describe, expect, it } from "vitest";
import { Battle, STEP } from "../src/game/engine";
import { CARDS } from "../src/game/cards";
import { leadFlight, MAX_LEAD, SnapshotClock, startMotion, startStride, trackMotion, trackStride } from "../src/render/motion";

describe("bodies between ticks", () => {
  it("continues a steady walk and ignores a single jump", () => {
    const m = startMotion(0, 5, 20);
    trackMotion(m, 1, 5, 19.95);
    expect([m.vx, m.vy]).toEqual([0, 0]); // One sample could be a knockback.
    trackMotion(m, 2, 5, 19.9);
    expect(m.vy).toBeCloseTo(-1.5);
    trackMotion(m, 2, 5, 19.9); // Several frames can draw the same tick.
    expect(m.vy).toBeCloseTo(-1.5);
    trackMotion(m, 3, 5, 21);
    expect(m.vy).toBe(0);
    expect(m.headingY).toBeGreaterThan(0);
  });
  it("measures peer snapshots over their real interval", () => {
    const m = startMotion(10, 5, 20);
    trackMotion(m, 12, 5.1, 20);
    trackMotion(m, 14, 5.2, 20);
    expect(m.vx).toBeCloseTo(1.5);
  });
  it("cancels crowd jitter, stops at once and forgets a rewind", () => {
    const m = startMotion(0, 5, 5);
    for (let t = 1; t < 8; t++) {
      trackMotion(m, t, 5 + (t % 2) * 0.03, 5 + t * 0.04);
      expect(m.vx).toBe(0);
    }
    expect(m.vy).toBeCloseTo(1.2);
    trackMotion(m, 8, m.x, m.y);
    expect([m.vx, m.vy, m.rawY]).toEqual([0, 0, 0]);
    expect(m.headingY).toBeCloseTo(1.2);
    trackMotion(m, 3, 9, 9);
    expect([m.rawX, m.rawY]).toEqual([0, 0]);
    trackMotion(m, 300, 1, 1);
    expect([m.rawX, m.rawY]).toEqual([0, 0]);
  });
});

describe("shots between ticks", () => {
  it("meets the simulation at the next tick for every card", () => {
    const styles = new Set<string>();
    let checked = 0;
    for (const card of CARDS) {
      const battle = new Battle({ seed: 7, ai: false });
      for (const team of ["blue", "red"] as const) {
        battle.players[team].elixir = 10;
        battle.players[team].hand[0] = team === "blue" ? card.id : "giant";
        const spell = card.type === "spell";
        battle.play(team, 0, 3.5, team === "red" ? 14 : spell ? 12 : 18);
      }
      for (let i = 0; i < 240; i++) {
        const next = new Map(battle.projectiles
          .filter((p) => p.flight && p.dropHeight === undefined && !(p.delay && p.delay > 1e-8))
          .map((p) => [p.id, { at: { ...leadFlight(p, STEP, { x: 0, y: 0 }) }, tx: p.tx, ty: p.ty }]));
        battle.step();
        for (const p of battle.projectiles) {
          const guess = next.get(p.id);
          // A moving target, a bounce or a deflection redirects the shot.
          if (!guess || guess.tx !== p.tx || guess.ty !== p.ty) continue;
          expect(Math.hypot(guess.at.x - p.flight!.x, guess.at.y - p.flight!.y),
            p.style).toBeLessThan(1e-9);
          styles.add(p.style);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(styles.size).toBeGreaterThan(25);
  });
  it("never passes the target and leaves the tick position untouched", () => {
    const p = { x: 0, y: 0, tx: 10, ty: 0, flight: { x: 9.9, y: 0 }, speed: 20 } as any;
    expect(leadFlight(p, STEP, { x: 0, y: 0 })).toEqual({ x: 10, y: 0 });
    expect(leadFlight(p, 0, { x: 0, y: 0 })).toEqual({ x: 9.9, y: 0 });
    expect(p.flight).toEqual({ x: 9.9, y: 0 });
  });
});

describe("friendly battle clock", () => {
  it("advances smoothly across uneven snapshot arrivals", () => {
    const clock = new SnapshotClock();
    let previous = 0, worst = 0, least = 1;
    const dt = 1 / 60;
    for (let i = 0; i < 1200; i++) {
      // Two-tick snapshots, each up to 25 ms late.
      const now = i * dt;
      let tick = 0;
      for (let s = 0; s * 2 * STEP + ((s * 7) % 6) * 0.005 <= now; s++) tick = s * 2;
      const time = tick * STEP + clock.lead(tick, dt);
      if (i > 120) {
        worst = Math.max(worst, time - previous);
        least = Math.min(least, time - previous);
      }
      previous = time;
    }
    expect(least).toBeGreaterThan(dt * 0.6);
    expect(worst).toBeLessThan(dt * 1.6);
  });
  it("holds during a stall, a pause and a new match", () => {
    const clock = new SnapshotClock();
    expect(clock.lead(100, 0)).toBe(0);
    expect(clock.lead(100, 0.02)).toBeCloseTo(0.02);
    expect(clock.lead(100, 0)).toBeCloseTo(0.02);
    expect(clock.lead(100, 5)).toBeCloseTo(MAX_LEAD);
    expect(clock.lead(130, 0.016)).toBe(0);
    clock.reset();
    expect(clock.lead(0, 0.016)).toBe(0);
  });
});

it("keeps a body on its walk while a paused frame redraws", () => {
  const stride = startStride();
  expect(stride.moving).toBe(false);
  trackStride(stride, 1 / 60, 0.02, 0, false);
  expect(stride).toEqual({ moving: true, dx: 0.02, dz: 0 });
  trackStride(stride, 0, 0, 0, false);
  expect(stride).toEqual({ moving: true, dx: 0.02, dz: 0 });
  trackStride(stride, 1 / 60, 0, 0, false);
  expect(stride.moving).toBe(false);
  trackStride(stride, 1 / 60, 0.02, 0, true);
  expect(stride.moving).toBe(false);
  expect(startStride({ x: 0, y: -0.03 })).toEqual({ moving: true, dx: 0, dz: -0.03 });
});

it("recognizes the slowest walk at quarter speed", () => {
  // Speed 0.75 while slowed and poisoned, at 60 frames per second.
  const step = 0.75 * 0.7 * 0.85 / 240;
  const stride = startStride();
  trackStride(stride, 1 / 240, step, 0, false);
  expect(stride.moving).toBe(true);
  // The settling tail of a stop at normal speed stays below the threshold.
  trackStride(stride, 1 / 60, 0.0019, 0, false);
  expect(stride.moving).toBe(false);
});

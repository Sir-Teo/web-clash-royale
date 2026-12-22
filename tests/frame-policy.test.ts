import { expect, it } from "vitest";
import {
  framePolicy,
  simulationBudget,
  MAX_TICKS_PER_FRAME,
} from "../src/render/frame-policy";

const running = {
  screen: "replay" as const,
  graphics: true,
  paused: false,
  multiplayer: false,
  finished: false,
  seeking: false,
  staticEnding: false,
  modal: null,
  resultShown: false,
  reducedMotion: false,
};
it("suspends stepping during a seek or graphics loss and resumes on recovery", () => {
  expect(framePolicy({ ...running, seeking: true }).advance).toBe(false);
  expect(framePolicy({ ...running, graphics: false }).advance).toBe(false);
  expect(framePolicy(running)).toEqual({ advance: true, frozen: false });
});
it("lets endings animate until held or finished and keeps peer updates alive", () => {
  const paused = { ...running, paused: true };
  expect(framePolicy(paused)).toEqual({ advance: false, frozen: true });
  expect(framePolicy({ ...paused, finished: true }).frozen).toBe(false);
  expect(
    framePolicy({ ...paused, finished: true, staticEnding: true }).frozen,
  ).toBe(true);
  expect(
    framePolicy({ ...paused, screen: "battle", multiplayer: true }).frozen,
  ).toBe(false);
  expect(
    framePolicy({ ...running, screen: "lobby", reducedMotion: true }),
  ).toEqual({ advance: false, frozen: true });
});
it("preserves the remaining 2x steps after a 400ms stall and bounds excessive debt", () => {
  const first = simulationBudget(0, 0.4 * 2);
  expect(first.discarded).toBe(0);
  const next = simulationBudget(first.pending - MAX_TICKS_PER_FRAME / 30, 0);
  expect(next.pending).toBeCloseTo(0.3);
  expect(simulationBudget(0.5, 2)).toEqual({ pending: 1, discarded: 1.5 });
});
it("rests behind the result and any dialog opened from it", () => {
  const finished = { ...running, screen: "battle" as const, finished: true, resultShown: true };
  for (const modal of ["result", "draft", "battle-mastery"])
    expect(framePolicy({ ...finished, modal }).frozen).toBe(true);
  expect(framePolicy({ ...finished, modal: null }).frozen).toBe(false);
  // A friendly battle can end under an open dialog. Its last moments still play.
  expect(framePolicy({ ...finished, modal: "pause", resultShown: false }).frozen).toBe(false);
});

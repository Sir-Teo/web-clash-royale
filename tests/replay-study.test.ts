import { expect, it } from "vitest";
import { Battle, type Replay } from "../src/game/engine";
import { studyMarkers, studyStops } from "../src/ui/replay-study";

function recording(): Replay {
  return {
    ...new Battle({ seed: 2 }).exportReplay(),
    duration: 121,
    actions: [
      { team: "blue", card: "knight", x: 4, y: 22, tick: 0 },
      { team: "red", card: "archers", x: 14, y: 8, tick: 0 },
      { team: "blue", card: "arrows", x: 6, y: 23, tick: 1 },
      { team: "red", card: "giant", x: 4, y: 8, tick: 119 },
      { team: "blue", card: "goblins", x: 4, y: 22, tick: 120 },
      { team: "red", card: "bomber", x: 14, y: 8, tick: 121 },
    ],
  };
}

it("groups simultaneous commands, keeps adjacent frames separate and leaves completion alone", () => {
  const replay = recording();
  const original = structuredClone(replay);
  expect([...studyStops(replay, "both")!]).toEqual([
    [1, "Viewed · Knight  /  Opponent · Archers"],
    [2, "Viewed · Arrows"],
    [120, "Opponent · Giant"],
  ]);
  expect(replay).toEqual(original);
});
it("study filters follow the camera on either side", () => {
  const blue = recording();
  const red = { ...blue, perspective: "red" as const };
  expect([...studyStops(blue, "viewed")!.keys()]).toEqual([1, 2]);
  expect([...studyStops(red, "opponent")!.keys()]).toEqual([1, 2]);
  expect([...studyStops(red, "viewed")!.keys()]).toEqual([1, 120]);
  expect(studyStops(red, "viewed")!.get(1)).toEqual("Viewed · Archers");
  expect(studyStops(blue, "opponent")!.get(1)).toEqual("Opponent · Archers");
});
it("disabled and empty recordings render no markers", () => {
  expect(studyStops(recording(), "off")).toBeNull();
  expect(studyMarkers(null, 100)).toBe("");
  const empty = { ...recording(), duration: 0, actions: [] };
  expect(studyMarkers(studyStops(empty, "both"), 0)).toBe("");
});
it("bounds decorative timeline marks independently of exact stop frames", () => {
  const stops = new Map(
    Array.from({ length: 1000 }, (_, i) => [i + 1, "Play"] as const),
  );
  const html = studyMarkers(stops, 1001);
  expect(html.match(/<i /g)?.length).toBeLessThanOrEqual(201);
  expect(stops.size).toBe(1000);
});
it("tells an ability apart from the card play", () => {
  const replay = recording();
  replay.actions = [
    { team: "blue", card: "golden-knight", x: 4, y: 22, tick: 0 },
    { team: "blue", card: "golden-knight", x: 4, y: 22, tick: 60, ability: true },
  ];
  expect([...studyStops(replay, "both")!.values()]).toEqual([
    "Viewed · Golden Knight", "Viewed · Golden Knight ability",
  ]);
});

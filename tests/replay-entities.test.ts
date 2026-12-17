import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { Battle, type Replay, type Team } from "../src/game/engine";
import { cardsForRules, type CardId } from "../src/game/cards";

// Captured from the original separate constructors. Include absent vs undefined
// keys because the old combat paths check the presence of certain properties.
it("retains the pre-64 tower, troop, building and cloned spawn records", () => {
  const digest = createHash("sha256");
  const base = new Battle({ seed: 42, ai: false }).exportReplay();
  for (let version = 1; version <= 63; version++) {
    const b = new Battle({
      replay: { ...base, version: version as Replay["version"] },
    });
    const stage = b as unknown as {
      spawn(
        card: CardId,
        team: Team,
        x: number,
        y: number,
        audio: boolean,
        deploy: number,
        options: { visualDelay?: number; laneHintX: number; cloned?: boolean },
      ): void;
    };
    for (const c of Object.values(cardsForRules(version))) {
      if (c.kind === "spell") continue;
      stage.spawn(c.id, "blue", 4, 22, false, 1, { visualDelay: 0.1, laneHintX: 3 });
      stage.spawn(c.id, "red", 12, 9, false, 1, { laneHintX: 13, cloned: true });
    }
    digest.update(JSON.stringify(b.entities));
    digest.update(
      JSON.stringify(b.entities.map((entity) => Object.keys(entity))),
    );
  }
  expect(digest.digest("hex")).toBe(
    "e0ddd36957d96da2fa05b0e99c1131b189a558afd6e9a84de996b539411d5e90",
  );
});

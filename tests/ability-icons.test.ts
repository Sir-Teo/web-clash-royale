import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import icons from "../reference/client/apk-ability-icons.json";
import { heroes } from "../src/game/heroes";
import { abilities } from "../src/game/champions";
import { isPlayableCard } from "../src/game/playable-cards";
import settings from "../src/game/apk-interactions.json";

it("provides the package ability button for every Hero and Champion", () => {
  const roster = {...heroes,...abilities};
  expect(Object.keys(roster)).toHaveLength(27);
  expect(Object.keys(icons).sort()).toEqual(Object.keys(roster).sort());
  const hashes = new Set<string>();
  for (const [id,record] of Object.entries(icons)) {
    expect(isPlayableCard(id)).toBe(true);
    const bytes=readFileSync("public/assets/ui/abilities/"+id+".png");
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(record.sha256);
    expect(bytes.readUInt32BE(16)).toBe(bytes.readUInt32BE(20));
    hashes.add(record.sha256);
  }
  expect(hashes.size).toBe(27);
  for(const [id,ability] of Object.entries(abilities)) {
    expect(ability.cost).toBe(settings.casts[id as keyof typeof abilities].cost);
    expect(ability.description.length).toBeGreaterThan(0);
  }
});

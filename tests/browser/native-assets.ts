import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// Readiness follows the built source bundle. Asset tests independently verify
// its exact exports, source geometry and hashes.
export const expectedEffects: number = JSON.parse(
  readFileSync("public/assets/effects/manifest.json", "utf8"),
).clips + Object.keys(JSON.parse(
  readFileSync("reference/client/apk-magic-arrows.json", "utf8"),
)).length + Object.keys(JSON.parse(
  readFileSync("reference/client/apk-mounted-art.json", "utf8"),
)).length + Object.keys(JSON.parse(
  readFileSync("public/assets/effects/apk-spells.json", "utf8"),
).clips).length;

import { CARDS } from "../../src/game/cards";
export const expectedCards = CARDS.length;
const animations: { textures: { sha256: string }[] }[] = JSON.parse(
  readFileSync("public/assets/animations/manifest.json", "utf8"),
).files;
export const expectedAnimations = animations.length;
export const expectedAtlases = new Set(
  animations.flatMap(file => file.textures.map(texture => texture.sha256)),
).size;
const buildings: { id: string }[] = JSON.parse(
  readFileSync("public/assets/buildings/manifest.json", "utf8"),
).files;
export const expectedBuildings = buildings.filter(b => b.id !== "furnace").length;
export const archivedBuildings = buildings.length;
export const expectedHealth: number = Object.keys(JSON.parse(
  readFileSync("public/assets/ui/health/health.json", "utf8"),
).clips).length;
export const expectedHealthRoots: number = Object.keys(JSON.parse(
  readFileSync("public/assets/ui/health/health.json", "utf8"),
).clips).filter((name) => !name.endsWith("_bar")).length;

/** Real matches fetch only artwork the active decks can display. Synthetic
 * roster fixtures still check the complete manifests above. */
export async function waitForMatchArt(page: Page) {
  await page.waitForFunction(() => {
    const art = (window as any).__arena?.state.matchArt;
    return art?.animations.includes("tower-princess") && art.buildings.includes("king") &&
      !art.missingAnimations.length && !art.missingBuildings.length;
  }, undefined, { timeout: 60000 });
}

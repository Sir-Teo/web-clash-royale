import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { compactGameDataPlugin } from "./scripts/lib/pack-data";

const webglPath = fileURLToPath(
  new URL("./src/render/webgl.ts", import.meta.url),
).replace(/\\/g, "/");
const SESSION_GAME_FILES = new Set([
  "playable-cards.ts",
  "match-pacing.ts",
  "emotes.ts",
  "quick-chat.ts",
]);
const RENDER_SHARED_UI = new Set([
  "/src/ui/dom.ts",
  "/src/ui/native.ts",
  "/src/ui/native-assets.ts",
  "/src/ui/health-data.ts",
]);

function normalizeChunkId(rawId: string): string {
  return rawId
    .replace(/^\0compact-data:/, "")
    .replace(/\.json\.js$/, ".json")
    .replace(/\\/g, "/");
}

function isAiOnly(
  rawId: string,
  getModuleInfo: (
    id: string,
  ) => { isEntry: boolean; importers: readonly string[] } | null,
  seen = new Set<string>(),
): boolean {
  if (seen.has(rawId)) return true;
  seen.add(rawId);
  const clean = normalizeChunkId(rawId);
  if (clean.endsWith("/src/game/ai.ts")) return true;
  const info = getModuleInfo(rawId);
  if (!info || info.isEntry || info.importers.length === 0) return false;
  return info.importers.every((imp) => isAiOnly(imp, getModuleInfo, seen));
}

function manualChunks(
  rawId: string,
  {
    getModuleInfo,
  }: {
    getModuleInfo: (
      id: string,
    ) => { isEntry: boolean; importers: readonly string[] } | null;
  },
): string | undefined {
  const id = normalizeChunkId(rawId);
  if (id.includes("/node_modules/three/") || id === webglPath) return "three";
  if (id.includes("/src/render/") && id !== webglPath) return "render";
  for (const uiPath of RENDER_SHARED_UI) {
    if (id.endsWith(uiPath)) return "render";
  }
  const gameIdx = id.indexOf("/src/game/");
  if (gameIdx >= 0) {
    const rel = id.slice(gameIdx + "/src/game/".length);
    if (SESSION_GAME_FILES.has(rel)) return undefined;
    if (isAiOnly(rawId, getModuleInfo)) return "ai";
    return "game";
  }
  return undefined;
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [compactGameDataPlugin()],
  build: {
    target: "es2022",
    cssTarget: "es2022",
    // Older WebKit retains failed preloads across reloads (webkit.org/b/270357).
    // Ordinary imports remain retryable; async chunk CSS still loads normally.
    modulePreload: false,
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  worker: {
    plugins: () => [compactGameDataPlugin()],
  },
});

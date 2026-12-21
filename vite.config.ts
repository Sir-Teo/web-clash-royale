import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { packArtwork } from "./scripts/lib/pack-artwork";
import { compactGameDataPlugin } from "./scripts/lib/pack-data";
import { phoneSheets } from "./scripts/lib/phone-sheets";

const webglPath = fileURLToPath(
  new URL("./src/render/webgl.ts", import.meta.url),
).replace(/\\/g, "/");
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
  // Both the main thread and the match worker use these alongside the simulation.
  if (id.endsWith("/src/ui/intro-settings.json") ||
      id.endsWith("/src/network/perspective.ts")) return "game";
  if (id.includes("/src/game/")) {
    if (isAiOnly(rawId, getModuleInfo)) return "ai";
    // Cache the versioned rules and tables independently. The page and
    // match worker both import this same chunk, including compacted JSON.
    if (id.endsWith(".json") || id.endsWith("/src/game/match-pacing.ts")) return "rules-data";
    return "game";
  }
  return undefined;
}

// Emit the module worker in the same graph as the page. Both entry points
// then import the same content-hashed simulation file from the offline cache.
function sharedHostWorker(): Plugin {
  const host = fileURLToPath(new URL("./src/network/peer-host-worker.ts", import.meta.url));
  const id = "\0host-worker-url";
  return {
    name: "shared-host-worker",
    enforce: "pre",
    apply: "build",
    resolveId(source) {
      if (source === "./peer-host-worker.ts?worker&url") return id;
    },
    load(source) {
      if (source !== id) return;
      const ref = this.emitFile({ type: "chunk", id: host, name: "peer-host-worker" });
      return `export default import.meta.ROLLUP_FILE_URL_${ref};`;
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [compactGameDataPlugin(), sharedHostWorker(), packArtwork(), phoneSheets()],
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
});

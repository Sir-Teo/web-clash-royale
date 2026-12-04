import { Server } from "node:http";
import { fileURLToPath } from "node:url";
import { lanOrigins } from "./server/lan";
import { defineConfig, type PluginOption } from "vite";
import { attachRooms } from "./server/rooms";
import { compactGameDataPlugin } from "./scripts/lib/pack-data";
const plugins: PluginOption[] = [compactGameDataPlugin()];
if (process.env.VITE_LEGACY_ROOMS === "1") {
  plugins.push({
    name: "arena-multiplayer",
    configureServer(server) {
      server.middlewares.use("/api/lan", (req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ origins: lanOrigins(req.headers.host) }));
      });
      if (server.httpServer instanceof Server) attachRooms(server.httpServer);
    },
  });
}
export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins,
  build: {
    target: "es2022",
    cssTarget: "es2022",
    // Older WebKit retains failed preloads across reloads (webkit.org/b/270357).
    // Ordinary imports remain retryable; async chunk CSS still loads normally.
    modulePreload: false,
    rollupOptions: {
      output: {
        manualChunks: {
          three: [
            "three",
            fileURLToPath(new URL("./src/render/webgl.ts", import.meta.url)),
          ],
        },
      },
    },
  },
  worker: {
    plugins: () => [compactGameDataPlugin()],
  },
});

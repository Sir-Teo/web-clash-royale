import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // The fast suite reuses workers. Saved profiles must not leak between tests.
    unstubGlobals: true,
  },
});

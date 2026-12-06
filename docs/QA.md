# Verification & QA

Browser Arena validates deterministic simulation rules, asset integrity, build-time data compaction, offline service-worker upgrades, and cross-browser UI/WebGL behavior through automated suites.

## Commands

| Command | Scope |
| --- | --- |
| `npm run check` | Complete release gate: full isolated Vitest suite (`npm test`), TypeScript strict check (`tsc --noEmit`), Vite production build, and offline service-worker manifest (`scripts/build-sw.mjs`). |
| `npm run test:fast` | Full Vitest unit & fidelity suite in `--no-isolate` mode (~15–25 s). |
| `npm test` | Full Vitest suite with per-file worker isolation. |
| `npm run test:e2e` | Playwright browser suite across desktop Chromium, phone Chromium, and phone WebKit (`tests/browser/`). Set `ARENA_PRODUCTION=1` to run against built `dist/`. |
| `npm run test:workflows` | End-to-end user workflow specs (`tests/workflows/`). |
| `npm run test:offline` | Verifies production offline boot, retained artwork, and a complete offline AI battle (`scripts/check-offline.mjs`). |
| `npm run test:cache-upgrade` | Verifies versioned and unversioned service-worker cache migrations and content-hash deduplication (`scripts/check-cache-upgrade.mjs`). |
| `npm run test:hosting` | Verifies deployed hosting headers, assets, and offline manifest (`scripts/check-hosting.mjs`). |
| `npm run test:rtc` | Opt-in WebRTC loopback connectivity diagnostic (`tests/diagnostics/`). |

## Core test invariants

- **Combat & replay determinism (`tests/`)**: Covers all 74 cards, rules versions 1–66 golden fixtures (`tests/fixtures/*-golden.json`), live-vs-replay state equivalence, checkpoint seeking, red-side perspective projection, and AI planners (spells, King defense, siege, spawners, Collector, Miner, Barrel, Graveyard, heavy beatdown).
- **Wire protocol & startup hygiene**: `tests/peer*.test.ts` verify signaling, chunk reassembly, event/state delta round-trips, loadout locking, rematches, and timeout recovery. `tests/mobile-startup.test.ts` asserts that `src/network/peer-client.ts` never imports simulation or card-stat tables.
- **Renderer & sprite fidelity**: `tests/sprite-geometry.test.ts` verifies exact Float32 triangle/attribute/group/bounding-sphere SHA-256 hashes across all 47,982 animation/building/effect frames against `tests/fixtures/sprite-geometry-golden.json`. `tests/sprite-cache.test.ts`, `tests/render-quality.test.ts`, `tests/scenery-batch.test.ts`, and `tests/pack-data.test.ts` verify LRU cache eviction, adaptive DPR/atlas limits, vertex-color batching, and lossless JSON compaction.
- **Asset manifest integrity**: `tests/assets.test.ts` validates checked-in asset manifests and byte-identical texture aliases.
- **Browser UI, layout & accessibility (`tests/browser/`)**: Covers responsive layouts from 320 × 300 compact viewports through 1440 × 900 desktop, 44-px touch targets, keyboard focus restoration across nested modals and rotations, zero-mutation paused replays, WebGL context-loss recovery, and live two-browser WebRTC matches.

# Verification & QA

Browser Arena validates deterministic simulation rules, asset integrity, build-time data compaction, offline service-worker upgrades, and cross-browser UI/WebGL behavior through automated suites.

## Commands

| Command | Scope |
| --- | --- |
| `npm run check` | Complete release gate: full isolated Vitest suite (`npm test`), TypeScript strict check (`tsc --noEmit`), Vite production build, and offline service-worker manifest (`scripts/build-sw.mjs`). |
| `npm run test:fast` | Full Vitest unit & fidelity suite in `--no-isolate` mode (~15–25 s). |
| `npm test` | Full Vitest suite with per-file worker isolation. |
| `npm run test:e2e` | Playwright browser suite across desktop Chromium, phone Chromium, and phone WebKit (`tests/browser/`). Run the full suite against Vite dev; select app-only specs when using `ARENA_PRODUCTION=1` with built `dist/`, which does not include `/tests/fixtures/`. |
| `npm run test:workflows` | End-to-end user workflow specs (`tests/workflows/`). |
| `npm run test:offline` | Verifies production offline boot, retained artwork, and starting an offline AI battle (`scripts/check-offline.mjs`). |
| `node scripts/check-match-soak.mjs` | Runs 860 full simulations across all 17 opponent decks, ranked and practice pacing, Training, and both friendly modes. Checks state invariants and deterministic replay endings and reports why matches ended. |
| `ARENA_FULL_MATCH=1 ARENA_LIVE_URL=http://127.0.0.1:5189 npx playwright test tests/browser/full-match.spec.ts --project=mobile-safari` | Plays a sound-on match at normal speed against the production preview. Checks real card deployments, Web Audio playback, frame gaps and input-to-render latency, then verifies the result and replay ending. Also run with `--project=desktop`. For comparable timings, run without other CPU-heavy jobs. |
| `ARENA_VISUAL_SWEEP=1 npm run test:e2e -- tests/browser/gameplay-rendering.spec.ts` | Renders all 74 cards for both teams and two complete automated matches in each browser project. Advances and audits every simulation-frame draw, saving deployment, movement, combat, and five-second match screenshots in the test output. Requires Vite, not production preview. |
| `npm run test:cache-upgrade` | Verifies versioned and unversioned service-worker cache migrations and content-hash deduplication (`scripts/check-cache-upgrade.mjs`). |
| `npm run test:hosting` | Verifies deployed hosting headers, assets, and offline manifest (`scripts/check-hosting.mjs`). |
| `npm run test:rtc` | Opt-in WebRTC loopback connectivity diagnostic (`tests/diagnostics/`). |

## Core test invariants

- **Combat & replay determinism (`tests/`)**: Covers all 74 cards, rules versions 1–66 golden fixtures (`tests/fixtures/*-golden.json`), live-vs-replay state equivalence, checkpoint seeking, red-side perspective projection, and AI planners (spells, King defense, siege, spawners, Collector, Miner, Barrel, Graveyard, heavy beatdown).
- **Wire protocol & startup hygiene**: `tests/peer*.test.ts` verify signaling, chunk reassembly, event/state delta round-trips, loadout locking, rematches, and timeout recovery. `tests/mobile-startup.test.ts` asserts that `src/network/peer-client.ts` never imports simulation or card-stat tables.
- **Renderer & sprite fidelity**: `tests/sprite-geometry.test.ts` verifies exact Float32 triangle/attribute/group/bounding-sphere SHA-256 hashes across all 47,982 animation/building/effect frames against `tests/fixtures/sprite-geometry-golden.json`. `tests/sprite-cache.test.ts`, `tests/render-quality.test.ts`, `tests/scenery-batch.test.ts`, and `tests/pack-data.test.ts` verify LRU cache eviction, adaptive DPR/atlas limits, vertex-color batching, and lossless JSON compaction.
- **Visible gameplay**: `tests/browser/gameplay-rendering.spec.ts` checks actual grass pixels on both battlefield halves and released deployment poses. Its opt-in sweep checks submitted world transforms on every draw; screenshots still need visual inspection, since finite/correct transforms alone do not prove that artwork looks right. `tests/log.test.ts` checks that all projectile-shadow styles stay above the native terrain during flight.
- **Asset manifest integrity**: `tests/assets.test.ts` validates checked-in asset manifests and byte-identical texture aliases.
- **Browser UI, layout & accessibility (`tests/browser/`)**: Covers responsive layouts from 320 × 300 compact viewports through 1440 × 900 desktop, 44-px touch targets, keyboard focus restoration across nested modals and rotations, zero-mutation paused replays, WebGL context-loss recovery, and live two-browser WebRTC matches.

## Production streaming checks

After `npm run build`, run `ARENA_PRODUCTION=1 npx playwright test tests/browser/streaming.spec.ts --project=mobile`. This suite clears the all-art preference used by the existing visual suites. It checks fresh lobby response bytes, atlas size, asset release, replay sleep, storage failures, graphics controls, and opponent load failures and cancellation.

For a production preview on port 5189, run `npm run test:offline` and `ARENA_PHONE=1 npm run test:offline`. The two runs verify that the appropriate texture variant is cached and that play still works offline. Run `npm run test:hosting` separately with port 5189 free. It rebuilds for a subpath, so run `npm run build` afterward to restore the default base.

The production job also runs `node scripts/profile-startup.mjs --retry`. The proxy substitutes an incorrect response late in a fresh install, verifies the retry control, restores the asset and starts a game after a network-disabled reload. The check fails if the preview transfers the same non-empty lobby paths again during the download. Run without flags to measure the first deployment and idle visits at 10 and 30 seconds.

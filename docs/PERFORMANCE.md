# Performance

This document summarizes the performance architecture across simulation, AI, networking, WebGL rendering, native SVG UI, and bundle delivery, along with verified benchmark results and reproducible profiling commands.

## Simulation & AI

- **Packed Y-sorted 36-column spatial index** (`src/game/battle-core.ts`): Per-team column slices store contiguous `Float64Array` coordinates/radii and bitflags with monotonic Y early-exit, per-column Y-interval skipping, outward occupied-column spiral search, and O(1) death/same-column updates.
- **Branchless 3-bucket collision grid** (`separateGroup` in `src/game/battle-core.ts`): Uses `maxScale = 0.99 / maxPad` on a 32 × 32 dynamic bitmask grid so every entity's overlap envelope spans at most 3 buckets per axis, cutting full `Math.hypot` calls by 95.9% while preserving bit-exact IEEE-754 distances and SHA-256 entity hashes.
- **Step ID directory & hot-loop guards**: `beginStepIndex` caches direct entity/meta tables by ID (avoiding repeated card-name hash lookups), skips idle active towers via X-axis bounds, guards charge damage on `meta.isCharger`, and avoids point-object allocations on single-target impacts.
- **Allocation-free AI hot paths** (`src/game/ai.ts`, `spell-targeting.ts`, `spell-reservations.ts`, `king-defense.ts`, `army-targeting.ts`, `spawner-targeting.ts`): Single-pass entity scans, zero-alloc idle fast paths (`ZERO_RESERVATION`, empty attempts), lazy forecast construction, gated motion-path generation (only when Tornado/Hog/Balloon are active), and exact value early-exits before candidate grid scoring.
- `ReplayTimeline` stores a canonical checkpoint every 60 ticks. Seeking within the prepared range needs at most 59 steps. A detached simulation prepares future checkpoints in idle slices and shares them between perspectives. Jumps more than 180 ticks beyond the available position reuse this simulation. It yields after 180 ticks or about 4 ms, whichever comes first, and publishes the destination only when ready. The clock shows the requested position while the arena holds the current board. Changing the target retains completed checkpoints. Cancellation, tab hiding, graphics loss and exit discard the pending request.

### Measuring immediate replay jumps

Run a production preview on localhost, then use `ARENA_PROFILE_URL=http://127.0.0.1:5189 node scripts/profile-replay-jumps.mjs`. Set `ARENA_BASELINE_URL` to a second local preview to alternate builds and `ARENA_PROFILE_ROUNDS` to change the five-round default. Set `ARENA_PROFILE_SETTLE=1` for a separate comparison after the paused opening has gone 250 ms without rendering or scheduling another arena frame. Both modes disable checkpoint preparation.

The probe opens the recorded 5,400-tick match, disables idle checkpoint preparation and jumps to its end. It checks the winner, action count and match time every round. The JSON summary gives medians in milliseconds. `inputMs` measures input dispatch. `timerMs` measures when an already queued timer can run. `simulationMs` measures when the destination state is available. `drawMs` measures the first observed animation frame after the renderer submits the destination draw. These results include browser scheduling and use software WebGL. Actual phone display latency requires hardware measurements.

## Wire protocol & snapshots

- **Delta event & entity codec** (`src/network/peer-event-window.ts`): Encodes incremental entity/projectile/area diffs and sliding event windows, reducing serialized UTF-8 wire traffic by ~64% in full matches.
- **Backpressure-aware encoding** (`src/network/peer-client.ts`): Skips delta construction for ordinary snapshots that would be discarded when the channel is congested; the last sent baseline remains intact and final replay snapshots are still sent.
- **2-shape V8 hidden-class normalization**: `unpackPeerState` / `unpackEntities` normalizes decoded JSON entities into two fixed V8 hidden classes (tower and unit) tracked per snapshot via `WeakSet`, keeping `{ ...prev }` spreads polymorphic instead of megamorphic and avoiding dictionary-mode transitions on deleted keys.
- **Shared fast cloners**: Imports flat cloners from `src/game/replay-checkpoint.ts` (zero simulation/card-stat runtime dependency, guarded by `tests/mobile-startup.test.ts`).

## WebGL renderer & staged asset loading

- **Indexed interleaved sprite geometry** (`src/render/sprites.ts`): Compiles each unique SC1 animation frame into one 12-float interleaved vertex buffer plus one index buffer allocated from 64-KiB `ArrayBuffer` slabs (49.1% fewer stored vertices, 44.9% fewer bytes across all 47,982 frames, 100% Float32 golden-hash exact). Skips zero-initialized `z = 0` and zero `scAdd` stores, uses a 2D `boundingSphere` fast path for single-layer frames (47.5% of frames), and bounds inactive cache residency to 8 MiB via an O(N) LRU trimmer with a bulk whole-asset eviction fast path.
- **Two-stage priority asset loading** (`src/render/arena.ts`, `buildings.ts`, `sprites.ts`):
  - **Stage 1** loads arena floor, shelf-packed scenery billboard atlas, King/Princess towers, Tower Princess sprite, and health bars first so the lobby drops to native 16-draw-call rendering immediately (~7.8 MB initial lobby transfer instead of 65+ MB).
  - The scenery atlas tries narrower shelves at full resolution and extrudes each tile's edges on a reusable tile-sized canvas. On desktop Chromium, the RGBA atlas went from 30.9 MiB (7678 × 1056) to 18.9 MiB (810 × 6118), and the combined source area of the 76 canvas self-copies went from 616 to 32 megapixels. The 1024 px phone atlas limit is unchanged.
  - The second stage waits for a match, then loads effects and the decks’ troop and building dependencies. Troop requests run four at a time on mobile and twelve on desktop. The renderer releases unused families and shared textures once they have no remaining users.
  - Fallback 3D models (`src/render/models.ts`) use vertex-color batching (`batchSceneryColors`), dropping early fallback draw calls from 101 to 11.
- **Instanced batching & zero-stall WebGL lifecycle**: `SpriteBatcher`, `GroundBatcher`, `SparkParticles`, and `DestructionEffects` batch identical frames/markers/particles with dirty-span instance matrix uploads. `Arena.resize()` and `adaptResolution()` guard against redundant `WebGLRenderer.setSize` / `setPixelRatio` backbuffer reallocations, and `prewarmShaders()` warms unique core, uninstanced shadow/ring, and effect/particle shader programs via `compileAsync`.
- The animated lobby targets 15 FPS and sleeps under reduced motion or a modal. Active solo games and replays adapt resolution to delivered frames. Coarse-pointer devices target 30 FPS with a maximum pixel ratio of 1 and combat sheets up to 1024 pixels. The desktop target is 60 FPS. Paused solo play and static replay scores sleep until a redraw is requested.

## Native SVG UI & bundle delivery

- **Retained SVG trees** (`src/ui/native.ts`): Reuses existing SVG DOM across animation frames (97.3% fewer SVG rebuilds, 96.0% fewer created elements across elixir, intro, HUD, and ending timelines) with frozen shape/style caches and a shared 4-decode image queue (`src/ui/native-assets.ts`).
- **Sound effects bypass media sessions** (`src/game/audio.ts`): A gesture-unlocked Web Audio mixer shares in-flight decodes and retains up to 16 MiB of decoded effects. The opening preloads up to three effects at a time for the active decks to keep cold decoding out of attack and deployment timing. Short cues no longer enter WebKit's Now Playing media-session scans; music still streams independently. Effect playback speed uses resampling, so changing replay speed also changes the pitch of effects. Music retains its existing pitch behavior.
- **Code splitting & lazy hydration**: `ai` (62.6 kB / 22.8 kB gz), `peer-client` (44.7 kB / 13.8 kB gz), and `card-details` (11.8 kB / 4.1 kB gz) load lazily on demand. `scripts/lib/pack-data.ts` compacts and lazily hydrates large static JSON tables (`destruction-data.json`, `combat-audio-data.json`, `death-audio-data.json`, `combat-data.json`, `placement-bounds-data.json`, `charge-marker-data.json`, `screen-shake-data.json`, and all 8 filter timelines) so cold lobby startup parses none of them eagerly.

## Historical benchmarks

For current default loading, combat atlas and frame measurements, see the [audit follow-up](AUDIT-FOLLOWUP.md). The comparisons below describe earlier builds.

Measured on this Linux VM (Node 22.23.5, Chromium headless SwiftShader at 390 × 844 mobile viewport) comparing commit `3dda7c8` baseline vs. current worktree with 100% bit-exact simulation and sprite golden hashes:

| Workload | Baseline | Optimized | Improvement |
| --- | ---: | ---: | ---: |
| 10 full dual-AI battles (25,295 steps) — total | 290.10 ms | 181.02 ms | **-37.6%** |
| — simulation step time | 133.74 ms | 113.29 ms | **-15.3%** |
| — AI decision time | 154.94 ms | 67.73 ms | **-56.3% (2.29×)** |
| Retarget churn (300 steps, 120 units) | 40.05 ms | 31.24 ms | **-22.0%** |
| Collision separation (300 steps, 126 units) | 10.04 ms | 9.74 ms | **-3.0%** |
| 4,000 snapshots (9 entities) | 2.90 ms | 2.28 ms | **-21.4%** |
| Wire delta decode (1,200 live frames) | 39.62 ms | 23.63 ms | **-40.4%** |
| 240 red-side replay seeks (1,902-tick match) | 31.50 ms | 29.10 ms | **-7.6%** |
| Sprite cache warm / trim (34,429 frames, 8 MiB) | 1,199 / 54.2 ms | 771 / 25.0 ms | **-35.7% / -53.9%** |
| Chrome mobile WebGL `jsFrameMs` avg / p95 | 42.3 / 546.9 ms | 3.03–10.35 / 6.7–13.7 ms | **-75.5% to -92.8% / -97.5% to -98.8%** |
| Chrome mobile initial lobby draw calls | 101 | 11–12 | **-88.1% to -89.1%** |
| Initial lobby transfer (HTTP reqs / MB) | 153 / 65.3 MB | 41 / 7.8 MB | **-73.2% / -88.0%** |
| Cold-startup `main.js` chunk (raw / gzip) | 257.3 / 79.9 kB | 214.3 / 66.4 kB | **-16.7% / -16.9%** |

On macOS, a sound-on, phone-sized WebKit match originally hit a 16.4 s
frame gap; pooling media elements still left a 6.6 s gap. A native sample
showed the main thread in WebKit's Now Playing eligibility scans. With Web
Audio effects, a 180 s production match finished in 179 s wall time at
29.8 rendered FPS, with a longest frame gap of 161 ms. It completed 30 touch
deployments, with worst press-to-render and drop-to-render times of 55 ms
and 75 ms, respectively.
Desktop Chromium under SwiftShader also completed and replayed a full match,
but its slowest drop-to-render was about 543 ms. These are individual runs
on a shared host, not device-wide performance guarantees.

On macOS with Node 22.23.5, a subsequent simulation pass compared `8734da5`
with constant-time occupied-column lookup, cheaper defensive threat ranking,
simpler distant-lane boundary checks, and deferred target lookup for fixed-aim
projectiles. Five alternating pairs of processes each ran three warmups and
nine timed samples:

| Workload | Baseline | Optimized |
| --- | ---: | ---: |
| 17 seeded matches vs. built-in AI (99,077 ticks) | 113.979 ms | 111.158 ms |
| Dense retarget churn (300 steps, 126 entities) | 5.687 ms | 5.563 ms |
| Collision-only control (300 steps, 126 entities) | 2.001 ms | 1.975 ms |

Values are medians of the process medians. Full matches were faster in all
five pairs. Match-state hashes (including actions and events) and swarm
entity hashes matched in every sample. The collision-only change is within
timing noise; the collision algorithm was not changed.

## Reproducing profiles

```sh
node scripts/profile-engine.mjs                  # 120-unit retarget churn + SHA-256 hash
node scripts/profile-engine.mjs --collisions     # 126-unit separation + distance call count
node scripts/profile-engine.mjs --matches        # Seeded complete AI matches + SHA-256 state hash
node scripts/profile-engine.mjs --matches --reference=8734da5
node scripts/profile-sprite-geometry.mjs         # Full 47,982-frame Float32 golden hash audit
node scripts/profile-sprite-cache.mjs            # Full 49-asset warm + 8 MiB LRU trim profile
node scripts/profile-native-ui.mjs               # Retained vs reference SVG construction (Vite :5188)
node scripts/profile-runtime.mjs --phone         # Delivered renders, callback costs, gaps and tasks
node scripts/profile-peer.mjs                    # Compare full and reduced worker messages
node scripts/profile-startup.mjs                 # Production preview on 5189, including the offline pack
node scripts/profile-paused.mjs                  # Paused replay zero-redraw / zero-mutation probe (Vite :5188)
```

The sprite-cache profile reports logical cached geometry bytes and separately
counts unique backing buffers, including slab slack. The LRU budget applies to
logical bytes; neither measure represents process RSS or GPU memory.

When a desktop renderer cannot sustain its frame-rate target, it can lower its
backbuffer scale to 0.625 without changing the arena layout or simulation.
To isolate fill-rate cost in a crowded scene, compare
`node scripts/profile-runtime.mjs --stress --swarms=8` with the same command
using `--ratio=0.625`.

The stress fixture also accepts `--no-aa` for an antialiasing comparison. Use the development server on port 5188 for fixture runs. Start a default-base production preview on port 5189 for the startup profiler. It measures fresh mobile Chromium contexts through a loopback HTTP proxy. Body sizes exclude headers. Its deployment timing runs from pointer down to an observed arena render with a changed hand. Physical screen latency requires device instrumentation.

The live profiler counts requestAnimationFrame callbacks separately from actual arena renders and estimates missed frames from elapsed time and the target rate. It disables sound and service workers. Compare device timings under equivalent conditions. The diagnostics `pendingSimulationSeconds` and `discardedSimulationSeconds` track queued local steps and cumulative local catch-up loss. A frame processes up to 15 ticks, carrying excess time up to a one-second backlog. Visibility changes reset the local clock. Friendly simulation runs on the host worker's clock.

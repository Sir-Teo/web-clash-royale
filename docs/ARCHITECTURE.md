# Architecture

Browser Arena is a static TypeScript + Three.js + Vite application with zero backend dependencies. Solo battles run directly in the main thread (or deterministically during replay seeks), and friendly 1v1 battles run the same canonical engine inside a dedicated Web Worker on the inviting browser.

## Module layout

| Directory | Responsibility |
| --- | --- |
| `src/game/` | Deterministic 30-Hz combat simulation (`battle-core.ts`, `engine.ts`), 74-card roster (`cards.ts`, `playable-cards.ts`), versioned combat tables (`combat.ts`), AI opponent/targeting planners (`ai.ts`, `spell-targeting.ts`, `king-defense.ts`, `army-targeting.ts`, `siege-targeting.ts`, `spawner-targeting.ts`, `collector-targeting.ts`, `miner-targeting.ts`, `barrel-targeting.ts`, `graveyard-targeting.ts`), replay checkpoints (`replay-checkpoint.ts`, `replay-file.ts`), profile persistence (`profile.ts`), and combat/death audio (`audio.ts`, `combat-audio.ts`, `death-audio.ts`). |
| `src/network/` | Lazy-loaded WebRTC peer session (`session.ts`, `peer-client.ts`, `peer-host-worker.ts`, `peer-match.ts`), `CR1.` invite/reply signaling and chunking (`peer-signaling.ts`), player loadout validation (`peer-player.ts`), state/event delta wire codec (`peer-event-window.ts`), and perspective mirroring (`perspective.ts`). |
| `src/render/` | Orthographic Three.js arena (`arena.ts`), indexed/interleaved SC1 sprite builder & LRU cache (`sprites.ts`), instanced sprite/ground/spark batchers (`sprite-batcher.ts`, `ground-batcher.ts`, `spark-particles.ts`), native buildings/effects/particles/health (`buildings.ts`, `effects.ts`, `destruction.ts`, `health.ts`), color/status filters (`sprite-filter.ts`, `*-filter.ts`), screen shake (`screen-shake.ts`), and adaptive pixel-ratio quality (`quality.ts`, `texture.ts`). |
| `src/ui/` | Retained native SVG renderer (`native.ts`), shared 4-decode image queue (`native-assets.ts`), HUD, elixir bar, intro/ending/announcements, emotes, card portraits/details, replay controls, and responsive CSS modules. |
| `scripts/` | Build-time JSON packer (`scripts/lib/pack-data.ts`), offline service worker generator (`build-sw.mjs`), SC1/asset importers (`import-*.mjs`), and profiling harnesses (`profile-*.mjs`). |

## Deterministic simulation

- **Grid & clock**: 18 × 32 tile arena advancing at a fixed 30 Hz (`STEP = 1 / 30`), with the blue player at the bottom and bridges at `x = 4` and `x = 14` across the river at `y = 16`.
- **Spatial indexing**: `Battle` builds a per-step Y-sorted 36-column spatial index per team (`blueCol*` / `redCol*`) for O(1) column-window target acquisition and a branchless 3-bucket 32 × 32 dynamic bitmask grid in `separateGroup` for deterministic troop separation.
- **Rules versioning (1–66)**: New battles use rules version 66 (archived 1.8.1 card stats, radii, formations, spell durations, Freeze target capture, stun windup pausing with Sparky/Inferno reset, Clone shields & fresh charge timers, structure/collector Rage & slow scaling, step-start admission snapshots, and Classic overtime pacing). Historical replays retain exact bit-for-bit rules versions 1–66; `updateLegacyCombat()` preserves version-1 replay compatibility.
- `ReplayTimeline` stores a canonical checkpoint every 60 ticks. Seeking within the prepared range needs at most 59 steps. A detached simulation prepares future checkpoints in idle slices and shares them between perspectives. Jumps more than 180 ticks beyond the available position reuse this simulation. It yields after 180 ticks or about 4 ms, whichever comes first, and publishes the destination only when ready. The clock shows the requested position while the arena holds the current board. Changing the target retains completed checkpoints. Cancellation, tab hiding, graphics loss and exit discard the pending request.

## AI system

`src/game/ai.ts` is dynamically imported only for solo/practice matches and uses the exact same elixir, hand, and placement validator as human commands:

- **17 curated decks** (`opponents.ts`) spanning all 74 cards (Giant push, Hog cycle, Lava Clone, Golem Night Witch, siege, spawner huts, Goblin Barrel, Miner, Graveyard, etc.).
- **Threat & King defense** (`king-defense.ts`, `ai.ts`): evaluates imminent lethal King damage, Lightning blocker shifts under Tornado, defensive Freeze/Tornado timing, melee intercept leading, and defensive Miner tunnels (`miner-intercept.ts`).
- **Spell reservations & targeting** (`spell-targeting.ts`, `spell-reservations.ts`, `spell-approach-paths.ts`): tracks friendly projectiles, Poison, and Lightning already in flight, leads Tornado/Hog/Balloon motion paths, and skips wasted casts.
- **Macro planners**: Elixir Collector (`collector-targeting.ts`), spawner huts (`spawner-targeting.ts`), X-Bow/Mortar siege (`siege-targeting.ts`), offensive Miner (`miner-targeting.ts`), Goblin Barrel (`barrel-targeting.ts`), Graveyard (`graveyard-targeting.ts`), and heavy beatdown armies (`army-targeting.ts`).

## Rendering & staged asset loading

`Arena` (`src/render/arena.ts`) renders the battlefield with an orthographic Three.js camera, vertex-color batched static diorama geometry, and a shelf-packed single-atlas scenery billboard mesh:

- The streaming renderer loads scenery, health bars and towers for the lobby. It requests deck dependencies when a match starts. In friendlies it requests the local deck and visible enemy families. The all-art preference still supports full visual sweeps.
- **Indexed interleaved sprite geometry**: `spriteGeometry()` packs each unique animation frame into one 12-float interleaved vertex stream plus a 16-bit/32-bit index buffer allocated from 64-KiB `ArrayBuffer` slabs, bounded by an 8-MiB LRU cache (`trimGeometryCache`).
- **Instanced batching & shader prewarming**: `SpriteBatcher` batches identical unfiltered frames, coplanar Princess Tower layers, and native health bars; `GroundBatcher` batches shadows and team rings; `SparkParticles` and `DestructionEffects` render particles via instanced meshes with partial dirty-span matrix uploads. `prewarmShaders()` warms unique shader variants via `compileAsync` to eliminate mid-battle compilation stalls.
- **Retained native SVG UI**: `renderRetainedNativeFrame()` keeps a single SVG tree per widget while only transforms, opacity, or color filters change, using frozen artwork caches (`freezeNativeArtwork`).

## Code splitting & offline caching

`vite.config.ts` splits the build into dedicated chunks:

- **Initial load**: `main`, `game`, `render`, and tree-shaken `three`.
- The lobby prefetches AI and card details. Solo and practice starts wait for a callable opponent. Friendly sessions load the peer code through `src/network/session.ts`.
- **Build-time data compaction**: `scripts/lib/pack-data.ts` compacts static combat, audio, destruction, filter-timeline, charge-marker, screen-shake, and placement-bounds JSONs at build time with lazy first-use hydration, leaving source JSONs untouched on disk.
- The production Settings download installs a verified release for offline play. The worker selects one set of textures and checks matching cached responses before reusing them. Updates activate from the lobby.

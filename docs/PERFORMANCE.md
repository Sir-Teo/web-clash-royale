# Performance

This document summarizes the performance architecture across simulation, AI, networking, WebGL rendering, native SVG UI, and bundle delivery, along with verified benchmark results and reproducible profiling commands.

## Simulation & AI

- **Projectile launches** reuse versioned attack traits for speed, launch position and height. Princess volleys cache their four fixed-point directions. Only their randomized distances vary per shot. The combat loop builds one array of decorative goals.

- **Spatial index** — Both sides use [the same 36-column index](../src/game/team-spatial-index.ts). With 16 or more candidates, dense scans use columns sorted by Y. Counting, scattering and lookup reuse one boundary array. Same-column movement updates the affected range. Crossing a boundary invalidates the columns until the next dense query.
- **Branchless 3-bucket collision grid** (`separateGroup` in `src/game/battle-core.ts`): Uses `maxScale = 0.99 / maxPad` on a 32 × 32 dynamic bitmask grid so every entity's overlap envelope spans at most 3 buckets per axis, cutting full `Math.hypot` calls by 95.9% while preserving bit-exact IEEE-754 distances and SHA-256 entity hashes.
- **Entity lookup** — A typed array maps ordinary entity IDs to roster slots. The lookup checks the occupant's ID after compaction or checkpoint restoration. A sparse map is allocated only for IDs outside the direct range. Combat metadata follows the live roster.
- **Allocation-free AI hot paths** (`src/game/ai.ts`, `spell-targeting.ts`, `spell-reservations.ts`, `king-defense.ts`, `army-targeting.ts`, `spawner-targeting.ts`): Single-pass entity scans, zero-alloc idle fast paths (`ZERO_RESERVATION`, empty attempts), lazy forecast construction, gated motion-path generation (only when Tornado/Hog/Balloon are active), and exact value early-exits before candidate grid scoring.
- **Replay checkpoints** (`src/game/replay-checkpoint.ts`): The viewer saves mutable state every 60 ticks. Each open recording has one log per history type. Checkpoints store the start and end of their action, effect and audio windows. Restoring a checkpoint gives the simulation fresh writable arrays. The mutable entity, projectile and area copies still use the multiplayer cloning routines.

## Wire protocol & snapshots

The host worker remembers the last event IDs sent to each player for battle,
attack audio and lifecycle audio. It can send the new tail while the old and new
histories overlap. The client reconstructs each update before checking the
guest's channel capacity. Only a successful send replaces the guest baseline.
That snapshot already belongs to the host page, so it needs no further copy.

- **Delta event & entity codec** (`src/network/peer-event-window.ts`): Encodes incremental entity/projectile/area diffs and sliding event windows, reducing serialized UTF-8 wire traffic by ~64% in full matches.
- **Backpressure-aware encoding** (`src/network/peer-client.ts`): Skips delta construction for ordinary snapshots that would be discarded when the channel is congested; the last sent baseline remains intact and final replay snapshots are still sent.
- **2-shape V8 hidden-class normalization**: `unpackPeerState` / `unpackEntities` normalizes decoded JSON entities into two fixed V8 hidden classes (tower and unit) tracked per snapshot via `WeakSet`, keeping `{ ...prev }` spreads polymorphic instead of megamorphic and avoiding dictionary-mode transitions on deleted keys.
- **Shared fast cloners**: Imports flat cloners from `src/game/replay-checkpoint.ts` (zero simulation/card-stat runtime dependency, guarded by `tests/mobile-startup.test.ts`).

## WebGL renderer & staged asset loading

- **Indexed interleaved sprite geometry** (`src/render/sprites.ts`): Compiles each unique animation frame into one 12-float interleaved vertex buffer plus one index buffer allocated from 64-KiB `ArrayBuffer` slabs (49.2% fewer stored vertices, 45.0% fewer bytes across the 50,025 frames measured in rules 72, 100% Float32 golden-hash exact). Skips zero-initialized `z = 0` and zero `scAdd` stores, uses a 2D `boundingSphere` fast path for single-layer frames, and bounds inactive cache residency to 8 MiB via an O(N) LRU trimmer with a bulk whole-asset eviction fast path.
- **Two-stage priority asset loading** (`src/render/arena.ts`, `buildings.ts`, `sprites.ts`):
  - **Stage 1** loads King/Princess towers, Tower Princess sprite, and health bars first so the arena switches to native rendering immediately. Each battle requests its own battlefield image, which covers the original stadium. The arena floor and scenery billboards load only if that image is unavailable.
  - `loadTexture` ([texture.ts](../src/render/texture.ts)) decodes sheets off the main thread with `createImageBitmap`. A two-pixel upload checks that the browser honors the orientation and alpha options. Any mismatch keeps the image element path. Phones decode two sheets at a time so that sounds loading alongside them are not delayed. Leaving the page pauses downloads, while sheets that have arrived still decode. Sheets upload as they arrive, then release their decoded pixels. The encoded file stays in memory so a lost graphics context can be rebuilt before the next draw. That rebuild uses the same two-sheet limit and releases each sheet after its upload.
  - The build resizes the sheets above 1024 pixels for phones ([phone-sheets.ts](../scripts/lib/phone-sheets.ts)). Coarse-pointer devices request those copies instead of shrinking the full sheets on the main thread. Each offline installation stores one resolution, chosen by the `?phone` worker URL. An existing installation keeps the resolution it downloaded.
  - The scenery atlas tries narrower shelves at full resolution and extrudes each tile's edges on a reusable tile-sized canvas. On desktop Chromium, the RGBA atlas went from 30.9 MiB (7678 × 1056) to 18.9 MiB (810 × 6118), and the combined source area of the 76 canvas self-copies went from 616 to 32 megapixels. The 1024 px phone atlas limit is unchanged.
  - **Stage 2** loads effects and the current [match artwork](#match-artwork-loading). Concurrent jobs are limited to four character families and three buildings on mobile or twelve families and six buildings on desktop. Overlapping requests for a family share a single job.
  - Fallback 3D models (`src/render/models.ts`) use vertex-color batching (`batchSceneryColors`), dropping early fallback draw calls from 101 to 11.
- **Instanced batching & zero-stall WebGL lifecycle**: `SpriteBatcher`, `GroundBatcher`, `SparkParticles`, and `DestructionEffects` batch identical frames/markers/particles with dirty-span instance matrix uploads. `Arena.resize()` and `adaptResolution()` guard against redundant `WebGLRenderer.setSize` / `setPixelRatio` backbuffer reallocations, and `prewarmShaders()` warms unique core, uninstanced shadow/ring, and effect/particle shader programs via `compileAsync`.
- The animated lobby targets 15 FPS and sleeps under reduced motion or a modal. Coarse-pointer devices target 30 FPS with combat sheets up to 1024 pixels. The desktop target is 60 FPS. Paused solo play, static replay scores and every dialog opened from a battle result sleep until a redraw is requested.
- [Adaptive resolution](#adaptive-resolution) follows delivered frames, and [motion between ticks](#motion-between-ticks) keeps troops and shots moving at the display rate.

## Presentation quality

### Adaptive resolution

The [resolution controller](../src/render/quality.ts) starts every device at up to two device pixels per CSS pixel. Phones used to stop at one, which blurred the 1024-pixel sheets on a dense screen. A 2.2-megapixel budget limits tablets, which reach the detail of those sheets at a lower ratio.

- Two slow seconds lower the ratio by 0.5 above a ratio of 1 and by 0.25 below it. A severe slowdown halves it. It no longer drops straight to the minimum, so one loading hitch costs less sharpness.
- Three good seconds raise it by 0.25 until it reaches the ratio that last proved too slow. Retrying that ratio takes ten good seconds, and the wait doubles after each failure up to 80 seconds. This stops the image from pulsing between two levels.
- A still lobby draws once, so it uses the full ratio even after a slow battle. The next battle resumes at the ratio the device sustained.
- A page zoom or a move to another display changes the limits at once. A ratio that was lowered for speed still has to earn its way back up.

### Motion between ticks

The simulation advances 30 times a second and a friendly guest receives 15 updates. [Motion tracking](../src/render/motion.ts) draws moving bodies at their position now instead of at the latest tick. It never changes the simulation.

- Shots continue with the simulation's own flight rule and stop at their target. A unit test compares the prediction with the next tick for every card.
- Troops continue at the speed shared by their last two measurements. Knockback, warps and crowd jostling are not carried forward.
- Friendly battles estimate the time since the latest snapshot from the promptest arrivals and look at most three ticks ahead.

A model of the drawing code at 60 FPS gave these variations in on-screen speed for a body moving at constant speed. Zero is perfectly even.

| Movement | Before | After |
| --- | ---: | ---: |
| Shots, solo | 100% | 0% |
| Shots, friendly battle | 171% | 0% |
| Troops, solo | 27% | 1% |
| Troops, friendly battle | 47% | 1% |

Troops also trail the simulation by 32 ms, down from 50 ms in solo play and 68 ms in a friendly battle. In one live practice battle on software rendering, the share of frames in which a flying shot stood still fell from 46% to 0%. In a live friendly battle it fell from 75% to 2% on both sides. These runs do not measure physical devices or Safari.

## Native SVG UI & bundle delivery

- Rules 129 splits the shared simulation from its versioned rules and data tables. The page requests both in parallel and the multiplayer worker reuses both URLs. The original 643 kB file became a 343 kB simulation and 278 kB of rules and data. The combined gzip size stays around 176 kB. Production packs collection rewards and mastery tasks as rows and restores their fields on load. The streaming test checks each shared file against the 500 kB limit.

- **Retained SVG trees** (`src/ui/native.ts`): Reuses existing SVG DOM across animation frames (97.3% fewer SVG rebuilds, 96.0% fewer created elements across elixir, intro, HUD, and ending timelines) with frozen shape/style caches and a shared 4-decode image queue (`src/ui/native-assets.ts`).
- **Sound effects bypass media sessions** (`src/game/audio.ts`). A gesture unlocks Web Audio. Playback and background loading share in-flight decodes and a 16 MiB cache of decoded effects. Up to three clips load at once. Selection and deployment sounds for visible hands come first. The online loader waits for the first authoritative snapshot and skips the hidden deck. Artwork and sound use the same summoned units. Music streams separately. Resampling changes the pitch of effects at different replay speeds.
- The match worker and the page import one hashed simulation module in production. The worker still runs in its own JavaScript context. In a rules 84 build this reduced the worker entry from 224,962 to 6,589 bytes. Total JavaScript in `dist/assets` fell from 1,629,475 to 1,411,455 bytes (476,943 to 413,229 bytes when each file was gzipped separately). These are release sizes, including modules used only in multiplayer.
- The lobby imports `ai` (68.1 kB) on first solo play and `card-details` (16.5 kB) on first inspection. This avoids evaluating both modules during an idle visit. The service worker still caches the files for offline play. Multiplayer loads `peer-client` (44.4 kB) on demand.
- `scripts/lib/pack-data.ts` compacts and lazily hydrates large static JSON tables (`destruction-data.json`, `combat-audio-data.json`, `death-audio-data.json`, `combat-data.json`, `placement-bounds-data.json`, `charge-marker-data.json`, `screen-shake-data.json`, and all 8 filter timelines) so cold lobby startup parses none of them eagerly.

## Texture loading measurements

Alternating Chromium runs compared production builds before and after the texture changes with a fixed random seed, 4× CPU throttling and SwiftShader. Both open the lobby, start a solo battle and stop a few seconds after the opening. The local preview does not compress responses, so a compressing host transfers less JSON and script in both columns. Decks still varied slightly between runs, so battle figures are ranges.

| Measurement | Before | After |
| --- | ---: | ---: |
| Phone lobby transfer | 8.8 MB, 196 requests | 4.6 MB, 175 requests |
| Phone transfer through the opening | 20.7–21.3 MB | 14.6–15.6 MB |
| Phone main thread blocked while a battle loads | 1,624–1,738 ms | 583–920 ms |
| Phone renderer plus GPU process memory in battle | 661–681 MB | 523–543 MB |
| Desktop lobby transfer | 8.8 MB | 5.6 MB |
| Desktop main thread blocked while a battle loads | 1,349–1,557 ms | 1,254–1,432 ms |
| Desktop renderer plus GPU process memory in battle | 630–636 MB | 669–683 MB |
| Offline installation on a phone | 253 MB | 210 MB |

Blocked time sums the part of each long task beyond 50 ms. Desktop memory is higher early in a match because every sheet uploads before its card is first played. Software rendering counts textures as process memory. These runs do not measure frame rate, battery use or memory on physical devices, or Safari.

## Historical benchmarks

For current default loading, combat atlas and frame measurements, see the [audit follow-up](AUDIT-FOLLOWUP.md). The comparisons below describe earlier builds.

### Rules 91 artwork and startup

- The production build packs 74 fallback portraits, the arena floor, 19 decoration textures and nine fallback scenery textures. Those 103 files shrank from 19,783,781 to 11,993,754 bytes including their color profiles. The build checks every visible source pixel and all alpha values. Chromium rounds some partially transparent colors differently during decoding. For a fixed opening camera the largest channel differences were 3/255 on desktop and 5/255 on mobile.
- The same starter deck requested 37 card and scenery files totaling 11,129,262 bytes before packing and 5,500,404 afterward. These are file sizes for that subset with the service worker blocked. They exclude other resources and the separate offline installation. Opening the deck builder after native artwork was ready previously requested another 63 fallback files totaling 8,253,099 bytes. It now requests zero. Initial deck cards retain immediate fallback art.
- Two indexed triangles replace path triangulation for each fallback wing. The Three.js chunk dropped from 518,884 to 494,581 bytes (131.85 to 124.60 kB gzip). The build uses the original size threshold.
- The build now emits 793 canonical URLs and 21 aliases. Worker restarts use those tables directly. Installation still checks older cache entries by content and can recover a valid legacy alias even if its canonical file is stale. The worker script shrank from 49,224 to 47,894 bytes with the same application assets.

### Deployment layouts

Commit `23bb02e0` shares relative offsets across placements. Simulation, AI and previews get fresh points and apply arena and territory bounds in one pass. Comparing with `cf8ec81d` produced identical positions for 727,272 combinations of 74 cards, 91 rules versions, nine arena positions, both teams, both view orientations and three bounds settings.

Use `--deployment` to time 30,000 layouts cycling cards, teams, views, points and bounds. On Node 24.24.0, the median of 27 samples after six warm-ups fell from 9.314 ms to 3.602 ms. The complete position hashes matched. The benchmark isolates layout computation and excludes rendering and networking.

### Target selection

Commit `6182508a` removes both dense tie buffers and the sort. Ambiguous near-ties use roster order to preserve the original scoring semantics. In alternating Node 24.24.0 runs on 126 entities, 300 forced retarget ticks took 5.484 ms before and 5.283 ms after (121 pairs following 30 warm-ups). The median paired change was −3.72%. The unchanged collision-only control varied from 1.758 to 1.801 ms (+2.60%). Across nine pairs of 17 full matches the paired median difference was −0.05%. Checksums matched in all scenarios. These timings support a narrower improvement in target selection, with no measurable full-match speedup.

### Rules 90 simulation buffers

Display-only battles allocate no typed-array storage for targeting, collision or entity lookup. Commit `51bbc08a` allocated 15,560 bytes up front. A simulation creates its position arrays on its first tick, column arrays on the first dense query and collision masks for groups of 20 or more. Capacity grows with the match.

A Node 24.24.0 comparison used ten recordings per mode, evenly spaced by action count within each mode of the 1,897-match soak. All 10,054 comparisons of game state, actions and audiovisual events matched over 301,146 ticks. The table reports median retained simulation buffer bytes per battle at the end of playback. It excludes object overhead, artwork and browser memory.

| Mode | Before | After |
|---|---:|---:|
| Classic | 20,680 | 9,502 |
| Training | 22,728 | 11,804 |
| Double Elixir | 22,728 | 10,496 |
| Triple Elixir | 20,680 | 11,356 |
| Ramp Up | 22,728 | 11,502 |
| 7× Elixir | 22,728 | 12,668 |

The refactor saves memory. In an alternating Node 24.24.0 comparison using the scenarios in `scripts/profile-engine.mjs`, median time for 17 full games was 256.69 ms before and 256.31 ms after (nine pairs). The 126-entity stress test forces every entity to retarget on every tick. Its median rose from 5.431 to 5.630 ms per 300 ticks (121 pairs). Collision-only time was 1.798 and 1.817 ms respectively. State hashes matched throughout.

### Rules 89 combat tables

The [shared lookup](../src/game/rules-table.ts) keeps one live table plus a list of replaced entries. Opening a historical version rolls back just the newer edits. Subsequent lookups reuse the same object across versions with identical values. The live game never builds those intermediate tables.

Five local Node 24.24.0 runs compared the bundled card, combat and deployment modules with commit 184e04fd. Median retained memory per module group dropped from 102,528 to 91,810 bytes across 420 instances. Median initialization went from 97.9 to 95.4 microseconds. A mixed workload of 750,000 triples of lookups took 73.2 ms before and 74.2 ms after. The clearest gain is memory. Values and reference sharing matched for 76 bodies, 82 attack profiles, versions 0–89 and invalid inputs.

A separate comparison against the pre-change timeline in 149cb0a4 used 14 full matches covering 94,677 ticks. Additional heap retained while seeking to the end averaged 2.09 MB before and 1.73 MB after, a 17% reduction. The first pass took 109 ms before and 112 ms after in this run. Across 294 seeks, the canonical state and red view matched, including effect history, audio, commands and subsequent simulation.

### Rules 88 ground deployment

The preview, simulation and army planner now share a 32-bit mask for each queried column. The lowest and highest set bits give the outer limits of the free rows. The helper skips vertical projection for buildings outside the column and no longer allocates a 32-element array on each query.

A Node 24.24.0 comparison against fcc08a52 matched 614,400 queries across 48 placement profiles, 160 generated boards, both teams, both view orientations and 20 column positions. Six alternating rounds of 345,600 ground queries each took a median 195 ms before and 127 ms after, a 35% reduction in time spent in the helper. This benchmark excludes rendering and the rest of the AI decision.

### Rules 86 support spells and historical rosters

The Clone AI scores one trailing position per troop. Only older replays need separate left and right forecasts. Candidate midpoints sum scores in troop order without a map lookup. Forecasts use the projected position and shield directly, avoiding two full entity copies per attempt.

A local Node 24.24.0 comparison against the unoptimized rules 86 code returned identical targets and scores for 3,200 seeded decisions. Median microseconds per decision across nine timed batches after two warmups were as follows.

| Spell and rules | Friendly troops | Before | After |
|---|---:|---:|---:|
| Clone 86 | 4 | 2.30 | 0.95 |
| Clone 86 | 16 | 11.25 | 4.84 |
| Clone 85 | 8 | 5.35 | 3.84 |
| Heal 70 | 8 | 7.19 | 4.21 |

The card module now keeps the live roster and the definitions replaced at each revision. The 16 intermediate roster maps for rules 69–84 are cached only on demand. A local Node heap comparison over 900 retained instances of each isolated module measured about 74.6 kB per instance before and 68.5 kB after. Initialization times varied across runs. These measurements describe the card module and AI routines only. Actual browser frame time and heap usage also depend on the renderer and loaded assets.

### Rules 85 rolling projectile forecasts

A fixed body outside the swept corridor can be rejected before building the rolling child or advancing its flight one tick at a time. Moving paths still use the per-step test, as do candidates near the longitudinal bounds. A comparison with commit `a86ab39e` produced identical damage packets for 32,768 cases across both teams, launch and roll phases, and rules 84 and 85.

| Forecast | Before (ns) | After (ns) |
|---|---:|---:|
| Launch misses | 334 | 19 |
| Roll misses | 241 | 18 |
| Launch hits | 376 | 379 |
| Roll hits | 270 | 246 |

These are median costs per query on Node 24.24.0 over 13 alternating samples of 50,000 calls each after four warm-up samples. A hit during launch remained within 1% of the previous time. The measurements cover one forecast against one stationary body.

### Rules 84 Tornado targeting

The AI skips placement search when the combined damage and best possible control value cannot cover the cost. A threatened King or a possible match finish keeps the search active. The planner computes the tower damage bound only when it considers Tornado.

A Node 24.24.0 comparison against commit `f4cd7c7b` returned the same decisions and coordinates for 512 generated boards, including 242 casts. Median time per targeting call fell from 0.34 to 0.24 µs for one Giant and from 1.01 to 0.36 µs for four Giants outside tower pressure. Four Wizards that justified a cast took 1.19 µs in both runs. The benchmark alternated method order, discarded three warmup batches and timed 13 batches of 3,000 calls for one body or 1,500 for four.

### Rules 83 Poison forecasts

For stationary targets the planner derives hit deadlines from the next contact, last refresh and any existing damage clock. It only needs scratch space for matching timers when several casts overlap. Moving forecasts still check contact along the path.

A Node 24.24.0 benchmark compared all packets against a simulation using the live contact and damage functions at 282 starting ticks per scenario. It cycled those positions for 3,000 calls per sample, alternating method order, with three warmups and 11 timed samples. For a stationary King Tower the median fell from 2.31 to 0.17 µs with one cast and from 4.54 to 0.31 µs with two casts 12 ticks apart. These figures measure this forecast in isolation. Frame time also depends on targeting, movement and rendering.

### Rules 82 Lightning targeting

On static boards the planner computes the strike schedule once per decision, then reuses it across candidate centers. It skips per-center area copies when no other damage can change target order. For moving targets it keys plans by aim point and tests each projected position directly, without copying an entire entity for every range check.

A Node benchmark evaluated 64 centers against 24 Knights and the towers. Median time per batch fell from 0.0425 to 0.0244 ms for a single spell and from 0.182 to 0.162 ms with another friendly Lightning active. Both versions used rules 82. The comparison alternated 13 batches of each implementation and checked target, damage and timing checksums. These are targeting costs, separate from whole-frame timings.

### Rules 81 portrait loading and replay endings

The card library preloads the current 74 portraits through the shared four-image decode queue. The three superseded portraits total 109,618 compressed bytes. The offline cache retains them for old recordings, and rendering a historical hand requests the corresponding portrait on demand.

Each portrait view inherits the same frozen shape table and owns one override for slot `-1`. Creating all 77 views took a median 0.0065 ms with sharing versus 0.954 ms with a spread and reduced own shape keys from 6,853 to 77. This isolated Node 24.24.0 measurement used 25 alternating batches of 100 complete sets and checked every shape lookup for equality. It measures table creation only.

A replay held on its last tick can sleep while the score artwork downloads. One desktop seek previously advanced from 9 to 119 arena renders over 3.67 seconds. With the renderer suspended, the counter settled at 11 and stayed there while the artwork replaced the text. The browser tests check that rewinding wakes the renderer and that a naturally played ending still advances.

### Rules 80 arrow rendering and spell targeting

Flight and impact now share one set of offsets per wave and team. This removes repeated array and point allocation, square roots and trigonometry. The renderer replaces any remaining projectile placeholders when the corresponding artwork loads, even during a pause.

Lightning follow-up searches formerly filtered the entity list, mapped IDs and joined the results for every candidate. They now build a single key during a scan on a stationary board. With a Tornado in play the exact aim point already determines the path, so cache hits skip the scan and flight calculation.

| Operation | Calls | Before | After |
| --- | ---: | ---: | ---: |
| Ten arrow offsets per wave | 50,000 | 24.70 ms | 0.52 ms |
| Repeated stationary Lightning follow-up | 40,000 | 28.90 ms | 19.50 ms |
| Repeated Lightning follow-up during a pull | 40,000 | 26.87 ms | 5.85 ms |

These are microbenchmarks on the development machine. Each time is the median of 11 alternating samples after four warm-ups. The offset comparison uses identical geometry calculated on demand. The follow-up tests use 26 troops, six towers and 24 repeating aim points. The checks compare the resulting coordinates and forecast packets. These measurements cover warm lookups only. Overall frame times also depend on rendering and simulation.

### Rules 79 defensive buildings

Tesla checks its current target and the enemy team's existing bounds before scanning for threats. A pull or explosion that invalidates positions disables the bounds shortcut. The fallback checks range before target eligibility. Target selection still uses the ordinary priority and tie rules. A direct hit skips the projectile allocation, audio lookup and flight update. Building decay is computed once per card and shared with the peer predictor. Ground bombs and bottles skip projectile arc and tangent calculations.

The local benchmark compared two builds of rules 79 that differed only in Tesla's wake check. Each sample ran 40,000 updates over 20 boards, alternating builds for seven warmups and 31 measured pairs. Active boards put the sole nearby enemy last. These median times isolate that function and exclude index construction, rendering and the rest of the simulation.

| Enemies | Tesla state | Full scan | Updated | Reduction |
| ---: | --- | ---: | ---: | ---: |
| 8 | Idle | 5.79 ms | 0.62 ms | 89% |
| 48 | Idle | 34.07 ms | 0.63 ms | 98% |
| 8 | Locked | 5.87 ms | 1.57 ms | 73% |
| 48 | Locked | 33.01 ms | 1.46 ms | 96% |
| 8 | Acquiring | 4.50 ms | 2.44 ms | 46% |
| 48 | Acquiring | 35.15 ms | 13.47 ms | 62% |

A separate comparison against a full scan covered 4,096 seeded boards before indexing, after indexing and after simulated displacements. All 12,288 decisions agreed.

### Rules 78 area targeting and production

Five production paths now share the same four precomputed step sizes for Rage and Ice Wizard slow. The attack clock still truncates in the native 50 ms domain. Movement and production keep continuous rates. Forecasts include pending Rage fields only when a damaging bottle is in flight.

Before generating pairwise spell centers, the AI sums the value of all eligible bodies. It skips the geometric search when even the full group cannot justify a cast. Lethal tower targets, timed finishes, King races and defensive evaluations keep the detailed search. A local comparison of 512 boards returned the same target or decision to wait on every board. Across 31 alternating pairs after seven warmups, six passes over 444 boards where Rage was declined took a median 1.667 ms before and 0.868 ms after. The other 68 boards took 0.263 ms and 0.262 ms. These timings isolate Rage targeting.

### Rules 77 combat lookups and projectile prediction

`indexRules` resolves the applicable card and combat tables once per version. Battle metadata is built on demand and shared when a historical body has the same traits as the live one. Comparing 76 bodies under rules 1 through 77 against the previous lookup code gave identical results for all 5,852 combinations, including the distinct rules 71 Heal Spirit.

The attack clock importer compares both Inferno traces against the ordinary attacks and rejects mismatched deltas. Both use one table of four rates calculated at startup. The earlier rules still use their original multiplication order.

Bowler and Executioner use the same contact test in battle and in forecasts. Prediction can reject stationary misses before stepping through a path and stop after the last possible hit. A local benchmark of 4,096 scenarios returned the same 1,755 damage packets in each implementation. Each sample ran three passes. Across 27 rotating triples after six warmups, median time fell from 13.069 ms to 8.300 ms with shared contact logic and early termination, then to 4.025 ms with stationary rejection. This measures projectile prediction only. Repeated 20-game replay timings showed little overall difference.

### Rules 76 area forecasts

Stationary attack forecasts compute area membership once, share one read-only array of positions between frames, and advance only relevant control effects. Damage calculations still address every area in its original slot. A movement callback or an active opposing Tornado on a movable troop keeps per-step positions and rechecks control effects. Split formations also reuse offsets calculated once per ruleset.

In 1,024 scenarios covering movement, stationary attacks, overlapping effects, hidden troops, structures and Freeze target locks, all 60 projected frames matched the previous implementation. Across 25 alternating pairs of 4,096 forecasts after six warmups, the medians fell from 17.64 to 7.45 ms. The full 860-game simulation and replay digest stayed identical. This measures the forecast function in Node. It does not establish a comparable change in frame rate or whole-match speed.

### Rules 75 movement and Miner planning

The peer client shares bridge routing, clamping and charge progress with the simulator through `movement-step.ts`. Its production chunk fell from 45.25 to 44.43 kB minified and from 14.04 to 13.68 kB gzip. A dependency test keeps combat settings and archived card data out of the peer graph.

Miner planning now reuses ring offsets and a single sorted damage forecast per target. Each viable point uses its own travel cutoff. Keeping the best candidate during the scan preserves tie order. Across 384 scenarios, including reversed teams, incoming spells and different defenses, the selected target, position and score were identical. The median for 2,304 calls fell from 51.39 to 25.59 ms over 19 alternating pairs after five warmups. Replaying 20 full rules 75 battles took 138.97 and 137.50 ms over 31 pairs after ten warmups. The larger improvement was specific to the planner.

### Rules 74 projectile calculations

Two local Node comparisons used identical random draws before and after caching directions. In 13 alternating pairs after four warmups, the median for 50,000 sets of four decorative arrow positions fell from 13.65 to 1.24 ms, then from 14.18 to 1.28 ms on repeat. The first 5,000 volleys had identical coordinates and random state. Whole-engine measurements varied in both directions on the same 20 recordings. The measured improvement applies to arrow positions alone.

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

The warmup budget counts cached hits and new buffers together. The loader remembers the sizes of clips that exceeded the remaining space, so resuming the same match can skip them. An actual play can still fetch a deferred clip and evict a less recently used one. The limit applies to retained effects. In-flight decodes and playing sources may temporarily use more memory.

A 48 kHz Web Audio stress test used seed 18 with Furnace, Three Musketeers, Dark Prince, Ice Wizard, Bowler, Sparky, Lumberjack and Balloon against Electro Wizard, Valkyrie, Inferno Tower, Prince, Elite Barbarians, Wizard, P.E.K.K.A and Princess. Chromium and WebKit each decoded 147 clips on the opening and another 147 on a second warmup at `68b1520f`. At `78e1de18` each decoded 86 on the opening, retained all 26 prioritized clips, and decoded zero on the second warmup. Total PCM decoded on the first pass fell from 34.9 MiB to 16.5 MiB. This measures one deliberately expensive matchup. Concurrent requests can finish in different orders.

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

### Rules 70 measurements

The comparison used the same rules on both sides. In 25 alternating pairs of 17 AI matches after five warmups, the median elapsed times were 162.8 ms before and 160.4 ms after the entity lookup change. Timing varied across runs. Before the separate change to defensive hut placement, 860 games covering 74 cards produced identical state digests across the optimization. The final AI changed play decisions as expected. All 860 updated games reproduced their live results on replay. A separate set of 860 rules-69 recordings retained its original digest.

The collection shares clip paths and color filters within each dialog. Portraits and text stay local to each card. The grid went from 14,216 to 4,892 elements. Including shared definitions and the rest of the dialog, the count fell from 15,901 to 6,691. On desktop Chromium, 15 alternating samples after three warmups gave median times of 22.1 ms and 7.7 ms for five search changes with synchronous layout. This measures input handling and layout, excluding paint. Three modal screenshots matched pixel for pixel.

### Rules 71 measurements

The area update now shares one expiry calculation, starts compaction at the first expired entry and skips the entity status loop when no troop carries a timed status. A local benchmark ran 25,000 index builds, area updates and index teardowns with 126 entities and one active Freeze with no recipients. After five warmup pairs, the median of 21 alternating samples fell from 64.57 to 57.94 ms. The final entity and area hashes matched. The result applies only to that isolated case.

The spirit atlas takes 241,782 bytes at 380 × 500. The original 759 × 999 lossless conversion took 503,772 bytes. The new dimensions save 2,272,964 bytes of base-level RGBA texture memory before mipmaps. Fifty character families now load 45 distinct atlases.

### Rules 72 measurements

The engine selects one shared table of card flags, body geometry and summon profiles for each battle. It replaces only changed metadata for older rules. This removes the parallel flag dictionary and repeated summon version selection during combat.

A replay benchmark sampled every 43rd game from 860 saved rules 71 games. Each batch covered 20 games and 108,457 simulation ticks. After four warmups per engine, 13 alternating batches had median times of 126.25 ms before and 126.65 ms after. Both engines produced identical final state hashes. The 0.3 percent difference is within the observed run-to-run variation.

The 51 character families use 46 distinct atlases. The 1,024 × 1,024 Furnace atlas takes 969,448 bytes on disk and 4 MiB as base-level RGBA. The layered projectile shares it. The untrimmed warm cache in the sprite profile held 29,148,210 bytes of typed array views. Trimming released 20,760,216 bytes and kept 8,387,994 bytes of views on 8.625 MiB of backing slabs. Live matches skip the old hut's 732,795-byte display list and 202 × 256 texture. The offline cache retains both for replays.

### Rules 73 measurements

The renderer resolves the initial frame once per loaded sprite family. A squad deployment previously enumerated 218 clips for each new sprite. The cached frame number survives geometry eviction without retaining the GPU buffer. Startup queues prioritize shield art, spawned units and the correct version of Three Musketeers.

With geometry warm, creating 1,560 sprites (30 per family) took a median of 1.73 ms before the cache change and 1.23 ms afterward. For 1,500 squad sprites it took 15.99 and 1.11 ms respectively. Both runs used the same rules 73 art and returned identical first-frame hashes. These are Node mesh creation measurements, excluding WebGL draw time and asset downloads.

The 52 families use 47 distinct atlases. The squad adds a 1,298,610-byte WebP sheet (4 MiB as base-level RGBA) and a 1,223,791-byte JSON display list. The cache profile covers 40,268 character frames. Trimming released 23,061,546 bytes, retaining 8,388,072 bytes of views on 8.4375 MiB of backing slabs.

The same 20 rules 72 recordings covered 112,725 ticks on both engine builds. After four warmup pairs, the medians of 13 alternating samples were 128.09 ms for rules 72 and 129.15 ms for rules 73. Both final state hashes matched. The 0.8 percent difference is within the timing variation observed on this machine.

### Match artwork loading

The starter lobby needs six troop families, the Tower Princess and the shared tower sheet. A cold production Chromium run with the offline worker disabled gave identical totals on the desktop and phone profiles. The second row includes the lobby. Seed 43 adds the opponent's deck and both children of Goblin Gang.

| Character and building files | Previous requests | Current requests | Previous encoded bytes | Current encoded bytes |
| --- | ---: | ---: | ---: | ---: |
| Starter lobby | 121 | 16 | 45,226,776 | 7,715,555 |
| Through first battle | 121 | 25 | 45,226,776 | 10,283,322 |

These numbers cover the animation and building directories. They exclude shared effects, scenery, scripts, UI, sounds and the separate offline installation. The offline cache still includes the complete roster and historical art. The browser decodes only the needed character and building families.

Between matches the renderer retains up to 12 MiB of inactive character textures and 4 MiB of inactive building textures on mobile. Desktop allowances are 24 and 8 MiB. The budgets estimate base-level RGBA bytes from image dimensions. They exclude active assets, shared effects, geometry and driver overhead. During a change of deck, eviction waits for outstanding loads before disposing textures. The active match and any aliases using the same sheet keep their textures.

Battle Ram, Sparky and Valkyrie share byte-identical sheets with the effects library. In the high-density phone fixture with all 52 families, 11 building sets and 126 bodies, this reduced unique character, building and effect atlas storage from 146,889,088 to 138,292,400 bytes. The 1,024-pixel limit and 140 MiB test budget stayed unchanged.

The 110 current families use 96 distinct atlases. Twelve more copies, including
Cannon Cart, Phoenix, Goblin Cage and three Evolutions, used to load twice. With
every family loaded, sharing them took the phone fixture from 227,020,440 to
216,721,160 texture bytes. `tests/assets.test.ts` now hashes every sheet and fails
if an identical pair is missing from the alias maps.

### Hand artwork during a draw

The HUD compares the four slots once and passes changed slots to the card renderer.
While a card is turning over, only slots with active reveals need animation work.
Changing reduced motion or loading the native artwork refreshes the whole hand.

In a Chromium run with a controlled clock, the same starting hand and a single
Skeletons deployment produced these calls to `NativeCards.draw` for the hand.
The baseline was commit `146cce2c`. These are calls before the SVG cache
check. A call can return without modifying the DOM.

| Interval | Before | After |
| --- | ---: | ---: |
| One second with an unchanged hand | 40 | 0 |
| Select and deploy | 8 | 2 |
| First 1.05 seconds after deployment | 84 | 10 |
| Next unchanged second | 44 | 0 |

Run `npx playwright test tests/browser/hand-retention.spec.ts -g "idle hands"`
against the development server to check which slots receive calls. Frame counts
can vary with browser scheduling.

## Reproducing profiles

```sh
node scripts/profile-engine.mjs                  # 120-unit retarget churn + SHA-256 hash
node scripts/profile-engine.mjs --collisions     # 126-unit separation + distance call count
node scripts/profile-engine.mjs --projectiles    # 4,096 rolling projectile forecasts + packet hash
node scripts/profile-engine.mjs --deployment     # 30,000 placements + coordinate hash
node scripts/profile-engine.mjs --deployment --reference=cf8ec81d
node scripts/profile-engine.mjs --matches        # Seeded complete AI matches + SHA-256 state hash
node scripts/profile-engine.mjs --matches --reference=8734da5
node scripts/profile-sprite-geometry.mjs         # Full 53,821-frame Float32 golden hash audit
node scripts/profile-sprite-cache.mjs            # Full 52-asset warm + 8 MiB LRU trim profile
node scripts/profile-match-assets.mjs           # Cold starter lobby and seed 43, Vite :5188
node scripts/profile-sprite-cache.mjs --spawns   # Add first-frame hashes and mesh creation timings
node scripts/profile-collection.mjs --cycles     # Search and layout median on a warm collection
node scripts/profile-native-ui.mjs               # Retained vs reference SVG construction (Vite :5188)
node scripts/profile-runtime.mjs --phone         # Delivered renders, callback costs, gaps and tasks
node scripts/profile-peer.mjs                    # Friendly battle state and wire volume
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

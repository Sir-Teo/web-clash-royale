# Performance and correctness follow-up

This review covers the changes since `071e89c` on the existing 74-card project. The simulation rules remain at version 66. The largest measured improvement was in how much work starts before a player chooses a battle. The main remaining performance risk is the delay around the first rendered interaction.

## Measured changes

| Measurement | Original audit | Updated build |
| --- | ---: | ---: |
| Fresh phone lobby, default behavior | 87.97 MB, 840 responses | 4.35 MB, 182 responses |
| Fresh phone lobby with offline installation completed | 87.97 MB | 43.20 MB including the lobby |
| Lobby paths transferred again during installation | 14.36 MB | 0 in the measured run |
| Early battle, default behavior | 92.56 MB | 10.47 MB in a passive opening, 11.86 MB through a first deployment in another run |
| Loaded troop families in lobby | 49 | 1 |
| Phone combat atlas footprint | 131.6 MiB with all families | 43.2 MiB in the sampled opening |
| Held replay score over three seconds | 67 extra renders | 0 |
| Worker message volume across 8,000 state messages | 217.80 MB | 79.06 MB |
| Encoded remote payload across 4,000 updates | 2.89 MB | 2.89 MB |

The default idle transfer fell about 95%. Part of the saving comes from making the full offline pack optional. Including that pack, the measured reduction was about 51%. The new phone lobby had received 2.76 MB at button visibility and 4.35 MB at both 10 and 30 seconds. The installer added 38.85 MB. Offline play was verified after a network-disabled reload. The installer also rejected a late asset with an incorrect body and a successful HTTP status. Retrying after the server recovered completed the installation without transferring the lobby files again.

The startup runs used fresh local production previews in mobile Chromium emulation, sound off. HTTP response bodies include worker traffic, exclude headers and use decimal MB. Match openings vary with the decks. The offline pack has 765 unique files in this build, about 60.8 MB of raw data for coarse pointers and 91.3 MB for desktop before browser overhead. Cache reuse depends on the host's caching headers. The transfer comparison does not guarantee identical results on a CDN.

Atlas measurements sum the dimensions of unique sprite, building and effect sheets at four bytes per pixel. They exclude scenery, UI, temporary buffers and render targets. This is a logical size estimate. A real GPU memory measurement requires device tooling.

The worker comparison uses equivalent JSON sizes from one scripted match of 7,704 ticks and 95 plays. It checks all reconstructed messages for equality and measures the actual encoded payload for one direction before WebRTC overhead. The 64% saving applies to the estimated volume passed between worker and page. It does not imply a 64% network or CPU saving.

## Changes by finding

1. **Missing solo opponent.** The lobby still prefetches the AI module. Practice and ranked starts require a callable opponent. A failed import shows a retry and a way back. Retry retains the seed. A canceled or superseded request cannot start a match. Friendly games and replays stay independent of the AI module.
2. **Competing downloads.** New installations use **Battle settings → Download for offline play**. The player can see progress, completion and retry. Existing installations continue to check for updates. The worker installs one texture variant with six parallel downloads, reuses HTTP and previous release cache entries, and checks fresh content against the manifest. A failed release never replaces the prior complete installation.
3. **Texture and decode work.** The production build generates compact textures from the project's existing sheets. Coarse pointers receive combat atlases up to 1024 pixels and smaller scenery. The lobby requests towers, shared frames and visible card portraits. A match adds deck dependencies including summons, death spawns and shield variants. Friendly opponents only reveal assets through visible entities. Old materials, geometry and unused shared sheets are released on deck changes. Individual failed sheets get a bounded retry and fallback. A missing effect sheet can still leave some effects invisible until a later successful load.
4. **Frame delivery.** Active replay playback now participates in adaptive resolution. The animated lobby targets 15 FPS and can sleep under reduced motion. The default still uses antialiasing. Players can disable **Smooth edges** in Settings and reload. The profiler now distinguishes rendered frames, animation callbacks, missed target frames, frame gaps and long tasks.
5. **Replay work and trust.** Static final scores and paused replays sleep until invalidated. A separate simulation prepares two-second checkpoints in short idle slices without advancing the displayed game. Destinations restore matching history, command position and random state. The file picker and drop handler resimulate shared files and reject illegal actions, inconsistent crowns and contradictory natural winners. Interrupted recordings disclose when the file supplies the winner. The synchronous parser alone only checks format. Use `readSharedReplay` for external files. Existing local history and backups retain their recovery rules.
6. **Progress.** Lifetime wins remain separate from ranked reward progression. New training, practice and friendly victories cannot change ranked chest rarity. Ranked wins still move the cycle when slots are full. Old saves have no reliable ranked breakdown, so migration preserves the previous cycle position. The 300-trophy goal uses the personal best and no longer promises another arena. An optional one-time 500-gold upgrade expands the battle log from 10 to 30 slots. A failed write does not charge gold. Storage failures update the saved status and direct the player to export a backup.
7. **Friendly matches.** The host worker sends the changed part of each team's event history. Each receiver restores the complete history before applying the existing wire encoding. Separate histories preserve the masked deck boundary. Placements wait for their own acknowledgement, a terminal state, disconnect or an eight-second timeout. There is no automatic resend. Deployments can supply short-lived TURN configuration. The default remains direct WebRTC.
8. **Regression prevention.** The frame policy is separated from the main loop. Local play processes up to 15 simulation ticks per callback and retains up to one second of pending work. A 400 ms stall at double speed keeps the remaining 300 ms for the next callback. Diagnostics expose queued and discarded local time. The host worker continues to own the friendly clock. Production CI now checks the fresh lobby byte budget, atlas budget, asset release, solo startup, graphics controls, save failure and replay sleep. Legacy visual suites still run with all artwork preloaded.

## Verification

All 3,749 isolated unit tests passed across 260 files. The simulation soak passed 860 games, 4,614,198 ticks, 60,899 actions and all 74 cards. The production TypeScript build, cache migration and rollback, desktop and phone offline checks and a subpath deployment test passed locally. The selected mobile Chromium run passed 16 cases covering WebGL loss and recovery on both peers, replay completion and import, a failed and delayed opponent download, storage failure, streaming and graphics preferences. Separate three-second checks after natural endings passed for both perspectives. The paused replay probe recorded zero extra renders, callbacks or DOM mutations and matching pixels after repaint. The complete cross-browser suite was not run.

For reproduction, install Node 24 and Playwright Chromium, run `npm ci`, `npm run check`, `node scripts/check-match-soak.mjs`, `npm run test:cache-upgrade` and `node scripts/profile-peer.mjs`. See [QA](QA.md) for browser and offline checks and [Performance](PERFORMANCE.md) for the rendering fixtures. The packaged measurements include separate runs during implementation. The final installer runs use the production build with both resolutions in the manifest.

## Rendering and input limits

| Phone stress fixture, 126 entities | Renders per second | p95 gap | Draw calls |
| --- | ---: | ---: | ---: |
| Pixel ratio 1, smooth edges on | 18.0 | 101.6 ms | 21 |
| Pixel ratio 1, smooth edges off | 26.6 | 55.1 ms | 21 |
| Pixel ratio 0.65, smooth edges on | 29.5 | 73.0 ms | 21 |

The same five-second development fixture loaded all families and bypassed the live quality controller for each run. Both changes helped throughput at the same draw count. Even the run closest to 30 FPS had occasional long gaps. This is why average FPS alone is a weak release test.

In a separate fresh opening with smooth edges on, input waited 3.8 ms in the queue. The handler had finished by 6.9 ms and the probe observed a changed hand after a render at 139.9 ms. With smooth edges off another opening measured 12.2 ms, 15.1 ms and 107.4 ms respectively. Decks differed, and these timings include browser scheduling. Neither run demonstrates a reliable sub-100 ms response.

## What remains to validate

The production phone profiler delivered 148 frames over 5.01 seconds with a 44 ms p95 gap and a 117 ms maximum. A second passive opening delivered 120 frames in the final four seconds with a 35 ms p95 gap. Both measured software rendering on Linux. Cold loading still showed a 1.71 s maximum gap between observed renders in one run. The deployment probe observed 413 ms from pointer down to a render after the card changed in a separate run. These are different measurements. The startup delay remains worth investigating even with smaller downloads.

A prepared seek takes at most 59 simulation steps. Long jumps beyond the prepared range now yield between batches. A forward jump up to 180 ticks beyond the prepared position can still run synchronously. Profile immediate long jumps and repeated deck changes on physical devices. Also test cold and warm starts, sustained GPU load, input latency, memory, thermal limits and background recovery on Android and iOS.

The network path still uses an ordered data channel. Test real restrictive networks, packet loss, jitter and input-to-ack time before adding a jitter buffer or changing message ordering. No relay provider was provisioned. The default host must stay connected. Browser storage can be evicted by the operating system.

The build still reports a 519 kB Three.js chunk, about 132 kB gzipped. No warning threshold was raised. The work does not establish physical-device FPS, commercial game parity, or production hosting performance.

# Clash Royale · Browser Arena

A private, independent browser fan game built with TypeScript, Three.js, and Vite. Solo AI battles and replays work offline after downloading the game in Settings. Friendly 1v1 battles use WebRTC between two browsers.

## Highlights

- **74-card archived 1.8.1 roster** — build and save up to three 8-card decks (with shareable deck codes, elixir curve, search, filters, sorting, and undo/redo) normalized to tournament level 11.
- **Deterministic 30-Hz combat engine (rules version 66)** — cancellable windups, defensive pulls, homing and ballistic projectiles, distance-based charges, Tesla burrowing, King Tower wake-up sequence, Freeze capture, Poison ticks, Rage structure/collector boosts, Tornado displacement, Clone shields and fresh charge states, and full replay determinism across rules versions 1–66.
- **17 curated AI opponents & practice modes** — Classic, Double Elixir, Training, Practice a Deck (any curated archetype, saved deck, shared deck code, or recorded replay deck at 0.5× / 1× / 2× speed with opening-shuffle retry), Card Trial, and UTC-seeded Daily Practice.
- **Native SC1 WebGL & SVG presentation** — orthographic Three.js arena with Goblin Stadium scenery, indexed/interleaved native animations (49 character families, 12 buildings, 208 effects), instanced sprite/ground/spark batching, retained native SVG HUD/elixir/intro/ending/emote animations, and authentic combat/death audio.
- **Serverless 1v1 friendly battles** — direct WebRTC data-channel play over Wi-Fi or compatible remote networks using copy/share invite links (`CR1.…`), private deck confirmation, synchronized pause on tab hide, emotes/quick chat, rematches, and saved replays for both players.
- **Full replay viewer & battle log** — scrubbable timeline, frame stepping (`,` / `.`), card-play jump menu (`[` / `]`), opponent-side perspective toggle, deck/card inspection, and portable replay JSON import/export.

## Quick start

Requires Node.js >= 22.12.0.

```sh
npm ci
npm run dev          # Local dev server (binds 0.0.0.0 for LAN/phone testing)
npm run build        # Type-check, bundle, generate phone textures and build the offline worker
npm start            # Preview production dist/ locally
npm run check        # Full Vitest suite + production build
```

## Offline play and local progress

In a production build on HTTPS or localhost, open **Battle settings → Download for offline play**. Keep the page open until it says **Ready to play offline**. Allow about 61 MB on phones or 92 MB on desktop plus space for browser storage overhead. Each device installs one texture resolution. Existing installations continue to check for updates.

The lobby loads shared graphics and each match loads the art it needs. In **Battle settings → Graphics**, you can disable smooth edges or preload all battle art. Save and reload to apply either preference. Preloading costs more memory and does not install the offline pack.

Lifetime wins include all modes. Only ranked wins move the chest rotation. Your personal trophy milestone completes at 300. In the battle log, 500 gold expands local history from 10 to 30 matches without changing combat. Use **Export progress** to keep an independent backup.

See [audit follow-up](docs/AUDIT-FOLLOWUP.md) for measurements and remaining device tests.

## Practice rewind

Start **Practice a Deck** and pause after the opening countdown. Use **Undo last play** to return to the moment before your last card. You can undo up to five successful plays, one at a time. Invalid placements leave the history intact.

Use **Set checkpoint** to save a position. Resume, try a move, then pause and choose **Retry from** to try another approach. The game restores both hands, elixir, the arena and the AI's decision timing. It stays paused until you resume, keeping your selected speed.

You can replace the checkpoint or reuse it throughout that attempt. Undoing past the checkpoint clears it. Restarting or leaving clears all rewind history. The saved replay contains only the moves you kept. Rewind is unavailable in ranked, daily and friendly battles and during replay playback.

## Replay study

Watch a recording from the battle log or open a shared replay. Select **Study** on the replay clock and choose **Both sides**, **Viewed side** or **Opponent**. The small gold marks on the timeline show which plays will pause playback. The heading shows the card and side at each stop. Press Play to continue, or inspect the hand and step through individual frames.

Switching sides updates the filter. Seeking jumps directly to your chosen time. During playback, even at 4×, simultaneous card plays cause a single pause. Selecting **Off** or leaving the replay clears study mode. It never edits the recording.

On a long jump, the clock and slider show your destination while the arena holds its last position. Select the **Seeking** button or press `Escape` to cancel. Moving the slider again replaces the old destination. Leaving or hiding the replay cancels a pending jump.

## Controls & shortcuts

- **Battle**: click/tap/drag with primary pointer to deploy; `1`–`4` select hand cards; `Arrow` / `WASD` aim keyboard placement; `Enter` / `Space` deploy; `Escape` cancels or pauses.
- **Replays**: `Space` pause/resume/restart; `Left` / `Right` skip 10 s (`Shift` for 1 s); `,` / `.` step one simulation frame; `[` / `]` jump between recorded card plays; `Home` / `End` jump to bounds; `-` / `+` change speed; `1`–`4` inspect hand cards.
- **Deck builder**: `Alt + Left / Right` reorders a focused deck card.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — simulation engine, AI planners, renderer, native UI, and bundle chunking.
- [Multiplayer](docs/MULTIPLAYER.md) — front-end-only WebRTC 1v1 flow, LAN/hosting setup, and protocol details.
- [Assets](docs/ASSETS.md) — archived 1.8.1 asset provenance, import pipeline, and build-time data compaction.
- [Performance](docs/PERFORMANCE.md) — optimization architecture, verified benchmarks, and profiling commands.
- [Verification & QA](docs/QA.md) — unit, replay-fidelity, offline, and Playwright browser test suites.

# Clash Royale · Browser Arena

A private, independent browser fan game built with TypeScript, Three.js, and Vite. Solo AI battles and replays work completely offline as a PWA; friendly 1v1 battles connect directly between two browsers over WebRTC with no game server, account, or backend required.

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
npm run build        # Type-check, production bundle, and offline service worker
npm start            # Preview production dist/ locally
npm run check        # Full Vitest suite + production build
```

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

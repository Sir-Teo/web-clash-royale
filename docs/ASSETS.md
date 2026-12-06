# Assets & Data Provenance

Browser Arena combines archived Clash Royale 1.8.1 / 1.8.0 artwork and logic tables with browser-side reconstruction where original runtime scheduling is absent from static tables. Original artwork, audio, and Clash Royale trademarks belong to Supercell.

## Upstream sources

- **Card portraits, character renders, arena thumbnails, and audio**: imported from [RoyaleAPI/cr-api-assets](https://github.com/RoyaleAPI/cr-api-assets) via `npm run assets` (`scripts/fetch-assets.mjs`), pinned by commit and SHA-256 hashes in `public/assets/manifest.json`.
- **SC1 vector/sprite animations, buildings, effects, UI kits, and Goblin Stadium scenery**: imported from [smlbiobot/cr](https://github.com/smlbiobot/cr) at commit `7fc7687e6de74690e902543ee4b59f562121e225` (archived 1.8.1 client; Wizard and Goblin Stadium scenery use 1.8.0). Source metadata is retained in `reference/sc/` and `reference/client/`, and color transforms follow [SupercellFlash](https://github.com/sc-workshop/SupercellFlash/blob/main/supercell-flash/source/flash/transform/ColorTransform.cpp).

## Runtime asset inventory

Checked-in manifests (`public/assets/manifest.json` and `public/assets/animations/manifest.json`) are the source of truth:

- **Playable roster**: 74 cards (`src/game/cards.ts`) with native card portraits (`public/assets/cards/`, `public/assets/ui/cards/`).
- **Character animations**: 49 SC1 animation families (`public/assets/animations/`, lossless WebP atlases + JSON display lists) with 9 directional clips, mirroring, and per-part SC color transforms. `src/render/texture-aliases.json` deduplicates identical texture sheets across aliases (e.g., Dark Prince / shielded Dark Prince, Baby Dragon / Inferno Dragon, Princess / Tower Princess).
- **Buildings & towers**: 12 native building datasets (`public/assets/buildings/`, including King/Princess towers, rubble, Cannon aiming frames, Tesla burrowing, Mortar, X-Bow, huts, Collector, Bomb Tower, and Inferno Tower).
- **Effects & destruction**: 208 native effect clips (`public/assets/effects/effects.json` + lossless WebP atlases) paired with emitter definitions in `src/render/destruction-data.json` and status filter timelines (`src/render/*-filter-data.json`, `bat-wiggle-data.json`, `charge-marker-data.json`, `screen-shake-data.json`).
- **Scenery**: Composed Goblin Stadium floor (`goblin-field.png`) and 52 positioned billboard decorations (`goblin-layout.json`) shelf-packed into a single GPU atlas at load time.
- **Native UI kits**: Retained SVG kits under `public/assets/ui/` for announcements, battle intro, elixir meter, match HUD, cards, health bars, emotes/quick chat, and ending scorecards.
- **Audio**: 78 combat-audio profiles and 250 combat sound groups (`src/game/combat-audio-data.json`, `src/game/death-audio-data.json`, `public/assets/audio/`).

## Import pipeline & build-time compaction

- **Importers**: `scripts/lib/sc.mjs` parses SC1 binaries for `scripts/import-sprites.mjs`, `import-buildings.mjs`, `import-effects.mjs`, `import-destruction.mjs`, `import-ui.mjs`, and card-specific `npm run assets:*` scripts (see `package.json`). Each importer records source and output SHA-256 hashes.
- **Build-time JSON compaction**: `scripts/lib/pack-data.ts` (invoked automatically during `vite build` for both client and worker bundles) strips non-runtime provenance keys and packs large static JSON tables (`destruction-data.json`, `combat-audio-data.json`, `death-audio-data.json`, `combat-data.json`, `placement-bounds-data.json`, `charge-marker-data.json`, `screen-shake-data.json`, and all 8 render filter timelines) into compact lazily hydrated modules without modifying files on disk. `tests/pack-data.test.ts` guarantees lossless round-trip parity.
- **Offline cache manifest**: `scripts/build-sw.mjs` hashes all runtime files in `dist/` and emits a content-addressed service worker (`dist/sw.js`) that deduplicates identical bytes and excludes archive-only files unused at runtime.

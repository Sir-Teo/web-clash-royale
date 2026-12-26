# Verification & QA

Browser Arena validates deterministic simulation rules, asset integrity, build-time data compaction, offline service-worker upgrades, and cross-browser UI/WebGL behavior through automated suites.

[Hero status tests](../tests/hero-status.test.ts) check all 18 abilities, including detached effects, early endings and the boost at every collection level. After a build, run `ARENA_PRODUCTION=1 npx playwright test hero-status.spec.ts --project=desktop --project=mobile` to check the capped level comparison, cooking indicator, shield and practice undo.

[Champion tests](../tests/champion-abilities.test.ts) compare card timings and damage with combat, including Royal Chef boosts, the second escape at tick 90, replay seeking, peer views and archived rules. Run `ARENA_PRODUCTION=1 npx playwright test champion-abilities.spec.ts --project=desktop --project=mobile` after building to check card windows, ability use, cooldown, pause and practice undo.

[Inferno tests](../tests/inferno-tank.test.ts) cover four damage tiers, expiry at the exact tick, archived rules, level changes, mastery, peer views, replay seeking and King-defense projections. Run `npx playwright test inferno-dragon-card.spec.ts --project=desktop --project=mobile` on the development server to compare standard beams with the four retained tiers. After building, run `ARENA_PRODUCTION=1 npx playwright test card-upgrade.spec.ts -g "Inferno previews" --project=desktop --project=mobile` to check the card and level windows.

[Level comparison tests](../tests/level-comparison.test.ts) check cumulative costs against successive purchases for every card and tower troop. [Hero combat tests](../tests/hero-combat.test.ts) compare ranked turret deployment, siege projectiles and surge hits with the displayed stats. After building, run `ARENA_PRODUCTION=1 npx playwright test level-comparison.spec.ts tower-inspection.spec.ts --project=mobile --project=desktop` to check level selection, rotation, keyboard focus, max-level comparisons and return to the original window.

[Chest receipt tests](../tests/chest-receipts.test.ts) compare the displayed payouts with saved inventory changes across all Trophy Road and collection boxes. They also check grouped training drops, stale shop balances, repeated attempts and failed writes. After building, run `ARENA_PRODUCTION=1 npx playwright test chest-receipts.spec.ts --project=mobile --project=desktop` to check the nested reward windows, Lucky spin history, 12-stack scrolling, return focus and shop clock.

[Attack mastery tests](../tests/mastery-attacks.test.ts) cover missed shots, multi-target attacks, hits after death and copied effects. [Battle report tests](../tests/battle-mastery.test.ts) check all 822 objective tiers plus the win unlock. Run `npx playwright test result-rendering.spec.ts -g "ranked victory" --project=mobile --project=desktop` with the development server to exercise the deterministic result fixtures, reward totals, focus restoration and compact tier controls. The production suite `ARENA_PRODUCTION=1 npx playwright test mastery.spec.ts --project=mobile` checks existing upgrades and bank claims.

[Wind tests](../tests/wind-effects.test.ts) cover pulse timing, range changes, shielding, mastery, ranked damage, old recordings and checkpoint restores. [Spell clip tests](../tests/spell-clips.test.ts) check the arena ring sizes. After building, run `ARENA_PRODUCTION=1 npx playwright test card-upgrade.spec.ts --project=desktop --project=mobile -g "wind previews"` to check the collection and upgrade windows.

[Healing tests](../tests/ranked-healing.test.ts) cover ranked healing, copied and overlapping effects, mastery ownership, level changes and rules 132 playback. Run `ARENA_PRODUCTION=1 npx playwright test card-upgrade.spec.ts --project=desktop --project=mobile -g "healing previews"` after building to verify the form and shard notices and confirm that previews leave progress unchanged.

[Level and mastery tests](../tests/level-effects.test.ts) check ranked effects, mirrored damage, shield absorption and attribution when shots outlive their shooter. [Ranked deck tests](../tests/ranked-deck.test.ts) check eligibility against the deck that actually played. [Browser checks](../tests/browser/loadout-notices.spec.ts) cover the practice notice and mode changes.

[Replay verification](../tests/shared-replay-consistency.test.ts) checks the final tick and ability origins. [Perspective tests](../tests/replay-perspective-effects.test.ts) cover reflected effects and snapshot isolation. [Profile recovery](../tests/profile-reward-recovery.test.ts) checks that an unreadable entry cannot reset already claimed rewards. [Peer setup tests](../tests/peer-setup.test.ts) exercise missing network addresses and timeouts.

[Battle regression tests](../tests/battle-regressions.test.ts) cover centerline deployments in both lanes on both teams, mirrored positions, duplicate ability ownership, replay playback and legacy rules 130. [Lobby tests](../tests/browser/loadout-notices.spec.ts) check availability notices when switching modes and sharing decks across formats.

The APK body tests compare all troop and child attack profiles against the package manifest. Card detail tests cover the two Goblin Gang attack types, all three Musketeer windups, and recorded troop and building versions. Primary geometry tests compare translated targeting cases and control samples. The archived Heal Spirit keeps its shorter pending attack reach in rules 71.

Siege tests in `tests/ai-siege.test.ts` compare X-Bow and Mortar decisions one tick before and at the last possible launch, including repeat hits, Mirror and damage already in flight. `tests/browser/ai-siege.spec.ts` uses the normal AI timer and verifies that each final shot destroys the Princess at exactly 180 seconds. The package importer checks shared Cannon, Bomb Tower and X-Bow launch offsets alongside the versioned Mortar offset.

Landing tests in `tests/landing-targeting.test.ts` compare both teams’ Miner and Goblin Barrel forecasts with the first hit on a tower or Collector. Regular and mirrored attacks must fit the last possible tick and fail the same placement with one tick less. The Miner tests cover a 43-HP King Tower finish, Rocket races and overlapping movement effects during interception.

Rules 95 tests in `tests/hit-responses.test.ts` compare both Inferno cards before and after shield loss, including simultaneous beams and damage from a third party. Two impacts in one tick and another on the next tick check all seven death-spawning cards. A mixed barrel landing checks ID order and Clone and Mirror inheritance. The browser replay suite uses legal openings to compare both beam stages and the next pulse under rules 94 and 95. Frame tests check slot reuse, large IDs and mesh reuse on shield loss.

Rules 94 tests in `tests/river.test.ts` check both directions of travel, movement across open water and planks, Clone splits, peer delta reconstruction, and AI interception and spell forecasts. They also exercise pre-94 movement and the Battle Ram's bridge route. The same opening deal in `tests/fixtures/river-duel.ts` drives the peer and replay comparison and a browser regression for seeking, changing sides and rewinding mid-jump.

Rules 93 check each playable troop on both sides one tick before and at deployment expiry. Tests start the Miner's clock after travel and verify rules 92 retains its extra tick for ordinary bodies. Attack tests compare predicted releases with the actual launch and replay, including stuns and clones.

Rules 92 tests in `tests/apk-body.test.ts` compare all 52 bodies with the package, measure one second of unmodified movement for each and verify Princess readiness in battle, guest snapshots and card details. `tests/separation.test.ts` checks the weighted response against a brute-force solver up to 129 troops, including the switch to spatial masks at 20 and the 32-bit word boundaries. The original position hashes and Battle Ram pass-through tests still run.

Rules 91 tests in `tests/deployment-visual.test.ts` compare all eleven package squad intervals with the previous combat state for both teams. They exercise Mirror and guest snapshots. The browser deployment effects and mixed deployment suites check the displayed frames, including the older Goblin Gang replay schedule.

Rules 90 tests in `tests/apk-battle.test.ts` check all six elixir rates, draw deadlines and overtime announcements. `tests/peer.test.ts` checks invite validation, exact state reconstruction and the bandwidth budget for each friendly mode. Browser tests check live meters, replay seeking, practice results and rematches.

Rules 89 tests in `tests/tower-balance.test.ts` check both King health curves and compare predicted Princess flight with the actual launch, arrival tick and damage on both sides. `tests/ai-graveyard.test.ts` checks the resulting change from 32 Skeleton hits to 26 in a fixed lane. `tests/rules-table.test.ts` checks version sharing, repeated changes and rewinds.

Rules 88 tests in `tests/apk-mirror.test.ts` check every repeatable card from both sides, ten spell forecasts against actual Crown hits, summoned units, shields and charge. `tests/mirror.test.ts` compares copied Skeletons across the host, guest and replay. The Clone tests in the Mirror suite check both casting orders from the host and rotated guest views. Browser tests check the level preview, cost, AI hits and deployment.

Rules 87 tests in `tests/apk-wizard.test.ts` cover both teams, ground and air damage, shield absorption, the exact radius edge, Crown Towers, Clone, projectile timing and the prior rules. The Inferno clock fixtures check all four combinations of Rage and cold against the rendered beam stage.

Rules 86 tests in `tests/clone.test.ts` check both split directions, bridge and river bounds, deployment expiry on tick 15, original and copied attacks, summoned units and older replays. `tests/support-spell-targeting.test.ts` checks splash exposure on either side and shots locked on the parent. `tests/apk-cards.test.ts` loads balance revisions out of order, checks that changing card kind drops obsolete fields and verifies cache reuse. The browser hand test checks the half-second delay and casts Clone during play.

Rules 85 tests in `tests/log.test.ts` check the shortened rolling path in both directions, the exact side boundary, moving contacts, historical card details and Crown Tower packets. `tests/windup-health.test.ts` compares a Giant’s predicted attack with its actual release or cancellation under rules 84 and 85. Use the same source revision for the preview and browser tests because the latter create versioned practice matches locally.

`npm run check` runs Vitest, type-checks the browser suite and builds the production app. It also compares the dimensions, alpha and visible colors of every packed image with the source and verifies the card manifest hashes. `tests/browser/lazy-features.spec.ts` exercises delayed and failed opponent and card inspection downloads. The offline check starts the match worker and verifies both features without network access.

Rules 84 tests in `tests/apk-tornado.test.ts` follow 21 pull positions, separate shield hits, a troop leaving the area and 23-point Crown hits. They compare tower predictions after every step, check both teams against rules 83 and run the regular AI at 23, 46 and 47 King HP. Browser tests cover the real hand, both replay inspectors, delayed spell reservations, Lightning follow-ups and the legal Wizard opening.

Rules 83 tests in `tests/apk-poison.test.ts` compare every stationary forecast through expiry with live hits from two overlapping casts, on both teams and in both versions. They cover same-tick shield loss, movement speed after leaving, the rotated peer view and repeated seeks through a recorded Mirror cast. The browser checks compare both inspectors, retained hits on a buried Tesla and the real hand on desktop and phone.

Rules 82 tests in `tests/apk-strike.test.ts` compare the live and predicted strike order after every tick for both teams. They also check shield absorption, targets entering and leaving Freeze, King activation, rotated snapshots and a Freeze hit that changes Lightning's last target. Browser tests cover both inspector versions, active effects, AI timing and real hand deployments.

Rules 81 tests in `tests/apk-graveyard.test.ts` check every Skeleton release on both sides of the arena, including the center line and corners. They cover simultaneous casts, replay seeks, rotated snapshots and exact expiry. The AI tests cover both a full-health tower and a weakened one. The browser suite checks the ground effect, both teams' summons and card details on either side of the version change.

Replay tests delay the ending artwork while seeking to the last tick. The score and names must appear immediately, retain their accessible label after the artwork loads, and clear on restart. The held scoreboard test checks that arena frames stop after resizing and resume on rewind. The offline test requests all three historical portraits after disconnecting.

Rules 80 tests in `tests/apk-direct.test.ts` compare four direct spells across both teams and rules 79 and 80. They check shield breaks, entry and exit between waves, the exact lethal wave, peer rotation, Electro Wizard deployment and shared arrow patterns. The browser spell impact test delays the effects atlas until four projectiles are already on screen, then checks the paused upgrade, stagger, impact marks and cleanup.

Rules 79 tests in `tests/apk-defense.test.ts` cover each building's complete setup and decay, the final expiry tick, both siege launch points, Mortar placement, Tesla visibility and direct damage, Inferno stages, and delayed damage to a Crown Tower. The browser checks include both replay inspectors, AI siege decisions, the bomb fuse and hits on ground and air targets. The geometry test in `tests/balloon-bomb.test.ts` projects each ground-drop frame through the arena camera to detect clipping.

Rules 78 checks in `tests/apk-rage.test.ts` compare the old and new clocks, delayed impact, air and ground hits, hidden Tesla, shields, Crown damage, peer views and the first and last area pulses. The Lightning defense test covers a King that can survive a Lumberjack swing or a death bottle individually but dies if both land. Desktop and mobile replay inspectors compare rules 77 and 78.

Rules 77 checks in `tests/apk-special.test.ts` cover Sparky's release and recoil, both projectile endpoints, attack properties at deployment, first and return contacts, moving targets and the three Inferno damage stages. `tests/projectile-step.test.ts` compares AI predictions against actual hits in rules 43, 76 and 77. The replay inspector checks both sides of the latest boundary on desktop and mobile.

Rules 76 checks in `tests/apk-death.test.ts` cover the bomb fuse, card inspector, split order, peer fields, and projected slow and Freeze behavior. The browser checks include the earlier Balloon inspector, both teams' bomb animation and sound, the Ice Golem field, the Ice Spirit freeze, and the flight height of Lava Hound and its Pups.

Rules 75 checks in `tests/apk-charge.test.ts` compare special damage, shield health, charge travel, the ram split, dash range and Miner damage across the version boundary. The browser replay inspector checks both versions for Dark Prince, Miner and Bandit. `tests/mobile-startup.test.ts` keeps the combat tables out of peer prediction.

Rules 74 checks in `tests/apk-troop.test.ts` cover all 17 imported bodies, the two shared formations and prior replay behavior. The browser checks in `tests/browser/apk-battle.spec.ts` compare Knight stats in consecutive rules versions.

## Commands

| Command | Scope |
| --- | --- |
| `npm run test:local` | Run release checks locally, including the project check, cache upgrades, Pages subpath, interrupted downloads, desktop and phone gameplay, combat effects, practice and replay workflows. |
| `npm run check` | Full isolated Vitest suite (`npm test`), TypeScript strict check (`tsc --noEmit`), Vite production build, offline service-worker manifest and packed artwork validation. |
| `ARENA_REPLAY_SWEEP=1 npx playwright test tests/browser/replay-seeking.spec.ts` | Seek and resume every supported rules version in both perspectives, ten recordings per battle log. Versions 1–4 use old fixtures, 5 reuses the version 4 commands and later versions generate legal plays. The default run checks the first five and last two versions. |
| `npm run check:apk -- "/path/to/package.xapk"` | Compare 63 data files across 13 groups against package 17.456.261206 using Python 3.9 or newer. Accepts the full XAPK or its install-time asset split. Skips media conversion and writes no files. |
| `npm run assets:apk-battle -- "/path/to/package.xapk" --check` | Verify the 23 settings files and their manifests against a local 17.456.261206 package. |
| `npm run assets:apk-sprites -- "/path/to/package.xapk" --check` | Verify the converted Heal Spirit, Furnace and Three Musketeers artwork and source hashes using the [art importer](ASSETS.md#heal-spirit-in-rules-71). |
| `npm run assets:apk-audio -- "/path/to/package.xapk" --check` | Check the converted [sound bank samples](ASSETS.md#replacement-audio) and both manifests. |
| `npm run test:fast` | Run the full suite with shared workers. Vitest resets stubbed globals between tests so that a saved profile cannot leak into later mastery checks. |
| `npm test` | Full Vitest suite with per-file worker isolation. |
| `npm run test:e2e` | Playwright browser suite across desktop Chromium, phone Chromium, and phone WebKit (`tests/browser/`). Run the full suite against Vite dev; select app-only specs when using `ARENA_PRODUCTION=1` with built `dist/`, which does not include `/tests/fixtures/`. |
| `npm run test:workflows` | End-to-end user workflow specs (`tests/workflows/`). |
| `npm run test:offline` | Verifies production offline boot, retained artwork, and starting an offline AI battle (`scripts/check-offline.mjs`). |
| `node scripts/check-match-soak.mjs` | Runs 3,229 full simulations across all 29 opponent decks, ranked and practice pacing, Training and all five friendly modes. The final 29 friendly matches start play at full elixir and prioritize the most expensive opening card. Checks state invariants and deterministic replay endings and reports why matches ended. Add `--digest` to compare the SHA-256 of actions, results, final state and event histories across builds. |
| `node scripts/check-match-soak.mjs --record matches.jsonl` | Saves the completed games as one recording per line in a new file. Keep the printed game count and SHA-256 alongside the file. Recording refuses to overwrite an existing file. |
| `node scripts/check-match-soak.mjs --playback matches.jsonl` | Runs saved commands under their original rules without generating AI decisions. Compare both printed values with the capture. A changed end tick, unfinished game or empty file fails immediately. A different digest flags a state or event difference. |
| `ARENA_FULL_MATCH=1 ARENA_LIVE_URL=http://127.0.0.1:5189 npx playwright test tests/browser/full-match.spec.ts --project=mobile-safari` | Plays a sound-on match at normal speed against the production preview. Checks real card deployments, Web Audio playback, frame gaps and input-to-render latency, then verifies the result and replay ending. Also run with `--project=desktop`. For comparable timings, run without other CPU-heavy jobs. |
| `ARENA_VISUAL_SWEEP=1 npm run test:e2e -- tests/browser/gameplay-rendering.spec.ts` | Renders all 124 cards for both teams and two complete automated matches in each browser project. Advances and audits every simulation-frame draw, saving deployment, movement, combat, and five-second match screenshots in the test output. Requires Vite, not production preview. |
| `npm run test:cache-upgrade` | Verifies versioned and unversioned service-worker cache migrations and content-hash deduplication (`scripts/check-cache-upgrade.mjs`). |
| `npm run test:hosting` | Verifies deployed hosting headers, assets, and offline manifest (`scripts/check-hosting.mjs`). |
| `npm run test:rtc` | Opt-in WebRTC loopback connectivity diagnostic (`tests/diagnostics/`). |

## Core test invariants

- **Package settings** — `tests/apk-cards.test.ts` checks package rows, level scaling, Mirror costs, guest positions and Barrel Goblin timing. `tests/apk-battle.test.ts` checks opening hands, draw deadlines, phase transitions, full-bar timings, announcements, tiebreaks and replay seeks. `tests/browser/apk-battle.spec.ts` checks both starting meters, the final minute and old and new Fire Spirit replay details in production. `tests/browser/elixir-collector-card.spec.ts` holds back the building artwork for 14.5 simulated seconds and verifies that animation resumes without resetting production.
- **Three Musketeers** — `tests/apk-musketeers.test.ts` covers both formations, Clone, attack timing, ground and air targeting, stun retarget forecasts and incremental peer snapshots. The gameplay fixture checks all six member clips and both impact animations. The army tests follow a moving squad through a delayed blast.
- **Furnace** — `tests/apk-furnace.test.ts` checks both teams, movement, air and ground shots, summon cadence, Mirror, Clone and the sound banks. Browser tests exercise the replay inspector, archived model loading, deployment, both projectiles and audio decoding.
- **Production** — `tests/apk-production.test.ts` verifies the package hash, mirrored activation, idle clocks, destruction during setup and Collector payouts through expiry. `tests/ai-spawners.test.ts` covers flank air defense and quiet lanes. `tests/summon-clock-battle.test.ts` retains the historical rules-21 checks.
- **Hand and replay HUD** — `tests/card-draw.test.ts` checks archived durations, phase boundaries, independent slots, old replays and checkpoint restores. `tests/browser/cards.spec.ts` checks live countdowns, input and pause. `tests/browser/replay-side.spec.ts` checks draw inspection and the far player's elixir through seeks and side switches.
- **Combat & replay determinism (`tests/`)**: Covers all 124 cards, rules versions 1–136, historical golden fixtures (`tests/fixtures/*-golden.json`), live-vs-replay state equivalence, checkpoint seeking, red-side perspective projection, and AI planners (spells, King defense, siege, spawners, Collector, Miner, Barrel, Graveyard, heavy beatdown).
- **Wire protocol & startup hygiene**: `tests/peer*.test.ts` verify signaling, chunk reassembly, event/state delta round-trips, loadout locking, rematches, and timeout recovery. `tests/mobile-startup.test.ts` asserts that `src/network/peer-client.ts` never imports simulation or card-stat tables.
- **Renderer & sprite fidelity**: `tests/sprite-geometry.test.ts` verifies exact Float32 triangle/attribute/group/bounding-sphere SHA-256 hashes across all 53,821 animation, building and effect frames against the archived fixture plus separate Heal Spirit, Furnace and Three Musketeers references. `tests/sprite-cache.test.ts`, `tests/render-quality.test.ts`, `tests/scenery-batch.test.ts`, and `tests/pack-data.test.ts` verify LRU cache eviction, adaptive DPR/atlas limits, vertex-color batching, and lossless JSON compaction.
- **Visible gameplay**: `tests/browser/gameplay-rendering.spec.ts` checks actual grass pixels on both battlefield halves and released deployment poses. Its opt-in sweep checks submitted world transforms on every draw; screenshots still need visual inspection, since finite/correct transforms alone do not prove that artwork looks right. `tests/log.test.ts` checks that all projectile-shadow styles stay above the native terrain during flight.
- **Match artwork** — `tests/match-art.test.ts` checks roster coverage, replay variants, shared requests, retry after failure, eviction and the three shared effect sheets. `tests/browser/match-art.spec.ts` checks actual request paths on a cold page and holds a deployment open across a delayed load. `scripts/check-offline.mjs` fetches and validates every animation and building file offline, including historical models.
- **Asset manifest integrity**: `tests/assets.test.ts` validates checked-in asset manifests and byte-identical texture aliases.
- **Browser UI, layout & accessibility (`tests/browser/`)**: Covers responsive layouts from 320 × 300 compact viewports through 1440 × 900 desktop, 44-px touch targets, keyboard focus restoration across nested modals and rotations, zero-mutation paused replays, WebGL context-loss recovery, and live two-browser WebRTC matches.

## Production streaming checks

After `npm run build`, run `ARENA_PRODUCTION=1 npx playwright test tests/browser/streaming.spec.ts --project=mobile`. This suite clears the all-art preference used by the existing visual suites. It checks fresh lobby response bytes, atlas size, asset release, replay sleep, storage failures, graphics controls, and opponent load failures and cancellation.

For a production preview on port 5189, run `npm run test:offline` and `ARENA_PHONE=1 npm run test:offline`. The two runs verify the shared offline pack and offline play in desktop and phone-sized Chromium contexts. Run `npm run test:hosting` separately with port 5189 free. It rebuilds for a subpath, so run `npm run build` afterward to restore the default base.

The production job also runs `node scripts/profile-startup.mjs --retry`. The proxy substitutes an incorrect response late in a fresh install, verifies the retry control, restores the asset and starts a game after a network-disabled reload. The check fails if the preview transfers the same non-empty lobby paths again during the download. Run without flags to measure the first deployment and idle visits at 10 and 30 seconds.


## Rules 97 roster

Run `npx vitest run tests/expanded-roster.test.ts` for one deployment per added card, focused interaction tests and replay checks for all nine Champion commands. Run `npx playwright test tests/browser/expanded-roster.spec.ts` for collection images, Card Trial deployment and the ability button. Deployment checks establish that a card can enter a match. They do not establish identical Android combat outcomes.

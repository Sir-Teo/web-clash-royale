# Assets & Data Provenance

Browser Arena combines archived Clash Royale 1.8.1 / 1.8.0 artwork and logic tables with browser-side reconstruction where original runtime scheduling is absent from static tables. Original artwork, audio, and Clash Royale trademarks belong to Supercell.

## Upstream sources

- **Card portraits, character renders, arena thumbnails, and audio**: imported from [RoyaleAPI/cr-api-assets](https://github.com/RoyaleAPI/cr-api-assets) via `npm run assets` (`scripts/fetch-assets.mjs`), pinned by commit and SHA-256 hashes in `public/assets/manifest.json`.
- **SC1 vector/sprite animations, buildings, effects, UI kits, and Goblin Stadium scenery**: imported from [smlbiobot/cr](https://github.com/smlbiobot/cr) at commit `7fc7687e6de74690e902543ee4b59f562121e225` (archived 1.8.1 client; Wizard and Goblin Stadium scenery use 1.8.0). Source metadata is retained in `reference/sc/` and `reference/client/`, and color transforms follow [SupercellFlash](https://github.com/sc-workshop/SupercellFlash/blob/main/supercell-flash/source/flash/transform/ColorTransform.cpp).

## Battle settings from 17.456.261206

Run the importer with Python 3 and a local copy of the full XAPK or its `install_time_asset_pack.apk` split. The base APK lacks the battle tables. The build uses the checked-in settings and needs no package.

```sh
npm run assets:apk-battle -- "/path/to/Clash Royale 17.456.261206.xapk" --check
```

Omit `--check` to regenerate `src/game/apk-{battle,card,production,spirit,furnace,musketeers,troop,charge,death,special,rage,defense,direct,graveyard,strike,cloud,log,clone,wizard,mirror,crown,movement}-settings.json` and `reference/client/apk-{battle,card,production,spirit,furnace,musketeers,troop,charge,death,special,rage,defense,direct,graveyard,strike,cloud,log,clone,wizard,mirror,crown,movement}-manifest.json`. The importer verifies the build version, pinned fingerprint file and each compressed table hash before decoding selected entries in memory. The manifests record the hashes of their decoded tables and output. The table importer writes no APKs, executables or raw tables.

| Source | Values used by rules 68 |
| --- | --- |
| `game_modes_base.csv` | Ladder, Training and Friendly select Default. Double Elixir has regular and friendly rows. Triple Elixir, Ramp Up and 7× Elixir each have ladder, tournament and friendly rows. All 14 imported rows set `NoDraws`. |
| `battle_timelines.csv` | All five schedules use 180 seconds of regulation and 120 seconds of overtime. Default starts with 6 elixir, switches to 2× at 120 seconds and reaches 3× at 240 seconds. Ramp Up starts with 3 elixir and advances from 1× through 5× at one-minute intervals. Fixed 2×, 3× and 7× modes start empty. |
| `spells_characters.toml`, `spells_buildings.toml`, `spells_other.toml` | `OmitFromStartingHand` excludes Mirror and Elixir Collector. |
| `globals.csv`, `client_globals.csv` | Maximum elixir is 10. Reaction and voice cooldowns are 2 and 3 seconds. |

The engine uses full-bar times directly. It rounds each card draw up to the next 30 Hz tick and keeps the deadline of a card already cycling across a rate change.

| Display | Full bar | Draw | Draw ticks |
|---|---:|---:|---:|
| 1× | 28 s | 1000 ms | 30 |
| 2× | 14 s | 500 ms | 15 |
| 3× | 9.3 s | 350 ms | 11 |
| 4× | 7 s | 250 ms | 8 |
| 5× | 5.6 s | 200 ms | 6 |
| 7× | 4 s | 50 ms | 2 |

These tables describe settings. They do not establish the native shuffle algorithm, draw scheduling, exact tie resolution or whether voice playback is throttled per side. The browser uses its seeded shuffle, independent hand slots, existing tower-health comparison and one voice timer per side.

## Hit responses in rules 95

The battle importer checks that `LOGIC_INFERNO_RESET_ON_SHIELD_LOST` and `LOGIC_DEATH_SPAWN_IMMUNE_FIRST_TICK` are enabled in the package's `csv_logic/globals.csv`. The table hash and flag names live in `reference/client/apk-battle-manifest.json`. The flags establish the two behaviors. The browser interprets reset as clearing accumulated damage stages while keeping the next pulse due, and first tick as the remainder of the enclosing 30 Hz step. The flags alone do not specify native pulse phase or collision timing.

## River crossings in rules 94

Across all 52 resolved troop profiles the importer finds `JumpEnabled` on Hog Rider, Prince and Dark Prince. Each specifies `JumpSpeed=160`, `JumpHeight=4000` and `LandingEffect=hog_rider_landing`. The [body manifest](../reference/client/apk-body-manifest.json) records eligibility and the [movement manifest](../reference/client/apk-movement-manifest.json) pins the four source tables, including Battle Ram as a bridge-bound charger.

The browser treats the region between rows 14.8 and 17.2 outside the two 1.9-tile bridges as open water. Each step that begins over water uses 160/60 tiles per second and preserves status modifiers. Charge distance accumulates during a leap without applying the charge speed multiplier twice. Riders remain ground targets. A rider commits to a landing point on takeoff and cannot begin an attack until landing. Opposing riders that pass in flight continue toward the enemy side instead of immediately jumping back at one another. The browser chooses these interaction rules and scales the visual arc to its arena. Recordings through rules 93 keep Hog Rider's original crossing speed and route both Princes through bridges.

## Troop bodies in rules 92

The battle importer resolves 52 troop IDs, including the mobile Furnace, Heal Spirit, member overrides, Golemites and Lava Pups. The [body manifest](../reference/client/apk-body-manifest.json) also records collision radii, movement and projectile speeds, windups, sight, target filters, homing and knockback immunity. These checks stay outside the browser bundle. The runtime reads speeds from the roster. The settings store each mass and the two deploy times that differ from one second. Princess needs 1.2 seconds and Golem needs three. Spawn effects can still specify their own delays.

The package and archived client both extend sight by two tiles for Crown Towers and zero for other buildings. Moving troops default to a one-tile rear clip and no side clip. The package overrides seven profiles. Run `node scripts/import-primary-geometry.mjs` after regenerating the body settings. It validates the archived traces and stores only the historical differences. Through rules 75 Golem clips two tiles on each side. Later games use 1.9 tiles. Stationary structures have no clipping, including the old Furnace before it became a troop.

`TroopSeparation` splits the existing overlap correction in inverse proportion to the two masses. A Giant (18) moves a third as far as a Knight (6) before arena clamps. The package provides the mass values. The correction fraction and the inverse-mass response are browser physics choices. Dashing Bandits and Battle Rams retain their movement exceptions. Projectile knockback uses its own rules. Through rules 91 both bodies yield equally.

## Deployment timing in rules 91

The [card importer](../scripts/import-apk-battle.py) reads `SummonDeployDelay` for eleven squads. Goblins use 200 ms and the other ten groups use 100 ms. The browser applies these intervals to the appearance of each body, starting with the last formation slot for Goblin Gang as in the archived trace. The package field alone does not establish a change to combat readiness. Other groups and earlier recordings retain their existing schedules.

## Card settings for rules 69

The portrait index supplies the 74 stable IDs and their spell row names. The importer reads the three base spell tables and the character and spell overrides. It applies costs and primary plus secondary counts to 73 existing cards. Rules 69 and 70 retain the Heal area spell. Rules 71 follow the replacement troop row.

| Source | Applied changes |
| --- | --- |
| Spell rows | Fire Spirit costs 1, Bomber 2, Bomb Tower and Goblin Hut 4, Barbarian Hut 6. Squads contain five Barbarians, four Goblins, three Skeletons or one Fire Spirit. Saved decks still use `fire-spirits`. |
| `rarities.csv` and character definitions | Common tournament index 10 gives level 11. The preceding upgrade row gives 256 percent. The browser truncates each scaled health or damage value to an integer. The six imported bodies are Barbarian, Bomber, Fire Spirit, Goblin_Stab, Skeleton and Spear Goblin. Skeleton Army shares the Skeleton combat profile. |
| `spells_characters.toml` | The Skeleton radius override is 500 source units. Three Musketeers uses its three explicit offsets. Groups with a supplied radius use the existing integer formation calculation at 1,000 source units per tile. |
| `spells_other.toml` and `characters/goblinbarrelspell.toml` | Goblin Barrel uses its own three offsets. Its projectile specifies a 1.1-second deployment. The BarrelGoblin extension overrides the base Goblin load time to give a 0.3-second windup, compared with 0.6 seconds for Goblin_Stab. |

The tables establish the input values. The browser retains its own lane orientation, collision adjustment, attack scheduling and existing art. The browser uses the archived roster for rules 6–68 and retains earlier exceptions for old replays.

## Production and summoning in rules 70

The importer follows each spell row to its building or character and reads its action, projectile and child overrides. It applies the same level-11 scale as the card import. The combat clock, card inspector and AI use the match version. Recordings through rules 69 keep their previous profiles.

| Card | Production after deployment | On destruction or expiry |
| --- | --- | --- |
| Barbarian Hut | Three Barbarians spaced 0.5 s apart, then a 14 s pause | One Barbarian |
| Goblin Hut | A Spear Goblin every 2.2 s while an enemy troop is in range, with a 0.5 s child deployment | One Spear Goblin |
| Tombstone | Two Skeletons spaced 0.5 s apart, then a 3.5 s pause | Four Skeletons |
| Elixir Collector | One elixir every 15 s for a 110 s lifetime, capped at 10 | One elixir, subject to the same cap |
| Witch | Four Skeletons together after 1 s and every 7 s afterwards | None |
| Night Witch | Two Bats together after 1 s and every 5 s afterwards | One Bat |

The Goblin Hut controller specifies a six-tile range, a character filter, a 1.2-tile offset and a 20-degree angle. The browser measures from hut center to troop edge, mirrors the offset by team and pauses the clock outside range. The AI reserves quiet-lane elixir for the other spawners and places defensive Goblin Huts near flank attacks, including air pushes. These are browser interpretations pending native timing and placement captures. The original artwork remains in use.

## Heal Spirit in rules 71

The existing `heal` deck entry resolves to the Rare one-elixir troop. The spell row in `spells_other_base.csv` points to `characters/healspirit.toml`. Its character, projectile, area and buff use the Common level curve. At level 11, truncating each scaled value gives 215 HP, 110 splash damage and 99 HP per pulse. The troop leaps at an air or ground enemy. The projectile tracks its target and triggers a 1.5-tile damage burst and a 2.5-tile friendly troop heal on landing.

The package specifies stacking, a one-second buff and a 250 ms interval. The browser captures recipients at impact and schedules four pulses on ticks 8, 15, 23 and 30. That recipient policy and first-pulse timing are inferred. The browser uses the Ice Spirit ground placement and visibility profiles, the small spirit deploy and death effects, and a resized archived healing ring with the old sound at impact.

For Heal Spirit the art importer reads the pinned SC5 display list and two ASTC textures from the local asset split. It decodes nine directions each for run and idle, the attack, the projectile and the portrait. Normalized UVs allow the browser to use a 380 × 500 WebP sheet. The portrait uses a generated amber backing. The original Heal portrait remains available for replays.

```sh
# Use a virtual environment with the project's Node dependencies installed.
python3 -m pip install zstandard==0.25.0 texture2ddecoder==1.0.6 flatbuffers==26.12.11
npm run assets:apk-sprites -- "/path/to/Clash Royale 17.456.261206.xapk" --check
```

Omit `--check` to regenerate the three troops’ WebP files, display lists, animation manifest entries and source hashes in `reference/client/apk-{spirit,furnace,musketeers}-art.json`.

## Furnace in rules 72

The Rare, four-elixir `FirespiritHut` row remains in `spells_buildings_base.csv`. It now summons `Furnace_rework`. The Common character and projectile curves give 727 HP and 179 damage at level 11. The troop walks one tile per second, targets air and ground up to 5.5 tiles away and fires every 1.7 seconds. Its projectile travels ten tiles per second. The simulation interprets the missing homing flag as false.

The starting action specifies a 5,000 ms interval affected by spawn speed. Its child is one Fire Spirit with a 500 ms deploy time. The browser treats `StartCounterAt=1950` as a 1.95-second delay after deployment and `MirroredY=3` as three tiles forward along the team's lane. Both interpretations need native timing and position captures. Rules 72 apply the existing half-tile projectile windup allowance to Furnace and Heal Spirit. Ground bounds and rear visibility use the Musketeer profile. The renderer shares troop deployment, death and fire impact effects. The artwork, including the layered 60-frame projectile, comes from the character's SC5 file. Rules 71 and earlier keep the hut and its portrait.

## Three Musketeers in rules 73

The Rare card still costs nine elixir. Its three Common character rows in `three_musketeer_rework.toml` have 906 HP at level 11. In formation order their windups are 600, 650 and 600 ms. Each has a 1.3-second attack interval. The ranged attack deals 204 damage and inherits the homing projectile speed from `musketeer.toml`. The close attack deals 314 damage to a ground target.

The browser treats the 1.6-tile check as edge distance using the ordinary attack radii. It selects the attack at the start of the windup and holds that choice unless a stun changes the target. These timing and geometry choices, the visual scale and the mapping of character rows to the normal, strong and light artwork still need native capture comparisons. Rules 72 and earlier deploy three ordinary Musketeers.

A single 1,024 × 1,024 sheet provides both teams, nine directions and four actions for each member, plus separate melee and ranged impacts. The importer trims the two invisible tails. The character sheet supplies both impacts at runtime, so they share texture and material storage with the troops.

## Troop attacks in rules 74

The [troop manifest](../reference/client/apk-troop-manifest.json) records the spell and rarity tables and 17 character files. Each spell points to its summoned character. The importer checks that the body and any damaging projectile use Common scaling, regardless of the card’s collection rarity. It rejects attack sequences and invalid load times. The same reader handles the six simple bodies from rules 69.

- The new melee rows cover Knight, Valkyrie, P.E.K.K.A, Mini P.E.K.K.A, Bats, Elite Barbarians, Giant and Hog Rider.
- The projectile rows cover Archers, Baby Dragon, Dart Goblin, Mega Minion, Minions, Musketeer, Princess, Royal Giant and Wizard.
- Minion Horde shares the Minion attack. Goblin Gang’s primary stats use the melee Goblin. Both keep their own count and cost. Gang still deploys three melee and three ranged Goblins.

The browser uses the attack interval minus load time for windup. It scales health and damage by 256 percent and truncates to whole points. Movement and projectile speed use 60 source units per tile per second. Distances use 1,000 units per tile. A melee attack reads the body’s area radius. A projectile reads its own damage and radius.

Princess fires a custom center arrow with 168 damage and a two-tile splash. The 2.5-tile area on her body controls decorative spread. Four arrows use the same speed of ten tiles per second and deal no damage. Their positions still use the browser’s deterministic random stream. Baby Dragon and Wizard use a 1.5-tile splash. Baby Dragon now permits knockback because its body omits the immunity flag.

The package supplies local data. The timing interpretation, omitted flags and server-side balance still need independent gameplay comparisons. See [rules 77](#projectiles-and-beams-in-rules-77) for ramp damage and the returning axe.

## Special melee attacks in rules 75

The [charge manifest](../reference/client/apk-charge-manifest.json) covers six characters, their spell rows and the Common tournament multiplier. The [movement manifest](../reference/client/apk-movement-manifest.json) covers only the three charging bodies so prediction can read distances and speed without the combat table.

| Card | HP | Damage | Additional rules |
| --- | ---: | ---: | --- |
| Prince | 1,920 | 391 | 783 on charge after 2.5 tiles |
| Dark Prince | 1,200 | 266 | 240 shield, 532 on charge after 3 tiles, 1.1-tile splash around the victim |
| Battle Ram | 967 | 286 | 573 on charge after 3 tiles, 0.05 s windup, two Barbarians on breakup |
| Guards | 81 each | 117 | 256 shield per troop, 1 s interval |
| Bandit | 906 | 194 | 389 on dash, 3.5–6 tile base window, 0.8 s preparation |
| Miner | 1,210 | 194 | 39 against Crown Towers, 1.2 tile range, 1.3 s interval |

The importer scales `DamageSpecial`, `DashDamage` and `ShieldHitpoints` separately from ordinary damage. This preserves integer rounding. Charge thresholds use hundredths of a tile and collision radii use thousandths. All three charging bodies double their speed. The two Princes now use a 0.6-tile collision radius.

The ram releases a pair of Barbarians 0.6 tiles to either side with a one-second deployment. This interprets the listed radius as a center-to-child distance and the 180-degree angle as a horizontal pair. Earlier recordings use half that separation and 0.8 seconds. The Bandit uses the earlier radius adjustment and 50 ms startup clock with the new base range and cooldown. The Miner uses the existing integer Crown damage function with a −80 percent modifier. These interpretations still need native gameplay comparison. Dash travel, immunity and underground routing retain the existing simulation.

## Death effects in rules 76

The [death manifest](../reference/client/apk-death-manifest.json) records the tables from 17.456.261206. The importer follows each spell to its character and then to the bomb, area, action, projectile or child. It scales each Common damage and health entry separately at level 11, truncating after multiplication by 256%.

| Body | HP | Damage per hit | Effect |
| --- | ---: | ---: | --- |
| Balloon | 1,676 | 640 | Two seconds between attacks. A three-second bomb deals 240 damage in a three-tile radius. |
| Giant Skeleton | 3,361 | 276 | Three-second bomb, 688 damage, three-tile radius and 1.8 tiles of pushback. |
| Golem | 5,120 | 312 | 225 damage in a two-tile radius, 1.8 tiles of pushback and two Golemites. |
| Golemite | 1,039 | 84 | 99 damage in a two-tile radius and 0.9 tiles of pushback. |
| Lava Hound | 3,581 | 71 | Flies four tiles above the arena and releases six Pups at a radius of 2.5 tiles. |
| Lava Pup | 215 | 81 | Homing shot every 1.7 seconds with a one-second windup. |
| Ice Golem | 1,228 | 84 | A single 84-damage hit and a one-second field that refreshes a 2.5-second slow. |
| Ice Spirit | 215 | 110 | The projectile freezes air and ground enemies for 1.1 seconds in a 1.5-tile radius. |

Both bombs use the same base damage against towers and troops because the supplied explosion rows give no tower override. The browser treats the Golem's 1.5-tile spawn radius as each child's offset from the parent. The package marks both splits for pushback without a separate distance. The browser keeps collision separation and the listed explosion pushback. It retains the existing pair and ring orientation, archived bomb artwork and one-tile default rear sight clip. These interpretations still need comparison with recorded gameplay.

## Projectiles and beams in rules 77

The [special attack manifest](../reference/client/apk-special-manifest.json) records Bowler, AxeMan, ZapMachine and InfernoDragon with the spell and rarity tables. All four use the Common level 11 multiplier. The four collision radii still match the archived values.

| Card | HP | Damage | Target range | Timing and travel |
| --- | ---: | ---: | ---: | --- |
| Bowler | 2,081 | 289 | 4 | Ground boulder extends 7 tiles from the caster and pushes by 1 tile. |
| Executioner | 1,280 | 179 per leg | 4.5 | Axe turns 7 tiles from the caster, with a 4.5-tile minimum measured from the muzzle. |
| Sparky | 1,451 | 1,331 | 5 | A 3-second load and 1-second windup give a 4-second attack cycle. |
| Inferno Dragon | 1,295 | 35, 120, 422 | 3.5 | Damage ticks every 0.4 seconds. An uninterrupted lock advances after 2 and 4 seconds. |

The client data provides values for each phase. The browser combines Executioner's 0.9-second HitSpeed with the 1.5-second PingpongVisualTime, preserving the existing 2.4-second cadence. Inferno Dragon retains the beam clock because subtracting the 1.2-second LoadTime from its 0.4-second damage interval would produce a negative windup. Each damage stage is scaled and truncated separately.

Sparky's 0.75-tile AttackPushBack is on the shooter. Its projectile has no Pushback value. The browser applies recoil to the shooter at release and leaves victims in place. Earlier recordings apply the archived blast pushback instead. For moving projectiles, the browser uses Radius for contact, ProjectileRadius for path initialization, and a snapshot of eligible bodies for each step. The same victim can be struck once per leg of the axe's trip. These timing and displacement interpretations need confirmation against native gameplay.

Run `npm run assets:attack-clock` to regenerate the shared historical rate table. The [clock manifest](../reference/client/attack-clock-manifest.json) pins both native captures and their input tables. The older `assets:inferno-clock` command runs the same importer.

## Rage and Lumberjack in rules 78

The [Rage manifest](../reference/client/apk-rage-manifest.json) follows the spell to RageBottle and Lumberjack’s death action to RageBarbarianBottle. Both buildings deploy in 500 ms. Their separate areas trigger the same one-time damage type and speed modifiers. At the Common level 11 scale the raw damage values of 70 and 18 become 179 for ordinary targets and 46 for Crown Towers. Lumberjack has 1,282 HP, hits for 256 every 0.8 seconds and starts with a 0.4-second windup.

| Source | Radius | Duration | Pulse interval | Maximum linger |
| --- | --- | --- | --- | --- |
| Rage | 3 tiles | 4.5 s | 0.3 s | 1 s |
| Lumberjack | 3 tiles | 5.5 s | 0.3 s | 1 s |

The enemy filter includes hidden targets and excludes dash immunity. The simulation lets the burst hit hidden Tesla and keeps the existing friendly structure boost for visible allies. The area starts after impact and its first boost runs in the next area phase. Each pulse refreshes the boost up to the remaining field lifetime. The spell and death drop share impact handling but keep separate sound events.

The current package lists a 30% increase for movement, attacks and production. Applying it to the archived 50 ms integer attack clock gives 65 ms, or 42 ms with Ice Wizard slow after truncation. This clock interpretation, the exact phase ordering and friendly structure coverage still need confirmation against native gameplay.

## Defensive buildings in rules 79

The [defense manifest](../reference/client/apk-defense-manifest.json) links the six building rows to their body and projectile tables. The [settings](../src/game/apk-defense-settings.json) use the Common level 11 multiplier of 256% with each health and damage value rounded down separately.

| Building | HP | Damage per hit | Interval | Setup | Lifetime |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cannon | 824 | 202 | 1 s | 1 s | 30 s |
| Tesla | 1,182 | 220 | 1.1 s | 1 s | 25 s |
| Bomb Tower | 1,356 | 222 | 1.8 s | 1 s | 30 s |
| Inferno Tower | 1,748 | 43 / 158 / 847 | 0.4 s | 1 s | 30 s |
| Mortar | 1,369 | 266 | 4.7 s | 3.5 s | 30 s |
| X-Bow | 1,600 | 61 | 0.4 s | 3.5 s | 30 s |

Mortar's minimum range is 3.5 tiles. Adding its 0.6-tile body radius gives the 4.1-tile placement ring. The simulation subtracts the target radius when checking the inner edge. Shells start 0.6 tiles forward and 2.5 tiles above the body. X-Bow fires at 1,600 source speed units and uses zero load time because its row omits that field.

Tesla has direct damage and a beam effect. The browser resolves it on release and keeps the 800 ms rise and hide timers. Inferno Tower retains its continuous beam clock with two 2-second stage transitions. Its load exceeds the hit interval, so the standard windup subtraction does not apply. These are interpretations of the tables. Native playback and server balance remain unverified.

Bomb Tower fires ground-only splash shots. Destruction or natural expiry drops BombTowerBomb, which has a three-second fuse and a three-tile radius. The blast deals 222 damage to enemy ground and air targets with no knockback. The package references Giant Skeleton's team-specific bomb sprites and deploy sound. The browser also reuses Giant Skeleton's explosion effect and audio as an approximation of the separate Bomb Tower impact.

## Direct spells in rules 80

The [manifest](../reference/client/apk-direct-manifest.json) records the projectile, spell and area tables in package 17.456.261206. The [settings](../src/game/apk-direct-settings.json) apply the Common level 11 scale of 256% and round each damage value down. Projectile Crown modifiers apply after scaling and round up on each hit. The two electrical shocks have separate explicit tower values.

| Spell | Damage per hit | Tower per hit | Radius in tiles | Other effects |
| --- | ---: | ---: | ---: | --- |
| Fireball | 688 | 159 | 2.5 | Pushes 1 tile |
| Rocket | 1,484 | 342 | 2 | Pushes 1.8 tiles |
| Arrows | 122 | 25 | 3.5 | Three waves, 0.2 s apart |
| Zap | 192 | 48 | 2.5 | Stuns for 0.5 s |
| Electro Wizard deployment | 192 | 0 | 3 | Stuns for 0.5 s |

The browser treats each wave as one damaging area and draws ten arrows across it. The package also describes an individual projectile radius of 1.4 tiles. The precise distribution of arrows and the native overlap rules remain unverified. Flight and ground marks share a deterministic pattern. A unit that leaves the area can avoid later waves. A shield absorbs the entire breaking hit. A tower hit by all three waves loses 75 HP. The browser keeps its 0.15 s Zap delay.

## Graveyard in rules 81

The [manifest](../reference/client/apk-graveyard-manifest.json) links the five-elixir spell to its area, action group, ordered delays and Skeleton extensions. The [settings](../src/game/apk-graveyard-settings.json) contain twelve releases at eight positions, from 2.2 through 8.2 seconds. Each Skeleton deploys in 0.5 seconds. The area lasts nine seconds and has a four-tile radius.

Horizontal offsets flip to the right of the center line. The browser interprets positive forward offsets as movement toward the opponent and clamps the final point to its playable bounds. These direction and edge conventions are inferred from the package expressions. The precise native resolution of obstacles at the birth site remains unverified. The existing ground and radius clips scale to the smaller area.

The AI checks the eight unique sites against target preferences. Rules 80 and earlier preserve the old five-tile disk and random positions. Peer and replay state retain the next action index for each independent current cast.

## Lightning and Freeze in rules 82

The [source manifest](../reference/client/apk-strike-manifest.json) covers the package spell rows, linked area effects, projectile and buff data. The [settings](../src/game/apk-strike-settings.json) use the common tournament multiplier of 256%. Damage is rounded down after scaling. Lightning uses the signed tower modifier with upward rounding. Freeze has a separate base value for towers.

| Spell | Normal damage | Crown Tower damage | Timing |
|---|---:|---:|---|
| Lightning | 1,057 per strike | 265 per strike | 0.5, 1.0 and 1.5 seconds |
| Freeze | 148 | 38 | One hit on activation, 3.5 seconds frozen |

Lightning selects the highest current HP inside 3.5 tiles, excluding previous targets. The browser treats the last deadline as inclusive and applies each hit on selection, without a separate vertical travel delay. At 30 ticks per second that gives ticks 15, 30 and 45. Rules 81 and earlier keep ticks 15, 29 and 43 and the old tower calculation. Freeze captures eligible enemies inside three tiles, including hidden Teslas. A shield absorbs a breaking hit. Enemies entering later take no damage or stun from that cast.

## Poison in rules 83

The [cloud manifest](../reference/client/apk-cloud-manifest.json) ties the [imported values](../src/game/apk-cloud-settings.json) to package 17.456.261206. Poison lasts eight seconds and samples a 3.5-tile radius every 250 ms. At level 11 each one-second tick deals 92 damage to troops and buildings or 20 to Crown Towers. The one-second status slows movement by 15%. Consecutive contacts with the same cast refresh its duration without resetting its damage timer.

The browser interprets the offset as the deadline for the first contact. At 30 Hz the first sample falls on tick 8 and counts toward the damage clock. Continuous contact produces eight hits on ticks 37 through 247, including the retained hit after the area disappears. The stacking flag gives each cast its own damage clock. We apply a single movement penalty even on overlap. These timing and overlap choices still need a client capture for confirmation. Through rules 82, overlapping clouds share a timer and apply no movement penalty.

## Tornado in rules 84

The [cloud settings](../src/game/apk-cloud-settings.json) describe a 5.5-tile radius, 1.05-second lifetime, 50 ms pulse interval and initial offset, 550 ms damage frequency and 360% attraction. Each damage event deals 84 at level 11 or 23 to a Crown Tower. The parent area controls the effect. Buildings take damage and remain stationary.

The browser starts damage on the first contact deadline and uses a shared damage schedule within each cast. At 30 Hz this gives 21 pulls and damage on ticks 2 and 18. A body entering after tick 2 can take the second hit. Pull distance uses the troop’s base speed and caps travel at the center. These scheduling and movement choices are interpretations pending a client capture. Games through rules 83 retain the 3.05-second troop-only effect.

## The Log in rules 85

The [source manifest](../reference/client/apk-log-manifest.json) traces the card to its launch and rolling projectiles. The [settings](../src/game/apk-log-settings.json) come from both projectile records and the tournament multiplier for their Common damage table. The card itself is Legendary.

| Property | Rules 84 | Rules 85 |
|---|---:|---:|
| Ground hit | 509 | 268 |
| Crown Tower hit | 204 | 35 |
| Maximum roll after landing | 11.1 tiles | 10.1 tiles |
| Push | 1 tile | 0.7 tiles |

The 105 base hit scales by 256% and rounds down. The −87% Crown Tower modifier leaves 13% of that hit, rounded up. The browser keeps the three-tile launch at six tiles per second. It starts rolling on the next simulation step after landing. A troop or building takes at most one hit from that roll.

The browser interprets `PushbackAll` as including ground troops with ordinary knockback resistance. Buildings remain fixed. The collision axes retain the existing browser convention of 0.6 tiles across the lane and 1.95 tiles along the lane, expanded by body radius. These collision and release conventions have not been measured on a native device.

## Clone in rules 86

The [Clone manifest](../reference/client/apk-clone-manifest.json) identifies the spell, effect, filter and global tables. The package specifies three elixir, a three-tile radius, a one-second area and a 500 ms buff that stops movement, attacks and spawning. The own-team filter excludes buildings, towers, copies and underground units. A traveling Miner enters the troop list only when it surfaces.

The globals give a zero horizontal offset and 250 vertical units, enable parent movement and preserve its target and charge. They leave the exact split direction unspecified. The browser moves the original 0.25 tiles toward the opposing side and places the copy 0.25 tiles behind the old position. Both positions obey river and wall bounds. The copy starts with one hitpoint, a one-point shield if the original still had one, and a fresh attack cycle. The original keeps its attack. Rules through 85 retain the stationary original, diagonal copy and 800 ms delay.

## Wizards in rules 87

The [wizard manifest](../reference/client/apk-wizard-manifest.json) links the two spell rows to their Common combat profiles. The two projectile types use separate timing.

| Level 11 | Hitpoints | Damage | Interval | Windup |
|---|---:|---:|---:|---:|
| Ice Wizard | 688 | 89 in a 1.5-tile radius | 1.7 s | 0.5 s |
| Electro Wizard | 714 | 117 per bolt | 1.8 s | 0.6 s |

The browser resolves the cast effect at the end of deployment. A copy does not repeat that cast. Ice Wizard deals 84 damage in a three-tile radius and zero damage to Crown Towers. Both the burst and the projectile apply a 2.5-second slow. Ice Golem uses the same slow buff with its own duration. Movement and production run at 70% while chilled. The discrete attack clock advances 35 ms per 50 ms, or 45 ms under Rage. Rules 86 and earlier retain their recorded timings.

## Mirror in rules 88

The [Mirror manifest](../reference/client/apk-mirror-manifest.json) verifies the one-elixir surcharge, opening-hand exclusion, one-level offset and Common power curve in the supplied package. A level 11 Mirror repeats a card at level 12. The multiplier changes from 256% to 281%.

For each integer level 11 hit or health value, the browser recovers the Common base with `ceil(value × 100 / 256)` and applies `floor(base × 281 / 100)`. This preserves rounding for each wave of Arrows and each bolt of Electro Wizard. Percentage reductions to Crown damage follow the upgrade. Copied spawners pass the level to their children. Clone uses the level of its own cast and retains one hitpoint. Rules 87 and earlier keep the original card’s level.

## Crown Towers in rules 89

The [Crown Tower manifest](../reference/client/apk-crown-manifest.json) links the building and projectile rows, the King activation action, the tournament cap and the growth settings. Experience level 30 maps to tower level 11.

| Tower | HP | Hit | Range | Interval | Windup | Projectile speed |
|---|---:|---:|---:|---:|---:|---:|
| King | 4,824 | 109 | 7 tiles | 1 s | 0.5 s | 16⅔ tiles/s |
| Princess | 3,052 | 109 | 7.5 tiles | 0.8 s | 0.8 s | 10 tiles/s |

The browser reconstructs growth from the package percentages. It starts at 100, applies eight upgrades at 7% for King health and 8% for Princess health and both attacks, then two at 10%. Truncating the percentage after each upgrade gives multipliers of 201% and 218%. The package supplies rates and a threshold. This treatment of the threshold and rounding is an inference. The King still needs 3.3 seconds to wake after taking damage or losing a Princess Tower.

Replays through rules 88 retain the slower 6⅔-tile/s arrows. Rules 11–88 also retain 5,232 King HP from the former shared multiplier. Earlier recordings used 4,824 HP.

## Replacement audio

Ramp Up specifies four `PlaySound` events at 60, 120, 180 and 240 seconds. The browser maps the `ui_battle_general_60s_warn` event to the `60_sec_warn_02_v2` stream in `ui_battle_general.bank`. At 180 seconds this warning takes priority over the standard overtime jingle. This mix is a browser choice. Pausing, finishing and seeking stay silent.

The optional importer rebuilds Ogg Vorbis streams from four local sound banks. It preserves the encoded audio packets. The browser selects samples by event seed and uses its own gain, timing and voice limits. It plays the Furnace deployment, attack, impact, summon and death cues and the Heal Spirit deployment voice. The squad uses one deployment cue and three variants each for launch and melee. Death cues reuse the single Musketeer profile. Movement loops and unused dummy streams stay out of the bundle.

```sh
# Use a virtual environment with libogg, libvorbis and libvorbisenc available.
python3 -m pip install fsb5==1.0
# On macOS this wheel can provide those libraries inside the environment.
python3 -m pip install av==15.1.0
npm run assets:apk-audio -- "/path/to/Clash Royale 17.456.261206.xapk" --check
```

The three importers share version, fingerprint and input validation in `scripts/lib/apk.py`. The audio importer writes the selected streams, `src/game/apk-audio.json` and `reference/client/apk-audio-manifest.json`.

The hand uses the general battle bank's `grabcard_01` when a card becomes selected and `spell_not_ready_01` for insufficient elixir. Other invalid drops keep the archived `bad_drop_03`. The browser chooses this mapping and gain. Peer denials use the host's decision even if a newer snapshot has changed the displayed balance.

The general battle bank contains separate first, second and third crown clips. The browser selects by the new score, including when a King defeat awards multiple crowns. The first crown retains its older sample in recordings before rules 69. During the ending, the sound follows the score reveal frame. Seeking to the final still is silent. The score timing and mixing policy are browser choices.

## Runtime asset inventory

Checked-in manifests (`public/assets/manifest.json` and `public/assets/animations/manifest.json`) are the source of truth:

- **Playable roster**: 124 cards (`src/game/cards.ts`) with native card portraits (`public/assets/cards/`, `public/assets/ui/cards/`).
- **Character animations**: 110 families including the four tower occupants (`public/assets/animations/`, WebP atlases + JSON display lists) with 9 directional clips, mirroring, and per-part SC color transforms. `src/render/texture-aliases.json` deduplicates identical texture sheets across aliases (e.g., Dark Prince / shielded Dark Prince, Baby Dragon / Inferno Dragon, Princess / Tower Princess). Run `npm run assets:texture-aliases` after adding sheets; a unit test fails while any identical pair is still loaded twice.
- **Evolution troops** — The [form importer](../scripts/import-apk-form-units.py) exports 36 troop families, five buildings, the Goblin Brawler and separate shield tracks for Wizard and the Skeleton Army general. Match loading requests the selected form, with on-demand loading for Mirror. The renderer uses the base troop height. Giant, Elite Barbarians and Electro Giant use sampled 3D poses. Cannon maps its 18 directions to 19 aim positions. [Asset tests](../tests/form-art.test.ts) check every team track and the [browser replay](../tests/browser/replay-boundary.spec.ts) checks a charged Archers hand, deployment and seeking.
- **Magic Archer arrows** — The [projectile importer](../scripts/import-apk-magic-arrows.py) renders the two team arrows and four-layer Hero arrow using the pinned texture sheets. The renderer rotates the centered exports along each flight. The display sizes are estimated.
- **Wild Cards** — The [Wild Card importer](../scripts/import-apk-wild-cards.py) uses the high-resolution icons for five rarities from the consumables table. The chest receipt and inventory share the same images.
- **Ability icons** — The [ability importer](../scripts/import-apk-ability-icons.py) resolves the button exports of 18 Heroes and nine Champions, checks their elixir costs and records hashes in [the icon index](../reference/client/apk-ability-icons.json). Run it with the local XAPK and `--check` to compare the PNGs and Champion text.
- **Hero troops** — The [Hero rig importer](../scripts/import-apk-hero-units.py) samples 12 poses per action, nine facings and two teams for 18 Heroes and 15 variants. The Magic Archer decoy uses its own rig with deployment, idle and damage reactions. Dark Prince shares a depth buffer with his independently animated mount. Joints omitted by a clip follow the closest animated skinned ancestor. The turret uses idle for all actions because the Musketeer attack clip hides it. Scale and material lighting are approximate. The [input and output hashes](../reference/client/apk-hero-units.json) cover each family.
- **Portraits** — The [Hero importer](../scripts/import-apk-heroes.py) resolves each of 18 spell icons to its SC texture. The [Evolution importer](../scripts/import-apk-evolutions.py) supplies 45 portraits. Both use the same decoder dependencies as the sprite importer.
- **Shared sheets** — `src/render/effect-texture-aliases.json` identifies character sheets identical to three effect sheets. In the arena the effects library owns these textures so switching decks can discard troop materials without disposing an in-use texture.
- **Buildings & towers**: 12 building datasets, including one replay-only hut (`public/assets/buildings/`, including King/Princess towers, rubble, Cannon aiming frames, Tesla burrowing, Mortar, X-Bow, huts, Collector, Bomb Tower, and Inferno Tower).
- **Effects & destruction**: 208 native effect clips (`public/assets/effects/effects.json` + lossless WebP atlases) paired with emitter definitions in `src/render/destruction-data.json` and status filter timelines (`src/render/*-filter-data.json`, `bat-wiggle-data.json`, `charge-marker-data.json`, `screen-shake-data.json`).
- **Victory chests** — The [chest importer](../scripts/import-apk-chests.py) renders the Wooden, Silver, Crown and Tower Troop Chest exports from the package. It preserves each polygon’s texture sheet when combining the atlases. Opening clips use 12 columns of 160-pixel tiles. The importer composes parent tints, samples child effects from their entry frame and omits the empty item counter. It crops the outer particle margins to keep the chest legible. Use the same dependencies as the field importer.
- **Scenery** — The [field importer](../scripts/import-apk-fields.py) joins arena, location and object tables and samples the first frame of each background and its decorations. A 960 × 960 WebP covers 32 × 40 world units. The original Goblin Stadium scenery serves as a fallback when loading fails.
- **Collector cosmetics** — The [cosmetic importer](../scripts/import-apk-cosmetics.py) extracts six banner layers and the tower shell atlas. The renderer substitutes the King and Princess Tower shell polygons for the equipped team and retains separate actor animations.
- **Native UI kits**: Retained SVG kits under `public/assets/ui/` for announcements, battle intro, elixir meter, match HUD, cards, health bars, emotes/quick chat, and ending scorecards.
- **Audio**: The [packaged samples](../reference/client/apk-audio-manifest.json) supplement 78 archived combat-audio profiles and 250 combat sound groups (`src/game/combat-audio-data.json`, `src/game/death-audio-data.json`, `public/assets/audio/`).

## Import pipeline & build-time compaction

- **Importers**: `scripts/lib/sc.mjs` parses SC1 binaries for `scripts/import-sprites.mjs`, `import-buildings.mjs`, `import-effects.mjs`, `import-destruction.mjs`, `import-ui.mjs`, and card-specific `npm run assets:*` scripts (see `package.json`). Each importer records source and output SHA-256 hashes.
- **Build-time JSON compaction**: `scripts/lib/pack-data.ts` (invoked automatically during `vite build` for both client and worker bundles) strips non-runtime provenance keys and packs large static JSON tables (`destruction-data.json`, `combat-audio-data.json`, `death-audio-data.json`, `combat-data.json`, `placement-bounds-data.json`, `charge-marker-data.json`, `screen-shake-data.json`, and all 8 render filter timelines) into compact lazily hydrated modules without modifying files on disk. `tests/pack-data.test.ts` guarantees lossless round-trip parity.
- **Offline cache manifest**: `scripts/build-sw.mjs` hashes all runtime files in `dist/` and emits a content-addressed service worker (`dist/sw.js`) that deduplicates identical bytes and excludes archive-only files unused at runtime.


## Rules 97 base cards

Run `python3 scripts/import-apk-roster.py /path/to/game.xapk --check` with the same dependencies as the sprite importer. Omit `--check` to regenerate the additional portraits, card IDs, level 11 stats and combat profiles. The importer excludes hidden and unused rows and skips IDs covered by the original 74-card index. It also generates profiles for summoned units that have no deck slot. The arena uses these cards’ portraits for new bodies, including their summoned forms. Giant Snowball uses the available evolution portrait as a fallback.

### Skeletal unit animations

Run `python3 scripts/import-apk-rigs.py /path/to/game.xapk --check` with the sprite dependencies and the repository's Node dependencies installed. Omit `--check` to regenerate the Ronin, Minion Giant and Barbarian King atlases. The importer reads mesh weights, bones and keyframes. The [renderer](../scripts/render-apk-rig.mjs) samples twelve poses per idle, movement and attack clip in nine directions for both teams. Shading and frame sampling approximate the Android renderer.

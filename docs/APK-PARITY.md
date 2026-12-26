# APK comparison · 17.456.261206

## Current status · rules 138

The [bomb indicators](../src/render/bomb-fuses.ts) follow the actual projectile’s position, splash radius and remaining combat ticks. The [death table](../src/game/apk-death-settings.json) and [defense table](../src/game/apk-defense-settings.json) supply three-second bombs for Balloon, Giant Skeleton and Bomb Tower. [Explosive Escape](../src/game/apk-interactions.json) leaves a one-second bomb. All four have a three-tile radius. A target’s body can overlap that circle even when its center lies outside. The countdown rounds up to tenths. The rings, colors and labels are local UI choices.

Rules 138 use the dying body’s current level for bombs, Golem and Golemite blasts, Ice Golem’s burst, Phoenix, Goblin Demolisher, Skeleton Barrel drops and Lumberjack’s bottle. The bottle’s Tower damage scales separately. Child troops still use their source card’s purchased level. Archived rules retain the previous calculations. Friendly battles require protocol 83.

The [card effects table](../src/game/apk-card-effects.json) gives evolved Skeleton Barrel 260 base hitpoints and a 75% threshold. At level 11 the browser uses 665 HP and releases seven Skeletons at 498 HP or less, then seven more on destruction. The two markers track unused drops. Lethal damage crossing the threshold triggers both drops. That ordering, the current-level interpretation and the half-second Skeleton deployment need device verification.

### Rules 137

The [production preview](../src/ui/production-preview.ts) covers the two huts, Tombstone, Elixir Collector, Witch, Night Witch and Furnace. It uses the [wave and payout data](../src/game/apk-production-settings.json), [Furnace timings](../src/game/apk-furnace-settings.json), [faster attack cycle](../src/game/apk-card-effects.json) and the same speed multipliers as battle. The slider counts completed production ticks and shows the final payout separately. Upgrade comparisons use the source card’s level for each summon.

Tournament buildings now use the same expiry check as leveled buildings. Previously, a fraction of a hitpoint kept an undamaged Barbarian Hut alive for a seventh scheduled Barbarian, then the death spawn made eight. Rules 137 give both modes six scheduled Barbarians and one on destruction at normal speed. Replay rules through 136 keep their earlier behavior. Friendly matches require protocol 82.

The [live indicators](../src/ui/production-status.ts) read the current spawn clock, including partial waves, stuns, Goblin Hut activation and the evolved Furnace’s separate attack clock. The final payout estimate assumes current speed and no further hits. The display, 30-second troop preview, continuous speed effects and expiry interpretation are local choices pending Android comparison.

### Rules 136

The browser tracks remaining sniper shots and Drill moves, plus the net, spear and level pulse clocks, using the deployed unit’s [combat state](../src/ui/evolution-status.ts). Meter positions, colors and grouping are local choices. The browser waits for an eligible target after the net and spear clocks expire. The three-tile inner spear limit and five-tile Drill tower check retain the existing browser interpretation. These details still need a device comparison.

Hunter’s card window now reports the ten pellet flights separately from his net. The [effect table](../src/game/apk-card-effects.json) supplies pellet count, range, possible delay and speed. Combat spaces the pellets evenly over 200 ms. Full volley damage sums individually leveled pellets. The spear damage comparison uses the same rounding as the deployed Barbarian.

Placement previews use the equipped Hero or charged Evolution artwork as it loads, including the shielded Wizard, the Skeleton General and evolved buildings. Eight gold guides share their [measurements](../src/game/evolution-aim.ts) with combat and the card windows. The [Evolution table](../src/game/apk-evolutions.json) sets the Archer range, Power Shot threshold and damage multiplier. The [effect table](../src/game/apk-card-effects.json) sets the Musketeer’s lane, ammunition and projectile speed, the Executioner’s close hits and the Cannon’s shell pattern, delays and damage.

The gold overlays and wording are browser presentation choices. They show the formation at placement. Moving units and target radii can change which attacks connect. The Musketeer still uses the local 1.8× damage multiplier and 1.1-second interval. These choices need a device comparison. This change preserves combat rules and peer protocol.

Dagger Duchess has a separate eight-segment meter under each side tower. Royal Chef has a single meter per team. Both use the [tower data](../src/game/apk-towers.json) and the current battle state. The Chef countdown assumes the number of idle towers stays constant. It includes the initial seven seconds and excludes delivery. Launch follows the 250 ms delay and the 900 ms flight tracks the chosen troop. The HUD drops the flight marker if that troop dies. A surviving recipient keeps its level badge even at full health.

The meter positions, the arc from the King, the use of the existing Breakfast Boost icon for a pancake and the persistent badge are local presentation choices. Smaller fields move cooking progress to the left edge. Exact native artwork, launch origin and layout still need a device comparison. These displays preserve combat rules, replay data and peer protocol.

The [Hero importer](../scripts/import-apk-heroes.py) reads the Breakfast Boost delay, intervals, hit credit, button values and extended Rare power curve. The [shared calculation](../src/game/breakfast.ts) drives the in-battle meter and the four rows in the card window. Both level 15 and level 16 reach the cap of 20. The comparison shows the same final damage and hitpoints for those two starting levels. The schedule assumes no strikes and no further level changes.

The Hero HUD follows active casts, effects and summons in the local battle. Timers use simulation time or the active object's own clock. Shield loss ends the Knight indicator. A Snowstorm stays visible after its caster dies. Summon badges show remaining health for the turret, Rhino and Tomb Queen. To limit clutter the browser shows one effect per equipped Hero, prioritizing the most recently spawned relevant body. The layout, badge choices and wording still need comparison on a device. These interface changes preserve rules 136 and protocol 81.

All nine Champions and 18 Heroes show the trigger delay and total cast time from the package in their card windows. The [Champion importer](../scripts/import-apk-interactions.py) reads both times from the character definitions. The two clocks run together. The simulation checks the first tick at or after each deadline. The live Champion indicators use the actual battle state, including delayed casts, target searches, paired Doctor survival, protection and Boss Bandit’s second use. Skeleton King’s badge counts souls.

Ranked upgrades and level comparisons now include Champion hits such as Lightning Link, Royal Rescue and both dash attacks. Rules 136 use the deployed level at each hit or bomb placement. Earlier recordings retain their original scaling and cooldown rounding. Friendly battles require protocol 81.

The timing display, three-second interval between Getaway Grenade uses, soul limits and the existing base values for the grab, link, rescue and third punch are browser choices. The drill, bomb and dash damage columns come from package data. The HUD layout and these combat assumptions still need device comparison.

### Rules 135

Inferno Dragon and Inferno Tower now use the body’s current level for each pulse. The King-defense forecast also accounts for level, Mirror and the Evolution’s retained hits. The browser computes the seven-second expiry as 210 simulation ticks. Earlier recordings keep the previous level calculation, timer rounding and visual stages. Friendly matches require protocol 80.

The [effect importer](../scripts/import-apk-card-effects.py) reads four damage amounts and the attack-count thresholds 4, 9 and 49 from the supplied Inferno Dragon Evolution definition. Counting completed hits gives 35, 120, 422 and 844 damage at level 11, starting on hits 1, 5, 10 and 50. The card window compares these stages with the standard timed beam. The browser tracks the current charge across target switches, stuns and shield breaks. It counts only the fourth tier for Inferno Master on an evolved Dragon. These interpretations and the wider rendering of the last beam using the third clip still need device comparison.

### Rules 134

Hero Wizard’s airborne shot now leaves a four-tile fire vortex. The [effect table](../src/game/apk-card-effects.json) specifies a 200 ms hit interval and a 500 ms lifetime. The browser counts impact as the first hit and checks range again at 200 and 400 ms. The first-hit offset still needs a device comparison. The direct shot and vortex keep the level at launch, even after landing.

Evolved Valkyrie’s five-tile whirlwind follows her swing and scales both troop and Crown Tower damage. The [Evolution table](../src/game/apk-evolutions.json) gives a 400 ms interval over 500 ms. With the existing 50 ms initial delay, hits fall on combat ticks 2 and 14. Ranked Tornado forecasts now use the cast’s actual damage, including Mirror. The arena sizes each effect ring to its radius.

The card window shows the hit schedule and potential damage at the selected level. Wizard’s Evolution shows shield and blast values separately from his Hero ability. [Combat tests](../tests/wind-effects.test.ts) exercise these values and replay seeking. Rules 133 and earlier preserve single-impact fire and fixed whirlwind damage. Friendly matches require protocol 79.

### Chest receipts

**View rewards** opens an itemized receipt after a Training Camp chest, a free chest in Daily Deals, any of the 61 Trophy Road chests and boxes, or any of the 47 collection boxes. The receipt shows gold sent to the wallet and bank, grouped drops, and the source of each Crystal conversion. Selecting a stack opens its details. Multi-spin Lucky Chests show the starting tier and the outcome of each existing roll. A roll tier describes the reward pool and can differ from a card’s rarity.

The browser reuses the checked-in [chest art and titles](../src/game/apk-road-art.json), [training rewards](../src/game/apk-training.json) and [collection tables](../src/game/apk-collection.json). The receipt layout and spin history are local controls. The existing browser reward draws, chest timers, save format and combat rules are unchanged. Matching device animation timing and server payouts remains open.

### Ranked mastery

The [task instructions](../src/game/apk-mastery-text.json) for Efficient Attacker require landed attacks from a single deployment. Dart Goblin, Flying Machine, Princess and Firecracker now earn credit on the first damaging hit of a shot. The browser counts a shield hit, treats splash and fragments from one attack as a single success, and keeps the deployment identity after the shooter dies. These counting choices need device verification. Copied attacks, Elixir Collector production and Rage effects no longer advance the original card’s corresponding tasks.

The [battle report](../src/ui/battle-mastery.ts) lists each newly earned reward separately, including when a single battle crosses several thresholds. All tasks opens a read-only view of the collection level, locks and tier objectives. The report snapshots the result when the game settles rewards. Previously earned rewards, combat, replay rules and protocol are unchanged.

### Rules 133

Heal Spirit, evolved Bats and evolved P.E.K.K.A. use the card level for each heal. The Spirit carries the amount from launch through impact, even for Mirror and Clone. Level changes from Royal Chef and evolved Electro Giant affect subsequent heals and adjust the maximum health available through healing. Earlier recordings retain their previous calculations.

The [healing tests](../tests/ranked-healing.test.ts) compare these effects with card details and upgrade previews. Battle Healer and evolved Witch also show their healing values. Heal Spirit mastery counts each troop once per original leap that restores health. Copied heals and Witch souls cannot award Battle Healer mastery.

The base amounts, timing and caps come from the checked-in Android tables. Applying the browser's level curves, rounding each pulse, and assigning mastery credit are local interpretations pending device comparison. Friendly matches require protocol 78.

### Rules 132

Ranked ability hits from Barbarian King and Goblinstein use the deployed level. A mirrored tower splash uses the copy’s level. Replays recorded under rules 131 and earlier retain their original damage calculations.

The local ranked limit is two Champions. The browser keeps larger decks available in practice. The package comparison covers the existing data tables. It cannot establish live server behavior or the current balance of online matches.

### Rules 131

A rider approaching a friendly building from directly behind can slide around it. When two copies of the same Champion are alive, the newest non-clone owns the ability. A spent or temporarily unavailable ability no longer redirects to the older unit. Rules 130 and earlier retain their recorded movement and activation order. Friendly battles now require protocol 76.

### Rules 130

Rules 130 keep troops inside the arena when a Barbarian Hut on the outer tile releases them or a building beside the edge pushes them. The solo opponent aims Barbarian Barrel, Royal Delivery and The Log no further than its own last legal row, so a troop at the river no longer makes it waste a play. Friendly matches require protocol 75. Replays through rules 129 retain their earlier behavior.

### Rules 129

Rules 129 correct temporary flight after grounding, mounted targeting of invisible troops, Recruit charge handling, abilities during capture and copied Firecracker damage. Rules 128 recordings also get a finite visual clock when an evolved Inferno Dragon changes targets. The retained damage counter remains independent of that clock.

### Rules 128

The [secondary effect importer](../scripts/import-apk-card-effects.py) reads the package values used for healing, death and deployment effects, secondary attacks, transformations and ability modifiers. [Combat tests](../tests/card-effects.test.ts) cover cases such as the Skeleton Army’s additional General, the two Skeleton Barrel drops and Hero Berserker’s health floor. Replays through rules 127 retain their earlier combat behavior.

Run `node scripts/audit-card-interactions.mjs --forms` to test all 124 base cards, 45 enabled Evolutions and 18 Heroes against each of the 124 base opponents. The 23,188 seeded matchups check deployment, simulation stability and Hero ability activation over 240 ticks. They cannot establish frame-by-frame agreement with a device or cover every multi-card interaction.

### Rules 127

Ram Rider’s bola now snares on contact. Goblin Giant fires two homing spears. Goblin Machine locks a ground position before launch and applies the package’s 50% Crown Tower reduction on impact. Minion Giant inherits the mounted Spirit Empress projectile’s homing behavior. Rules 126 and earlier retain the instant hits.

Run `python3 scripts/import-apk-mounted.py /path/to/game.xapk --check` for combat data and `python3 scripts/import-apk-mounted-art.py /path/to/game.xapk --check` for textures. The latter uses the sprite importer dependencies. Flight art uses sampled poses, a spinning bola and a hand-selected toxin region without additive glow. Target choice, rocket timing and flight curves still need synchronized device comparison.

The sections under **Original audit** preserve the findings from rules 97. Use this update for the current build.

| Area | Implemented and checked locally | Still open |
|---|---|---|
| Base combat | All 124 base cards selectable. The ordered-pair audit completed 15,376 simulations without errors. Earthquake reduced the control Knight’s travel by half. All nine Champions could pay and trigger under Freeze. | The audit checks simulation stability. Target selection, hit frames, knockback, sight and collision outcomes still need synchronized Android comparisons. |
| Special actions | Separate trigger and cast clocks, Monk reflection, Mighty Miner lane travel, bomb and damage ramp, Golden Knight target wait and successive hits, Boss Bandit travel and cooldown, Goblinstein partner selection, Skeleton King summon timing, Snowball flight and Royal Delivery delay. | Miner fuse, Golden Knight chaining, Champion return order, deck limits and some spell interactions still need validation. |
| Tower troops | Four choices for solo play. The picker compares saved and tournament stats and previews upgrade values, gold, remaining copies and Crystal conversion. The loadout survives reloads and replays. Dagger Duchess reloads individual charges and Royal Chef uses the level power curve. Solo replays retain the selected opponent troop and player side tower level. All four occupants have directional idle and attack tracks. | Tower drop weights are inferred. Secondary animation variants, projectile art and exact mounting offsets need comparison. |
| Forms | All 45 enabled Evolution cycles have playable local effects. Mirror uses the two-cycle override. All 18 Hero spells have solo actions with package prices and clocks. Form choices and actions persist in replays. The deck and hand show distinct form portraits. Card details and battle controls use the 27 Hero and Champion ability icons. 36 Evolution troops, five evolved buildings and 18 Heroes have dedicated animations. Hero summons and equipment use 21 additional sets. | The conflicting Archer Queen Evolution entry remains excluded. Summon substitutions, secondary hits, pushes and other special effects are approximations. The turret uses an idle pose during attacks. Forms without dedicated tracks use base animations. |
| Trophy Road | 56 automatic gold awards plus 161 claimable entries. Claims, choices, inventory, bank, mastery, prestige and upgrades persist. All 262 victory chest positions are tested. Three emotes support animation and sound on Trophy Road, in inventory and in battle. | Account XP, seasonal leagues and live rewards remain open. |
| Training Camp | Three lessons, seven required placements, trainer dialogue, movement holds, timed waves, first-win chests, upgrade and name steps, and replay files. | Voice, hand animations, onboarding order, movement during dialogue and precise tick alignment need device comparison. |
| Victory chests | Four package images, opening clips and English titles. Receipts show card portraits, five rarity-specific Wild Card icons, tower troop stacks and overflow gold. Every stack opens a read-only breakdown. Mixed payouts retain both card and Crystal totals. The Crystal breakdown lists the converted cards or tower troops, quantities and package rates. The breakdown is local to the open receipt. Reduced motion keeps the static chest. All 16 Crown Chest positions use a 24-hour unlock. An active timer can be skipped for six gems per hour, rounded up to the next gem. Other cycle rewards open immediately. | One active Crown Chest timer is a local rule. Rounding is inferred. Particle cropping, reward reveal timing and service-side queue behavior need comparison. |
| Collection | All 349 ordered milestones imported. Claims persist and include gems, wild cards, boxes and cosmetic ownership. Players can mix three foregrounds and three backgrounds and equip the collector tower skin. | A local four-point bonus for each max-level card or tower troop makes every threshold reachable. Banner layers are still images. |
| Mastery | Ranked wins count once per deployed card. Existing saves retain earlier credits. Three wins unlock tasks subject to collection level. Card details and upgrades show package instructions and selectable reward tiers for all 274 objectives across 124 cards. The local battle report groups credited gains and new banked gold by card. Opening it leaves the result and saved balances intact. Claims respect wallet space. | Event attribution needs game captures, particularly for overlapping effects and multi-stage deployments. |
| Shop | Daily offers use a 30-day UTC cycle and package data for 33 arenas. Purchases use local balances and persist across reloads. Max-level copies convert to Crystals in chests, shop purchases and reward claims. | The same rates apply to tower troops and surplus copies on the last upgrade by local assumption. Crystal-priced cosmetics still need offer data. Offer selection is local. Paid offers and account synchronization are unavailable. |
| Levels | Opt-in ranked solo levels use rarity power curves for primary health, shields, damage, summons, death effects and Clone damage. Rules 108 include The Log, Rage, Lumberjack bottles, charge damage and Evolution shields. Mirror uses its own level plus one, through level 17. Pause, replay, battle log and shared deck windows use the recorded levels and forms. Archived matches show the recorded level and the archived tournament comparison. | Tournament 11 remains the default. Opponent and King levels use deck averages. Some secondary effects retain fixed stats. |
| UI and art | Six package fonts, 22 dialog paths checked at eight viewport sizes, all 124 card details checked in desktop Chromium and mobile WebKit, compact dialogs, searchable forms, 32 ladder icons, 110 base animation families and 44 Evolution sets, 39 Hero sets and 138 selected cues for the 50 added cards. | Three base units and the Hero rigs use sampled poses. Native window layouts, localization, animation layers, scale and sound mixing need comparison. |
| Battlefields | Solo play uses the current ladder field or Training Camp. All 33 field IDs survive replay file export and import. Reversing the view keeps collector towers on the recorded owner’s side. | Scenery is static. Ten layouts reference unresolved decorative clips. Older recordings without a field ID use Goblin Stadium or Training Camp. Private 1v1 uses Goblin Stadium. |
| Modes | Local solo, practice, replays, private 1v1 (protocol 83), Draft, Mega Draft and 33 Classic presets. | Practice picks use local AI. Live events, 2v2, clans, wars, public matchmaking and server-backed progression are absent. |

### Lobby navigation

Battle Log uses the package title, empty-state heading and Replay label. The browser preview puts the local player's starting deck first even in red-side recordings. Portraits follow the saved rules and forms. Local and shared replays show both decks side by side. The card grids use two columns per player on narrow phones and four on wider displays. Playback and return controls stay outside the scroll area. Copying or undoing a deck updates the slot and confirmation in place. The responsive layout and filter placement are local choices pending comparison with device captures.

The results dialog uses the package outcome and Play Again labels. A two-sided scoreboard shows the saved participants and their crowns. On short landscape screens it places rewards beside the actions. Portrait uses one column. Practice shows its no-reward notice without an empty payout row. The layout is a local adaptation pending device captures.

Shop, Cards and Battle use the corresponding menu clips from the supplied package. The web lobby assigns the Mastery icon to Upgrades and the Royale TV icon to Battle log. Those two destinations are local choices. Run `python scripts/import-apk-lobby.py /path/to/game.xapk --check` with the artwork importer dependencies to verify the lobby and mode icons, their manifest and the English mode, result and Battle Log labels. The trophy and crown come from `UI_icon_trophy` and `icon_crowns` in `sc/ui.sc`.

The [lobby importer](../scripts/import-apk-lobby.py) reads the icon and title references from `game_modes_base.csv` and resolves them in `sc/ui.sc` and `csv_client/texts.csv`. Ladder and Training have blank references, so the web chooser uses the package’s 1v1 and Training Camp labels and art. The 2x, 3x and 7x texture layers are identical. The chooser shares one image and draws the multiplier as text. Small windows retain short titles. Classic Decks uses the three-card emblem from the right side of the exported clip.

Mega Draft keeps the original 36 cards in place while marking each pick. Players can review the two partial decks and return to the same spot. Draft and Classic Decks use the same read-only deck inspection before practice. These interactions and the local AI are browser implementations. The package data does not establish exact screen geometry or online draft timing.

The lobby shows gold and gems together. Shop highlights unclaimed free offers, including the separate Sunday gift. Upgrades highlights a claimable collection reward. Closing a dialog returns focus to the original shortcut, including after a visit to Trophy Road. Arena previews reserve space for the trophy count so artwork with different transparent margins can use the full frame.

### Card form previews and practice

The collection, lobby deck, Hero and Evolution portraits let players compare the base card with its available forms. The check mark identifies the saved form. Changing the preview leaves the profile untouched. **Equip** shows which other forms the change will displace, and the Evolution panel reports the six-shard requirement for ranked battles.

The shard inventory opens the same comparison for enabled Evolutions. It shows the full balance even above six shards and keeps the selected form first. The package’s five-star shard pool includes Archer Queen, whose Evolution has conflicting enablement flags. Her shards remain visible without an equip button. Returning from a comparison preserves the search and filter in the originating window.

**Try in practice** gives the temporary player deck the previewed form. Changing to a saved deck restores its normal loadout, even if all eight card IDs match. The practice replay records the forms used in the match. The Hero and Evolution pickers also support direct trials and deck filtering. These controls are browser-specific. The portraits, ability text and Evolution cycles come from the package.

### Deck editing

Players can switch among all three saved decks in Cards. A card outside the current deck has a Use card action with eight possible replacements and their projected average elixir costs. Cancel returns to the inspected card. Undo and redo work across deck switches and replacements within the builder visit. The browser also supports drag reordering, with a short hold on touchscreens and a live preview. Dropping a card moves it to the target slot in one undoable edit. The gesture timing, slot previews and toolbar arrangement are browser UI choices.

### Trophy Road browsing

The arena selector groups all 217 thresholds by the 32 package arena ranges. Gold milestones pay automatically during ranked progression. The other 161 entries use the saved best trophy count for eligibility. **Ready to claim** jumps to the oldest available reward. Players can also claim a later reward directly, and the receipt stays at that threshold. New claims retain the selected card. Older saves only record the threshold, so the road marks the choice as claimed and shows both original options.

Run `python scripts/import-apk-road.py /path/to/game.xapk --check` with the artwork importer dependencies to verify the 13 reward images and 23 chest and box names across Trophy Road and the collection. The importer follows the package chest exports and box themes and fills in the English star-count template for tiered Lucky Chests. For collection boxes without a star suffix, the importer derives the starting star count from the first rarity in the package. The arena picker and jump buttons are web-specific controls.

Card portraits open a read-only comparison before claiming a Trophy Road reward. The preview shows copies, shard progress or the Crystal conversion at max level. Closing the preview returns to the same choice. The separate **Claim** button commits the selection.

Under **Card upgrades**, the **Rewards** list covers all 349 collection milestones. It opens at the next unclaimed reward or the last range on a completed save. The web interface renders up to ten rows at a time. Browsing is independent of claim order. Only the next eligible milestone can be claimed.

A max-level card or tower troop contributes its 16 levels plus four bonus points. The browser derives the bonus from saved upgrades, so previous upgrades count once without a migration. All 124 max-level cards and a max-level Tower Princess reach 2,500 points without shards. The five-point award for collecting six shards of a card remains separate. The milestone thresholds and payouts come from the package.

Happy Knight (2,200 trophies), Clap (4,000) and Firecracker Kisses (4,700) can be previewed while locked, ready or claimed. Each preview plays one pass at the frame rate in `apk-reactions.json`. Reduced motion waits for **Play**. Muting emotes silences the preview. Previewing does not change ownership, send a network reaction or start the battle cooldown. The browser controls and inventory tiles are local UI choices.

Collection cosmetics can be previewed before unlocking. Banner previews combine the candidate layer with the other equipped layer. The **True Collector** preview uses the package’s `high_res_towerskin` clip. Its combat model continues to use the separate King and Princess tower shells. Run `python scripts/import-apk-cosmetics.py /path/to/game.xapk --check` to verify the English titles, banner layers, preview and combat assets.

### Shop and upgrade windows

The web shop shows two offers per row on compact phones and three on wider screens. Card portraits open a read-only inspection with stats, the projected copy count, the next upgrade requirement or the max-level Crystal conversion. Selecting a price expands the offer to show the resulting balance and both actions. Returning to the shop resumes the countdown and retains the quote unless the day or save changed. Rotating the screen keeps the focused quote visible. Unaffordable offers show the shortfall.

The upgrade window combines name search with **My deck**, **Ready** and the selected Wild Card rarity. Tapping a balance shows only cards that would spend those Wild Cards on the next upgrade. Tapping the same balance clears the rarity filter. Cards that already have enough copies and max-level cards are excluded from that filter.

Tapping a portrait opens the card’s collection stats, tournament stats, mastery and upgrade cost. Returning restores the search and filters. When an upgrade removes the card from the results, focus moves to a remaining card or the filter controls.

Ready counts upgrades affordable with current gold, copies and Wild Cards without spending gems. Recalculating the list after each purchase accounts for resources shared by multiple cards. A receipt follows the upgraded card through reordering. If it leaves the Ready results, the receipt appears next to the result count. These filters and responsive layouts are browser design choices.

### Daily shop quantities

An open shop refreshes at the local UTC day boundary and drops unconfirmed purchases. Confirmations show the projected balance. If another tab changes the quoted currency, the purchase is rejected and the updated wallet is shown. The countdown and cancellation controls are local UI choices.

The collection importer reads `Epic_Stack_Offset_By_Trophies` from `shop_cycle.csv`. Paid Epic stacks gain two copies at 4,000 trophies, three at 4,300 and four at 4,900. The local shop applies the highest reached offset once to the selected arena stack and uses the resulting quantity for the price, receipt and Crystal conversion. Using peak trophies and adding the offset to the paid stack are inferred. Epic Sunday uses the separate gift table. The package provides 90 account levels in `exp_levels.csv`, but the upgrade rows in `rarities.csv` give zero `UpgradeExp`. Prestige awards remain separate from account XP.

### Chest contents

The [collection importer](../scripts/import-apk-collection.py) reads distinct card counts, fixed Wild Cards, arena Wild Card rates and per-chest opt-outs. Cycle chests use the arena saved when earned. The local draw samples unlocked cards without replacement and reserves space for any remaining common copies. From arena 4 onward eligible stacks have a 5% Wild Card roll for Common through Legendary. Crown Chests disable that roll. The 4,150-trophy reward reserves 64 Common, 18 Rare, six Epic and one Legendary Wild Card. Counting those 89 toward the 350 total and rolling a whole stack at a time are inferred. Server roll order, Wild Card limits and overflow conversion await comparison.

### Collection upgrade previews

**Compare levels** uses the rarity ranges and upgrade prices in the [collection table](../src/game/apk-collection.json). It compares all 124 collection cards and four tower troops with a chosen level. The [planner](../src/game/collection.ts) prices each step separately, consuming available copies and matching Wild Cards before rounding the remaining gem price. Tower upgrades take copies and gold only. The estimate excludes banked gold and future rewards. This read-only window is a local design.

Current Hero details use the displayed level. The [stat calculations](../src/ui/upgrade-stats.ts) include tower hits for Bowler, Electro Wizard, Balloon and Ice Wizard, Musketeer’s turret deployment and Dark Prince’s dismount. The [Hero table](../src/game/apk-hero-combat.json) provides base values and modifiers. The browser applies the same rounding order as the local combat simulation. Archived Hero details retain the tournament reference values.

With collection levels enabled, the lobby, builder and collection grid use saved levels. Inspection shows ranked values separately from tournament stats. The confirmation shows stat increases for all 124 cards, the gold and gem cost, any Wild Cards consumed and the balances remaining after purchase. Card and tower previews show prestige and surplus conversions. Insufficient gold or gems leave the card comparison available in read-only mode from Upgrades or card details. The preview shows the exact shortfall with no purchase control. Cancel returns to the filtered list or the selected tower. The browser rejects a stale confirmation if another tab changes the quoted resources, even when the gem cost is unchanged. The [preview tests](../tests/upgrade-stats.test.ts) check every rarity step. The [combat tests](../tests/upgrade-combat.test.ts) compare copied units, delayed barrel spawns and individual Arrows waves at levels 7, 12 and 17. Reduced Crown damage on mirrored spells can involve an additional rounding step. Card inspection still uses the level 11 reference sheet.

### Mighty Miner

Rules 125 use `IngamePathfindSpeed=650` from `mighty_miner.toml` for Explosive Escape. The local simulation converts that to 10.83 tiles per second and starts the tunnel at the 500 ms trigger. The same Champion surfaces across the arena with his remaining HP and spent charge. The browser uses the ordinary Miner trail and Giant Skeleton bomb artwork. Tests cover both teams, ground and air damage, the upgrade preview, spectator rotation, practice controls and replay playback. Rules 124 and earlier retain instant movement.

The package gives the ability `ActivationSpawnDeployTime=0` and the bomb building `DeployTime=1000`. The browser still uses a one-second fuse from the trigger. The precise travel start, immunity window, exit placement and fuse need Android capture.

### Timed spell effects

Rules 124 use the [field importer](../scripts/import-apk-area-spells.py) for the area and buff clocks, target bands and level 11 damage. Void checks its targets at 1.5, 2.5 and 3.5 seconds. Vines checks at 0.9, 1.15 and 1.4 seconds and applies two separate hits per snare. Goblin Curse checks for entrants every 50 ms with a 100 ms buff and independent damage times. Earthquake checks every 100 ms and ends movement slow by the end of its three-second field. Earlier replay rules retain the previous hit schedules. The [timing tests](../tests/field-clocks.test.ts) cover moving in and out of range, lethal hits, tower values and the inspection window. Immediate first buff hits, the ordering of simultaneous casts, the 50 ms air-to-ground transition and exact control of already charging troops need Android comparison.

### Spell artwork

The [spell importer](../scripts/import-apk-spell-effects.py) extracts 47 clips from the pinned SC libraries. Earthquake shares Poison’s radius ring in the package and adds timed cracks. Curse and Void use separate introductions and ground loops. Void records target positions for its three beam sizes. Royal Delivery uses the shadow and falling box emitters, Vines uses two deployment layers and five sizes of front and back wraps, and the first Barbarian Barrel and Giant Snowball use team-specific projectiles. The Vines intro lasts 750 ms, the loop follows the snared unit and the release plays at its last location. A Vines snare alone does not apply the cold filter. The Hero barrel uses the standard projectile for the first roll. Additional particles, native 3D prefabs, precise orientation, fading and post-expiration effects still need comparison.

### Hero combat

Rules 123 separate the first barrel’s three-tile launch and 4.5-tile ground roll. A protected Monk reverses the rolling projectile and redirects its ground damage. A reflected first barrel deploys a Barbarian for the defending team without a Hero ability. The second roll reverses without changing the existing rider’s allegiance. Remaining range after reflection, the collision ellipse, team conversion and early payment refunds need Android comparison.

Rules 122 accept a single paid Rowdy Reroll during the original rolling projectile or Barbarian deployment. The pending action transfers to the Barbarian, then the trigger clock starts after deploy and stun clear. Payment time and the refund window starting on tap are local interpretations. The replay test covers a same-tick launch and early activation as well as rules 121 playback.

Rules 121 keep the Barbarian alive during Rowdy Reroll, restore half the missing health, apply one ground hit per target and halve tower damage. The barrel-on, rolling and barrel-off animations reflect the same unit and spent charge. Speed conversion, the direction of the one-tile offset and rounding need Android comparison. See rules 123 for deflection.

Rules 120 gate Wounding Warp on a visible non-tower enemy. A static package marker follows the lowest maximum HP target (furthest on ties), then the return point. The flight follows a moving mark, boosts the landing attack and returns on target loss or after 3.5 seconds. Speed conversion, marker placement, target retention and landing timing need device comparison.

Rules 119 send Coffin Cadets toward a nearby ground unit or building, with a straight drop when there is no target. The gliding and deploying tracks use the Hero’s skydiver rig. The projectile homes, ignores reflection and survives Balloon’s death. The cadet deals landing damage after deployment. Logarithmic acceleration uses the natural logarithm and three-dimensional travel locally. The vertical path, missing-target fallback and impact timing still need Android comparison.

Rules 118 select the nearest enemy marked by the casting Ice Wizard’s arrival or projectile. Frosty Fella can resolve on a kill, retarget on the caster’s death or refund if no target survives. Its freeze affects towers, supports overlapping snowmen and leaves two seconds of slow when released. Empty snowmen expire early. The local simulation approximates valid placement with river and arena bounds and starts the freeze after the 50 ms dummy. The temporary floating prop, particle timing and collisions need device comparison.

Rules 117 make Heroic Hurl wait for a troop, compare current health plus shields, and refund an undelivered charge on death. The Giant uses the package ability rig. Launch follows a 400 ms delay, the flight lasts 1.5 seconds and the ground impact uses a one-tile radius. The local trajectory moves toward the opposite boundary with a parabolic height curve. Collision handling, the exact landing point and timing against disappearing targets need device verification. The four explicit Hero refund windows use elapsed simulation ticks from payment. A cloned Electro Wizard keeps the ordinary attack interval.

Rules 116 give Hero Electro Wizard an immediate close opening attack and replace the extra area hit with three seconds of Surging Strikes. The two beams use the 360% attack rate, 600 ms stun and 50% Crown Tower multiplier. A valid second target stays locked. The browser samples the opening distance after deployment and commits beam stats when the windup begins. These timing choices need Android comparison.

Rules 115 give Hero Valkyrie a paid pending state, refund on death before target acquisition, accelerated movement, 15% damage reduction during Wild Whirlwind and separate Crown Tower hits. The run and spin tracks come from the Hero rig. The local simulation assumes an immediate first strike, reacquires the closest valid target each tick and uses a 400 ms recovery. Target switching and the first hit frame need Android comparison.

Rules 114 separate Hero Ice Golem’s Snowstorm damage and slow clocks. The three-second field follows him and survives his death. Crown Towers take separate damage. The first pulse is assumed immediate, forecasts use the field’s current position and the renderer scales the Freeze ground and ring clips. Android timing and the storm particles still need comparison.

Rules 113 give Magic Archer traveling, piercing arrows. Triple Threat leaves a stationary, non-attacking decoy immune to Chef upgrades and grants the next attack three parallel lanes. The decoy and the shot window last seven seconds. Each lane has a one-tile collision radius, 13.5 tiles of range and 46 damage at level 11. The two side arrows use the base speed. The middle uses 1,100 package units. The browser treats the 1.5-tile offset as center-to-center spacing, rounds the two 50 ms delays to simulation ticks and uses the archer’s position as the range origin. The ordinary arrow’s short initial homing and precise timing still need comparison.

Rules 112 track Banner Brigade per deployment. The last Hero Goblin leaves an untargetable flag for five seconds. The button counts down and a paid cast may finish after expiry. Of the four spawn definitions, the activation group calls only waves 0 and 1. They deploy one second after appearing, 200 ms apart. The simulation interprets the offsets relative to the team’s forward direction and removes a spent flag 450 ms after the trigger. The client’s separate fade and timer art remain open.

Rules 111 use the Mini P.E.K.K.A quest timer. After a one-second delay each hit credits eight seconds toward the 22-second stages. Payment locks in +1, +2, +3 or +5 levels. At the trigger, the health badge and stats follow the extended Rare table. The simulation carries excess cooking time over and preserves missing hitpoints before healing 30% of them, rounded down. These ordering and rounding choices and the level 20 limit at the end of the table need device comparison.

Rules 110 add Stone Swish. The Hero stops moving, switches to 11.5 tiles of range and sight, and lobs fixed-point boulders with a two-tile blast instead of rolling through the lane. The near and far launch offsets, three-tile switch and half Crown damage come from the Hero attack sequences. The renderer approximates the arc. The 130 multiplier is interpreted as 130% attack rate. The aiming and attack tracks reuse the movement and attack slots in the siege set.

Rules 107 use the [Hero combat data](../src/game/apk-hero-combat.json) for Knight’s separate four-second taunt and five-second buff, turret targeting and ten-second decay, cadet landing and tower damage, dismounted fighters, the five-second snowman, Tomb Queen and several direct ability hits. The selected card’s level scales these health and damage values. [Combat tests](../tests/hero-combat.test.ts) also cover a rules 106 replay. The underlying skeleton, ram and cannon bodies still supply some pathfinding and animation timing. Exact displacement, target priority and buff sequencing need reference battles.

### Training Camp assumptions

The [training importer](../scripts/import-apk-training.py) interprets default tutorial group 4 as a zero-based index into the chest order. It selects `Wins1_MUTE_SPELLS`. The [battle tests](../tests/training.test.ts) play all three stages to victory and check replay state. The [browser test](../tests/browser/training-camp.spec.ts) plays the first stage, opens the reward and reloads.

The browser offers these lessons from the wallet and practice menus. It uses a starter deck with required cards first, half-tile coordinates, one squad per spawn, consecutive wave delays and the wizard health multiplier on enemy towers. Text gets at least two seconds of reading time. The simulation clock continues during instructions. The first two chests use guaranteed drops. The silver chest uses a local seeded starter pool. These choices still need comparison with a recorded fresh account.

The active home sequence in `tutorials_home.csv` requires a claim and an upgrade, then a name and the second claim. A profile with an existing card upgrade satisfies the upgrade step. The browser counts the starter Knight as one material for the guided first upgrade because the first chest contains a single Knight and the first upgrade requires two. This contribution is inferred. The newer disabled home sequence points to Knight. The app does not ask for age because the selected group disables that step.

### Evolution examples

The [Evolution tests](../tests/evolutions.test.ts) exercise activation across the full enabled list. These eight examples describe the initial forms.

| Card | Base deployments before activation | Effect |
|---|---:|---|
| Knight | 2 | Fortifies outside attack range |
| Archers | 2 | Extended range and power shots from 4.5 tiles |
| Barbarians | 1 | Five seconds of faster movement and attacks after hitting |
| Skeletons | 2 | Successful hits grow the group to eight while the summoner lives |
| Bats | 2 | Increased starting HP and healing up to twice that amount |
| Wizard | 1 | Shield bursts and pushes nearby enemies when broken |
| Valkyrie | 2 | A short whirlwind follows each swing |
| P.E.K.K.A | 1 | Troop kills grant delayed healing based on victim health |

The solo slot, six-shard ranked gate and open practice access are browser rules. The road awards six shards each for Archers and Barbarians. Other shards depend on local draws. Stored shards for unsupported forms have no battle effect. Drop quantities use package data and local seeded allocation. They cannot establish server probabilities or guarantee every unlock.

### Reproducing the comparison

Run the importers with the pinned package and the asset dependencies described in [Assets](ASSETS.md).

```sh
for part in battle roster card-effects mounted mounted-art area-spells sprites spell-effects progression training chests form-units interactions collection towers evolutions heroes hero-units magic-arrows wild-cards ability-icons drafts arenas fields cosmetics units rigs reactions unit-audio; do
  python3 "scripts/import-apk-$part.py" /path/to/game.xapk --check || exit 1
done
node scripts/audit-card-interactions.mjs --forms
npx vitest run
```

The [Evolution tests](../tests/evolutions.test.ts) include a replay from a real hand rotation. The [tower tests](../tests/tower-troops.test.ts) exercise combat and replay state. The [economy tests](../tests/collection-economy.test.ts) cover claims, upgrade costs, overflow and persistence. Android footage and service-side data are still required to validate timing, animation, matchmaking and payouts.

---

## Original audit · rules 97

Browser baseline `684897d7` · local XAPK · rules 97

All 124 base cards are selectable. The largest differences are how effects resolve, which rewards can be earned and spent, and which forms and modes can be played. This audit compares package files to browser code and local simulations. It does not include a live Android session, frame comparisons with a device, server configuration or a verified matchmaking formula.

[Card-by-card CSV](diagnostics/apk-card-coverage.csv) · [Reproducible combat checks](../scripts/audit-card-interactions.mjs) · [Compact chooser screenshot](diagnostics/apk-audit-mode-overflow.png)

## 1. Combat issues to fix first

| Priority | Evidence from the package and browser | Verification target |
|---|---|---|
| High | **All nine Champions fail under Freeze.** In `globals.csv`, `LOGIC_CHAMPION_CAN_EXECUTE_ABILITY_FROZEN` is true. All nine activated with full elixir in control runs. All nine failed one tick after an opposing Freeze. Both the button and engine check generic stun. | Separate Freeze from stun. Check actual stun, Freeze, overlapping effects, payment and replay. |
| High | **Eight abilities skip their cast and trigger timing.** The engine applies the ability immediately in `activateAbility`. Only Golden Knight has zero in both package fields. Costs and charge counts agree for all nine. Boss Bandit also has a 700 ms warp delay. | Compare the time of activation, payment, movement, damage and cancellation. Establish how the two clocks overlap before combining them. |
| High | **Earthquake uses Ice Wizard slow.** The Earthquake buff specifies −50% movement. The browser calls `chill`, giving 70% speed and affecting attack timing. A Knight moved 0.348 tiles forward in 15 ticks against 0.497 in the control. | Use a movement-only effect. Test repeated hits, Rage, overlap with real chill, and attacks while stationary. |
| High | **Monk protection is incomplete.** The package sets a four-second state, movement restriction, 65% reduction and a deflection area with radius 1,500 game units. The browser recognizes a protected projectile target at impact and damages the attacker directly. | Test shots crossing the area toward an ally, redirected splash, non-deflectable Royal Delivery and movement during protection. |
| High | **Champion actions need individual event sequences.** Mighty Miner has a bomb entity and lane switch. The browser blasts immediately and mirrors X. Little Prince has an 800 ms action delay and 2,500-unit pushback radius. The browser hits within three tiles immediately. Goblinstein's ability belongs to the doctor in the package. The browser selects the monster and searches for any living friendly doctor. | Record death during cast, two simultaneous pairs, loss of either partner, Guardian arrival and dash sequence. |
| Medium | **Some spell behavior is hand-entered.** Snowball resolves at a fixed 0.5 s despite projectile speed in the package. Royal Delivery uses 2 s with a 0.25 s deploy delay. The package includes a 2,050 ms spawn delay. | Compare short and long throws and separate visual arrival, damage, spawn and first attack. These fields alone do not prove the precise frame offset. |
| Medium | **Champion cycle and deck constraints need validation.** The package has a Champion return-position setting of 2. The browser always pushes the used card onto the ordinary queue. Deck validation checks only eight distinct playable IDs. | Check live Champion return, death, Mirror, special slots and mode-specific limits against device captures. |

Package sources are in `csv_logic/characters/*.toml` and `csv_logic/globals.csv`. Browser references include [activation and effects](../src/game/battle-core.ts), [ability buttons](../src/main.ts), [movement](../src/game/movement.ts), [hand](../src/game/hand.ts), [spells](../src/game/extra-spells.ts) and [deck validation](../src/game/playable-cards.ts).

### Ability timings in milliseconds

| Champion | Cast | Trigger delay |
|---|---:|---:|
| Archer Queen | 933 | 200 |
| Barbarian King | 1,200 | 300 |
| Boss Bandit | 933 | 200 |
| Goblinstein | 933 | 50 |
| Golden Knight | 0 | 0 |
| Little Prince | 944 | 50 |
| Mighty Miner | 933 | 500 |
| Monk | 700 | 700 |
| Skeleton King | 933 | 500 |

## 2. Collection and battle presentation

- **Base roster** — The three enabled, visible base tables contain 88 character, 13 building and 23 other entries. Every package ID maps uniquely. English names, base elixir costs and rarities all agree. Furnace, Heal Spirit and Spirit Empress use troop behavior despite the source table grouping. Conditional prices and combat stats need separate checks.
- **Evolutions** — 45 visible, enabled rows in `spells_evolved_base.csv`. Archer Queen is an additional conflicting case. The CSV disables her Evolution and `archer_queen_ev1_spell.toml` enables it. Browser decks have no Evolution selection, shard ownership or cycle state.
- **Hero forms** — 18 dedicated Hero spell definitions under `characters/hero_form/`. The broader 113-row Hero CSV includes base-like entries. Actual availability needs live verification. These forms are distinct from the nine playable Champions.
- **Tower troops** — `support_cards.toml` enables Princess, Cannon, Knife and Chef tower sets. The browser uses Princess towers. Tower troop selection, distinct attacks and progression are missing.
- **Art and sound** — The 50 newer cards comprise 43 troops or buildings and seven spells. The body renderer has a team-framed portrait path for the newer units. Dedicated movement, attack, death and secondary-unit clips need review. The 74 keyed combat audio profiles cover none of the 50 additions. Generic effects and shared sounds may still play. See [renderer](../src/render/arena.ts), [audio lookup](../src/game/combat-audio.ts) and [package cues](../src/game/apk-audio.ts).
- **Arena and customization** — Eight numbered lobby tiles serve 32 ladder arenas. Later arenas reuse the starter battlefield tile. The playable scene remains Goblin Stadium. The package marks 160 tower skin sets collectible and 621 emote rows available. The browser offers four King emotes plus quick chat. Package flags do not establish current offers or ownership.

## 3. What the economy still lacks

The main `trophy_road.csv` has 217 rows. The browser handles **56 gold milestones (25.8%)** worth 603,900 gold before wallet caps. The other **161** are absent.

| Missing award | Rows |
|---|---:|
| Cards, including choice rewards | 45 |
| Chests | 36 |
| Consumables | 27 |
| Mystery boxes | 25 |
| Diamonds, totaling 4,000 | 21 |
| Evolution shard awards tied to cards | 4 |
| Emotes | 3 |

The first missing award occurs at **50 trophies**. The package offers 20 Goblins or Spear Goblins. The browser shows the 75-trophy gold milestone first. At 125 trophies the player misses the Goblin Cage or Goblin Hut choice.

- New accounts start with the correct 100 gold. The 100 starting diamonds, Training Camp progression, card copies, XP, upgrades and inventory are absent. All cards remain open at level 11. The 500-gold replay storage upgrade is browser-specific.
- The four slots and 262-position main chest order are present. Chest contents are estimated gold only. Support cards, rarity rolls, duplicate handling, chest-specific contents, tutorial order and opening queues need implementation. Star and tower chests reuse magical and gold artwork.
- A claim at a full wallet still removes the chest. A partial claim discards excess gold. Decide how overflow should work before adding scarce rewards. The current best score also acts as a gold claim marker. Choice rewards need a persistent per-milestone record to survive reloads, migrations and stale tabs.
- Arena gates use package data. The 30-trophy stake, loss interpolation and seeded payout distribution are browser assumptions. Ranked leagues, season resets, shop cycles, offers, collection levels, achievements, daily tasks and 398 active mastery task rows lack corresponding player progression.
- Preserve open-roster practice when adding progression. Separate competitive levels from practice, replay versions and peer compatibility.

See [progression rules](../src/game/progression.ts), [saved state](../src/game/profile.ts) and [importer](../scripts/import-apk-progression.py).

## 4. Windows, fonts and modes

![The last two practice buttons extend past the panel at 320 × 300](diagnostics/apk-audit-mode-overflow.png)

- **Reproduced twice on both Chromium projects** — Open the mode chooser at 320 × 300. The dialog scrolls 11 px and the bottom row extends about 2.44 px past its edge. Returning from Practice after rotation also fails the visual restoration test. Focus returns successfully. Check wrapping, padding and scroll restoration together.
- **Intermittent** — Open a chest at 320 × 300, rotate through portrait and landscape, then return. The screenshot comparison failed on mobile on the first pass and desktop on the rerun. Both projects also passed once. No duplicate payment was observed.
- **Typography** — Clash Title, Clash Text and CCBackBeat match the supplied files byte for byte. Supercell Magic differs. The two other package faces, Noto Naskh Arabic Bold and SGB, are absent as matching TTFs. The web app uses adjusted font sizes and English UI. The package text table has 21 language columns. Test baseline, fallback, shaping, bidirectional text and long labels.
- **Modes and navigation** — The browser provides six battle choices and two practice routes plus private 1v1. The package also describes draft, picks, event decks, 2v2, clan wars, tournaments and seasonal systems. No shared clan, public matchmaking, shop, inventory management, pass or seasonal reward workflow exists in this local game. Static files cannot establish which events or offers are currently active.

## 5. Test coverage and limits

- **Import checks** — All five pinned importers passed `--check` for battle, roster, progression, sprites and audio. These validate generated outputs against the pinned package. They do not validate the engine's interpretation.
- **Simulation** — Run `node scripts/audit-card-interactions.mjs` from the project root. All 15,376 ordered pairs completed 240 ticks at 30 Hz with no rejected placement after retries, exceptions or sampled non-finite positions or HP. The harness forces the first hand slot, refills elixir, uses Knight as Mirror history, samples a single lane at seed 42 and attempts abilities at tick 60. Pairing two cards does not guarantee contact. This cannot certify damage, timing, victory outcomes, replay equivalence or network sync.
- **Browser checks** — Two fresh targeted desktop and mobile Chromium runs totaled 254 cases. 248 passed, five failed and one touch-only case skipped on desktop. An eight-case serial rerun reproduced four mode failures and moved the chest image failure to the other project. The runs covered the window sweep, collection and card details, deployment, modes, replays, help, emotes, settings, history, results, lobby and progression. This was a targeted suite, not exhaustive device coverage.
- **Reference still needed** — Synchronized Android captures for deployment, spell landing, visibility, targeting, animation, sound, server rewards and event availability. No production gameplay code changed in this audit.

Recommended order starts with the compact chooser and effect timing, then Champion controls, ability sequences and replay tests. Follow with selectable tower troops, Evolution and Hero state, a reward ledger and spending, then the larger mode, arena and social systems.

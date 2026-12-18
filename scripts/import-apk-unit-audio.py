"""Extract a compact set of battle cues for each additional package card."""
from hashlib import sha256
import json
import runpy

from lib.apk import FINGERPRINT, ROOT, VERSION, require, run

fsb5 = runpy.run_path(str(ROOT / "scripts/import-apk-audio.py"))["fsb5"]

# Explicit choices avoid picking dummy, loop or movement streams.
CUES = {
    'hunter': ('soundbanks/card_epic_hunter.bank',
        {'spawn': 'hunter_deploy_02', 'attack': 'hunter_atk_01', 'impact': 'musket_impact_01', 'death': 'npc_die_02'}),
    'royal-recruits': ('soundbanks/card_common_recruit.bank',
        {'spawn': 'rr_dep_01v2', 'attack': 'rr_atk_01', 'impact': 'knight_hit_01'}),
    'royal-ghost': ('soundbanks/card_legendary_ghost.bank',
        {'spawn': 'groy_dep_01', 'attack': 'roysword_01'}),
    'ram-rider': ('soundbanks/card_legendary_ramrider.bank',
        {'spawn': 'ramrider_deploy_01', 'attack': 'bola_atk_01', 'impact': 'blowdart_hit_01'}),
    'zappies': ('soundbanks/card_rare_minizapmachine.bank',
        {'spawn': 'card_rare_zappies_deploy', 'attack': 'zap_02', 'death': 'npc_die_02'}),
    'rascals': ('soundbanks/card_common_rascal.bank',
        {'spawn': 'fem_ras_dep_01', 'attack': 'fem_ras_fire_01'}),
    'cannon-cart': ('soundbanks/card_epic_moving_cannon.bank',
        {'spawn': 'rolling_cannon_deploy_01', 'attack': 'cannon_fire_03', 'death': 'npc_die_02'}),
    'mega-knight': ('soundbanks/card_legendary_mega_knight.bank',
        {'spawn': 'megaknight_dep_sfx_01', 'attack': 'megaknight_atk_01', 'impact': 'megaknight_big_hit_01', 'death': 'npc_die_02'}),
    'skeleton-barrel': ('soundbanks/card_common_skeleton_balloon.bank',
        {'spawn': 'deploy_balloon_06', 'impact': 'boulder_impact_01', 'death': 'skeleballoon_pop_01'}),
    'flying-machine': ('soundbanks/card_rare_flying_machine.bank',
        {'spawn': 'cannon_deploy_01', 'attack': 'musket_fire_02', 'impact': 'musket_impact_01'}),
    'wall-breakers': ('soundbanks/card_epic_wallbreaker.bank',
        {'spawn': 'dep_wallbreaker_01', 'attack': 'wallbreaker_atk_01', 'death': 'wallbreaker_explo_01'}),
    'royal-hogs': ('soundbanks/card_rare_royal_hog.bank',
        {'spawn': 'deploy_hogs_01', 'attack': 'hog_atk_01', 'impact': 'boulder_impact_01', 'death': 'npc_die_02'}),
    'goblin-giant': ('soundbanks/card_epic_goblin_giant.bank',
        {'spawn': 'gobgiant_dep_01', 'attack': 'giantgobswing01', 'impact': 'giant_hit_01', 'death': 'npc_die_02'}),
    'fisherman': ('soundbanks/card_legendary_fisherman.bank',
        {'spawn': 'fm_dep_01', 'attack': 'fm_anchor_atk_01', 'impact': 'fm_atk_hit_01'}),
    'magic-archer': ('soundbanks/card_legendary_magic_archer.bank',
        {'spawn': 'magic_archer_dep_02', 'attack': 'magic_archer_fire_01'}),
    'electro-dragon': ('soundbanks/card_epic_electro_dragon.bank',
        {'spawn': 'be_deploy_01', 'attack': 'electro_dragon_charge'}),
    'firecracker': ('soundbanks/card_common_firecracker.bank',
        {'spawn': 'firecracker_dep_01', 'attack': 'firecracker_atk_01', 'impact': 'firecracker_atk_hit_01'}),
    'mighty-miner': ('soundbanks/card_champion_mighty_miner.bank',
        {'spawn': 'mighty_miner_deploy_01', 'attack': 'mighty_miner_atk_vo_01', 'impact': 'might_miner_atk_1_hit', 'death': 'mighty_miner_die_sfx_02'}),
    'elixir-golem': ('soundbanks/card_rare_elixir_golem.bank',
        {'spawn': 'bigslime_dep_01', 'attack': 'bigslime_atk_01'}),
    'battle-healer': ('soundbanks/card_rare_battle_healer.bank',
        {'spawn': 'bh_deploy_01_dl', 'attack': 'bh_atk_01_dl', 'impact': 'knight_hit_01', 'death': 'bh_die_01_dl'}),
    'skeleton-king': ('soundbanks/card_champion_skeleton_king.bank',
        {'spawn': 'skele_king_deploy_01', 'attack': 'skele_king_atk_01', 'impact': 'skele_king_atk_hit_01', 'death': 'skele_king_die_01'}),
    'archer-queen': ('soundbanks/card_champion_archer_queen.bank',
        {'spawn': 'aq_dep_sfx_02', 'attack': 'aq_fire_01', 'impact': 'archer_queen_impact_01', 'death': 'archer_queen_die_01'}),
    'golden-knight': ('soundbanks/card_champion_golden_knight.bank',
        {'spawn': 'golden_knight_deploy_01', 'attack': 'goldenknight_atk_01', 'impact': 'golden_knight_atk_hit_01', 'death': 'golden_knight_die_01'}),
    'monk': ('soundbanks/card_champion_monk.bank',
        {'spawn': 'monk_deploy_sfx_01', 'attack': 'monk_atk_swing_01', 'impact': 'monk_atk_hit_01', 'death': 'monk_die_01'}),
    'skeleton-dragons': ('soundbanks/card_common_skeleton_dragon.bank',
        {'spawn': 'skele_dragons_deploy_01', 'attack': 'skele_dragons_atk_01', 'impact': 'sound_fireball_hit_01'}),
    'mother-witch': ('soundbanks/card_legendary_motherwitch.bank',
        {'spawn': 'swamphag_dep_vo_01', 'attack': 'knight_attack_hack_01', 'impact': 'boulder_impact_01', 'death': 'npc_die_02'}),
    'electro-spirit': ('soundbanks/card_common_electro_spirit.bank',
        {'spawn': 'electro_spirit_dep_01', 'attack': 'zap_02'}),
    'electro-giant': ('soundbanks/card_epic_electro_giant.bank',
        {'spawn': 'elec_giant_dep_01', 'attack': 'elec_giant_atk_01', 'impact': 'elec_giant_hit_01', 'death': 'npc_die_02'}),
    'phoenix': ('soundbanks/card_legendary_phoenix.bank',
        {'spawn': 'phoenix_deploy_01', 'attack': 'phoenix_atk_01', 'death': 'phoenix_die_01'}),
    'little-prince': ('soundbanks/card_champion_little_prince.bank',
        {'spawn': 'prince_dep_sfx_01', 'attack': 'lprince_atk_01', 'death': 'lprince_die_01'}),
    'goblin-demolisher': ('soundbanks/card_rare_goblin_demolisher.bank',
        {'spawn': 'gob_demo_dep_01', 'attack': 'gob_demo_atk_01'}),
    'goblin-machine': ('soundbanks/card_legendary_goblin_machine.bank',
        {'spawn': 'gob_machine_dep_01', 'attack': 'gob_machine_melee_atk_01'}),
    'suspicious-bush': ('soundbanks/card_rare_gob_bush.bank',
        {'spawn': 'gob_bush_deploy_01'}),
    'goblinstein': ('soundbanks/card_champion_goblin_science.bank',
        {'spawn': 'gobstein_dep_sfx_01', 'attack': 'gobstein_atk_sfx_01'}),
    'rune-giant': ('soundbanks/card_epic_rune_giant.bank',
        {'spawn': 'rune_giant_dep_01', 'attack': 'rune_giant_swing_atk_01', 'impact': 'runegiant_atk_hit_01'}),
    'berserker': ('soundbanks/card_common_berserker.bank',
        {'spawn': 'card_common_berserker_deploy_sfx_01', 'attack': 'card_common_berserker_atk_01', 'death': 'card_common_berserker_die_vo'}),
    'boss-bandit': ('soundbanks/card_champion_boss_bandit.bank',
        {'spawn': 'card_champion_boss_bandit_deploy_sfx', 'attack': 'card_champion_boss_bandit_attack_cast', 'impact': 'card_champion_boss_bandit_attack_hit', 'death': 'npc_die_04'}),
    'ronin': ('soundbanks/card_legendary_ronin.bank',
        {'spawn': 'card_legendary_ronin_deploy_sfx', 'attack': 'card_legendary_ronin_atk_cast_a', 'impact': 'card_legendary_ronin_atk_hit_a', 'death': 'card_legendary_ronin_die_vo'}),
    'minion-giant': ('soundbanks/card_rare_minion_giant.bank',
        {'spawn': 'card_rare_minion_giant_deploy', 'attack': 'card_rare_minion_giant_atk_cast_a', 'impact': 'card_rare_minion_giant_atk_hit_a'}),
    'barbarian-king': ('soundbanks/card_champion_barbarian_king.bank',
        {'spawn': 'card_champion_barbarian_king_deploy_sfx', 'attack': 'card_champion_barbarian_king_atk_sfx_a', 'impact': 'card_champion_barbarian_king_ability_hit'}),
    'goblin-cage': ('soundbanks/card_rare_goblin_brawler.bank',
        {'spawn': 'building_place_01', 'attack': 'cage_gob_atk_01', 'impact': 'cage_gob_hit_01', 'death': 'npc_die_02'}),
    'goblin-drill': ('soundbanks/card_epic_goblin_drill.bank',
        {'spawn': 'gob_drill_up_02', 'impact': 'boulder_impact_01'}),
    'earthquake': ('soundbanks/card_rare_earthquake.bank',
        {'cast': 'scrollearthquake01'}),
    'barbarian-barrel': ('soundbanks/card_epic_barbarian_barrel.bank',
        {'cast': 'barbarrel_01'}),
    'giant-snowball': ('soundbanks/card_common_snowball.bank',
        {'cast': 'throw_snowball_01'}),
    'royal-delivery': ('soundbanks/card_common_royal_delivery.bank',
        {'cast': 'royal_recruit_whistle_01'}),
    'void': ('soundbanks/card_epic_dark_magic.bank',
        {'cast': 'dark_void_spell_01'}),
    'goblin-curse': ('soundbanks/card_epic_goblin_curse.bank',
        {'cast': 'goblin_curse_spell_02'}),
    'spirit-empress': ('soundbanks/card_legendary_spirit_empress.bank',
        {'spawn': 'card_legendary_spirit_empress_3elixir_deploy', 'attack': 'card_legendary_spirit_empress_3elixir_atk_01'}),
    'vines': ('soundbanks/card_epic_vines.bank',
        {'cast': 'card_epic_vines_cast'}),
}


def extract(pack):
    output, inputs, profiles, samples = {}, {}, {}, {}
    roster = json.loads((ROOT / "src/game/apk-extra-roster.json").read_text())
    require(set(CUES) == set(roster["mapping"]), "Update the cue list for this roster")
    for card, (path, phases) in CUES.items():
        raw = pack.read(path)
        inputs[path] = sha256(raw).hexdigest()
        bank = fsb5.FSB5(raw[raw.index(b"FSB5"):])
        streams = {s.name: s for s in bank.samples}
        require("spawn" in phases or "cast" in phases, card)
        profiles[card] = {}
        for phase, name in phases.items():
            sample = streams[name]
            data = bytes(bank.rebuild_sample(sample))
            require(data.startswith(b"OggS"), name)
            file = f"unit_{card}_{phase}"
            output[f"public/assets/audio/{file}.ogg"] = data
            profiles[card][phase] = [file]
            samples[file] = {"bank": path, "sample": name, "frames": sample.samples,
                             "channels": sample.channels, "sha256": sha256(data).hexdigest()}
    output["src/game/apk-unit-audio.json"] = json.dumps(profiles, indent=2) + "\n"
    manifest = {"version": VERSION, "fingerprintSha256": FINGERPRINT, "inputs": inputs, "samples": samples}
    output["reference/client/apk-unit-audio.json"] = json.dumps(manifest, indent=2) + "\n"
    return output


if __name__ == "__main__":
    run(extract, __doc__)

"""Rebuild selected Vorbis streams without re-encoding. Requires fsb5==1.0 and libvorbis."""
import ctypes
from hashlib import sha256
import json
import sys

import fsb5
from lib.apk import FINGERPRINT, VERSION, require, run

# The macOS PyAV wheel bundles the encoder and Ogg libraries. fsb5 normally
# searches only system paths, which misses libraries in an isolated venv.
if sys.platform == "darwin":
    from importlib.util import find_spec
    from pathlib import Path
    av = find_spec("av")
    if av:
        libs = Path(av.origin).parent / ".dylibs"
        system_load = fsb5.utils.load_lib

        def load(name, *others):
            path = next(libs.glob(f"lib{name}.*.dylib"), None)
            return ctypes.CDLL(str(path)) if path else system_load(name, *others)

        fsb5.utils.load_lib = load

# Select event families by their sample names. Movement has no audio event
# in the browser. Avoid shipping unused steps or dummy streams.
FURNACE = "card_rare_furnace_"
TRIO = "card_rare_three_musketeers_"
BANKS = {
    "three_musketeers": {
        "spawn": [TRIO + "deploy"],
        "launch": [TRIO + f"atk_0{i}" for i in range(1, 4)],
        "impact-special": [TRIO + f"melee_atk_0{i}" for i in range(1, 4)],
    },
    "furnace": {
        "spawn": [FURNACE + "deploy"],
        "attack": [FURNACE + "atk_cast_01", FURNACE + "atk_cast_02"],
        "impact": [FURNACE + "atk_hit_01", FURNACE + "atk_hit_02"],
        "summon": [FURNACE + "fire_spirit_spawn_01", FURNACE + "fire_spirit_spawn_02"],
        "death": ["npc_die_02"],
    },
    "ui_battle_general": {
        "rate-change": ["60_sec_warn_02_v2"],
        "select": ["grabcard_01"],
        "unaffordable": ["spell_not_ready_01"],
        "crown": ["1st_crown_01", "2nd_crown_01", "3rd_crown_01"],
    },
    "heal_spirit": {"spawn": ["heal_spirit_deploy_vo_01_dl"]},
}


def extract(pack):
    output, inputs, profiles, samples = {}, {}, {}, {}
    for bank, phases in BANKS.items():
        filename = bank if bank == "ui_battle_general" else f"card_rare_{bank}"
        path = f"soundbanks/{filename}.bank"
        raw = pack.read(path)
        inputs[path] = sha256(raw).hexdigest()
        soundbank = fsb5.FSB5(raw[raw.index(b"FSB5"):])
        by_name = {s.name: s for s in soundbank.samples}
        profile = profiles["heal" if bank == "heal_spirit" else bank.replace("_", "-")] = {}
        for phase, names in phases.items():
            files = profile[phase] = []
            for name in names:
                sample = by_name[name]
                data = bytes(soundbank.rebuild_sample(sample))
                require(data.startswith(b"OggS") and sample.frequency == 48000, "Unexpected " + name)
                file = "apk_" + name
                output[f"public/assets/audio/{file}.ogg"] = data
                files.append(file)
                samples[file] = {"bank": bank, "sample": name, "frames": sample.samples,
                                 "channels": sample.channels, "sha256": sha256(data).hexdigest()}
    output["src/game/apk-audio.json"] = json.dumps(profiles, indent=2) + "\n"
    manifest = {"version": VERSION, "fingerprintSha256": FINGERPRINT, "inputs": inputs, "samples": samples}
    output["reference/client/apk-audio-manifest.json"] = json.dumps(manifest, indent=2) + "\n"
    return output


if __name__ == "__main__":
    run(extract, __doc__)

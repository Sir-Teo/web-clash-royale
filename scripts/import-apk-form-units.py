"""Import on-demand Evolution troop animation families from the pinned split."""
import json
import lzma
import re
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import runpy
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))
sc = fields["sc"]
# A few EXT records inherit one or both team names from the base character.
buildings = {"cannon", "tesla", "mortar"}
variants = {
    "goblin-cage": ("chr_goblin_cage_evolution", "cage_goblin_evolution_blue", "cage_goblin_evolution_red"),
    "goblin-brawler": ("chr_goblin_cage_evolution", "evo_goblincage", "evo_goblincage_enemy"),
    "goblin-drill": ("building_goblin_drill_evolution", "goblin_drill_evolution", "goblin_drill_evolution_enemy"),
    "cannon": ("building_cannon_evolution", "building_cannon_evolution", "building_cannon_evolution_red"),
    "tesla": ("building_tesla_evolution", "tesla_evolution", "tesla_enemy_evolution"),
    "mortar": ("building_mortar_evolution", "mortar_evolution", "enemy_mortar_evolution"),
    "barbarians": ("chr_barbarian_evolution", "barbarian1", "enemy_barbarian1"),
    "wizard": ("chr_wizard_evolution", "wizard1", "wizard1_red"),
    "wizard-shield": ("chr_wizard_evolution", "wizard1_shield", "wizard1_red_shield"),
    "skeleton-army": ("chr_skeleton_army_evolution", "skeleton_general", "skeleton_general_red"),
    "skeleton-army-shield": ("chr_skeleton_army_evolution", "skeleton_general_shield", "skeleton_general_shield_red"),
}


def rig_forms(pack):
    bake = runpy.run_path(str(ROOT / "scripts/import-apk-hero-units.py"))["bake_rigs"]
    tracks = {
        "giant": ("evo_giant", "idle", "walk", "attack01"),
        "elite-barbarians": ("evolution_elitebarbarians", "idle", "walk", "attack"),
        "electro-giant": ("evolution_electrogiant", "idle", "walk", "attack"),
    }
    models = {}
    for card, folder in (("giant","giant"), ("elite-barbarians","elite_barbarians"), ("electro-giant","electrogiant")):
        model, = (k for k in pack.hashes if k.startswith("sc3d/characters/evolution/evo_"+folder+"/model/") and k.endswith("_lod1_rig.glb"))
        models[card] = model
    yield from bake(pack, tracks, models, evolution=True)


def extract(pack):
    mapping = json.loads((ROOT / "reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT / "src/game/apk-extra-roster.json").read_text())["mapping"])
    names = {v: k for k,v in mapping.items()}
    sections = {}
    for path in pack.hashes:
        if not re.fullmatch(r"csv_logic/characters/[^/]*(ev1|evo)[^/]*\.toml", path):
            continue
        raw = pack.read(path)
        source = lzma.decompress(raw[:9]+bytes(4)+raw[9:],format=lzma.FORMAT_ALONE,
                                 memlimit=64 << 20).decode("utf-8-sig")
        for body in re.split(r"^ *\[", source, flags=re.M):
            attr = dict(re.findall(r"^ *(\w+)='([^']+)'",body,re.M))
            if all(key in attr for key in ("FileName","BlueExportName","RedExportName")):
                sections[body.split("]")[0].split(".")[-1].lower()] = attr

    sources = dict(variants)
    for row in fields["records"](pack, "spells_evolved_base"):
        if row["NotInUse"] or row["NotVisible"]:
            continue
        key = names[row["Name"].split("_EV1")[0]]
        attr = sections.get(row["SummonCharacter"].lower())
        if key in sources or not attr or not attr["FileName"].startswith("sc/chr_"):
            continue
        if key == "goblin-cage":  # Stationary cage and brawler use separate exports.
            continue
        sources[key] = (attr["FileName"][3:-3], attr["BlueExportName"], attr["RedExportName"])

    def convert(key):
        source, blue, red = sources[key]
        metadata = pack.read("sc/"+source+".sc")
        texture = pack.read("sc/"+source+"_0.sctx")
        require("sc/"+source+"_1.sctx" not in pack.hashes, "Multiple atlases for "+key)
        image,w,h = sc["texture"](texture,None,compact=True)
        sprite = "evo-" + key
        data = sc["animation"](metadata,w,h,sprite,teams=(blue,red))
        if key in buildings:
            data["anchor"] = [0,0]
            if key == "cannon":
                # The base Cannon renderer selects one of 19 yaw samples.
                tracks = data["clips"]
                data["clips"] = {
                    team: dict(tracks[team+"-idle-1"], frames=[
                        tracks[f"{team}-idle-{1+round(i*17/18)}"]["frames"][0] for i in range(19)])
                    for team in ("blue","red")}
            if key == "tesla":
                data["clips"] = {team: data["clips"][team+"-idle-1"] for team in ("blue","red")}
            require(len(data["clips"]) == (20 if key == "mortar" else 2), "Incomplete building "+key)
        else:
            require(len(data["clips"]) in (2,6,54), "Incomplete clips for "+key)
        for frame in data["frames"]:
            require(frame, "Empty frame for "+key)
            for part in frame:
                part["matrix"] = [round(v,5) for v in part["matrix"]]
        encoded = json.dumps(data,separators=(",",":"),allow_nan=False).encode()
        record = dict(source=source, metadata=sha256(metadata).hexdigest(),
                      texture=sha256(texture).hexdigest(), data=sha256(encoded).hexdigest(),
                      atlas=sha256(image).hexdigest(), clips=len(data["clips"]), frames=len(data["frames"]))
        return sprite, record, encoded, image

    files, catalog, structures = {}, {}, {}
    with ThreadPoolExecutor(max_workers=3) as workers:
        for sprite, record, data, image in workers.map(convert, sorted(sources)):
            building = sprite[4:] in buildings
            folder = "public/assets/buildings/" if building else sc["ANIMATIONS"]
            files[folder+sprite+".json"] = data
            files[folder+sprite+"-0.webp"] = image
            (structures if building else catalog)[sprite] = record
    files["reference/client/apk-form-buildings.json"] = json.dumps(structures,indent=2)+"\n"
    for sprite, data, image, record in rig_forms(pack):
        files[sc["ANIMATIONS"]+sprite+".json"] = data
        files[sc["ANIMATIONS"]+sprite+"-0.webp"] = image
        catalog[sprite] = record
    files["reference/client/apk-form-units.json"] = json.dumps(catalog,indent=2)+"\n"
    files["src/render/apk-form-units.json"] = json.dumps(list(catalog),indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

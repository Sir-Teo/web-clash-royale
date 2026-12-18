"""Sample Hero LOD1 battle rigs, including equipment and ability variants."""
import json
import runpy
import struct
import subprocess
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from lib.apk import ROOT, require, run

rigs = runpy.run_path(str(ROOT / "scripts/import-apk-rigs.py"))
Asset = rigs["Asset"]
# Browser identity, model, and animation names relative to the Hero folder.
tracks = {
    "balloon": ("balloon", "idle", "walk", "attack"),
    "barbarian-barrel": ("barbarian_barrel", "withbarrelon_idle", "withbarrelon_walk", "withbarrelon_attack"),
    "berserker": ("berserker", "idle", "walk", "attack01"),
    "bowler-siege": ("bowler", "basicidle", "ability", "abilityattack_01"),
    "bowler": ("bowler", "basicidle", "walk01", "normalattack"),
    "dark-prince": ("darkprince", "prince_idle", "prince_walk", "prince_attack"),
    "electro-wizard": ("electrowizard", "idle", "walk", "attack"),
    "giant-hurl": ("giant", "basic_idle", "walk", "ability"),
    "giant": ("giant", "basic_idle", "walk", "attack01"),
    "goblins": ("goblins", "lowpoly_basic_idle", "lowpoly_walk", "lowpoly_attack01"),
    "ice-golem": ("icegolem", "basic_idle", "walk", "attack01"),
    "ice-wizard": ("icewizard", "idle", "walk", "attack"),
    "knight": ("knight", "idle_noshield", "walk_noshield", "attack1_noshield"),
    "magic-archer-decoy": ("magicarcher_decoy", "decoyidle", "decoydeploy", "decoy_hit"),
    "magic-archer": ("magicarcher", "basicidle", "walk", "attack"),
    "barbarian-barrel-roll": ("barbarian_barrel", "withbarrelon_ability", "withbarrelon_roll", "withbarrelon_roll"),
    "barbarian-barrel-off": ("barbarian_barrel", "withbarreloff_idle", "withbarreloff_walk", "withbarreloff_attack"),
    "mega-minion-warp": ("megaminion", "ability01", "ability02", "ability03"),
    "mega-minion": ("megaminion", "basic_idle", "walk", "attack"),
    "mini-pekka": ("minipekka", "idle", "walk", "attack"),
    "musketeer": ("musketeer", "idle", "walk", "attack01"),
    "tombstone": ("tombstone", "idle", "idle", "idle"),
    "valkyrie": ("valkyrie", "idle", "walk", "attack"),
    "valkyrie-whirlwind": ("valkyrie", "idle", "run", "ability_attack"),
    "wizard": ("wizard", "basic_idle", "walk", "attack"),
    "knight-shield": ("knight", "idle", "walk", "attack1"),
    "wizard-flying": ("wizard", "idle_flying", "walk_flying", "attack_flying"),
    "electro-wizard-skill": ("electrowizard", "skill_idle", "skill_walk", "skill_attack"),
    "dark-prince-unshielded": ("darkprince", "prince_idle_noshield", "prince_walk_noshield", "prince_attack_noshield"),
    "dark-prince-rhino": ("darkprince_rhino", "rhino_idle", "rhino_walk", "rhino_attack"),
    "dark-prince-dismounted": ("darkprince", "prince_sep_idle_noshield", "prince_sep_walk_noshield", "prince_sep_attack_noshield"),
    "goblins-totem": ("goblins_totem", "totem_idle", "totem_idle", "totem_activate"),
    "ice-wizard-snowman": ("icewizard_snowman", "snowman_idle", "snowman_idle", "snowman_idle"),
    "musketeer-turret": ("musketeer_turret", "idle", "idle", "idle"),
    "balloon-drop": ("balloon_skydiver", "skydiver_glide_loop", "skydiver_deploy", "skydiver_attack"),
    "balloon-skydiver": ("balloon_skydiver", "skydiver_idle", "skydiver_walk", "skydiver_attack"),
    "tombstone-skeleton": ("tombstone_skeleton", "skeleton_basicidle", "skeleton_walk", "skeleton_attack"),
    "berserker-bear": ("berserker_bear", "bear_idle", "bear_walk", "bear_attack01"),
    "tombstone-queen": ("tombstone_skeletonqueen", "skeletonqueen_basicidle", "skeletonqueen_walk", "skeletonqueen_attack"),
}


def bake_rigs(pack, tracks, models, evolution=False):
    """Bake selected Hero or Evolution rigs with their own team materials."""
    def prepare(key, mounted=False):
        inputs = {}

        def read(path):
            value = pack.read(path)
            inputs[path] = sha256(value).hexdigest()
            return value

        stem, *actions = tracks[key]
        if key == "dark-prince-rhino" and not mounted:
            actions[-1] = "rhino_sep_attack"
        if evolution:
            path = models[key]
        else:
            path = models["hero_"+stem+("_rig.glb" if stem in ("goblins_totem","magicarcher_decoy") else "_lod1_rig.glb")]
        model = Asset(read(path))
        base = path.rsplit("/",2)[0]
        prefix = base.split("/")[-1][5:].replace("_","")
        clips = {}
        for kind, action in zip(("idle","run","attack"), actions):
            suffix = (stem if evolution else "hero_"+prefix)+"_"+action+".glb"
            source = next(name for name in pack.hashes if name.startswith(base+"/animat") and name.endswith(suffix))
            clips[kind] = Asset(read(source)).clip(model, allow_inherited=True)

        textures, samplers, pixels = {}, [], bytearray()

        def sampler(ref):
            path = ref.split("#")[0]
            if path not in textures:
                raw = read(path)
                offset = struct.unpack_from("<I", raw)[0]+4
                w,h = struct.unpack_from("<HH", raw, offset+28)
                require(w == h and w in (2,128,256,512), "Unexpected texture dimensions")
                textures[path] = len(samplers)
                samplers.append(w)
                pixels.extend(rigs["texture"](raw,w))
            return textures[path]

        surfaces, end = [], 0
        assignments = {}
        for mesh in model.tables(12):
            p = model.ref(model.fields(mesh)[3])
            for j in range(model.u(p)):
                prim = model.fields(model.ref(p+4+4*j))
                assignments[model.u(prim[3])] = model.u(prim[4])
        for i,item in enumerate(model.tables(0)[:-1]):
            material = model.meta["materials"][assignments[i]]
            slots = material["variables"]["textures"]
            end += model.u(model.fields(item)[3])
            surfaces.append(dict(end=end, face=sampler(slots["diffuseTex"]), color=sampler(slots["teamColorTex"])))
        geometry = model.rig()
        require(len(geometry["indices"])==end, "Unassigned triangles")
        sprite = ("evo-" if evolution else "hero-")+key
        data = dict(card=sprite, clips=clips, surfaces=surfaces, samplers=samplers, **geometry)
        return data, pixels, inputs

    def bake(key):
        data, pixels, inputs = prepare(key)
        sprite = data["card"]
        if key in ("dark-prince", "dark-prince-unshielded"):
            mount, extra, refs = prepare("dark-prince-rhino", mounted=True)
            inputs.update(refs)
            pixels.extend(extra)
            offset = len(data["samplers"])
            start = len(data["indices"])
            data["surfaces"].extend(dict(end=s["end"]+start, face=s["face"]+offset,
                                         color=s["color"]+offset) for s in mount["surfaces"])
            data["samplers"].extend(mount["samplers"])
            data["indices"].extend(i+len(data["vertices"]) for i in mount["indices"])
            data["mount"] = {k:mount[k] for k in ("vertices","inv","clips")}
        raw = json.dumps(data,allow_nan=False,separators=(",",":")).encode()+b"\n"+pixels
        meta, sheet = subprocess.run(["node","scripts/render-apk-rig.mjs"], input=raw, cwd=ROOT,
                                     stdout=subprocess.PIPE,check=True).stdout.split(b"\n",1)
        require(sheet[:4]==b"RIFF" and len(json.loads(meta)["frames"])==648, "Invalid rig output")
        return sprite, meta, sheet, dict(inputs=inputs, data=sha256(meta).hexdigest(), atlas=sha256(sheet).hexdigest())

    with ThreadPoolExecutor(max_workers=3) as pool:
        yield from pool.map(bake, tracks)


def extract(pack):
    files = {}
    catalog = {}
    heroes = json.loads((ROOT/"src/game/apk-heroes.json").read_text())
    require(heroes.keys() <= tracks.keys(), "Missing Hero battle rig")
    models = {path.split("/")[-1]:path for path in pack.hashes
              if path.startswith("sc3d/characters/hero/") and path.endswith(("_lod1_rig.glb","_totem_rig.glb","_decoy_rig.glb"))}

    for sprite, meta, sheet, record in bake_rigs(pack, tracks, models):
        files["public/assets/animations/"+sprite+".json"] = meta
        files["public/assets/animations/"+sprite+"-0.webp"] = sheet
        catalog[sprite] = record
    files["reference/client/apk-hero-units.json"] = json.dumps(catalog,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

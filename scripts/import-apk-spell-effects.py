"""Import SC spell clips, emitter scales and launch delays from the pinned client."""
import json
import runpy
from lib.apk import require, run

sc = runpy.run_path("scripts/import-apk-sprites.py")


def extract(pack):
    vfx = json.loads(pack.read("legacy_vfx/effects.json"))
    emitters = json.loads(pack.read("legacy_vfx/emitters.json"))
    files, textures, shapes, parts, frames, clips = {}, [], [], [], [], {}
    layers, shape_ids, part_ids, frame_ids, sheets = {}, {}, {}, {}, {}

    def intern(items, index, item):
        key = json.dumps(item, separators=(",", ":"))
        if key not in index:
            index[key] = len(items)
            items.append(item)
        return index[key]

    def add(path, name, seconds=None):
        if name in clips:
            return
        if path not in sheets:
            filename = "apk-" + path[3:-3] + ".webp"
            raw, width, height = sc["texture"](pack.read(path[:-3]+"_0.sctx"), None, compact=True)
            files["public/assets/effects/"+filename] = raw
            sheets[path] = len(textures)
            textures.append(dict(file=filename,width=width,height=height))
        fps, timeline = sc["animation"](pack.read(path),0,0,None,still=name,sequence="multisheet")
        sequence = []
        for frame in timeline[:round(fps*seconds) if seconds else None]:
            ids = []
            for shape, matrix, color in frame:
                require(shape["sheet"] == 0, "Review extra effect sheets")
                sid = intern(shapes,shape_ids,dict(shape,sheet=sheets[path]))
                ids.append(intern(parts,part_ids,[sid,[round(x,5) for x in matrix],[round(x) for x in color]]))
            sequence.append(intern(frames,frame_ids,ids))
        require(sequence and any(frames[i] for i in sequence), "Empty effect "+name)
        clips[name] = dict(source=path,fps=fps,frames=sequence)

    for team in ("blue","red"):
        add("sc/chr_barbarian_barrel_dl.sc","barb_barrel_roll_projectile_"+team,2)
        add("sc/spell_snowball_dl.sc","snowball_projectile"+("_enemy" if team=="red" else ""))
    for key, effect in [("curse","spell_goblin_curse"),("curseIntro","spell_goblin_curse_intro_shorter"),
                        ("void","PaoloFirstEffectEver"),("voidIntro","PaoloFirstEffectEverIntro"),
                        ("exit","PaoloFirstEffectEverOutro"),("beam1","Paolo_zap_effect"),
                        ("beam2","Paolo_zap_effect2"),("beam3","Paolo_zap_effect3")]:
        row = vfx[effect]
        swf = next(x for x in row["RenderableComponents"] if x.get("ExportName"))
        layers[key] = dict(clip=swf["ExportName"],scale=row.get("Scale",100)/100)
        add(swf["FileName"],swf["ExportName"],4 if key=="void" else None)
    for key, effect, particle in [
        ("quake","Spell_earthquake_loop","earthquake_cracks"),
        ("deliveryBlue","Royale_Delivery_spawn","royale_delivery_particle"),
        ("deliveryRed","Royal_Delivery_spawn_red","royale_delivery_particle_red"),
        ("deliveryShadow","Royale_Delivery_spawn","royale_delivery_particle_shadow"),
        ("vine","vines_spell_radius","vines_aura_aoe_01"),
        ("vineBurst","vines_spell_radius","vines_burst_aura_01"),
    ]:
        component = next(c for c in vfx[effect]["RenderableComponents"] if c.get("ParticleEmitterName")==particle)
        p = emitters[particle]
        clip = p["ParticleExportName"][0]
        layers[key] = dict(clip=clip,delay=component.get("Time",0)/1000,life=p["ParticleMaxLife"]/1000,
                           start=p["StartScale"]/100,end=p["EndScale"]/100)
        add(p["ParticleResource"][0],clip,p["ParticleMaxLife"]/1000)
    traps = {}
    for size in ("S","M","L","XL","XXL"):
        traps[size] = {}
        for phase in ("start","loop","end"):
            row = vfx["vine_spell_"+size+"_trap_"+phase]
            pair = [c for c in row["RenderableComponents"] if c.get("ExportName")]
            require(len(pair)==2 and row["Scale"]==50 and all(c["RenderableScale"]==200 for c in pair),
                    "Review vine wrap scale")
            for c in pair:
                add(c["FileName"],c["ExportName"])
            traps[size][phase] = [next(c["ExportName"] for c in pair if c["Layer"]==layer)
                                  for layer in ("Ground","Object")]
    layers["traps"] = traps
    require(any(c.get("ExportName")=="spell_poison_radius_blue" for c in
                vfx["Spell_earthquake_loop"]["RenderableComponents"]), "Review earthquake ring")
    files["public/assets/effects/apk-spells.json"] = json.dumps(dict(
        textures=textures,shapes=shapes,parts=parts,frames=frames,clips=clips),separators=(",",":"))+"\n"
    files["src/render/apk-spell-layers.json"] = json.dumps(layers,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

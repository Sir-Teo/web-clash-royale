"""Extract unit and Evolution projectiles from the pinned SC files."""
import json
import runpy
from hashlib import sha256
from struct import unpack_from
from lib.apk import run, require

fields = runpy.run_path("scripts/import-apk-fields.py")


def extract(pack):
    files, index = {}, {}
    for library, clips in (
        ("sc/chr_hunter_evolution.sc", ["evo_hunter_net_projectile"]),
        ("sc/chr_firecracker_dl.sc", ["firecracker_projectile", "firecracker_projectile2"]),
        ("sc/chr_firecracker_evolution.sc", ["evofirecracker_projectile"]),
        ("sc/chr_ice_spirit_evolution.sc", ["projectile_icespirit_evo"]),
        ("sc/chr_ram_rider_dl.sc", ["bola_projectile"]),
        ("sc/chr_miniongiant.sc", ["vmc_miniongiant_projectile"]),
        ("sc/effects.sc", ["projectile_goblin_rocket", "projectile_goblin_rocket_enemy"]),
    ):
        parts = fields["sc"]["animation"](pack.read(library),0,0,None,still=set(clips))
        texture = pack.read(library[:-3]+"_0.sctx")
        w, h = unpack_from("<HH", texture, unpack_from("<I", texture)[0]+32)
        size = len(fields["sc"]["decompress"](texture))
        block, = (n for n in (4,6,8) if ((w+n-1)//n)*((h+n-1)//n)*16 == size)
        for clip in clips:
            layers = parts[clip]
            require(layers and all(shape["sheet"]==0 for shape,_,_ in layers), "Unexpected projectile layers")
            # The bola core is scaled to zero before the client spins it.
            # Bake its unscaled shape and rotate it during flight. For toxin
            # omit the two additive glow masks from the straight-alpha PNG.
            # Net endpoints are empty. The rocket and fragment start in
            # additive flashes. Use visible flight poses on the web atlas.
            if clip in ("evo_hunter_net_projectile", "firecracker_projectile", "firecracker_projectile2", "evofirecracker_projectile"):
                _, frames = fields["sc"]["animation"](pack.read(library),0,0,None,still=clip,sequence="multisheet")
                layers = [(shape, matrix, (0,0,0,255,255,255,255))
                          for shape,matrix,color in frames[len(frames)//2]]
                require(layers and all(s["sheet"] == 0 for s,_,_ in layers), "Missing flight frame")
            if clip == "bola_projectile":
                shape, matrix, _ = layers[0]
                require(not any(matrix), "Check bola transform")
                layers = [(shape, (1,0,0,1,0,0), (0,0,0,255,255,255,255))]
            if clip == "vmc_miniongiant_projectile":
                # The packaged UVs point to an empty patch above the droplet
                # on this split. Use the green droplet on the same sheet.
                shape, matrix, color = layers[1]
                uv = [[207/256,148/382],[1,148/382],[1,183/382],[207/256,183/382]]
                layers = [(dict(shape, uv=uv), matrix, color)]
            png = fields["rasterize"](pack,[(library,0)],layers,block=block)
            files["public/assets/effects/"+clip+".png"] = png
            index[clip] = dict(library=library, layers=len(layers), sha256=sha256(png).hexdigest())
    files["reference/client/apk-mounted-art.json"] = json.dumps(index,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

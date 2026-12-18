"""Extract mounted attack and Minion Giant projectiles from the pinned SC files."""
import json
import runpy
from hashlib import sha256
from lib.apk import run, require

fields = runpy.run_path("scripts/import-apk-fields.py")


def extract(pack):
    files, index = {}, {}
    for library, clips in (
        ("sc/chr_ram_rider_dl.sc", ["bola_projectile"]),
        ("sc/chr_miniongiant.sc", ["vmc_miniongiant_projectile"]),
        ("sc/effects.sc", ["projectile_goblin_rocket", "projectile_goblin_rocket_enemy"]),
    ):
        parts = fields["sc"]["animation"](pack.read(library),0,0,None,still=set(clips))
        for clip in clips:
            layers = parts[clip]
            require(layers and all(shape["sheet"]==0 for shape,_,_ in layers), "Unexpected projectile layers")
            # The bola core is scaled to zero before the client spins it.
            # Bake its unscaled shape and rotate it during flight. For toxin
            # omit the two additive glow masks from the straight-alpha PNG.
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
            png = fields["rasterize"](pack,[(library,0)],layers)
            files["public/assets/effects/"+clip+".png"] = png
            index[clip] = dict(library=library, layers=len(layers), sha256=sha256(png).hexdigest())
    files["reference/client/apk-mounted-art.json"] = json.dumps(index,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

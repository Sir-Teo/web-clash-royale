"""Extract Magic Archer team projectiles and the Hero arrow from the pinned SC files."""
import json
import runpy
from hashlib import sha256
from lib.apk import run, require

fields = runpy.run_path("scripts/import-apk-fields.py")


def extract(pack):
    files, index = {}, {}
    for library, clips in (
        ("sc/chr_magic_archer_dl.sc", ["magic_arrow_projectile_blue","magic_arrow_projectile_red"]),
        ("sc/chr_magic_archer_hero.sc", ["vmc_magicarcher_hero_projectile_arrow"]),
    ):
        parts = fields["sc"]["animation"](pack.read(library),0,0,None,still=set(clips))
        for clip in clips:
            layers = parts[clip]
            require(layers and all(shape["sheet"]==0 for shape,_,_ in layers), "Unexpected arrow layers")
            png = fields["rasterize"](pack,[(library,0)],layers)
            files["public/assets/effects/"+clip+".png"] = png
            index[clip] = dict(library=library, layers=len(layers), sha256=sha256(png).hexdigest())
    files["reference/client/apk-magic-arrows.json"] = json.dumps(index,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

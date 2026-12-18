"""Render the four victory chest exports from their package texture sheets."""
import runpy
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))


def extract(pack):
    names = {"Star": "star", "TowerTroopCycleChest": "tower",
             "FreeNoUnlock": "wooden", "SilverNoUnlock": "silver"}
    files = {}
    for row in fields["records"](pack, "treasure_chests"):
        if row["Name"] not in names:
            continue
        file, clip = row["FileName"], row["ExportName"]
        parts = fields["sc"]["animation"](pack.read(file), 0, 0, None, still={clip})[clip]
        require(parts, "Empty chest " + clip)
        sources = []
        layers = []
        for shape, matrix, color in parts:
            source = (file, shape["sheet"])
            if source not in sources:
                sources.append(source)
            layers.append((dict(shape, sheet=sources.index(source)), matrix, color))
        name = names[row["Name"]]
        files["public/assets/chests/cycle-" + name + ".png"] = fields["rasterize"](pack, sources, layers)
    require(len(files) == 4, "Missing chest")
    return files


if __name__ == "__main__":
    run(extract, __doc__)

"""Render the four victory chest exports from their package texture sheets."""
import json
import runpy
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))


def extract(pack):
    names = {"Star": "star", "TowerTroopCycleChest": "tower",
             "FreeNoUnlock": "wooden", "SilverNoUnlock": "silver"}
    files, clips = {}, {}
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
        opening = row["AnimExportName"]
        # The three-frame counter is a separate dynamic text layer. The
        # receipt already lists the items, so omit its empty badge.
        badge = 1431 if name == "tower" else 2634
        fps, frames = fields["sc"]["animation"](pack.read(file), 0, 0, None,
            still=opening, sequence="multisheet", omit_children={badge})
        require(frames and fps > 0, "Empty opening "+opening)
        sheets = max(shape["sheet"] for frame in frames for shape, _, _ in frame) + 1
        sources = [(file, i) for i in range(sheets)]
        files["public/assets/chests/open-" + name + ".webp"] = fields["rasterize"](
            pack, sources, [], frames=frames, zoom=1.9)
        clips[name] = dict(clip=opening, fps=fps, frames=len(frames))
    require(len(clips) == 4, "Missing chest")
    files["src/ui/apk-chest-openings.json"] = json.dumps(clips, indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

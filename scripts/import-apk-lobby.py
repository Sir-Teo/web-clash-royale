"""Render the pinned navigation, balance and battle result icons at phone and desktop scale."""
import json
import runpy
import subprocess
from hashlib import sha256
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))
library = "sc/ui.sc"
clips = {
    "shop": "icon_menu_shop",
    "cards": "icon_menu_cards",
    "battle": "icon_menu_battle",
    "upgrades": "icon_mastery",
    "history": "icon_menu_royaltv",
    "gold": "icon_gold",
    "trophy": "UI_icon_trophy",
    "crown": "icon_crowns",
    "gems": "icon_gems",
}


def extract(pack):
    files, index = {}, {}
    frames = fields["sc"]["animation"](pack.read(library), 0, 0, None, still=set(clips.values()))
    for key, clip in clips.items():
        layers = frames.get(clip)
        require(layers, "Missing lobby icon " + clip)
        sheets = sorted({shape["sheet"] for shape, _, _ in layers})
        png = fields["rasterize"](pack, [(library, i) for i in sheets],
            [(dict(shape, sheet=sheets.index(shape["sheet"])), matrix, color)
             for shape, matrix, color in layers], block=6)
        data = subprocess.run(["node", "--input-type=module", "-e", """
          import sharp from 'sharp';
          import { readFileSync } from 'node:fs';
          process.stdout.write(await sharp(readFileSync(0)).resize(144).webp({quality: 95}).toBuffer());
        """], cwd=ROOT, input=png, capture_output=True, check=True).stdout
        files["public/assets/ui/lobby/" + key + ".webp"] = data
        index[key] = dict(library=library, clip=clip, sheets=sheets, sha256=sha256(data).hexdigest())
    files["reference/client/apk-lobby.json"] = json.dumps(index, indent=2) + "\n"
    labels = {row[0]: row[1] for row in fields["rows"](pack, "csv_client/texts.csv") if len(row) > 1}
    keys = ("VICTORY", "DEFEAT", "DRAW", "BUTTON_PLAY_AGAIN", "TROPHIES", "GOLD",
            "BATTLE_LOG", "BATTLE_LOG_EMPTY_TITLE", "REPLAY")
    files["src/ui/apk-result-text.json"] = json.dumps(
        {key: labels["TID_" + key] for key in keys}, indent=2) + "\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

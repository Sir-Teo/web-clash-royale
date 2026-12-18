"""Render the pinned navigation, mode, balance and battle result icons at phone and desktop scale."""
import json
import runpy
import subprocess
from hashlib import sha256
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))
library = "sc/ui.sc"
clips = {
    "audio-on": "popup_audio_settings/sound_button_on",
    "audio-off": "popup_audio_settings/sound_button_on",
    "volume-thumb": "popup_audio_settings/volume_music",
    "close": "popup_card_hero_form_info/button_close",
    "close-44": "popup_card_hero_form_info/button_close",
    "shop": "icon_menu_shop",
    "upgrade-button": "button_confirm_card_upgrade",
    "shop-purchased": "item_shop_cards_stack/tick_icon",
    "cards": "icon_menu_cards",
    "battle": "icon_menu_battle",
    "upgrades": "icon_mastery",
    "history": "icon_menu_royaltv",
    "log-frame": "item_battle_log/item_bg",
    "log-score": "item_battle_log/score_strip",
    "log-swords": "item_battle_log/battle_type_icon",
    "log-replay": "item_battle_log/watch_button",
    "log-action": "item_battle_log/share_button",
    "gold": "icon_gold",
    "trophy": "UI_icon_trophy",
    "crown": "icon_crowns",
    "gems": "icon_gems",
    "ability-button": "hero_btn_ingame",
    "hero-ability": "card_ability_type_hero",
    "evolution-top": "card_item_evolution_top",
    "cycle-0-1": "card_item_evolution_cycle",
    "cycle-0-2": "card_item_evolution_cycle",
    "cycle-1-2": "card_item_evolution_cycle",
}


# The regular ladder and training rows leave Icon and TID blank. Use the
# package's 1v1 and training button exports for those two entry points.
modes = {
    "classic": ("Ladder", "icon_mode_1v1", "TID_FRIENDLY_BATTLE_1V1"),
    "training": ("Training", "icon_btn_training", "TID_ARENA_TRAINING_CAMP"),
    "double": ("DoubleElixir_Ladder", "", ""),
    "triple": ("TripleElixir_Ladder", "", ""),
    "seven": ("7xElixir_Ladder", "", ""),
    "ramp": ("RampUpElixir_Ladder", "", ""),
    "draft": ("DraftMode", "", ""),
    "picks": ("PickMode", "", ""),
    "decks": ("ClassicDecks_Friendly", "", ""),
}


def extract(pack):
    files, index = {}, {}
    labels = {row[0]: row[1] for row in fields["rows"](pack, "csv_client/texts.csv") if len(row) > 1}
    rows = {row["Name"]: row for row in fields["records"](pack, "game_modes_base")}
    titles, art = {}, dict(clips)
    for key, (name, icon, tid) in modes.items():
        row = rows[name]
        art["mode-" + key] = row["Icon"] or icon
        titles[key] = labels[row["TID"] or tid]
    files["src/ui/apk-mode-titles.json"] = json.dumps(titles, indent=2) + "\n"
    frames = fields["sc"]["animation"](pack.read(library), 0, 0, None, still=set(art.values()) | {"troop_evo_cycle_diamond"},
        still_frames={"audio-off": (clips["audio-off"], 1)})
    for key, clip in art.items():
        layers = frames.get(key if key == "audio-off" else clip)
        require(layers, "Missing lobby icon " + clip)
        if key == "upgrade-button":
            # Keep the nine frame slices. The coin is placed alongside the
            # actual price so it cannot overlap longer labels.
            require(len(layers) == 10, "Unexpected upgrade button layers")
            layers = layers[:9]
        if key == "ability-button":
            # The runtime substitutes each ability icon for the sample sword.
            # Keep the gold frame and the bottom elixir drop in place.
            require(len(layers) == 18, "Unexpected ability button layers")
            layers = layers[:16] + layers[17:]
        if key == "volume-thumb":
            # The two mirrored halves move together over the 100-frame track.
            require(len(layers) == 24, "Unexpected volume slider layers")
            layers = layers[-2:]
        if clip == "card_item_evolution_cycle":
            # The clip stacks alternative strips. The last two each have
            # two frame layers followed by the empty sockets, left to right.
            require(len(layers)==22, "Unexpected Evolution cycle layers")
            layers = layers[19:22] if key=="cycle-0-1" else layers[15:19]
            if key=="cycle-1-2":
                diamond, = frames["troop_evo_cycle_diamond"]
                shape, _, color = diamond
                socket, matrix, _ = layers[2]
                def bounds(points):
                    return [(min(axis),max(axis)) for axis in zip(*points)]
                axes = []
                for (low,high),(start,end),offset in zip(bounds(socket["xy"]),bounds(shape["xy"]),matrix[4:]):
                    scale = (high-low)/(end-start)
                    axes.append((scale,offset+low-start*scale))
                (sx,x),(sy,y) = axes
                layers.append((shape,(sx,0,0,sy,x,y),color))
        if clip == "icon_mode_popdeck":
            # The export combines a badge template at the origin with the
            # actual three-card emblem in a separate region to its right.
            layers = [layer for layer in layers if layer[1][4] > 250]
            require(len(layers) == 1, "Unexpected Classic Decks emblem")
        sheets = sorted({shape["sheet"] for shape, _, _ in layers})
        png = fields["rasterize"](pack, [(library, i) for i in sheets],
            [(dict(shape, sheet=sheets.index(shape["sheet"])), matrix, color)
             for shape, matrix, color in layers], block=6)
        data = subprocess.run(["node", "--input-type=module", "-e", """
          import sharp from 'sharp';
          import { readFileSync } from 'node:fs';
          const image = sharp(readFileSync(0));
          const key = process.argv[1];
          if (key === "upgrade-button" || key.startsWith("log-")) image.trim();
          const widths = {"close-44": 44, "log-frame": 512, "log-score": 288, "log-action": 288, "log-replay": 288};
          process.stdout.write(await image.resize(widths[key] ?? 144).webp({quality: 95}).toBuffer());
        """, key], cwd=ROOT, input=png, capture_output=True, check=True).stdout
        asset = "mode-elixir" if key in ("mode-double", "mode-triple", "mode-seven") else key
        path = "public/assets/ui/lobby/" + asset + ".webp"
        require(path not in files or files[path] == data, "Distinct art for " + key)
        files[path] = data
        index[key] = dict(library=library, clip=clip, sheets=sheets, sha256=sha256(data).hexdigest())
        if key == "audio-off":
            index[key]["frame"] = 1
        if key=="cycle-1-2":
            index[key]["fill"] = "troop_evo_cycle_diamond"
        if asset != key:
            index[key]["asset"] = asset
    files["reference/client/apk-lobby.json"] = json.dumps(index, indent=2) + "\n"
    keys = ("VICTORY", "DEFEAT", "DRAW", "BUTTON_PLAY_AGAIN", "TROPHIES", "GOLD",
            "BATTLE_LOG", "BATTLE_LOG_EMPTY_TITLE", "REPLAY")
    files["src/ui/apk-result-text.json"] = json.dumps(
        {key: labels["TID_" + key] for key in keys}, indent=2) + "\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)

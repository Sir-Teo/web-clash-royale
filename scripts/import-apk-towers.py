"""Extract enabled tower troop art and tournament stats from the pinned XAPK."""
import csv
import io
import json
import lzma
import re
import runpy
from lib.apk import ROOT, run, require


def extract(pack):
    if not pack.data_only:
        texture = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))["texture"]

    def text(path):
        data = pack.read(path)
        return lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    def read(path):
        return text("csv_logic/" + path + ".toml")

    def fields(text, section):
        block = re.search(r"^ *\[" + re.escape(section) + r"\](.*?)(?=^ *\[|\Z)", text, re.M | re.S)[1]
        return {k: v.strip().strip("'") for k, v in re.findall(r"^ *(\w+)=(.+)$", block, re.M)}

    support = read("support_cards")
    rows = csv.reader(io.StringIO(text("csv_client/texts.csv")))
    texts = {row[0]: row[1] for row in rows if len(row) > 1}
    portraits = {}
    stats = {}
    # Match the package Crown scaling rather than the mobile troop multiplier.
    crown = json.loads((ROOT / "src/game/apk-crown-settings.json").read_text())["princess"]
    for section, file, key in [
        ("King_PrincessTowers", "princesstower", "princess"),
        ("King_CannonTowers", "cannoneer", "cannoneer"),
        ("King_KnifeTowers", "dagger_duchess", "duchess"),
        ("King_ChefTowers", "chef_tower", "chef"),
    ]:
        item = fields(support, section)
        require(item["NotInUse"] == item["NotVisible"] == "false", "Tower disabled")
        source = read("characters/"+file)
        body = fields(source, "BUILDING."+item["StatCharacter"])
        shot = fields(source, ("EXT." if key=="chef" else "PROJECTILE.")+body["Projectile"])
        stats[key] = dict(name=texts[item["TID"]], description=texts[item["TID_INFO"]].replace("\\n", "\n"),
                          rarity=item["Rarity"], hp=int(body["Hitpoints"])*crown["hp"]//1400,
                          damage=int(shot["Damage"])*crown["damage"]//50, radius=int(body["CollisionRadius"])/1000,
                          range=int(body["Range"])/1000, interval=int(body["HitSpeed"])/1000,
                          windup=(int(body["HitSpeed"])-int(body.get("LoadTime", 0)))/1000,
                          sight=int(body["SightRange"])/1000, projectileSpeed=int(shot["Speed"])/60)
        if key == "duchess":
            stats[key].update(charges=int(re.search(r"MaxChargeCount=(\d+)", source)[1]),
                              recharge=int(re.search(r"RechargeTime=(\d+)", source)[1])/1000)
        if key == "chef":
            for attr in ("StartCookingDelay","ContributionNeeded","ContributionBaseline","ContributionIdle",
                         "MinCurrentHpPercentageThreshold","PancakeThrowDelay","PancakeThrowDuration"):
                stats[key][attr] = int(re.search(r"\b"+attr+r"=(\d+)", source)[1])
        if not pack.data_only:
            portraits["public/assets/ui/cards/portrait-tower-"+key+".webp"] = texture(pack.read(item["HighresImage"]+".sctx"),4)[0]
    require(all(stats["princess"][k] == v for k,v in crown.items()),"Tower Princess settings changed")
    portraits["src/game/apk-towers.json"] = json.dumps(stats,indent=2)+"\n"
    return portraits


if __name__ == "__main__":
    run(extract, __doc__)

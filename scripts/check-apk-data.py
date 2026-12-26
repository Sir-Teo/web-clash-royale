"""Compare tracked data with a pinned XAPK or asset split without writing files."""
import argparse
import runpy
import sys
from pathlib import Path
from zipfile import BadZipFile
from lib.apk import ROOT, VERSION, open_assets, require

GROUPS = ("battle", "roster", "heroes", "evolutions", "towers", "collection",
          "progression", "training", "card-effects", "mounted", "area-spells",
          "interactions", "drafts")


def check(package):
    seen = set()
    stale = []
    with open_assets(package, data_only=True) as pack:
        for group in GROUPS:
            script = ROOT / "scripts" / f"import-apk-{group}.py"
            outputs = runpy.run_path(str(script))["extract"](pack)
            require(outputs, f"No data generated for {group}")
            for name, payload in outputs.items():
                file = ROOT / name
                require(file.suffix in (".json", ".ts") and file.resolve().is_relative_to(ROOT),
                        f"Unexpected data file {name}")
                require(name not in seen, f"Duplicate entry {name}")
                seen.add(name)
                expected = payload.encode() if isinstance(payload, str) else payload
                if not file.is_file() or file.read_bytes() != expected:
                    stale.append(name)
            print(f"{group} · {len(outputs)} checked")
    if stale:
        print("Missing or stale files", *stale, sep="\n  ", file=sys.stderr)
        return 1
    print(f"Verified {len(seen)} files against package {VERSION}")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    try:
        sys.exit(check(parser.parse_args().package))
    except (BadZipFile, OSError, KeyError, ValueError) as error:
        parser.error(str(error))

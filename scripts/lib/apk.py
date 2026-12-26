"""Shared, pinned asset reader for the local package importers."""
import argparse
from contextlib import contextmanager
from hashlib import sha1, sha256
import json
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
SPLIT = "install_time_asset_pack.apk"
VERSION = "17.456.261206"
FINGERPRINT = "d932955e24f2f9693abddc7864c2a4ebe5b932c47b0335982f11b95ad76b1e69"


def require(condition, message):
    if not condition:
        raise ValueError(message)


class Assets:
    def __init__(self, pack, *, data_only=False):
        self.data_only = data_only
        self.pack = pack
        require("assets/version.number" in pack.namelist(),
                f"Supply the full XAPK or {SPLIT}. The base APK lacks battle data.")
        version_file = pack.read("assets/version.number").decode()
        parts = []
        for key in ("major", "minor", "patch"):
            match = re.search(rf"^{key}=(\d+)\s*$", version_file, re.M)
            require(match, f"Missing or invalid version number for {key}")
            parts.append(match[1])
        version = ".".join(parts)
        require(version == VERSION, f"Expected {VERSION}, got {version}")
        fingerprint = pack.read("assets/fingerprint.json")
        require(sha256(fingerprint).hexdigest() == FINGERPRINT, "Unexpected build fingerprint")
        self.hashes = {e["file"]: e["sha"] for e in json.loads(fingerprint)["files"]}

    def read(self, path, limit=16 << 20):
        if self.data_only:
            require(path.endswith((".csv", ".toml")), f"Expected a data table, got {path}")
        info = self.pack.getinfo("assets/" + path)
        require(info.file_size < limit, f"Unexpected asset size: {path}")
        raw = self.pack.read(info)
        require(sha1(raw).hexdigest() == self.hashes[path], f"Bad fingerprint: {path}")
        return raw


@contextmanager
def open_assets(package, *, data_only=False):
    with ZipFile(package) as archive:
        if SPLIT in archive.namelist():
            with archive.open(SPLIT) as stream, ZipFile(stream) as pack:
                yield Assets(pack, data_only=data_only)
        else:
            yield Assets(archive, data_only=data_only)


def run(extract, description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("package", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    with open_assets(args.package) as pack:
        output = extract(pack)
    for file, payload in output.items():
        if isinstance(payload, str):
            payload = payload.encode()
        if args.check:
            require((ROOT / file).read_bytes() == payload, "Stale " + file)
        else:
            (ROOT / file).write_bytes(payload)
        print(("Verified " if args.check else "Wrote ") + file)

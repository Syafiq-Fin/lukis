"""Build a small searchable index. Keep path data inert until its pack is used."""
from pathlib import Path
import base64
import gzip
import json
import re

ROOT = Path(__file__).resolve().parents[1]
PACK_DIR = ROOT / "assets/packs"
STYLES = ("Minimal", "Hand-drawn", "Flat", "Outline", "Retro", "3D")
CATEGORIES = ("Malaysia", "Events", "Graphics", "Stickers", "Backgrounds", "Icons")


def catalogue(uncompressed=False):
    seen = set()
    manifest, data = [], []
    for path in sorted(PACK_DIR.glob("*.json")):
        pack = json.loads(path.read_text(encoding="utf-8"))
        if (not re.fullmatch(r"[a-z0-9-]+", path.stem) or pack["id"] != path.stem
                or pack["category"] not in CATEGORIES or pack["style"] not in STYLES
                or not pack["author"] or pack["license"] not in ("MIT", "AGPL-3.0-only")):
            raise ValueError(f"Invalid pack metadata for {path.name}")
        paths = []
        for item in pack["items"]:
            key = item["id"]
            if (not re.fullmatch(r"[a-z0-9-]+", key) or key in seen
                    or not item["name"] or not item["tags"] or min(item["w"],item["h"]) <= 0
                    or item.get("style", pack["style"]) not in STYLES):
                raise ValueError(f"Invalid or duplicate item {key} in {path.name}")
            seen.add(key)
            paths.append(item.pop("body"))
        # Geometry is positional. Each block can be decoded independently.
        raw = json.dumps(paths, separators=(",", ":")).encode()
        payload = raw if uncompressed else gzip.compress(raw, mtime=0)
        b64 = base64.b64encode(payload).decode()
        data.append(f'<script type="application/octet-stream" id="pack-{path.stem}">{b64}</script>')
        manifest.append(pack)
    index = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).replace("<","\\u003c")
    return f'<script type="application/json" id="pack-index">{index}</script>' + "".join(data)

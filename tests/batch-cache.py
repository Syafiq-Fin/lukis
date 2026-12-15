"""Exercise stale output recovery and cache isolation on the release CLI."""
import csv
import json
import os
from pathlib import Path
import subprocess
import tempfile


def snapshot(folder):
    return {p.name: p.read_bytes() for p in folder.iterdir()}


def stamps(folder):
    return {p.name: p.stat().st_mtime_ns for p in folder.iterdir()}


with tempfile.TemporaryDirectory() as d, Path("fixtures/products.csv").open() as f:
    rows = list(csv.DictReader(f))[:2]
    csvpath = Path(d) / "test.csv"
    folder = Path(d) / "designs"
    index = folder / ".lukis-cache-v1"

    def run(expected, products=rows, threads=4):
        with csvpath.open("w", newline="") as out:
            writer = csv.DictWriter(out, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(products)
        proc = subprocess.run(["target/release/lukis", "batch", csvpath, folder],
                              capture_output=True, text=True, timeout=30,
                              env=dict(os.environ, LUKIS_RENDER_THREADS=str(threads)))
        if expected is None:
            assert proc.returncode == 1 and proc.stderr.startswith("lukis:"), proc
        else:
            assert proc.returncode == 0 and f"12 designs, {expected} rendered," in proc.stdout, proc

    run(12, threads=1)
    original = snapshot(folder)
    assert len(original) == 37 and index.is_file()
    before = stamps(folder)
    run(0, list(reversed(rows)))
    assert stamps(folder) == before
    first, second = [r["sku"] for r in rows]
    target = folder / f"{first}-en-square.png"
    target.write_bytes(original[f"{second}-en-square.png"])  # valid PNG, same size, wrong content
    (folder / f"{first}-ms-story.svg").write_text("x")
    (folder / f"{second}-ms-portrait.json").unlink()
    run(3)
    assert snapshot(folder) == original
    for damage in (None, b"{", json.dumps(dict(json.loads(index.read_bytes()), renderer="old")).encode()):
        if damage is None:
            index.unlink()
        else:
            index.write_bytes(damage)
        run(12)
        assert snapshot(folder) == original
    run(0)
    before = stamps(folder)
    run(None, threads=0)
    run(None, threads=5)
    run(None, [dict(rows[0], price_myr="100.00"), dict(rows[1], name_ms="🧊")])
    assert stamps(folder) == before
    if os.name == "posix":
        for path in (target, index):
            outside = Path(d) / "unrelated"
            outside.write_bytes(b"untouched")
            path.unlink()
            path.symlink_to(outside)
            run(None)
            assert outside.read_bytes() == b"untouched" and path.is_symlink()
            path.unlink()
            path.write_bytes(original[path.name])
    run(0)
    assert snapshot(folder) == original
print("Cache hits, reordering, recovery, preflight, symlinks and worker limits passed.")

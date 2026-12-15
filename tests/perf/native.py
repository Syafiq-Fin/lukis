"""Run from the project root with <directory> containing {baseline,candidate}/lukis."""
import csv
import hashlib
import json
import os
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile
import time

base = Path(sys.argv[1]).resolve()
csvfile = Path("fixtures/products.csv")
with csvfile.open() as f:
    rows = list(csv.DictReader(f))
assert len(rows) == 30
item, = [row for row in rows if row["sku"] == "K17"]
assert item["price_myr"] == "12.90"
item["price_myr"] = "10.90"
runs = []
references = {}
proof = {"fixture_sha256": hashlib.sha256(csvfile.read_bytes()).hexdigest(), "runs": runs}


def bench(version, trial, csvpath, out, expected, label):
    timings = out.parent / "times"
    args = ["/usr/bin/time", "-f", "%U %S %M", "-o", timings,
            base / version / "lukis", "batch", csvpath, out]
    started = time.perf_counter()
    result = subprocess.run(args, capture_output=True, check=True, text=True)
    elapsed = time.perf_counter() - started
    u, s, rss = map(float, timings.read_text().split())
    assert f"30 products, 180 designs, {expected} rendered, {180-expected} unchanged" in result.stdout, result.stdout
    measurement = dict(version=version, trial=trial, label=label, seconds=round(elapsed, 5),
                       cpu_s=round(u+s, 2), max_mib=round(rss/1024, 2), load1=os.getloadavg()[0])
    runs.append(measurement)
    print(version, trial, label, measurement["seconds"], "s", measurement["max_mib"], "MiB", flush=True)
    files = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(out.iterdir())
             if p.name != ".lukis-cache-v1"}
    assert len(files) == 540 and all(sum(n.endswith("." + ext) for n in files) == 180 for ext in ["png", "svg", "json"])
    group = "K17" if label == "K17" else "fresh"
    assert references.setdefault(group, files) == files, (version, trial, label, "content mismatch")
    proof[group + "_sha256"] = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
    return files


for trial in range(1, 4):
    order = ["baseline", "candidate"]
    for version in order if trial % 2 else reversed(order):
        with tempfile.TemporaryDirectory(dir=base) as d:
            folder = Path(d)
            out, price = folder / "designs", folder / "change.csv"
            with price.open("w", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=rows[0].keys())
                writer.writeheader()
                writer.writerows(rows)
            original = bench(version, trial, csvfile, out, 180, "fresh")
            proof["bytes"] = sum((out / name).stat().st_size for name in original)
            bench(version, trial, csvfile, out, 0, "unchanged")
            revised = bench(version, trial, price, out, 6, "K17")
            changes = [name for name in original if revised[name] != original[name]]
            assert len(changes) == 18 and all(n.startswith("K17-") for n in changes), changes
            proof.update(files_matched=len(original), changed_files=len(changes))
    (base / "native.json").write_text(json.dumps(proof, indent=2))
for label in ("fresh", "unchanged", "K17"):
    for version in order:
        print(label, version, statistics.median(r["seconds"] for r in runs
                                                if r["label"] == label and r["version"] == version))

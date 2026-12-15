"""Compare thread limits using the same fixture and fresh output directories."""
from pathlib import Path
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time

base = Path(sys.argv[1]).resolve()
reference = json.loads((base / "native.json").read_text())["fresh_sha256"]
runs = []
for trial in range(1, 4):
    for n in ([1, 2] if trial % 2 else [2, 1]):
        with tempfile.TemporaryDirectory(dir=base) as d:
            out = Path(d) / "designs"
            timings = Path(d) / "times"
            env = dict(os.environ, LUKIS_RENDER_THREADS=str(n))
            args = ["/usr/bin/time", "-f", "%U %S %M", "-o", timings,
                    base / "candidate" / "lukis", "batch", "fixtures/products.csv", out]
            started = time.perf_counter()
            subprocess.run(args, check=True, env=env, stdout=subprocess.DEVNULL)
            elapsed = time.perf_counter() - started
            u, s, rss = map(float, timings.read_text().split())
            hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in out.iterdir()
                      if p.name != ".lukis-cache-v1"}
            assert hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest() == reference
            runs.append(dict(trial=trial, threads=n, seconds=round(elapsed, 5),
                             cpu_s=round(u+s, 2), max_mib=round(rss/1024, 2)))
            print(runs[-1], flush=True)
(base / "threads.json").write_text(json.dumps(runs, indent=2))

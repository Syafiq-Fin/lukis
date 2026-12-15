"""Verify the browser archives and summarize the three paired runs."""
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import sys
from zipfile import ZipFile

root = Path(sys.argv[1])
versions = ["baseline", "candidate"]


def read(path):
    return json.loads((root / path).read_text())


def digest(path):
    return sha256((root / path).read_bytes()).hexdigest()


native = read("native.json")
results = {"native": native, "limits": read("threads.json"), "archives": {}, "runs": {}, "summary": {}}
for ext in ["png", "svg"]:
    paths = [root / v / (ext + ".zip") for v in versions]
    with ZipFile(paths[0]) as old, ZipFile(paths[1]) as new:
        names = old.namelist()
        assert len(names) == len(set(names)) == 180 and names == new.namelist()
        assert all(n.endswith("." + ext) and old.read(n) == new.read(n) for n in names)
    hashes = [sha256(p.read_bytes()).hexdigest() for p in paths]
    results["archives"][ext] = dict(files_matched=len(names), zip_sha256=dict(zip(versions, hashes)))

for v in versions:
    browser = [read(f"{v}/browser-{trial}.json") for trial in range(1, 4)]
    mcp = [read(f"{v}/mcp-{trial}.json") for trial in range(1, 4)]
    results["runs"][v] = dict(browser=browser, mcp=mcp,
                              editor_sha256=digest(f"{v}/editor.html"), cli_sha256=digest(f"{v}/lukis"))
    stats = {}
    for label in ["fresh", "unchanged", "K17"]:
        data = [r for r in native["runs"] if r["version"] == v and r["label"] == label]
        assert len(data) == 3
        stats[label] = {field: median(r[field] for r in data) for field in ["seconds", "cpu_s", "max_mib"]}
    for field in ["wasm_render", "drag_event", "csv_6_edit", "inspect", "preview"]:
        runs = mcp if field in ["inspect", "preview"] else browser
        stats[field] = {key: median(r[field][key] for r in runs) for key in ["median_ms", "p95_ms"]}
    stats["wasm_generate_180_ms"] = round(median(median(r["wasm_generate_180"]) for r in browser), 3)
    for field in ["zip_png", "zip_svg"]:
        assert all(r[field]["designs"] == 180 for r in browser)
        if v == "candidate":
            assert all(r[field]["workers"] >= 1 for r in browser)
        stats[field] = dict(ms=median(r[field]["ms"] for r in browser),
                            max_interval_ms=median(r[field]["timer_interval"]["max_ms"] for r in browser),
                            intervals_over_50ms=median(r[field]["over_50ms"] for r in browser))
    results["summary"][v] = stats
results["method"] = [
    "Each summary number is the median of three per-run values. Native fresh uses an empty output directory.",
    "The next two jobs repeat unchanged and then change K17 from RM 12.90 to RM 10.90. All 540 output files compared by SHA-256.",
    "Browser timings exclude startup and network. One drag sample covers synchronous event handling, excluding paint.",
    "ZIP downloads follow a title move and K17 edit. CRC verified on every trial. Payloads compared on the first trial.",
    "The 16 ms main-thread sampling timer measures scheduling delay during export. Reported maximum is the median of three maxima.",
    "MCP round trips use a running local stdio process with three warmups and 30 samples per method. No model calls."
]
(root / "comparison.json").write_text(json.dumps(results, indent=2) + "\n")
print(json.dumps(results["summary"], indent=2))

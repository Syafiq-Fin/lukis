# Paired performance tests

Use the same Linux host, checkout settings and compiler for both release builds. Start from the repository root. Install GNU time at `/usr/bin/time`, Python 3.10+ and Node.js 22+. Install Playwright with `npm install --no-save playwright` and its browser with `npx playwright install chromium`. Build the before and after revisions separately with `cargo build --release --locked` and `python3 build.py`. Copy each pair of `target/release/lukis` and `dist/Lukis.html` to `proof/speed/{baseline,candidate}/` under the names `lukis` and `editor.html`. Use a filesystem that allows executing the CLI. Keep the same products.csv and default design fixture in both versions.

```sh
unset LUKIS_RENDER_THREADS
python3 tests/perf/native.py proof/speed
python3 tests/perf/threads.py proof/speed
for i in 1 2 3; do
    for build in baseline candidate; do
        python3 tests/perf/mcp.py "proof/speed/$build" "$i"
    done
done
bash tests/perf/run-browser.sh proof/speed
python3 tests/perf/compare.py proof/speed
```

Native and browser tests alternate build order. Native tests time the whole batch process, including reads, integrity checks and writes. Each run verifies all 540 outputs against the first baseline, then checks that exactly six designs change with the K17 edit. The thread tests repeat fresh renders with lower limits. All timing excludes the independent output comparisons.

The browser runs offline at 1440 × 954. It samples WASM rendering, drags the Malay story title, reimports the K17 price and downloads two full ZIPs after editing. Drag samples measure the synchronous handler and exclude paint. The timer spans the export and samples every 16 ms to detect event loop stalls. Inspect the worst gap and the count above 50 ms together. Archive CRCs are checked each run. The first pair of ZIPs is retained for byte comparisons.

`comparison.json` includes per-run stats, binary and archive fingerprints, and medians. Use a quiet machine when possible. These are single-user timings for the bundled template campaign. Device speed, images and other workloads affect the results.

## Editor smoothness

Use the same two builds and folder layout as above. For these measurements the baseline should include the first round of performance changes, including background exports and the in-place drag preview. Run the following tests serially for each comparison.

```sh
node tests/perf/startup.cjs proof/speed
node tests/perf/edits.cjs proof/speed
node tests/perf/camera.cjs proof/speed
bash tests/perf/run-browser.sh proof/speed
```

- `startup.json` records file size and time to the first usable SVG after the loader finishes, using a new browser context on each run.
- `edits.json` measures nine drag releases, undo and redo actions per run, after warmup. The photo workload inserts the first library photo as a PNG with its original in the scene and moves it by one design pixel. The test checks the exact position and image data after undo and redo. These are synchronous handler times and exclude paint and asynchronous storage writes.
- `camera.json` records 32 pan and 32 zoom frames per run. All 180 designs are on screen. Each test verifies background previews and checks placement across seven zoom levels. Frame intervals come from animation callbacks in headless Chromium. Physical device refresh and input latency can differ.
- `browser-*.json` includes repeated CSV price changes, single SVG rendering and full ZIP export times. See the download tests above.

The editor keeps recent layer edits as page records with shared immutable image strings. Imports that retain the same ordered SKUs record the changed rows and variants. Other operations, including switching projects, still use full checkpoints. Undo retains up to 50 steps, with an additional size limit on history.

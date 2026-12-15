// Run from the project root with e.g. node tests/perf/camera.cjs proof/fluid.
// Expects <root>/{baseline,candidate}/editor.html. Timings in milliseconds.
// Frame intervals measure requestAnimationFrame cadence in headless Chromium.
const fs = require('fs'),
  { pathToFileURL } = require('url'),
  { resolve } = require('path'),
  assert = require('assert/strict'),
  { chromium } = require('playwright');
const dir = resolve(process.argv[2] || 'proof/fluid');
function stats(samples) {
  let x = samples.slice().sort((a, b) => a - b),
    q = (f) => +x[Math.ceil(f * x.length) - 1].toFixed(2);
  return {
    n: x.length,
    median: q(0.5),
    p95: q(0.95),
    max: q(1),
    over33: x.filter((n) => n > 33.5).length,
  };
}
async function run(browser, probe, trial) {
  const variant = probe ? 'candidate' : 'baseline';
  const p = await browser.newPage({
      viewport: { width: 1440, height: 954 },
      acceptDownloads: true,
    }),
    errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(17000);
  const c = await p.context().newCDPSession(p);
  await c.send('Performance.enable');
  const count = async () =>
    Object.fromEntries(
      (await c.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]),
    );
  // Capture the actual generated blobs. A file:// editor may prohibit blob fetches.
  await p.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL);
    window.cameraBlobs = new Map();
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      if (blob.type === 'image/svg+xml') window.cameraBlobs.set(url, blob);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      window.cameraBlobs.delete(url);
      revoke(url);
    };
  });
  await p.goto(pathToFileURL(resolve(dir, variant, 'editor.html')).href);
  await p.waitForSelector('#poster svg');
  await p.waitForFunction(() => !document.querySelector('#boot'));
  const data = { trial, variant };
  await p.evaluate(() => go('K17-ms-story'));
  data.first = await p.evaluate(async () => {
    const start = performance.now();
    overview();
    const sync = performance.now() - start;
    while (
      [...nearby.values()].some((x) => !x.lastChild.getAttribute('src') || !x.lastChild.complete)
    ) {
      if (performance.now() - start > 30000) throw Error('Timed out loading thumbnails');
      await new Promise(requestAnimationFrame);
    }
    return {
      sync: +sync.toFixed(1),
      ready: +(performance.now() - start).toFixed(1),
      boards: nearby.size + 1,
    };
  });
  assert.equal(data.first.boards, 180);
  // Ensure each image decoded and each blob matches the Rust renderer for that page.
  // Keep this out of the timed work.
  data.thumbnails = await p.evaluate(async () => {
    const urls = new Set();
    for (const [id, button] of nearby) {
      const img = button.lastChild,
        tile = boardMap.get(id);
      if (img.naturalWidth !== 1080 || img.naturalHeight !== tile.h || urls.has(img.src))
        throw Error('Invalid preview size or duplicate URL for ' + id);
      const raw = await window.cameraBlobs.get(img.src).text();
      if (raw !== render(design(tile.p, tile.lang, tile.size))) throw Error('Stale preview ' + id);
      urls.add(img.src);
    }
    await new Promise(requestAnimationFrame);
    return urls.size;
  });
  assert.equal(data.thumbnails, 179);

  for (const mode of ['pan', 'zoom']) {
    const before = await count();
    const raw = await p.evaluate(async (mode) => {
      const sync = [],
        frames = [],
        tiles = [];
      const startX = cam.x,
        startY = cam.y,
        startZ = cam.z;
      let last = 0;
      for (let i = 0; i <= 32; i++) {
        await new Promise(requestAnimationFrame);
        const begin = performance.now();
        if (last) frames.push(begin - last);
        last = begin;
        if (i === 32) break;
        const k = Math.sin(((i + 1) * Math.PI) / 16);
        if (mode === 'zoom') zoomAt((startZ * (1 + 0.095 * k)) / cam.z);
        else {
          cam.x = startX + (16 * k) / startZ;
          cam.y = startY + (12 * k) / startZ;
          camera();
        }
        sync.push(performance.now() - begin);
        tiles.push(nearby.size);
      }
      return { sync, frames, min: Math.min(...tiles) };
    }, mode);
    const after = await count();
    data[mode] = {
      work: stats(raw.sync),
      frame: stats(raw.frames),
      minTiles: raw.min,
      layouts: after.LayoutCount - before.LayoutCount,
      style: after.RecalcStyleCount - before.RecalcStyleCount,
    };
    assert.equal(data[mode].minTiles, 179, mode);
  }
  data.geometry = await p.evaluate(() => {
    let max = 0,
      seen = 0;
    const z = cam.z;
    for (const fraction of [1, 1.1, 0.5, 1.9, 0.8, 0.5 / z, 1]) {
      zoomAt((z * fraction) / cam.z);
      const viewBox = view.getBoundingClientRect();
      for (const [id, el] of nearby) {
        const b = boardMap.get(id),
          r = el.getBoundingClientRect();
        const posX = viewBox.left + view.clientWidth / 2 + (b.x - cam.x) * cam.z,
          posY = viewBox.top + view.clientHeight / 2 + (b.y - cam.y) * cam.z;
        max = Math.max(
          max,
          Math.abs(posX - r.left),
          Math.abs(posY - r.top),
          Math.abs(1080 * cam.z - r.width),
          Math.abs(b.h * cam.z - r.height),
        );
        seen++;
      }
    }
    return { maxErrorPx: +max.toFixed(4), boardsChecked: seen };
  });
  assert(data.geometry.boardsChecked >= 179 * 2);
  assert(data.geometry.maxErrorPx < 0.25, JSON.stringify(data.geometry));
  assert.deepEqual(errs, []);
  await p.close();
  console.log(JSON.stringify(data));
  return data;
}
(async () => {
  const b = await chromium.launch();
  const out = [];
  try {
    for (let n = 1; n <= 3; n++) {
      for (const mode of n === 2 ? [true, false] : [false, true]) {
        out.push(await run(b, mode, n));
        fs.writeFileSync(dir + '/camera.json', JSON.stringify(out, null, 2));
      }
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

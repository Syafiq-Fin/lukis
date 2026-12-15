// Run from the repository root with a directory of baseline/candidate editor.html files.
const { chromium } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const base = path.resolve(process.argv[2]);
const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    n: sorted.length,
    median_ms: +sorted[Math.floor(sorted.length / 2)].toFixed(2),
    p95_ms: +sorted[Math.ceil(0.95 * sorted.length) - 1].toFixed(2),
    values: values.map((t) => +t.toFixed(2)),
  };
};
async function measure(browser, version, trial) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 954 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(base, version, 'editor.html')).href);
  await page.waitForFunction(
    () => !document.querySelector('#boot') && !!document.querySelector('#poster svg'),
  );
  await page.evaluate(() => {
    go('K17-ms-story');
    pick('title');
    window.releases = [];
    let start;
    window.addEventListener('pointerup', () => (start = performance.now()), true);
    window.addEventListener('pointerup', () => window.releases.push(performance.now() - start));
  });
  await page.keyboard.down('Alt');
  for (let i = 0; i < 10; i++) {
    const r = await page.locator('.target[data-id="title"]').boundingBox();
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (i % 2 ? -17 : 17), y + (i % 2 ? -12 : 12), { steps: 4 });
    await page.mouse.up();
  }
  await page.keyboard.up('Alt');
  const result = await page.evaluate(async () => {
    if (releases.length !== 10 || undo.length < 10) throw Error('Drag did not commit');
    const samples = {
      release: releases.slice(1),
      undo: [],
      redo: [],
      photo_move: [],
      photo_undo: [],
      photo_redo: [],
    };
    async function time(name, action, record) {
      const start = performance.now();
      action();
      if (record) samples[name].push(performance.now() - start);
      if ($('modal').open) throw Error($('modal').innerText.slice(0, 160));
      await new Promise(requestAnimationFrame);
    }
    for (let i = 0; i < 11; i++) {
      const before = JSON.stringify(design());
      await time('undo', () => historyStep(undo, redo), i >= 2);
      if (JSON.stringify(design()) === before) throw Error('Undo did not change page');
      await time('redo', () => historyStep(redo, undo), i >= 2);
      if (JSON.stringify(design()) !== before) throw Error('Redo changed page');
    }
    // Use an actual bundled photo, expanded to a PNG as it is on the canvas.
    const img = new Image();
    img.src = PHOTOS[0].src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 550;
    c.height = Math.round((img.height / img.width) * 550);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL();
    changeLayer((_, s) =>
      Object.assign(
        s.layers.find((l) => l.id === 'art'),
        { kind: 'image', text: png, original: png },
      ),
    );
    const chars = serializeProject().length;
    if ($('modal').open || design().layers.find((l) => l.id === 'art').text !== png)
      throw Error('Could not prepare photo test');
    const art = () => design().layers.find((l) => l.id === 'art');
    for (let i = 0; i < 11; i++) {
      if (selected !== 'art') pick('art');
      const x = art().x;
      await time('photo_move', () => changeLayer((a) => (a.x += 1), 'move'), i >= 2);
      if (art().x !== x + 1) throw Error('Move');
      await time('photo_undo', () => historyStep(undo, redo), i >= 2);
      if (art().x !== x) throw Error('Undo');
      await time('photo_redo', () => historyStep(redo, undo), i >= 2);
      if (art().x !== x + 1 || art().text !== png) throw Error('Redo');
    }
    if (typeof draftSequence !== 'undefined')
      while (draftPending || draftWriting) await new Promise((r) => setTimeout(r, 5));
    return { samples, chars, png: png.length };
  });
  assert.deepEqual(errors, []);
  await page.close();
  return {
    version,
    trial,
    project_chars: result.chars,
    png_chars: result.png,
    ...Object.fromEntries(
      Object.entries(result.samples).map(([name, list]) => [name, stats(list)]),
    ),
  };
}
(async () => {
  const browser = await chromium.launch();
  const runs = [];
  try {
    for (let i = 1; i <= 3; i++)
      for (const version of i === 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
        const r = await measure(browser, version, i);
        runs.push(r);
        console.log(
          version,
          i,
          ...Object.values(r)
            .filter((v) => v?.n)
            .map((v) => v.median_ms),
        );
        fs.writeFileSync(path.join(base, 'edits.json'), JSON.stringify(runs, null, 2));
      }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

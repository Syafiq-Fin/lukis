// Run after python3 build.py. Verify in-place previews against the committed Rust output.
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 954 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(pathToFileURL(resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    await p.click('#more');
    const z = await p.evaluate(() => {
      const layers = changeScene().layers;
      layers.find((l) => l.id === 'title').rotation = 13;
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      c.getContext('2d').fillRect(0, 0, 16, 32);
      const png = c.toDataURL();
      Object.assign(
        layers.find((l) => l.id === 'art'),
        {
          kind: 'image',
          text: png,
          original: png,
          adjustments: { crop: '1:1' },
          x: 350,
          y: 535,
          w: 240,
          h: 240,
        },
      );
      pick('title');
      pick('art', false, true);
      return cam.z;
    });
    const getState = () => p.evaluate(() => ({ layers: design().layers, steps: undo.length }));
    const begin = async (selector, dx, dy) => {
      const rect = await p.locator(selector).boundingBox();
      const x = rect.x + rect.width / 2,
        y = rect.y + rect.height / 2;
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y + dy, { steps: 6 });
    };
    const before = await getState();
    const image = '.target[data-id="art"]';
    await p.evaluate(() => {
      window.preview = {
        image: $('poster').querySelector('image'),
        title: $('poster').querySelector('[data-layer="title"]'),
        price: $('poster').querySelector('[data-layer="price"]'),
      };
    });
    await p.keyboard.down('Alt');
    await begin(image, 44, 22);
    const expected = structuredClone(before);
    for (const l of expected.layers.filter((a) => ['title', 'art'].includes(a.id))) {
      l.x += Math.round(44 / z);
      l.y += Math.round(22 / z);
    }
    expected.steps++;
    assert.deepEqual(
      await getState(),
      before,
      'pointer moves leave history and document untouched',
    );
    const inspect = () =>
      p.evaluate(() =>
        ['title', 'art', 'price'].map((id) => {
          const g = $('poster').querySelector('[data-layer="' + id + '"]');
          const ts = g.transform.baseVal;
          const m = ts.getItem(0).matrix;
          const hit = $('hit').querySelector('[data-id="' + id + '"]');
          return [
            id,
            m.e,
            m.f,
            ts.numberOfItems === 2 ? ts.getItem(1).angle : 0,
            Math.round(parseFloat(hit.style.left) * 10.8),
            Math.round((parseFloat(hit.style.top) * SIZES[size]) / 100),
          ];
        }),
      );
    assert(
      await p.evaluate(() => Object.values(window.preview).every((node) => node.isConnected)),
      'no layer replacements while translating',
    );
    assert(
      await p.evaluate(() => {
        const r = $('desk').getBoundingClientRect();
        const label = $('measure');
        const original = [label.textContent, label.style.transform];
        for (const x of [r.left, r.right]) {
          measureAt({ clientX: x, clientY: r.bottom }, 'X 1000   Y 1000', r);
          const box = label.getBoundingClientRect();
          if (
            !label.style.transform ||
            box.left < r.left ||
            box.right > r.right ||
            box.bottom > r.bottom
          )
            return false;
        }
        [label.textContent, label.style.transform] = original;
        return true;
      }),
      'coordinate label stays within the canvas',
    );
    const preview = await inspect();
    for (const [id, ...coords] of preview) {
      const { x, y, rotation } = expected.layers.find((a) => a.id === id);
      assert.deepEqual(coords, [x, y, rotation, x, y], id + ' geometry and hit target');
    }
    await p.mouse.up();
    await p.keyboard.up('Alt');
    assert.deepEqual(await inspect(), preview, 'committed SVG matches preview');
    assert.deepEqual(await getState(), expected, 'one transaction, crop preserved');
    await p.click('#undo');
    assert.deepEqual(await getState(), before, 'one undo restores all moved layers');

    // The image centre starts at x=470. The board's x=540 centre should attract it.
    for (const cancel of ['Escape', 'pointercancel']) {
      await begin(image, Math.round(66 * z), 0);
      assert.equal(await p.locator('#guides .x').count(), 1);
      assert.equal((await inspect())[1][1], 420, 'snapped preview');
      if (cancel === 'Escape') await p.keyboard.press('Escape');
      else await p.dispatchEvent(image, 'pointercancel');
      await p.mouse.up();
      assert.equal((await inspect())[1][1], 350, cancel + ' restores position');
      assert.equal(await p.locator('#guides .x').count(), 0);
      assert.deepEqual(await getState(), before);
    }
    await p.evaluate(() => pick('art'));
    await begin('.handle', 24, 24);
    await p.mouse.up();
    assert(await p.evaluate(() => layer().w > 240));
    await begin('.turn', 32, 10);
    await p.mouse.up();
    assert(await p.evaluate(() => layer().rotation !== 0));
    assert.deepEqual(errors, []);
    console.log(
      'Drag previews, zoom, selection, crop, snapping, undo, cancellation, resize and rotation passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Exercise the offline editor as a user, including its file chooser and drop zone.
// Run with node tests/uploads.cjs after python3 build.py.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href;
const mark =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><g transform="translate(2 2)"><rect width="34" height="36" fill="#104fad"/><circle cx="58" cy="18" r="16" fill="#ef675c"/></g></svg>';
const svg = (name = 'Kopi 🌺.svg', content = mark) => ({
  name,
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(content),
});
const errors = [];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 920 },
    acceptDownloads: true,
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.setDefaultTimeout(20000);
  fs.mkdirSync('proof/uploads', { recursive: true });
  const wait = () => page.waitForFunction(() => !importingArtwork);
  const upload = async (files, target = '#image') => {
    await page.setInputFiles(target, files);
    await wait();
  };
  const drop = async (names) => {
    await page.evaluate(
      ([names, source]) => {
        const input = new DataTransfer();
        for (const name of names)
          input.items.add(new File([source], name, { type: 'image/svg+xml' }));
        $('viewport').dispatchEvent(
          new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: input }),
        );
      },
      [names, mark],
    );
    await wait();
  };
  const state = () =>
    page.evaluate(() => ({
      layers: design().layers.map((l) => ({
        id: l.id,
        label: l.label,
        kind: l.kind,
        x: l.x,
        y: l.y,
        w: l.w,
        h: l.h,
      })),
      count: selection.size,
      history: undo.length,
      error: $('modal').open ? $('modal').innerText : '',
    }));
  const shot = async (name) => {
    await page.mouse.move(0, 0);
    await page.screenshot({ path: 'proof/uploads/' + name + '.png', animations: 'disabled' });
  };
  const blank = async () => {
    await page.click('#project');
    await page.click('#new');
    await page.waitForFunction(() => design().layers.length === 0);
  };
  try {
    await page.goto(url);
    await page.waitForSelector('#poster svg');
    await blank();
    assert.equal(
      await page
        .locator('#image')
        .evaluate((el) => el.multiple && el.accept.includes('image/svg+xml')),
      true,
    );
    const png = {
      name: 'Lime.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        await page.evaluate(() => {
          const c = document.createElement('canvas');
          c.width = c.height = 6;
          const context = c.getContext('2d');
          context.fillStyle = '#9de1ca';
          context.fillRect(0, 0, 6, 6);
          return c.toDataURL().split(',')[1];
        }),
        'base64',
      ),
    };
    const before = (await state()).history;
    await upload([svg(), png, svg('Star.svg')]);
    let info = await state();
    assert.equal(info.error, '');
    assert.equal(info.count, 3);
    assert.equal(info.history, before + 1);
    assert.deepEqual(
      info.layers.map((l) => l.label),
      ['Kopi 🌺', 'Lime', 'Star'],
    );
    assert.deepEqual(
      info.layers.map((l) => l.kind),
      ['vector', 'image', 'vector'],
    );
    assert.equal(info.layers[0].w / info.layers[0].h, 2);
    assert.equal(await page.inputValue('#image'), '');
    await page.click('#exportArtwork');
    assert.equal(await page.inputValue('#scope'), 'layers');
    await page.click('#close');
    await page.click('#undo');
    assert.equal((await state()).layers.length, 0);
    await page.click('#redo');
    assert.deepEqual((await state()).layers, info.layers);
    await page.click('#undo');

    // Verify mixed raster types, including the browser's JPEG and WebP decoders.
    const others = await page.evaluate(() =>
      ['image/jpeg', 'image/webp'].map((type) => {
        const canvas = document.createElement('canvas');
        canvas.width = 9;
        canvas.height = 4;
        const context = canvas.getContext('2d');
        context.fillStyle = '#fa9725';
        context.fillRect(0, 0, 9, 4);
        return canvas.toDataURL(type).split(',')[1];
      }),
    );
    await upload(
      others.map((encoded, i) => ({
        name: i ? 'Orange.webp' : 'Orange.jpg',
        mimeType: i ? 'image/webp' : 'image/jpeg',
        buffer: Buffer.from(encoded, 'base64'),
      })),
    );
    info = await state();
    assert.deepEqual(
      info.layers.map((l) => l.kind),
      ['image', 'image'],
    );
    assert.equal(info.count, 2);
    await page.click('#undo');

    const paint =
      '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="32"><defs><linearGradient id="heat"><stop offset="0" stop-color="#003344"/><stop offset="1" stop-color="#ffaa00"/></linearGradient></defs><rect width="90" height="32" fill="url(#heat)"/></svg>';
    await upload(svg('Gradient.svg', paint));
    assert.deepEqual(await page.evaluate(() => vectorColors(layer()).sort()), [
      '#003344',
      '#FFAA00',
    ]);
    await page.fill('#vectorColor0Hex', '#663399');
    await page.press('#vectorColor0Hex', 'Enter');
    assert.match(await page.locator('#poster').innerHTML(), /#663399/i);
    await page.click('#undo');
    await page.click('#undo');
    const stripes =
      '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="40">' +
      Array.from(
        { length: 14 },
        (_, i) => '<rect x="' + i * 10 + '" width="10" height="40" fill="#fe73' + (10 + i) + '"/>',
      ).join('') +
      '</svg>';
    await upload(svg('Palette.svg', stripes));
    assert.equal(await page.locator('#panel input[type=color]').count(), 12);
    await page.click('#nextColors');
    assert.equal(await page.locator('#panel input[type=color]').count(), 2);
    await page.click('#prevColors');
    await page.click('#undo');

    await upload(svg());
    await page.waitForSelector('#vectorColor0Hex');
    await shot('vector-desktop');
    assert.deepEqual(await page.evaluate(() => vectorColors(layer()).sort()), [
      '#104FAD',
      '#EF675C',
    ]);
    const hex = page.locator('#vectorColor0Hex');
    await hex.fill('#f90');
    await hex.press('Enter');
    await page.waitForFunction(() => vectorColors(layer()).includes('#FF9900'));
    assert.match(await page.locator('#poster').innerHTML(), /#ff9900/i);
    const whole = await state();
    await page.click('#ungroupVector');
    info = await state();
    assert.equal(info.error, '');
    assert.equal(info.count, 2);
    assert.equal(info.layers.length, 2);
    assert(info.layers[0].x < info.layers[1].x);
    assert(info.layers.every((l) => l.w < whole.layers[0].w));
    assert.equal(new Set(info.layers.map((l) => l.id)).size, 2);
    await page.click('#undo');
    assert.deepEqual((await state()).layers, whole.layers);
    const [save] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
    const project = fs.readFileSync(await save.path());
    await blank();
    await upload(
      { name: 'Roundtrip.lukis', mimeType: 'application/json', buffer: project },
      '#open',
    );
    await page.waitForFunction(() => design().layers[0]?.kind === 'vector');
    assert.deepEqual((await state()).layers, whole.layers);
    assert.match(await page.locator('#poster').innerHTML(), /#ff9900/i);
    await page.locator('.target').first().click();
    await page.waitForSelector('#ungroupVector');
    await upload(png, '#replaceImage');
    info = await state();
    assert.equal(info.layers[0].kind, 'image');
    assert.equal(info.layers[0].id, whole.layers[0].id);
    assert.equal(info.layers[0].w, info.layers[0].h);
    await upload(svg(), '#replaceImage');
    assert.equal((await state()).layers[0].kind, 'vector');
    await upload(svg());
    assert.equal((await state()).layers.length, 2);
    assert.equal(await page.inputValue('#image'), '');
    await blank();

    await upload([
      svg('empty.svg', ''),
      svg('bad.svg', '<svg>'),
      svg('guest.svg', mark.replace('<g ', '<g onclick="alert(0)" ')),
      svg('ok.svg'),
    ]);
    await page.waitForSelector('#importFailures');
    assert.equal(await page.locator('#importFailures li').count(), 3);
    assert.equal((await state()).layers.length, 1);
    await shot('skipped');
    await page.click('#okay');
    await page.click('#undo');
    await drop(['A.svg', 'B.svg']);
    assert.equal((await state()).count, 2);
    await page.click('#undo');
    // Delay one read so cancellation is deterministic on fast browsers.
    await page.evaluate((source) => {
      const file = new File([source], 'Slow.svg', { type: 'image/svg+xml' });
      file.text = () =>
        new Promise((resolve) => {
          window.finishArtworkRead = () => resolve(source);
        });
      importArtwork([file]);
    }, mark);
    await page.click('#cancelUpload');
    await page.evaluate(() => window.finishArtworkRead());
    await wait();
    assert.equal((await state()).layers.length, 0);

    await drop(Array.from({ length: 101 }, (_, i) => 'Badge-' + i + '.svg'));
    info = await state();
    assert.equal(info.layers.length, 100);
    assert.equal(info.count, 100);
    assert.equal(await page.locator('#importFailures li').count(), 1);
    const artboardHeight = await page.evaluate(() => SIZES[size]);
    assert(
      info.layers.every(
        (a) => a.x >= 0 && a.y >= 0 && a.x + a.w <= 1080 && a.y + a.h <= artboardHeight,
      ),
    );
    for (let i = 0; i < info.layers.length; i++) {
      const a = info.layers[i];
      for (const b of info.layers.slice(i + 1))
        assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    }
    await page.click('#okay');
    await page.click('#undo');
    assert.equal((await state()).layers.length, 0);

    await page.setViewportSize({ width: 390, height: 844 });
    await upload(svg());
    await page.click('#openRight');
    await page.waitForSelector('#vectorColor0');
    await shot('vector-mobile');
    assert(await page.locator('#panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    assert(await page.locator('#ungroupVector').evaluate((el) => el.clientHeight >= 42));
    assert.deepEqual(errors, []);
    console.log(
      'PASS uploads, vector controls, roundtrip, cancellation, 100-layer grid, mobile layout and offline processing',
    );
  } catch (error) {
    console.error(errors, await state().catch(() => null));
    await shot('failure');
    throw error;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Run with node tests/dither.cjs after building the offline editor.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');

async function checkPixels() {
  const original = design();
  const test = (value, message) => {
    if (!value) throw Error(message);
  };
  const settings = { mode: 'mono', ink: '#10372e', paper: '#ffdb8f', amount: 100, cell: 6 };
  const withEffect = { ...original, dither: settings };
  const base = exportFrame(original).svg;
  test(!base.includes('lkD'), 'Legacy page changed');
  test(exportFrame(withEffect).svg === render(withEffect), 'Opaque SVG changed');
  const layer = original.layers[0];
  test(
    exportFrame(withEffect, layer, true).svg === exportFrame(original, layer, true).svg,
    'Standalone layer retained the artboard finish',
  );
  const recovered = unpackArtwork(embedDesign(enc.encode(base), 'svg', withEffect, layer));
  test(!recovered.dither, 'Single-layer recovery received a page effect');
  for (const invalid of [
    { cell: 0 },
    { amount: 101 },
    { mode: 'unknown' },
    { ink: 'url(#x)' },
    { metadata: 'private' },
  ]) {
    let failed = false;
    try {
      render({ ...original, dither: { ...settings, ...invalid } });
    } catch {
      failed = true;
    }
    test(failed, 'Bad settings accepted');
  }
  const sample = { ...original, layers: [], bg: '#808080', dither: settings };
  async function pixels(scene, scale = 1, alpha = false) {
    const frame = exportFrame(scene, null, alpha);
    const bytes = await encodeFrame(frame, 'png', scale);
    const image = await createImageBitmap(new Blob([bytes]));
    test(
      image.width === 1080 * scale && image.height === SIZES[scene.size] * scale,
      'Wrong export size',
    );
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    image.close();
    const data = ctx.getImageData(0, 0, 48, 48).data;
    return (x, y) => [...data.slice((y * 48 + x) * 4, (y * 48 + x + 1) * 4)];
  }
  for (const scale of [1, 2]) {
    const at = await pixels(sample, scale);
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 48; x++) {
        const v = ((Math.floor(x / (6 * scale)) + Math.floor(y / (6 * scale))) % 2) * 255;
        test(at(x, y).join() === [v, v, v, 255].join(), 'Bayer pattern or 2x scale mismatch');
      }
  }
  const photo = document.createElement('canvas');
  photo.width = photo.height = 48;
  const paint = photo.getContext('2d');
  paint.fillStyle = '#808080';
  paint.fillRect(0, 0, 24, 48);
  const imgLayer = {
    ...layer,
    kind: 'image',
    x: 0,
    y: 0,
    w: 48,
    h: 48,
    text: photo.toDataURL(),
    opacity: 50,
  };
  const tinted = await pixels(
    { ...sample, layers: [imgLayer], dither: { ...settings, amount: 70 } },
    1,
    true,
  );
  test(tinted(3, 3)[3] === 128 && tinted(40, 3)[3] === 0, 'Photo alpha changed');
  test(tinted(3, 3)[0] < 45 && tinted(9, 3)[0] > 210, 'Image was not dithered');
  const duo = await pixels({ ...sample, dither: { ...settings, mode: 'duotone' } });
  test(
    duo(3, 3).join() === '16,55,46,255' && duo(9, 3).join() === '255,219,143,255',
    'Ink colours changed',
  );
  const rgb = await pixels({ ...sample, dither: { ...settings, mode: 'colour' } });
  test(rgb(3, 3)[0] === 85 && rgb(9, 3)[0] === 170, 'Colour levels changed');
  for (const fmt of ['png', 'svg', 'webp', 'jpg', 'pdf']) {
    const bytes = await encodeFrame(exportFrame(withEffect), fmt);
    test(bytes.length > 2000, fmt + ' export failed');
    if (fmt === 'png' || fmt === 'svg') {
      const back = unpackArtwork(embedDesign(bytes, fmt, withEffect));
      test(versionEqual(back.dither, settings), fmt + ' settings lost');
    }
  }
}

(async () => {
  const b = await chromium.launch();
  try {
    for (const mobile of [false, true]) {
      const p = await b.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: 'reduce',
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('request', (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      p.setDefaultTimeout(10000);
      const click = (sel) => (mobile ? p.tap(sel) : p.click(sel));
      const open = async () => {
        if (mobile) await click('#openRight');
        await click('#artworkDither');
        await p.waitForSelector('#ditherPreview[aria-label*=px]');
      };
      await p.goto(pathToFileURL(process.argv[2] || 'dist/Lukis.html').href);
      await p.waitForSelector('#poster svg');
      if (!mobile) await p.evaluate(checkPixels);
      await p.evaluate(() => {
        doc.approved[key()] = true;
        save();
      });
      const before = await p.evaluate(() => serializeProject());
      await open();
      await click('#compareDither');
      assert(await p.isDisabled('#applyDither'));
      await click('#compareDither');
      await click('#cancelDither');
      assert.equal(await p.evaluate(() => serializeProject()), before);
      if (mobile) await click('#artworkDither');
      else {
        await p.keyboard.press('Control+k');
        await p.fill('#findAction', 'dither');
        await p.keyboard.press('Enter');
        await p.waitForSelector('#ditherModes');
        await p.keyboard.press('ArrowRight');
        assert(await p.isChecked('input[value=mono]'));
      }
      await click('#ditherModes label:last-child');
      await p.fill('#ditherInk', '#18345a');
      await p.fill('#ditherPaper', '#ffddba');
      await p.fill('#ditherCell', '4');
      await p.fill('#ditherAmount', '88');
      assert(await p.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      await click('#applyDither');
      const setting = { mode: 'duotone', ink: '#18345a', paper: '#ffddba', cell: 4, amount: 88 };
      assert.deepEqual(await p.evaluate(() => design().dither), setting);
      assert.deepEqual(
        await p.evaluate(() => [
          undo.length,
          !!doc.approved[key()],
          Object.keys(doc.scenes).length,
          !!design(row(), 'ms').dither,
        ]),
        [1, false, 1, false],
      );
      const after = await p.evaluate(() => serializeProject());
      assert(
        await p.evaluate((before) => {
          const current = JSON.parse(before),
            diff = compareProjects(current, doc);
          const ops = versionOperations(diff.entries[0], doc, diff.scene).filter(
            (o) => o.field === 'dither',
          );
          const merged = versionMerge(before, doc, new Map(ops.map((o) => [o.code, o])));
          return (
            ops.length === 1 &&
            versionEqual(merged.scenes[key()].dither, design().dither) &&
            briefPages(row()).filter((s) => s.dither).length === 1
          );
        }, before),
      );
      await click('#undo');
      assert.equal(await p.evaluate(() => serializeProject()), before);
      await click('#redo');
      assert.equal(await p.evaluate(() => serializeProject()), after);
      if (!mobile) {
        await p.evaluate(async () => {
          pick('title');
          const filter = $('poster').querySelector('filter');
          const check = () => {
            const tmp = document.createElement('div');
            tmp.innerHTML = render(design());
            if (!filter.isConnected || tmp.innerHTML !== $('poster').innerHTML)
              throw Error('Incremental edit diverged from the dithered export');
          };
          changeLayer((l) => (l.x += 1), 'move');
          check();
          changeLayer((l) => (l.text = 'Lukis'));
          check();
          historyStep(undo, redo);
          check();
          historyStep(undo, redo);
          check();
          const scene = design();
          const job = {
            items: [{ name: 'layer', scene, layer: scene.layers[0] }],
            formats: ['json'],
          };
          const bytes = await exportInWorker(job, () => {}, new AbortController().signal);
          if (!bytes || JSON.parse(new TextDecoder().decode(bytes)).dither)
            throw Error('Expected a standalone JSON layer without dither from the worker');
        });
        assert.equal(await p.evaluate(() => serializeProject()), after);
      }
      await p.reload();
      await p.waitForSelector('#poster filter', { state: 'attached' });
      assert.deepEqual(await p.evaluate(() => design().dither), setting);
      const original = await p.evaluate(() => render(design()));
      if (mobile) {
        await click('#studioTools');
        await click('#tool-themes');
      } else await click('#editorThemes');
      await click('#deskDither');
      await click('#themeDone');
      assert.equal(await p.evaluate(() => render(design())), original);
      assert.equal(await p.evaluate(() => serializeProject()), after);
      await open();
      assert(await p.isDisabled('#applyDither'));
      await click('#removeDither');
      assert.equal(await p.evaluate(() => design().dither), undefined);
      await click('#undo');
      assert.deepEqual(await p.evaluate(() => design().dither), setting);
      if (!mobile) {
        await open();
        await p.fill('#ditherCell', '8');
        await p.evaluate(() => changeLayer((_, s) => (s.bg = '#123456')));
        await click('#applyDither');
        assert.match(await p.innerText('#dialogBody'), /design changed/);
        assert.deepEqual(await p.evaluate(() => [design().dither.cell, design().bg]), [
          4,
          '#123456',
        ]);
      }
      assert.deepEqual(errors, []);
      await p.close();
    }
    console.log(
      'Dither passed: Bayer pixels, colour, photos, alpha, scale, exports, recovery, history, review, themes, keyboard, touch and stale previews.',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

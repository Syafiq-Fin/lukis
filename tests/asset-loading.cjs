// Run after build.py with Playwright/Chromium. Pass a second HTML file
// built with --uncompressed-wasm to exercise the legacy browser path too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { gunzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file));
const hash = (data) => createHash('sha256').update(data).digest('hex');

(async () => {
  const browser = await chromium.launch();
  try {
    const errors = [];
    const html = process.argv[2] || 'dist/Lukis.html';
    const getUrl = (file) => pathToFileURL(path.resolve(file)).href;
    const context = await browser.newContext({ viewport: { width: 1280, height: 640 } });
    context.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    context.on('weberror', (e) => errors.push(e.error().message));
    context.setDefaultTimeout(15000);
    const page = await context.newPage();
    await page.goto(getUrl(html));
    await page.waitForSelector('#poster svg');
    const gzip = Buffer.from(await page.evaluate(() => wasm64), 'base64');
    const engine = read('target/wasm32-unknown-unknown/release/lukis.wasm');
    assert.equal(hash(gunzipSync(gzip)), hash(engine), 'Engine changes after decompression');
    assert(gzip.length < engine.length);
    const names = JSON.parse(read('assets/photos/index.json'));
    const blocks = page.locator('script[id^="photo-data-"]');
    assert.equal(await blocks.count(), names.length);
    assert(await page.evaluate(() => !!Object.getOwnPropertyDescriptor(globalThis, 'SYMBOLS').get));
    await page.click('#rail-photos');
    await page.waitForFunction(() => document.querySelector('.photoCard img')?.naturalWidth > 0);
    const shown = await page.locator('.photoCard img[src]').count();
    assert(shown > 0 && shown < names.length, 'Only nearby photo previews should load');
    await page.locator('.photoCard').last().scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => document.querySelector('.photoCard:last-child img')?.naturalWidth === 224,
    );
    await page.evaluate(() => commandMenu());
    await page.fill('#findAction', 'Morning latte');
    await page.waitForFunction(() => document.querySelector('#choices img')?.naturalWidth === 224);
    await page.keyboard.press('Escape');
    assert.equal(await blocks.count(), names.length, 'Searching consumed a full photo');
    await page.click('[data-photo="latte"]');
    await page.waitForFunction(() => layer()?.photoId === 'latte');
    assert.equal(await blocks.count(), names.length - 1);
    assert(
      await page.evaluate(async () => {
        const original = PHOTOS.find((p) => p.id === 'latte');
        const image = new Image();
        image.src = original.src;
        await image.decode();
        return (
          Math.max(image.width, image.height) > 224 &&
          layer().text === flatten(image, image.width, image.height)
        );
      }),
      'Inserted a thumbnail instead of an original',
    );
    await page.click('#rail-icons');
    await page.waitForSelector('[data-symbol="coffee-regular"] svg');
    assert.equal(await page.locator('#tiles .symbol').count(), 225);
    assert.deepEqual(await page.evaluate(() => SYMBOLS), JSON.parse(read('assets/icons.json')));
    const digests = await page.evaluate(async () => {
      const out = {};
      for (const item of PHOTOS) {
        const image = new Image();
        image.src = item.preview;
        await image.decode();
        if (image.width !== 224 || image.height !== 224) throw Error(item.id + ' thumbnail');
        const raw = Uint8Array.from(atob(item.src.split(',')[1]), (s) => s.charCodeAt(0));
        const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
        out[item.id] = Array.from(sha, (b) => b.toString(16).padStart(2, '0')).join('');
      }
      return out;
    });
    for (const { id, file } of names)
      assert.equal(digests[id], hash(read('assets/photos/' + file)));
    assert.equal(await blocks.count(), 0);
    if (process.argv[3]) {
      const raw = await context.newPage();
      await raw.addInitScript(() => {
        Uint8Array.fromBase64 = undefined;
        window.DecompressionStream = undefined;
      });
      await raw.goto(getUrl(process.argv[3]));
      await raw.waitForSelector('#poster svg');
      assert.equal(await raw.evaluate(() => Object.keys(SYMBOLS).length), 675);
    }
    assert.deepEqual(errors, []);
    console.log('Passed offline lazy assets.', {
      compressedBytes: gzip.length,
      engineBytes: engine.length,
      initialPreviews: shown,
      photos: names.length,
      icons: 675,
      legacy: !!process.argv[3],
    });
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

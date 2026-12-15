// Run with Playwright after build.py. Exercise real blob workers from file://.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    let downloads = 0;
    page.on('download', () => downloads++);
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await page.waitForSelector('#poster svg');
    await page.evaluate(() => {
      window.workerResults = 0;
      window.transfers = 0;
      window.encodedOnPage = 0;
      const source = exportWorkerSource;
      exportWorkerSource = () =>
        window.failCanvas
          ? "OffscreenCanvas.prototype.convertToBlob = () => Promise.reject(Error('unavailable'));\n" +
            source()
          : source();
      window.rejectWorker = false;
      window.Worker = class extends Worker {
        postMessage(data, ...args) {
          if (data.bitmap instanceof ImageBitmap) window.transfers++;
          if (data.bytes) window.encodedOnPage++;
          return super.postMessage(data, ...args);
        }
        constructor(...args) {
          if (window.rejectWorker) throw new DOMException('Workers unavailable', 'SecurityError');
          super(...args);
          this.addEventListener('message', ({ data }) => {
            if (data.result instanceof Blob) window.workerResults++;
          });
        }
      };
      changeScene().bg = '#123456';
      changeScene().dither = { mode: 'colour', cell: 6, amount: 88, ink: '#10372e', paper: '#ffdb8f' };
    });

    async function exportSix(fallback) {
      await page.evaluate((blocked) => {
        window.rejectWorker = blocked;
        changeScene().bg = '#123456';
      }, fallback);
      await page.click('#export');
      await page.selectOption('#scope', 'six');
      await page.check('#out-svg');
      await page.check('#out-json');
      await page.click('#exportExtras summary');
      await page.check('#withRecovery');
      const promise = page.waitForEvent('download');
      await page.evaluate((minimize) => {
        $('go').click();
        if (minimize) {
          $('outBackground').click();
          changeScene().bg = '#abcdef';
          if (exportMenu()) throw Error('Started a second export');
          dialog('Another task', '<p id="otherTask">Unrelated dialog</p>');
        }
      }, !fallback);
      const download = await promise;
      assert.equal(download.suggestedFilename(), 'Lukis-18-files.zip');
      const bytes = readFileSync(await download.path());
      assert(bytes.includes(Buffer.from('luKS')), 'PNG metadata');
      assert(bytes.includes(Buffer.from('<g filter="url(#lkD')), 'Dithered SVG');
      assert(bytes.includes(Buffer.from('<metadata id="lukis-editable">')), 'SVG metadata');
      assert(bytes.includes(Buffer.from('"bg": "#123456"')), 'Original background');
      assert(!bytes.includes(Buffer.from('#abcdef')), 'Ignored a later edit');
      await download.delete();
      if (!fallback) {
        assert(await page.isVisible('#otherTask'));
        assert.equal(await page.evaluate(() => design().bg), '#abcdef');
        await page.click('#close');
      }
      return createHash('sha256').update(bytes).digest('hex');
    }

    const worker = await exportSix(false);
    assert.equal(await page.evaluate(() => window.workerResults), 1);
    assert.equal(await page.evaluate(() => window.transfers), 6);
    assert.equal(await page.evaluate(() => window.encodedOnPage), 0);
    await page.evaluate(() => {
      window.failCanvas = true;
    });
    assert.equal(await exportSix(false), worker, 'Retry via DOM if worker compression fails');
    assert.equal(await page.evaluate(() => window.encodedOnPage), 6);
    await page.evaluate(() => {
      window.failCanvas = false;
    });
    const fallback = await exportSix(true);
    assert.equal(worker, fallback, 'Different ZIP content or file order');

    await page.evaluate(() => {
      window.rejectWorker = false;
    });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => exportMenu());
    await page.selectOption('#scope', 'all');
    await page.click('#go');
    await page.waitForFunction(() => $('progress').value > 0);
    assert(await page.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth + 1));
    await page.click('#outCancel');
    await page.waitForFunction(() => $('outError').textContent.includes('cancelled'));
    assert(await page.isEnabled('#go'));
    await page.click('#go');
    await page.click('#outBackground');
    assert(await page.isVisible('body > #outProgress'));
    assert(!(await page.isVisible('#modal')));
    await page.click('#outCancel');
    await page.waitForFunction(() => !$('outProgress') && !exportRunning);
    assert.equal(downloads, 3);
    assert.deepEqual(errors, []);
    console.log(
      'Worker and fallback ZIPs identical. Editing, recovery, mobile and cancellation passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

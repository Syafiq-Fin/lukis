// Run with node tests/loading.cjs after python3 build.py. Hold actual asynchronous
// operations to inspect their pending states without delaying the shipped editor.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href;
const out = 'proof/loading';
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const errors = [];
    ctx.on('weberror', (e) => errors.push(e.error().message));
    ctx.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    ctx.setDefaultTimeout(12000);
    await ctx.addInitScript(() => {
      const instantiate = WebAssembly.instantiate;
      WebAssembly.instantiate = (...args) =>
        new Promise((resolve, reject) => {
          window.startEngine = () => resolve(instantiate(...args));
          window.failEngine = () => reject(Error('Test engine failure'));
        });
    });
    const p = await ctx.newPage();
    const dots = (page, selector, count = 3) =>
      page
        .locator(selector + ' .waitDots')
        .evaluate((el) => {
          const children = [...el.children];
          return [
            el.getAttribute('aria-hidden'),
            children.length,
            el.getAnimations({ subtree: true }).length,
          ];
        })
        .then((actual) => assert.deepEqual(actual, ['true', 3, count], selector));
    const quiet = async () => assert.equal(await p.locator('.waitDots:visible').count(), 0);
    const shot = (name) => p.screenshot({ path: out + '/' + name + '.png' });
    await p.goto(url);
    await p.waitForFunction(() => !!window.startEngine);
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.locator('#boot[role=status]').innerText(), 'Opening Lukis');
    assert.equal(await p.getAttribute('html', 'data-theme'), 'volt');
    const logo = await p.locator('header .wordmark path').getAttribute('d');
    assert.equal(await p.locator('.bootSelection use').getAttribute('href'), '#lukisMark');
    const brand = fs.readFileSync('assets/brand/loop.svg', 'utf8').match(/fill="#([a-f0-9]{6})"/i)[1];
    const expected = 'rgb(' + brand.match(/../g).map(x => parseInt(x, 16)).join(', ') + ')';
    for (const selector of ['#lukisMark', '.bootSelection use']) {
      const color = await p.locator(selector).evaluate((el) => getComputedStyle(el).color);
      assert.equal(color, expected);
    }
    assert(await p.locator('.bootSelection use').evaluate((el) => el.getBBox().width > 50));
    await dots(p, '#boot');
    const measure = async (ms) =>
      p.evaluate((t) => {
        const boot = document.getElementById('boot');
        const animations = boot.getAnimations({ subtree: true });
        for (const a of animations) {
          a.pause();
          a.currentTime = t;
        }
        const box = document.querySelector('.bootSelection').getBoundingClientRect();
        const pointer = document.querySelector('.bootPointer').getBoundingClientRect();
        return {
          count: animations.length,
          width: box.width,
          tip: pointer.left + 2 - box.right,
          label: document.querySelector('#boot > div:last-child').getBoundingClientRect().toJSON(),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      }, ms);
    const a = await measure(0);
    assert.equal(a.count, 5);
    assert(!a.overflow);
    await shot('opening');
    const b = await measure(680);
    assert.deepEqual(a.label, b.label);
    assert(a.width - b.width > 9);
    assert(Math.abs(b.tip) < 0.5);
    await shot('dragging');
    await p.setViewportSize({ width: 1440, height: 900 });
    assert(!(await measure(320)).overflow);
    await shot('wide');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal((await measure(0)).count, 0);
    assert(await p.locator('.bootSelection').isVisible());
    await shot('still');
    await p.evaluate(() => window.startEngine());
    await p.waitForSelector('#poster svg');
    assert.equal(await p.locator('#boot').count(), 0);
    await quiet();
    await p.emulateMedia({ reducedMotion: 'no-preference' });

    await p.evaluate(() => {
      const read = versionRead;
      versionRead = (...args) =>
        new Promise((resolve) => {
          window.finishRead = () => {
            versionRead = read;
            resolve(read(...args));
          };
        });
      versionMenu();
    });
    await dots(p, '#versionDesk');
    await p.evaluate(() => window.finishRead());
    await p.waitForSelector('#versionSave');
    await quiet();
    await p.keyboard.press('Escape');
    await p.evaluate(() => {
      const changed = versionChangedIds;
      versionChangedIds = () =>
        new Promise((resolve) => {
          window.finishCompare = () => {
            versionChangedIds = changed;
            resolve([]);
          };
        });
      inspectMenu('checkpoint');
    });
    await dots(p, '#inspectWorking');
    await p.evaluate(() => window.finishCompare());
    await p.waitForSelector('#inspectorBatch[aria-busy=false]');
    await quiet();
    await p.keyboard.press('Escape');

    await p.evaluate(() => {
      window.fileReadDone = readProjectFile({
        text: () =>
          new Promise((resolve) => {
            window.finishFile = () => resolve('');
          }),
      }).catch((e) => e.message);
    });
    await p.waitForSelector('.fileWait');
    await dots(p, '.fileWait');
    assert.match(
      await p.evaluate(() => {
        window.finishFile();
        return window.fileReadDone;
      }),
      /empty/,
    );
    await quiet();

    await p.setViewportSize({ width: 320, height: 700 });
    await p.evaluate(() => {
      const encode = encodeFrame;
      encodeFrame = () =>
        new Promise((resolve) => {
          window.finishEncode = () => {
            encodeFrame = encode;
            resolve(new Uint8Array(0));
          };
        });
      exportMenu();
    });
    await p.waitForSelector('#exportCheck[data-state]');
    await p.click('#go');
    await p.waitForFunction(() => !!window.finishEncode);
    await dots(p, '#go');
    assert(
      await p.locator('#go').evaluate((el) => {
        const box = el.closest('dialog').getBoundingClientRect();
        return (
          el.scrollWidth <= el.clientWidth &&
          el.getBoundingClientRect().bottom <= box.bottom + 1 &&
          document.getElementById('outCancel').getBoundingClientRect().top >= box.top - 1
        );
      }),
    );
    await shot('export');
    await p.click('#outCancel');
    await p.evaluate(() => window.finishEncode());
    await p.waitForSelector('#go:enabled');
    assert.match(await p.textContent('#outError'), /cancelled/);
    await quiet();
    await p.keyboard.press('Escape');

    const fail = await ctx.newPage();
    await fail.goto(url);
    await fail.waitForFunction(() => !!window.failEngine);
    await fail.evaluate(() => window.failEngine());
    await fail.getByText('Could not open Lukis. Test engine failure').waitFor();
    assert.equal(
      await fail.locator('#boot').evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    );

    await p.setViewportSize({ width: 1440, height: 900 });
    await p.evaluate(() => clientMenu());
    const [html] = await Promise.all([p.waitForEvent('download'), p.click('#issueClient')]);
    const client = await ctx.newPage();
    await client.addInitScript(() => {
      Uint8Array.fromBase64 = undefined;
    });
    const dest = path.resolve(out, 'client.html');
    await html.saveAs(dest);
    await client.goto(pathToFileURL(dest).href);
    assert.equal(await client.locator('header .wordmark path').getAttribute('d'), logo);
    await dots(client, '#message');
    await client.emulateMedia({ reducedMotion: 'reduce' });
    await dots(client, '#message', 0);
    await client.evaluate(() => window.startEngine());
    await client.waitForSelector('#print:enabled');
    assert.equal(await client.locator('.waitDots').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'Passed opening, alignment, reduced motion, startup error, version read, checkpoint, file read, export cancellation and client copy.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

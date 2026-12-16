// Run against a published build on localhost or pass a hosted editor URL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:18673/editor.html';
const offline = url.startsWith('file:');
(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  const errors = [],
    assets = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 150)));
  p.on('request', (r) => {
    if (r.url().includes('/cutout-v1/')) assets.push(r.url());
    if (r.method() !== 'GET') errors.push(r.method() + ' ' + new URL(r.url()).pathname);
  });
  p.setDefaultTimeout(12000);
  const click = (id) => p.click('#' + id);
  const blank = async () => {
    await click('project');
    await click('new');
    await p.waitForFunction(() => !design().layers.length);
  };
  const ready = async () => {
    await p.waitForSelector('#cutTools[aria-busy=false]', { timeout: 130000 });
    await p.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
  };
  const stats = async () => {
    await ready();
    return p.evaluate(() => {
      const c = $('cutCanvas'),
        { width: w, height: h } = c,
        d = c.getContext('2d').getImageData(0, 0, w, h).data;
      let clear = 0,
        solid = 0;
      for (let i = 3; i < d.length; i += 4) {
        if (d[i] < 16) clear++;
        if (d[i] > 239) solid++;
      }
      return { clear, solid, center: d[(Math.floor(h / 2) * w + Math.floor(w / 2)) * 4 + 3] };
    });
  };
  const shot = (name) =>
    p.screenshot({ path: 'proof/cutout-' + name + '.png', animations: 'disabled' });
  try {
    await p.goto(url);
    await p.waitForSelector('#poster svg');
    await blank();
    await p.setInputFiles('#image', 'assets/photos/pineapple.jpg');
    await p.waitForFunction(() => !importingArtwork && layer()?.kind === 'image');
    assert(!assets.length);
    assert.equal(await p.locator('#cutPhoto path[d="undefined"]').count(), 0);
    await click('cutPhoto');
    const first = await stats();
    console.log('initial', first, await p.innerText('#cutHint'));
    if (!offline) {
      assert(first.clear > 100 && first.solid > 100 && first.center > 239);
      await shot('desktop');
      await click('cutDrop');
      await p.locator('#cutCanvas').click({ position: { x: 12, y: 12 } });
      await ready();
      assert.match(await p.innerText('#cutHint'), /Check the edges/);
      await click('cutUndo');
      assert.deepEqual(await stats(), first);
    } else assert(await p.isDisabled('#cutAuto'));
    await click('cutErase');
    await click('cutCanvas');
    assert.equal((await stats()).center, 0);
    await click('cutRestore');
    await click('cutCanvas');
    assert.equal((await stats()).center, 255);
    await click('cutUndo');
    await click('cutUndo');
    assert.deepEqual(await stats(), first);
    if (offline) {
      await click('cutErase');
      await click('cutCanvas');
    }
    await click('cutRefine');
    await click('cutUndo');
    await click('cutApply');
    await p.waitForFunction(() => !!layer()?.adjustments?.cutout && !!layer().original);
    await click('undo');
    assert(!(await p.evaluate(() => design().layers[0].adjustments?.cutout)));
    await click('redo');
    assert(await p.evaluate(() => !!design().layers[0].adjustments?.cutout));
    const [save] = await Promise.all([p.waitForEvent('download'), click('save')]);
    const project = fs.readFileSync(await save.path());
    await blank();
    await p.setInputFiles('#open', {
      name: 'Roundtrip.lukis',
      mimeType: 'application/json',
      buffer: project,
    });
    await p.waitForFunction(() => !!design().layers[0]?.adjustments?.cutout);
    await p.locator('.target').first().click();
    assert.equal(await p.locator('#cutPhoto path[d="undefined"]').count(), 0);
    await click('cutPhoto');
    if (!offline) assert.deepEqual(await stats(), first);
    await p.setViewportSize({ width: 390, height: 844 });
    await click('cutDark');
    await shot('phone');
    assert(await p.evaluate(() => $('cutTools').scrollWidth <= $('cutTools').clientWidth + 1));
    await click('cutReset');
    assert.equal((await stats()).clear, 0);
    await click('cutCancel');
    assert(await p.evaluate(() => !!design().layers[0].adjustments?.cutout));
    assert.deepEqual(errors, []);
    if (offline) assert(!assets.length);
    console.log('Cutout checks passed', url);
  } catch (e) {
    console.error(
      e.message.slice(0, 450),
      errors,
      await p.evaluate(() => document.querySelector('dialog[open]')?.innerText?.slice(0, 380)),
    );
    await shot('failed');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();

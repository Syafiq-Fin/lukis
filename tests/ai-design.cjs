// Run against the real compiled editor and Rust/WASM renderer, without a network or account.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const out = 'proof/adapter';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({
      reducedMotion: 'reduce',
      viewport: { width: 1440, height: 960 },
    });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const site = pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href;
    await p.goto(site);
    await p.waitForSelector('#poster svg');
    if (!(await p.evaluate(() => typeof aiCapture === 'function'))) {
      if (!process.env.LUKIS_INJECT_ADAPTER) throw Error('Rebuild the editor with ai-design.js.');
      await p.addScriptTag({ path: 'web/ai-design.js' });
    }
    const data = await p.evaluate(async () => {
      sku = 'K17';
      lang = 'ms';
      size = 'story';
      paint();
      for (const product of doc.products)
        for (const l of langs)
          for (const z of Object.keys(SIZES)) doc.approved[key(product, l, z)] = true;
      save();
      const test = (window.aiCheck = {
        before: serializeProject(),
        allowed: true,
        applied: 0,
        discarded: 0,
      });
      test.start = () =>
        (test.cancel = test.offer.review(
          () => test.applied++,
          () => test.discarded++,
          () => test.allowed,
        ));
      const product = aiCapture('product');
      const page = aiCapture('page');
      const blocked = [];
      for (const [capture, changes] of [
        [page, { price_myr: '10.90' }],
        [page, { title: 'Latte' }],
        [page, { cta: 'New' }],
        [page, { layer: 'title', text: 'Wrong scope' }],
        [page, { layer: 'title', y: -45 }],
        [page, { bg: '#abc' }],
        [page, { x: 5 }],
        [page, { layer: 'missing', x: 5 }],
        [page, { layer: 'art', text: 'Hidden data' }],
        [page, { unknown: 'test' }],
        [page, { layer: 'art', x: Infinity }],
        [product, { price_myr: '13,00' }],
      ]) {
        try {
          await capture.prepare(changes);
        } catch (e) {
          blocked.push(e.message);
        }
      }
      const small = await page.prepare({ bg: '#f1f1f1' });
      const read = await page.prepare();
      const local = await product.prepare({ title: 'Latte' });
      const offer = (test.offer = await product.prepare({
        price_myr: '10.90',
        layer: 'title',
        y: 234,
      }));
      return {
        initial: test.before === serializeProject(),
        sample: product.snapshot,
        one: small.changed,
        local: local.changed,
        nothing: read.changed,
        changed: offer.changed,
        cleared: offer.cleared,
        png: offer.png,
        blocked,
      };
    });
    assert.equal(data.initial, true);
    assert.equal(data.sample.design, 'K17-ms-story');
    assert.equal(data.sample.linked.price_myr, '12.90');
    assert.equal(data.sample.ids.length, 6);
    assert.equal(data.one.length, 1);
    assert.equal(data.local.length, 3);
    assert.equal(data.nothing.length, 0);
    assert.deepEqual(data.changed, data.cleared);
    assert.equal(data.changed.length, 6);
    assert.equal(data.blocked.length, 12);
    const writePreview = (name, png) => {
      assert.ok(png.length <= 204800);
      const bytes = Buffer.from(png, 'base64');
      assert.equal(bytes.readUInt32BE(0), 0x89504e47);
      fs.writeFileSync(out + '/' + name + '.png', bytes);
    };
    writePreview('K17', data.png);
    const review = async () => {
      await p.evaluate(() => {
        aiCheck.start();
      });
      await p.waitForSelector('#aiApply:enabled');
    };
    const closed = () => p.waitForSelector('#modal', { state: 'hidden' });
    await review();
    await p.screenshot({ path: out + '/review.png', animations: 'disabled' });
    assert.equal(await p.locator('#reviewPage option').count(), 6);
    await p.selectOption('#reviewPage', '0');
    await p.waitForSelector('#aiApply:enabled');
    await p.click('#aiDiscard');
    await closed();
    assert.deepEqual(
      await p.evaluate(() => [
        aiCheck.applied,
        aiCheck.discarded,
        serializeProject() === aiCheck.before,
      ]),
      [0, 1, true],
    );
    await review();
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => aiCheck.discarded === 2);
    await review();
    await p.evaluate(() => (aiCheck.allowed = false));
    await p.click('#aiApply');
    await p.waitForSelector('#versionAlert:visible');
    assert.equal(await p.evaluate(() => serializeProject() === aiCheck.before), true);
    await p.click('#aiDiscard');
    await closed();
    await p.evaluate(() => (aiCheck.allowed = true));
    await review();
    await p.click('#aiApply');
    await closed();
    assert.deepEqual(
      await p.evaluate(() => [
        aiCheck.applied,
        aiCheck.discarded,
        row().price_myr,
        design().layers.find((a) => a.id === 'title').y,
        Object.keys(doc.approved).length,
      ]),
      [1, 3, '10.90', 234, 174],
    );
    await p.click('#undo');
    assert.equal(await p.evaluate(() => serializeProject() === aiCheck.before), true);
    const blocked = await p.evaluate(async () => {
      let count = 0;
      const locked = key(row(), 'en', 'portrait');
      doc.scenes[locked] = make(row(), 'en', 'portrait');
      doc.scenes[locked].layers.find((a) => a.id === 'price').locked = true;
      try {
        await aiCapture('product').prepare({ price_myr: '9.80' });
      } catch {
        count++;
      }
      delete doc.scenes[locked];
      const cap = aiCapture('product');
      doc.name = 'A new edit';
      try {
        await cap.prepare({ price_myr: '10.90' });
      } catch {
        count++;
      }
      if (!cap.isCurrent()) count++;
      try {
        aiCheck.start();
      } catch {
        count++;
      }
      return count;
    });
    assert.equal(blocked, 4);
    const extra = await p.evaluate(async () => {
      addBoard('blank', 'Happy face', 'square');
      const symbol = Object.keys(SYMBOLS).find((v) => v.startsWith('smiley-')) || 'coffee-duotone';
      element('icon', symbol);
      const a = design().layers.find((l) => l.kind === 'icon');
      a.x = 220;
      a.y = 220;
      a.w = 640;
      a.h = 640;
      a.fill = '#262337';
      const hidden = { ...a, id: 'hidden', kind: 'text', hidden: true, text: 'confidential' };
      const zero = { ...hidden, id: 'invisible', hidden: false, opacity: 0 };
      design().layers.push(hidden, zero);
      const independent = aiCapture('page');
      try {
        aiCapture('product');
        throw Error('should refuse');
      } catch (e) {
        if (e.message === 'should refuse') throw e;
      }
      const offer = (aiCheck.offer = await independent.prepare({ layer: a.id, fill: '#EC593C' }));
      return { symbol, snapshot: independent.snapshot, changed: offer.changed, png: offer.png };
    });
    assert.equal(extra.snapshot.ids.length, 1);
    assert.equal(extra.snapshot.layers.length, 1);
    assert.deepEqual(extra.snapshot.linked, {});
    assert.equal(extra.changed.length, 1);
    assert.doesNotMatch(
      JSON.stringify(extra.snapshot),
      /hidden|confidential|original|invisible|data:image/,
    );
    writePreview('icon', extra.png);
    await p.setViewportSize({ width: 390, height: 844 });
    await review();
    await p.waitForFunction(() => !$('toast').classList.contains('on'));
    await p.screenshot({ path: out + '/mobile.png', animations: 'disabled' });
    assert.ok(
      await p.evaluate(() =>
        ['modal', 'projectReview', 'dialogBody'].every(
          (k) => $(k).scrollWidth <= $(k).clientWidth + 2,
        ),
      ),
    );
    await p.evaluate(() => (doc.name = 'Newer edit'));
    await p.click('#aiApply');
    await p.waitForSelector('#versionAlert:visible');
    assert.equal(await p.evaluate(() => design().layers[0].fill), '#262337');
    await p.click('#aiDiscard');
    await closed();
    assert.deepEqual(errors, []);
    const report = {
      sample: data.sample.design,
      changed: data.changed,
      unchanged: 174,
      rejected: data.blocked.length + blocked,
      icon: extra.symbol,
      proposal: extra.changed,
      applyUndo: true,
      discard: true,
      revocation: true,
      stale: true,
    };
    fs.writeFileSync(out + '/results.json', JSON.stringify(report, null, 2));
    console.log(report);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

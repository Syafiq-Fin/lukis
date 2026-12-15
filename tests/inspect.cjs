// Offline preflight checks, including the full stock campaign, visual
// collisions, linked edits, one-step fixes and scoped approval export.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.setDefaultTimeout(14000);
  fs.mkdirSync('proof/inspect', { recursive: true });
  const wait = () => page.waitForSelector('#inspectorBatch[aria-busy=false]');
  const shot = async (name) => {
    await page.mouse.move(0, 0);
    await page.evaluate(async () =>
      Promise.all(
        [...document.querySelectorAll('#inspectorBatch img')].map((i) =>
          i.decode().catch(() => {}),
        ),
      ),
    );
    await page.screenshot({ path: 'proof/inspect/' + name + '.png', animations: 'disabled' });
  };
  const scope = async (next) => {
    await page.selectOption('#inspectScope', next);
    await wait();
  };
  const count = async (code) =>
    Number(await page.locator('#inspectFilters [data-filter=' + code + '] b').textContent());
  const safeWidth = async () =>
    assert(await page.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  try {
    await page.goto(pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href);
    await page.waitForSelector('#poster svg');
    const result = await page.evaluate(() => {
      const product = row(),
        scene = make(product, 'en', 'portrait');
      const source = JSON.stringify(scene);
      const detect = (mutate) => {
        const sample = JSON.parse(source);
        mutate(sample, Object.fromEntries(sample.layers.map((l) => [l.id, l])));
        return inspectScene(sample, product).map((i) => i.code);
      };
      const test = {
        price: detect((s, l) => (l.price.text = 'RM 55.00')),
        clip: detect((s, l) => (l.title.x = -20)),
        contrast: detect((s, l) => (l.title.fill = s.bg)),
        overflow: detect((s, l) => (l.title.w = 2)),
        asset: detect((s, l) => Object.assign(l.art, { kind: 'image', text: '' })),
        overlap: detect((s, l) => s.layers.push({ ...l.price, id: 'duplicate' })),
        aligned: detect(
          (s, l) =>
            (s.layers = [
              { ...l.title, id: 'a', text: 'I', align: 'left' },
              { ...l.title, id: 'b', text: 'I', align: 'right' },
            ]),
        ),
        spacing: detect(
          (s, l) =>
            (s.layers = [10, 80, 300].map((x, i) => ({
              ...l.art,
              id: 'part' + i,
              x,
              y: 500,
              w: 50,
              h: 50,
            }))),
        ),
      };
      const fails = [];
      for (const t of TEMPLATES)
        for (const lang of ['en', 'ms'])
          for (const size of Object.keys(SIZES)) {
            const s = t.build(make(product, lang, size));
            for (const problem of inspectScene(s, product))
              if (problem.level === 'error') fails.push([t.id, size, lang, problem.code]);
          }
      return { test, fails };
    });
    console.log('Rules', JSON.stringify(result));
    for (const [code, issues] of Object.entries(result.test))
      if (code !== 'aligned') assert(issues.includes(code), code);
    assert(!result.test.aligned.includes('overlap'));
    assert.deepEqual(result.fails, []);
    await page.click('#inspect');
    await wait();
    assert.equal(await count('all'), 1);
    await scope('all');
    assert.equal(await count('all'), 180);
    assert.equal(await count('clean'), 180);
    await shot('all');
    await safeWidth();
    await scope('six');
    await page.click('#inspectGrid');
    assert.equal(await page.locator('#inspectStrip small').count(), 6);
    await page.click('#inspectStrip [data-board=K01-ms-square]');
    assert.equal(await page.inputValue('#inspectPick'), 'K01-ms-square');
    await page.fill('#inspectText', 'Temporarily different');
    assert.equal(await page.locator('#inspectStrip img[data-draft]').count(), 2);
    await page.press('#inspectText', 'Escape');
    assert.equal(await page.inputValue('#inspectText'), 'Espreso');
    assert.equal(await page.locator('#inspectStrip img[data-draft]').count(), 0);
    await shot('grid');
    await page.click('#inspectStrip [data-board=K01-en-portrait]');
    await page.click('#inspectGrid');
    await page.click('#inspectApproveClean');
    assert.equal(await count('approved'), 6);
    await page.click('#inspectNext');
    assert.equal(await page.inputValue('#inspectPick'), 'K01-en-square');
    await page.click('#inspectPrev');
    await page.click('#inspectStage [data-layer=price]');
    assert.equal(await page.inputValue('#inspectLayer'), 'price');
    await page.fill('#inspectText', 'n/a');
    assert(await page.isDisabled('#inspectApply'));
    await page.fill('#inspectText', '6.5');
    assert.equal(await page.locator('#inspectStrip img[data-draft]').count(), 5);
    assert(
      await page
        .locator('#inspectStrip img')
        .evaluateAll((imgs) =>
          imgs.every((img) => decodeURIComponent(img.src).includes('data-price="6.50"')),
        ),
    );
    assert.equal(await page.evaluate(() => row().price_myr), '5.90');
    await shot('draft');
    await page.click('#inspectApply');
    await wait();
    assert.equal(await count('approved'), 0);
    assert.equal(await page.evaluate(() => row().price_myr), '6.50');
    assert(
      await page.evaluate(() =>
        [...boardMap.values()]
          .filter((b) => b.p.sku === 'K01')
          .every((b) => design(b.p, b.lang, b.size).price === '6.50'),
      ),
    );
    await page.click('#inspectApproveClean');
    await page.selectOption('#inspectLayer', 'title');
    await page.fill('#inspectText', 'New espresso');
    await page.click('#inspectApply');
    await wait();
    assert.equal(await count('approved'), 3);
    assert.equal(await page.evaluate(() => row().name_ms), 'Espreso');
    await page.fill('#inspectX', '-50');
    await page.click('#inspectApply');
    await wait();
    assert.equal(await count('error'), 1);
    assert(await page.isDisabled('#inspectApprove'));
    assert.equal(await page.locator('.ins-hit[data-level=error]').count(), 1);
    await shot('issues');
    await page.click('[data-filter=error]');
    assert.equal(await page.locator('#inspectPick option').count(), 1);
    await page.click('[data-code=clip] .ins-fix');
    await wait();
    assert.equal(await count('error'), 0);
    await page.click('#inspectApprove');
    assert.equal(await count('approved'), 4);
    await page.click('#inspectExport');
    assert.equal(await page.inputValue('#scope'), 'inspected');
    assert.match(await page.locator('#scope option:checked').innerText(), /4 designs/);
    await page.click('#close');

    await page.evaluate(() => {
      doc.csvChanges = ['K01-ms-story', 'K01-en-portrait'];
      const b = boardMap.get(doc.csvChanges[0]);
      const s = (doc.scenes[b.id] = sceneForTest(b));
      function sceneForTest(b) {
        return make(b.p, b.lang, b.size);
      }
      s.layers.find((l) => l.id === 'price').text = 'RM 77.77';
      s.layers.find((l) => l.id === 'title').fill = s.bg;
      delete doc.approved[b.id];
      paint();
    });
    await page.click('#inspect');
    await scope('changes');
    assert.equal(await count('all'), 2);
    await page.selectOption('#inspectPick', 'K01-ms-story');
    assert.equal(await count('error'), 1);
    assert.equal(await count('warning'), 1);
    await shot('mixed');
    await page.click('[data-code=price] .ins-fix');
    await wait();
    assert.equal(await count('error'), 0);
    await page.click('[data-code=contrast] .ins-fix');
    await wait();
    assert.equal(await count('warning'), 0);
    await page.click('#inspectOpen');
    assert.equal(await page.evaluate(() => key()), 'K01-ms-story');

    await page.evaluate(() => inspectMenu(['K01-en-square', 'K01-ms-story']));
    await wait();
    assert.equal(await count('all'), 2);
    await scope('six');
    for (const width of [768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await safeWidth();
      await shot('width-' + width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#inspectGrid');
    await shot('grid-mobile');
    await safeWidth();
    await page.click('#inspectGrid');
    await page.click('#inspectStage [data-layer=price]');
    await page.fill('#inspectText', '12.99');
    await page.click('#inspectApply');
    await wait();
    assert.equal(await page.evaluate(() => row().price_myr), '12.99');
    await page.fill('#inspectX', '-30');
    await page.click('#inspectApply');
    await wait();
    await page.click('[data-code=clip] .ins-jump');
    assert.equal(await page.evaluate(() => selected), 'price');
    // A checkpoint is a live comparison. Expanding a single moved title into
    // a linked price edit must include every variant, then shrink as we undo it.
    await page.setViewportSize({ width: 1440, height: 950 });
    const oldPrice = await page.evaluate(async () => {
      go('K02-en-portrait');
      edit(() => {
        const scene = (doc.scenes[key()] = design());
        scene.layers.find((l) => l.id === 'title').x = 0;
      });
      await versionBackup(serializeProject(), 'Before moving the title');
      edit(() => (doc.scenes[key()].layers.find((l) => l.id === 'title').x = -40));
      return row().price_myr;
    });
    await page.click('#inspect');
    await scope('checkpoint');
    const checkScope = async (n) => {
      await wait();
      assert.equal(await count('all'), n);
      assert.equal(await page.innerText('#inspectScope option:checked'), 'Since checkpoint · ' + n);
      assert.equal(await page.locator('#inspectPick option').count(), n);
      assert.deepEqual(
        await page.locator('#inspectPick option').evaluateAll((opts) => opts.map((o) => o.value)),
        await page.evaluate(() => versionChangedIds()),
      );
    };
    await checkScope(1);
    await page.selectOption('#inspectLayer', 'price');
    await page.fill('#inspectText', '27.35');
    await page.click('#inspectApply');
    await checkScope(6);
    await page.fill('#inspectText', oldPrice);
    await page.click('#inspectApply');
    await checkScope(1);
    await page.click('[data-code=clip] .ins-fix');
    await checkScope(0);
    assert(await page.isVisible('#inspectEmpty'));
    assert(await page.isDisabled('#inspectExport'));
    await scope('six');
    assert.equal(await count('all'), 6);
    await scope('checkpoint');
    await checkScope(0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS 180 clean posters, 12 × 6 templates, issue rules, filtered preview, price and title scope, safe fixes, approvals, export, touch sizes and issue deep-link, live checkpoint scope',
    );
  } catch (e) {
    console.log('Errors', errors);
    console.log(
      await page
        .locator('#modal')
        .innerText({ timeout: 1000 })
        .catch(() => ''),
    );
    await shot('failure');
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Run with node tests/elements.cjs after python3 build.py.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href;
const errors = [];
const out = 'proof/elements';
fs.mkdirSync(out, { recursive: true });

async function open(browser, width, height, mobile = false) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.goto(url);
  await page.waitForSelector('#poster svg');
  await page.evaluate(() => document.fonts.ready);
  if (mobile) await page.tap('#openLeft');
  await page.click('#rail-elements');
  await page.waitForFunction(() => document.querySelector('[data-element="star"] img')?.naturalWidth);
  return page;
}

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await open(browser, 1440, 940);
    const count = await p.evaluate(() => {
      const seen = new Set();
      const ids = new Set();
      let vectors = 0;
      for (const group of elementGroups) {
        for (const item of group.items) {
          if (ids.has(item.id)) throw Error('Repeated ID ' + item.id);
          ids.add(item.id);
          if (item.kind) continue;
          if (!item.tags || !item.name || seen.has(item.body)) throw Error(item.id);
          seen.add(item.body);
          const art = parseVector(elementSvg(item));
          if (art.width !== item.w || art.height !== item.h || !vectorColors(art).length)
            throw Error('Invalid dimensions or palette for ' + item.id);
          const s = make(doc.products[0], 'en', 'square');
          const v = shape('vector', art.text, art.fill, 0, 0, art.width, art.height);
          s.layers = [v];
          render(s);
          recolorVector(v, vectorColors(v)[0], '#5522FF');
          if (!render(s).toLowerCase().includes('#5522ff')) throw Error('Recolour failed ' + item.id);
          if (!group.art && vectorColors(parseVector(elementSvg(item, '#FFFFFF'))).join() !== '#FFFFFF')
            throw Error('Missing dark canvas variant ' + item.id);
          vectors++;
        }
      }
      return [vectors, ids.size];
    });
    assert.deepEqual(count, [100, 121]);
    await p.screenshot({ path: out + '/desktop.png' });
    const more = p.locator('#tiles h3 button').first();
    await more.press('Enter');
    assert.equal(await more.getAttribute('aria-expanded'), 'true');
    assert(await p.locator('[data-element="crescent"]').isVisible());
    await more.press('Enter');
    assert(!(await p.locator('[data-element="crescent"]').isVisible()));
    for (const group of await p.evaluate(() => elementGroups.map((g) => [g.id, g.items.length]))) {
      await p.selectOption('#elementfilter', group[0]);
      assert.equal(await p.locator('#tiles .element:visible').count(), group[1]);
    }
    await p.fill('#query', 'cafe');
    assert.equal(await p.locator('.element').count(), 13);
    await p.fill('#query', 'Tiada hasil');
    await p.click('#clearFilters');
    assert.equal(await p.inputValue('#elementfilter'), 'All');
    await p.fill('#query', '  Bunga RAYA  ');
    assert(await p.locator('[data-element="hibiscus"]').isVisible());
    await p.fill('#query', 'anak panah');
    assert(await p.locator('.element').count() >= 8);
    assert(await p.locator('[data-element="block-arrow"]').isVisible());
    await p.fill('#query', 'nasi lemak');
    await p.locator('[data-element="nasi-lemak"]').click();
    assert.equal(await p.evaluate(() => layer().label), 'Nasi lemak');
    const swatch = p.locator('#vectorColor0Hex');
    await swatch.fill('#6732CD');
    await swatch.press('Enter');
    await p.waitForFunction(() => vectorColors(layer()).includes('#6732CD'));
    const whole = await p.evaluate(() => design().layers);
    await p.click('#ungroupVector');
    const parts = await p.evaluate(() => design().layers);
    assert(await p.evaluate(() => selection.size > 1));
    await p.click('#undo');
    assert.deepEqual(await p.evaluate(() => design().layers), whole);
    await p.click('#redo');
    assert.deepEqual(await p.evaluate(() => design().layers), parts);
    await p.click('#undo');
    await p.fill('#query', 'heart');
    const box = await p.locator('#holder').boundingBox();
    await p.locator('[data-element="heart"]').dragTo(p.locator('#holder'), {
      targetPosition: { x: Math.round(box.width * 0.35), y: Math.round(box.height * 0.6) },
    });
    assert.equal(await p.evaluate(() => layer().label), 'Heart');
    assert(await p.evaluate(() => Math.abs(layer().x + layer().w / 2 - 378) < 5));
    await p.keyboard.press('Control+k');
    await p.fill('#findAction', 'kaset');
    await p.press('#findAction', 'Enter');
    assert.equal(await p.evaluate(() => layer().label), 'Cassette tape');
    await p.click('#exportArtwork');
    await p.check('#out-svg');
    await p.uncheck('#out-png');
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#go')]);
    const svg = fs.readFileSync(await file.path(), 'utf8');
    assert.match(svg, /<svg/);
    assert.match(svg, /<path/);
    assert.doesNotMatch(svg, /<(image|script)/);
    const expected = await p.evaluate(() => design().layers);
    const [save] = await Promise.all([p.waitForEvent('download'), p.click('#save')]);
    const data = JSON.parse(fs.readFileSync(await save.path()));
    assert.deepEqual(data.scenes[data.focus].layers, expected);
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert.deepEqual(await p.evaluate(() => design().layers), expected);
    await p.close();

    for (const width of [390, 320]) {
      const m = await open(browser, width, width === 390 ? 844 : 650, true);
      await m.screenshot({ path: out + '/phone-' + width + '.png' });
      assert(await m.evaluate(() => $('tiles').scrollWidth <= $('tiles').clientWidth + 1));
      assert(await m.locator('#tiles button:visible').evaluateAll((buttons) =>
        buttons.every((b) => b.clientWidth >= 44 && b.clientHeight >= 44 && b.getAttribute('aria-label')),
      ));
      await m.selectOption('#elementfilter', 'garden');
      await m.tap('[data-element="monstera"]');
      assert.equal(await m.evaluate(() => layer().label), 'Monstera leaf');
      assert(!(await m.locator('main').evaluate((el) => el.classList.contains('left'))));
      await m.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS 121 elements, 100 editable vectors, filters, drag, colour, ungroup, history, search, SVG, save, reload and touch.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

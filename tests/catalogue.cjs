// node tests/catalogue.cjs after python3 build.py
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');

const dir = 'proof/catalogue';
fs.mkdirSync(dir, { recursive: true });
const errors = [];
const full = process.argv[2] || 'dist/Lukis.html';
const starter = process.argv[3] || 'dist/Lukis-Starter.html';
async function open(browser, filename = full, width = 1440, height = 960) {
  const mobile = width < 660;
  const p = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
  p.setDefaultTimeout(10000);
  await p.goto(pathToFileURL(path.resolve(filename)).href);
  await p.waitForSelector('#poster svg');
  await p.evaluate(() => document.fonts.ready);
  if (mobile) await p.tap('#openLeft');
  await p.click('#rail-elements');
  await p.waitForFunction(() => document.querySelector('[data-element="star"] img')?.naturalWidth > 0);
  return p;
}
async function shot(p, name) {
  await p.mouse.move(0, 0);
  await p.waitForFunction(() => {
    const box = $('tiles').getBoundingClientRect();
    return [...$('tiles').querySelectorAll('img')].every((el) => {
      const b = el.getBoundingClientRect();
      return !b.width || b.top >= box.bottom || b.bottom <= box.top || el.naturalWidth;
    });
  });
  await p.screenshot({ path: dir + '/' + name + '.png' });
}
async function saveAs(p, sel) {
  const [file] = await Promise.all([p.waitForEvent('download'), p.click(sel)]);
  const filename = path.join(dir, file.suggestedFilename());
  await file.saveAs(filename);
  return filename;
}
async function pick(p, selector, file) {
  const [picker] = await Promise.all([p.waitForEvent('filechooser'), p.click(selector)]);
  await picker.setFiles(file);
}

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await open(browser);
    const meta = await p.evaluate(() => {
      const { all, sets, byId } = collectionState;
      return { all: all.length, ids: byId.size, packs: sets.filter((g) => !g.native).length,
        inert: document.querySelectorAll('script[id^="pack-"][type="application/octet-stream"]').length };
    });
    console.log('Initial library', meta);
    assert.equal(meta.all, 5958);
    assert.equal(meta.ids, meta.all);
    assert.equal(meta.packs, 107);
    assert(meta.inert > 90);
    await shot(p, 'browse');
    const queries = ['cat', 'kucing', 'phone', 'coffee', 'flower', 'delivery', 'birthday', 'school',
      'wedding', 'pelita', 'merdeka', 'pasar malam', 'kedai mamak', 'bazar Ramadan', 'kopitiam', 'kenduri', 'anak panah'];
    const report = await p.evaluate((words) => words.map((q) => {
      const start = performance.now();
      const matches = assetSearch(q);
      return [q, matches.length, matches[0]?.id, Math.round(performance.now() - start)];
    }), queries);
    console.log('Queries', report);
    assert(report.every(([, count]) => count > 0));
    for (const [, , id] of report.slice(0, 2)) assert.equal(id, 'core-cat');
    assert.equal(report[2][2], 'core-phone');
    const types = await p.evaluate(() => assetSearch('coffee').map((i) => i.category));
    assert(['Photos', 'Icons', 'Stickers'].every((c) => types.includes(c)));
    await p.fill('#query', 'pasar malam');
    await shot(p, 'pasar-malam');
    const choice = p.locator('.assetCell .element').first();
    const id = await choice.getAttribute('data-element');
    const name = await choice.getAttribute('title');
    await choice.focus();
    await p.keyboard.press('Tab');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#assetDetailArt');
    await p.click('#saveAsset');
    await p.click('[data-view="Saved"]');
    assert(await p.locator('[data-element="' + id + '"]').isVisible());
    await choice.click();
    assert.equal(await p.evaluate(() => layer().label), name);
    await p.click('[data-view="Recent"]');
    assert.equal(await choice.getAttribute('data-element'), id);
    await p.click('#detailMode');
    await choice.click();
    await p.click('#assetSimilar');
    assert.equal(await p.locator('[data-element="' + id + '"]').count(), 0);
    assert(await p.locator('.assetCell').count() > 1);
    await p.click('[data-view="Browse"]');
    for (const style of ['3D','Minimal','Hand-drawn','Retro','Flat','Outline']) {
      await p.selectOption('#assetStyle', style);
      assert(await p.locator('.assetCell').count() > 0);
    }
    await p.selectOption('#assetStyle', 'All');
    await p.selectOption('#elementfilter', 'Icons');
    assert.equal(await p.locator('.assetCell').count(), 48);
    await p.click('.moreAssets');
    assert.equal(await p.locator('.assetCell').count(), 96);
    await p.click('[data-view="Packs"]');
    await shot(p, 'packs');
    await p.fill('#query', 'kedai mamak');
    await p.locator('.packRow').filter({ hasText: /Kedai mamak/i }).click();
    await shot(p, 'pack');
    await p.click('#detailMode');
    await p.locator('.element').first().click();
    await p.waitForSelector('#assetDetailArt');
    await p.click('#close');
    await p.click('#detailMode');
    const portable = await saveAs(p, '#shareCollection');
    const bundle = await saveAs(p, '#downloadCollection');
    assert.equal(JSON.parse(fs.readFileSync(portable)).items.length, 50);
    assert.equal(fs.readFileSync(bundle).readUInt32LE(), 0x04034b50);
    await p.reload();
    await p.waitForSelector('#poster svg');
    await p.click('#rail-elements');
    for (const page of ['Saved', 'Recent']) {
      await p.click('[data-view="' + page + '"]');
      assert.equal(await choice.getAttribute('data-element'), id);
    }
    if (!process.env.FAST_TEST) {
      const results = await p.evaluate(async () => {
        let total = 0;
        const ids = new Set(), errors = [];
        for (const pack of collectionState.sets.filter((p) => !p.native)) {
          try {
            await openCollection(pack);
            const raw = JSON.parse(packSubmission(pack));
            checkSubmission(raw);
            for (const item of pack.items) {
              const vector = parseVector(elementSvg(item));
              const layer = shape('vector', vector.text, vector.fill, 0, 0, 360, 360);
              const s = make(doc.products[0], 'en', 'square');
              s.layers = [layer];
              render(s);
              recolorVector(layer, vectorColors(layer)[0], '#7241D3');
              if (!render(s).toUpperCase().includes('#7241D3')) throw Error('Recolour ' + item.id);
              ids.add(item.body);
              total++;
            }
          } catch (e) { errors.push([pack.id, e.message]); }
        }
        return [total, ids.size, errors];
      });
      console.log('Import, render and recolour', JSON.stringify(results).slice(0,900));
      assert.deepEqual(results, [5600, 5600, []]);
    }
    await p.close();

    const s = await open(browser, starter);
    await s.click('[data-view="Packs"]');
    const invalid = JSON.parse(fs.readFileSync(portable));
    invalid.author = '';
    await pick(s, '#importPack', { name: 'invalid.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(invalid)) });
    await s.waitForSelector('#okay');
    await s.click('#okay');
    await pick(s, '#importPack', portable);
    await s.waitForSelector('#installPack');
    assert(await s.isDisabled('#installPack'));
    await s.check('#confirmRights');
    await s.click('#installPack');
    await s.waitForSelector('#removeCollection');
    await s.locator('.element').first().click();
    const label = await s.evaluate(() => layer().label);
    assert(label);
    await s.reload();
    await s.waitForSelector('#poster svg');
    await s.click('#rail-elements');
    await s.click('[data-view="Packs"]');
    await s.locator('.packRow').filter({ hasText: /Kedai mamak/i }).click();
    await s.click('#removeCollection');
    await s.click('#confirmPackRemoval');
    await s.waitForSelector('#makePack');
    assert(await s.evaluate((name) => design().layers.some((l) => l.label === name), label));
    await s.click('#makePack');
    for (const [field, val] of Object.entries({ Name: 'Studio test', Author: 'Team',
      Source: 'Original artwork', Notice: 'Test artwork released under CC0', Tags: 'greeting' }))
      await s.fill('#pack' + field, val);
    await s.selectOption('#packLicense', 'CC0-1.0');
    await s.setInputFiles('#packFiles', {
      name: 'Greeting.svg', mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M0 0H20V20Z" fill="#336699"/></svg>'),
    });
    await s.click('#newPack button[type="submit"]');
    await s.check('#confirmRights');
    const created = await saveAs(s, '#submitPack');
    assert.equal(JSON.parse(fs.readFileSync(created)).author, 'Team');
    await s.close();
    for (const [width, height] of [[390,844],[320,650]]) {
      const m = await open(browser, full, width, height);
      await shot(m, 'phone-' + width);
      await m.fill('#query', 'pelita');
      assert(await m.evaluate(() => $('tiles').scrollWidth <= $('tiles').clientWidth + 1));
      await m.tap('#detailMode');
      await m.locator('.element').first().tap();
      await m.tap('#saveAsset');
      await m.tap('[data-view="Saved"]');
      await m.locator('.element').first().tap();
      assert.equal(await m.evaluate(() => layer().kind), 'vector');
      await m.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS offline library, matching, lazy loads, filters, related, save, history, pack review, import, export and touch');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });

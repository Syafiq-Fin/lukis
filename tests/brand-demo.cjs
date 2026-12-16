// Run after building the local editor and homepage. No network access required.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const url = pathToFileURL(process.argv[2] || 'dist/index.html').href + '#campaign';
const examples = [
  ['restaurant', 'restaurant.', 'Kedai Pagi'],
  ['barber', 'barbershop.', 'Sikat Club'],
  ['school', 'school.', 'Sekolah Ria'],
  ['event', 'event.', 'Gema Fest'],
];
const pieces = ['menu', 'logo', 'box'];

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const page = async (reducedMotion = 'reduce') => {
    const p = await b.newPage({ offline: true, viewport: { width: 1440, height: 930 }, reducedMotion });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  try {
    const p = await page();
    await p.goto(url);
    await p.evaluate(() => document.fonts.ready);
    const tab = (id) => '#kitTabs [data-kit="' + id + '"]';
    assert.equal(await p.getAttribute('#kitPlay', 'data-playing'), 'false');
    const signatures = pieces.map(() => new Set());
    for (const [id, title, initial] of examples) {
      await p.click(tab(id));
      assert.equal(await p.textContent('#kitTitle'), title);
      assert.equal(await p.inputValue('#restaurant'), initial);
      assert.equal(await p.locator('#mascots button').count(), 3);
      assert.equal(await p.locator('#paint button').count(), 5);
      for (const width of [320, 360, 390, 600, 940, 941, 1024, 1140, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        assert(
          await p.evaluate(() => {
            const demo = document.querySelector('#campaign');
            const title = document.querySelector('#demotitle');
            return (
              document.documentElement.scrollWidth <= innerWidth &&
              demo.scrollWidth <= demo.clientWidth &&
              title.scrollWidth <= title.clientWidth + 1 &&
              [...demo.querySelectorAll('.kit-switch button')].every(
                (b) => b.clientWidth >= 42 && b.getBoundingClientRect().height >= 44,
              )
            );
          }),
          id + ' layout at ' + width,
        );
      }
      const name = 'Studio ' + id;
      await p.fill('#restaurant', name);
      await p.click('#mascots button:nth-child(2)');
      await p.click('#paint button:last-child');
      const href = await p.locator('#createKit').evaluate((a) => a.href);
      const config = new URLSearchParams(new URL(href).hash.slice(1));
      assert.equal(config.get('kit'), id === 'restaurant' ? null : id);
      assert.equal(config.get('palette'), 'plum');
      for (const [i, piece] of pieces.entries()) {
        const art = '#' + piece + 'Art';
        assert.equal(await p.textContent(art + ' text[data-layer="restaurant-name"]'), name);
        signatures[i].add(
          await p
            .locator(art + ' [data-layer]')
            .evaluateAll((nodes) => nodes.map((n) => n.dataset.layer).join(',')),
        );
        await p.click(art);
        const downloaded = p.waitForEvent('download');
        await p.click('#saveProof');
        const png = await downloaded;
        const data = fs.readFileSync(await png.path());
        assert.equal(data.readUInt32BE(16), 1080);
        assert.equal(data.readUInt32BE(20), piece === 'menu' ? 1350 : 1080);
        assert(png.suggestedFilename().startsWith(name + ' - '));
        await p.click('#dismissProof');
      }
      await p.click(tab(id === 'restaurant' ? 'event' : 'restaurant'));
      await p.click(tab(id));
      assert.equal(await p.locator('#createKit').evaluate((a) => a.href), href);
      const e = await page();
      await e.goto(href);
      await e.click('#addKit');
      const getScenes = () =>
        e.evaluate(() =>
          doc.boards
            .map((board) => {
              const s = design(board, board.lang, board.size);
              return [
                s.template,
                s.layers.find((l) => l.id === 'restaurant-name').text,
                s.layers.find((l) => l.id === 'mascot').text,
                render(s).includes('data-overflow="false"'),
              ];
            })
            .sort(),
        );
      const expected = (label) =>
        pieces
          .map((key) => [
            id + '-' + key,
            label,
            config.get('mascot') + (id === 'restaurant' ? '' : '-fill'),
            true,
          ])
          .sort();
      assert.deepEqual(await getScenes(), expected(name));
      await e.fill('#kitName', 'Ria Club');
      await e.press('#kitName', 'Tab');
      assert.deepEqual(await getScenes(), expected('Ria Club'));
      assert(await e.evaluate(() => !!validate(JSON.parse(serializeProject()))));
      await e.click('#undo');
      assert.deepEqual(await getScenes(), expected(name));
      await e.click('#undo');
      assert.equal(await e.evaluate(() => doc.boards?.length || 0), 0);
      await e.close();
      console.log(id, 'layout, customisation, three downloads, editor, rename and undo passed');
    }
    assert.deepEqual(
      signatures.map((s) => s.size),
      [4, 4, 4],
    );
    await p.close();

    const rotating = await page('no-preference');
    await rotating.goto(url);
    await rotating.locator('#kitStage').scrollIntoViewIfNeeded();
    for (const [id, title, initial] of [...examples.slice(1), examples[0]]) {
      await rotating.waitForSelector(tab(id) + '[aria-pressed=true]');
      assert.equal(await rotating.textContent('#kitTitle'), title);
      assert.deepEqual(
        await rotating.locator('#kitStage text[data-layer="restaurant-name"]').allTextContents(),
        Array(3).fill(initial),
      );
    }
    await rotating.fill('#restaurant', 'In progress');
    assert.equal(await rotating.getAttribute('#kitPlay', 'data-playing'), 'false');
    await rotating.waitForTimeout(5250);
    assert.equal(await rotating.inputValue('#restaurant'), 'In progress');
    await rotating.click('#kitPlay');
    await rotating.waitForSelector(tab('barber') + '[aria-pressed=true]');
    await rotating.click('#kitPlay');
    assert.equal(await rotating.getAttribute('#kitPlay', 'data-playing'), 'false');
    assert.deepEqual(errors, []);
    console.log('Automatic cycle, pause on edit and manual playback passed');
  } finally {
    await b.close();
  }
})();

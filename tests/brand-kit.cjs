// The same self-contained HTML users receive. Exercise real dialogs and edits.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(process.argv[2] || 'dist/Lukis.html').href;
(async () => {
  const browser = await chromium.launch();
  try {
    const errors = [];
    const p = await browser.newPage({
      viewport: { width: 1400, height: 920 },
      reducedMotion: 'reduce',
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    p.setDefaultTimeout(6000);
    await p.goto(url);
    await p.waitForSelector('#poster svg');
    const open = async (kind, layerId = '', page = 0) => {
      await p.evaluate(
        ([section, id, pos]) => {
          go(key(doc.products[pos], 'en', 'portrait'));
          pick(id);
          brandKitDialog(section);
        },
        [kind, layerId, page],
      );
    };
    const commit = async (action) => {
      await p.click('#bk' + action);
      assert.equal(
        await p.locator('#modal').isVisible(),
        false,
        await p
          .locator('#dialogBody')
          .innerText()
          .catch(() => ''),
      );
    };
    const snapshot = () => p.evaluate(() => JSON.stringify(doc));
    const links = () =>
      p.evaluate(() =>
        [0, 1, 2, 3].map((i) => {
          const id = key(doc.products[i], 'en', 'portrait');
          const scene = design(doc.products[i], 'en', 'portrait');
          const layer = scene.layers.find((l) => l.id === 'title');
          return [layer.fill, layer.brandLinks?.colour || null, !!doc.approved[id]];
        }),
      );
    const history = async (undoing = true) =>
      p.evaluate((back) => (back ? historyStep(undo, redo) : historyStep(redo, undo)), undoing);

    // Opening a preview and cancelling must leave no drafts in a project.
    const initial = await snapshot();
    await p.click('#openKit');
    await p.fill('#bkPaintHex', '#aa9911');
    await p.keyboard.press('Escape');
    assert.equal(await snapshot(), initial);
    await p.evaluate(() => {
      for (const r of doc.products.slice(0, 4)) doc.approved[key(r, 'en', 'portrait')] = true;
      pick('title');
    });
    await p.click('#objKit');
    await p.fill('#bkName', 'Ink');
    await p.fill('#bkPaintHex', 'xyz');
    await p.click('#bkLink');
    assert.equal(await p.locator('#bkError').isVisible(), true);
    const before = await links();
    await p.fill('#bkPaintHex', before[0][0]);
    await commit('Link');
    const id = await p.evaluate(() => doc.brandKit[0].id);
    assert.deepEqual((await links())[0], [before[0][0], id, true]);
    for (const i of [1, 2]) {
      await open('colour', 'title', i);
      await commit('Link');
    }
    await p.evaluate(() => {
      changeLayer((l) => (l.locked = true));
      for (const r of doc.products.slice(0, 4)) doc.approved[key(r, 'en', 'portrait')] = true;
    });
    await open('colour', 'title');
    const original = await snapshot();
    const depth = await p.evaluate(() => undo.length);
    const locked = await p.evaluate(() =>
      JSON.stringify(design(doc.products[2], 'en', 'portrait')),
    );
    await p.fill('#bkPaintHex', '#282abc');
    await commit('Save');
    const after = await snapshot();
    assert.equal(await p.evaluate(() => undo.length), depth + 1);
    assert.deepEqual(await links(), [
      ['#282ABC', id, false],
      ['#282ABC', id, false],
      [before[0][0], id, true],
      before[3],
    ]);
    assert.equal(
      await p.evaluate(() => JSON.stringify(design(doc.products[2], 'en', 'portrait'))),
      locked,
    );
    assert.equal(await p.evaluate(() => exportFrame(design()).svg.includes('#282ABC')), true);
    await history();
    assert.equal(await snapshot(), original);
    await history(false);
    assert.equal(await snapshot(), after);

    await open('text', 'price');
    assert.equal(await p.locator('#bkLink').count(), 0);
    assert.match(await p.locator('.bkSummary').innerText(), /source/);
    await p.keyboard.press('Escape');
    for (const i of [0, 1]) {
      await open('text', 'brand', i);
      if (!i) await p.fill('#bkText', 'Kopi & Co.');
      await commit('Link');
    }
    await open('text', 'brand');
    await p.fill('#bkText', 'Kopi 24');
    await commit('Save');
    assert.deepEqual(
      await p.evaluate(() =>
        doc.products
          .slice(0, 2)
          .map((r) => design(r, 'en', 'portrait').layers.find((l) => l.id === 'brand').text),
      ),
      ['Kopi 24', 'Kopi 24'],
    );
    await p.evaluate(() => changeLayer((l) => (l.text = 'My own copy')));
    assert.equal(await p.evaluate(() => layer().brandLinks?.text), undefined);

    await open('type', 'title');
    await p.selectOption('#bkFont', 'mono');
    await p.fill('#bkPx', '90');
    await p.fill('#bkWeight', '700');
    await p.check('#bkitalic');
    await commit('Link');
    assert.deepEqual(
      await p.evaluate(() => [layer().font, layer().px, layer().weight, layer().italic]),
      ['mono', 90, 700, true],
    );
    await p.evaluate(() => changeLayer((l) => (l.x += 8)));
    assert.equal(await p.evaluate(() => Object.keys(layer().brandLinks).length), 2);
    await p.evaluate(() => changeLayer((l) => (l.px = 95)));
    assert.deepEqual(await p.evaluate(() => layer().brandLinks), { colour: id });
    await open('colour', 'title');
    await commit('Unlink');
    assert.equal((await links())[0][1], null);
    assert.equal((await links())[0][0], '#282ABC');

    await open('colour');
    await p.click('#bkNew');
    await p.fill('#bkName', 'Paper');
    await p.fill('#bkPaintHex', '#ddf');
    await commit('Link');
    assert.equal(await p.evaluate(() => design().bg), '#DDDDFF');
    await open('colour');
    await p.click('#bkRemove');
    await commit('Delete');
    assert.deepEqual(await p.evaluate(() => [design().bg, !!design().brandBackground]), [
      '#DDDDFF',
      false,
    ]);
    await open('logo');
    await p.setInputFiles('#bkUpload', {
      name: 'Spark.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10" fill="#ff6600"/></svg>',
      ),
    });
    await p.waitForFunction(() => $('bkChoose').textContent.includes('Replace'));
    await commit('Insert');
    const logo = await p.evaluate(() => layer());
    assert.equal(logo.kind, 'vector');
    assert.equal(logo.label, 'Spark');
    await open('logo', '', 1);
    await commit('Insert');
    assert.equal(await p.evaluate(() => layer().text), logo.text);
    assert.notEqual(await p.evaluate(() => layer().id), logo.id);

    // A variable attached to the main component also updates its copies.
    await p.evaluate(() => {
      go(key(doc.products[0], 'en', 'portrait'));
      pick('brand');
      createComponent([layer()], 'Wordmark');
      go(key(doc.products[1], 'en', 'portrait'));
      insertComponent([...componentLibrary().values()][0]);
    });
    await open('colour', 'brand');
    await commit('Link');
    await open('colour', 'brand');
    await p.fill('#bkPaintHex', '#443322');
    await commit('Save');
    const instanceColour = () =>
      p.evaluate(
        () => design(doc.products[1], 'en', 'portrait').layers.find((l) => l.component).fill,
      );
    assert.equal(await instanceColour(), '#443322');
    await history();
    assert.equal(await instanceColour(), '#282ABC');

    // Persistence, malformed imports, and cross-site scripting checks.
    const roundtrip = await p.evaluate(() => {
      const copy = JSON.parse(JSON.stringify(doc));
      if (!sameValues(validate(copy), doc)) return false;
      const bad = [
        (d) => {
          d.brandKit[0].value = '"><img src=x>';
        },
        (d) => {
          d.brandKit.find((x) => x.kind === 'type').value.px = Infinity;
        },
        (d) => {
          d.brandKit.find((x) => x.kind === 'logo').value.text = '<svg/>';
        },
        (d) => {
          d.brandKit.push(d.brandKit[0]);
        },
        (d) => {
          d.scenes[key()].layers[0].brandLinks = { opacity: 'u123' };
        },
      ];
      return bad.every((fn) => {
        const d = structuredClone(doc);
        fn(d);
        try {
          validate(d);
          return false;
        } catch {
          return true;
        }
      });
    });
    assert.equal(roundtrip, true);
    await p.setViewportSize({ width: 375, height: 812 });
    for (const section of ['colour', 'text', 'type', 'logo']) {
      await open(section, 'brand');
      assert.equal(
        await p.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth),
        true,
        section,
      );
      await p.keyboard.press('Escape');
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS Brand Kit • cross-page variables, type, logos, approval scope, locks, history, imports and phone layout',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

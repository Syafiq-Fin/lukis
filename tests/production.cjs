// Offline regression checks against the actual standalone editor and its downloads.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const dest = (name) => path.resolve('proof/lab', name);
fs.mkdirSync(dest('.'), { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({
    acceptDownloads: true,
    viewport: { width: 1440, height: 920 },
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  p.setDefaultTimeout(8500);
  const download = async (selector, file) => {
    const [d] = await Promise.all([p.waitForEvent('download'), p.click(selector)]);
    await d.saveAs(dest(file));
    await p.waitForSelector('#modal', { state: 'hidden' });
    return fs.readFileSync(dest(file));
  };
  const stage = async (width) => p.setViewportSize({ width, height: 920 });
  const snap = (name) => p.locator('#modal').screenshot({ path: dest(name + '.png') });
  const close = async () => {
    await p.keyboard.press('Escape');
    await p.waitForSelector('#modal', { state: 'hidden' });
  };
  const tool = async (id) => {
    await p.click('#studioTools');
    await p.click('#tool-' + id);
  };
  const fits = async () =>
    assert.deepEqual(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '#modal,#dialogBody,#studioList,#packStudio,#simulation,#exportForm',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.id, el.scrollWidth, el.clientWidth]),
      ),
      [],
    );
  try {
    await p.goto(pathToFileURL(path.resolve('dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    const stock = await p.evaluate(() => serializeProject());
    await p.evaluate(
      () =>
        ($('projectName').textContent =
          'Annual seasonal promotion in Malaysia for October, November and December'),
    );
    for (const width of [1440, 1231, 1101, 981, 781, 768, 671, 670, 452, 390, 357, 320]) {
      await stage(width);
      assert(await p.isVisible('#redo'));
      if (width >= 375) assert(await p.isVisible('#commands'));
      const bounds = await p.evaluate(() =>
        ['export', 'studioTools', 'project'].map((id) => {
          const { x, width, right } = $(id).getBoundingClientRect();
          return [x, width, right];
        }),
      );
      assert(
        bounds.every(([x, w, right]) => x >= 0 && w > 0 && right <= width),
        width + ' header ' + JSON.stringify(bounds),
      );
      if ([1440, 390, 320].includes(width)) {
        await p.click('#studioTools');
        await fits();
        if (width !== 320) await snap('tools-' + width);
        await close();
      }
    }
    await stage(1440);
    await p.reload();
    await p.waitForSelector('#poster svg');
    await tool('context');
    for (const mode of ['feed', 'story', 'chat', 'notice', 'print', 'board', 'dim']) {
      await p.selectOption('#simMode', mode);
      await p.waitForFunction(
        (m) =>
          $('simStage')?.dataset.mode === m &&
          $('simImage')?.naturalWidth > 0 &&
          $('simResults').querySelector('p'),
        mode,
      );
      if (mode === 'story') await snap('story');
      if (mode === 'chat') {
        await p.selectOption('#simQuality', '35');
        await p.waitForFunction(() => $('simImage')?.naturalWidth === 480);
        assert((await p.getAttribute('#simImage', 'src')).startsWith('data:image/jpeg'));
      }
      if (mode === 'board') await p.selectOption('#simDistance', '60');
      if (mode === 'print') await p.selectOption('#simPaper', 'a3');
    }
    for (const vision of ['gray', 'protan', 'deutan', 'tritan']) {
      await p.evaluate(() => ($('simImage').id = 'previous'));
      await p.selectOption('#simVision', vision);
      await p.waitForFunction(() => $('simImage')?.naturalWidth > 0);
    }
    for (const width of [390, 320]) {
      await stage(width);
      await fits();
    }
    await close();
    await stage(1440);
    assert.equal(await p.evaluate(() => serializeProject()), stock);
    console.log('Responsive tools, 7 previews and 4 colour simulations passed');
    await tool('preset');
    await p.waitForSelector('#exportCheck[data-state="clear"]');
    await p.selectOption('#scope', 'all');
    await p.waitForFunction(
      () => $('exportCheck').textContent.includes('180') && !$('exportCheck').disabled,
    );
    assert.equal(await p.getAttribute('#exportCheck', 'data-state'), 'clear');
    await p.selectOption('#scope', 'one');
    await p.check('#out-svg');
    await p.check('input[name=density][value="2"]');
    await p.fill('#outName', '{n}-{name}');
    await p.fill('#presetName', 'Proof set');
    await p.check('#withRecovery');
    await p.click('#presetSave');
    assert.equal(await p.inputValue('#presetList'), '0');
    await close();
    await p.reload();
    await p.waitForSelector('#poster svg');
    await tool('preset');
    await p.selectOption('#presetList', '0');
    assert((await p.isChecked('#out-svg')) && (await p.isChecked('#out-png')));
    assert(await p.isChecked('input[name=density][value="2"]'));
    assert.equal(await p.inputValue('#outName'), '{n}-{name}');
    assert(!(await p.isChecked('#withRecovery')));
    await p.click('#presetRemove');
    assert.equal(await p.inputValue('#presetList'), '');
    await snap('presets');
    for (const width of [390, 320]) {
      await stage(width);
      await fits();
    }
    await stage(1440);
    await close();
    console.log('Preflight of 180 designs and preset persistence passed');
    const plain = await (async () => {
      await p.click('#export');
      return download('#go', 'plain.png');
    })();
    assert(!plain.includes(Buffer.from('luKS')));
    const secret = 'Hidden artwork should stay private';
    await p.evaluate(
      (secret) =>
        edit(() => {
          const s = changeScene();
          s.layers.push({
            ...s.layers.find((l) => l.id === 'title'),
            hidden: true,
            id: 'hidden-sample',
            text: secret,
          });
        }),
      secret,
    );
    const expected = await p.evaluate(() =>
      design()
        .layers.filter((l) => !l.hidden)
        .map((l) => l.id),
    );
    for (const format of ['png', 'svg']) {
      await tool('preset');
      if (format === 'svg') {
        await p.check('#out-svg');
        await p.uncheck('#out-png');
      }
      await p.check('#withRecovery');
      const filename = 'editable.' + format;
      const raw = await download('#go', filename);
      assert(raw.includes(Buffer.from(format === 'png' ? 'luKS' : 'lukis-editable')));
      if (format === 'png') {
        const bad = Buffer.from(raw);
        bad[bad.indexOf('luKS') + 7] ^= 1;
        assert.match(
          await p.evaluate((data) => {
            try {
              unpackArtwork(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
            } catch (e) {
              return e.message;
            }
          }, bad.toString('base64')),
          /damaged/,
        );
      }
      await p.setInputFiles('#recoverInput', dest(filename));
      await p.waitForSelector('#openRecovery');
      await p.click('#openRecovery');
      await p.waitForFunction(() => doc.products.length === 1);
      assert.deepEqual(await p.evaluate(() => design().layers.map((l) => l.id)), expected);
      assert(!(await p.evaluate((t) => serializeProject().includes(t), secret)));
      await p.click('#undo');
      await p.waitForFunction(() => doc.products.length === 30);
    }
    console.log('PNG and SVG recovery round trips, privacy defaults, CRC and undo passed');
    const file = {
      name: 'Circle.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><path fill="#c85321" stroke="#151515" stroke-width="4" d="M12 10h60v60H12Z"/></svg>',
      ),
    };
    await p.setInputFiles('#image', [file, { ...file, name: 'CIRCLE.svg' }]);
    await p.waitForFunction(() => selection.size === 2);
    await tool('pack');
    await p.waitForSelector('#packZip:enabled');
    assert.equal(await p.innerText('#packTotal'), '2 assets');
    await p.selectOption('#packInk', 'pair');
    await p.selectOption('#packWeight', '2');
    await p.selectOption('#packSize', '24');
    await p.selectOption('#packSpace', '12');
    await p.waitForFunction(
      () =>
        [...$('packGrid').querySelectorAll('img')].filter(
          (img) => img.naturalWidth === 24 && img.clientWidth === 24,
        ).length === 4,
    );
    await snap('assets');
    for (const width of [390, 320]) {
      await stage(width);
      await fits();
    }
    await stage(1440);
    await p.selectOption('#packSize', '512');
    await stage(320);
    await fits();
    assert.equal(await p.evaluate(() => $('packGrid').querySelector('img').clientWidth), 512);
    await stage(1440);
    await p.selectOption('#packSize', '24');
    await download('#packZip', 'artwork.zip');
    // A broken autosave never becomes the sample on its original history.
    const prior = await p.evaluate(() => {
      localStorage.setItem('lukis.v3', 'broken draft 1');
      return versionIdentity().project;
    });
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert.notEqual(prior, await p.evaluate(() => versionIdentity().project));
    assert.equal(await p.evaluate(() => localStorage.getItem(rescueKey)), 'broken draft 1');
    await p.click('#project');
    const [rescue] = await Promise.all([p.waitForEvent('download'), p.click('#rescueFile')]);
    assert.equal(fs.readFileSync(await rescue.path(), 'utf8'), 'broken draft 1');
    await close();
    await p.evaluate(() => localStorage.setItem('lukis.v3', 'broken draft 2'));
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert(await p.evaluate(() => pauseAutosave));
    assert.equal(await p.evaluate(() => localStorage.getItem('lukis.v3')), 'broken draft 2');
    await p.click('#project');
    const [second] = await Promise.all([p.waitForEvent('download'), p.click('#rescueFile')]);
    assert.equal(fs.readFileSync(await second.path(), 'utf8'), 'broken draft 2');
    await p.click('#resumeSave');
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem('lukis.v3')).products.length),
      30,
    );
    console.log('Damaged autosaves retained and separate history created');
    assert.deepEqual(errors, []);
    console.log('Asset pack previews and download passed without browser errors or network access');
  } catch (e) {
    console.error(
      await p.evaluate(() => ({
        dialog: $('modal').innerText.slice(-500),
        status: $('status').innerText,
      })),
      errors,
    );
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

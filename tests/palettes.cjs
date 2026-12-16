// Run after python3 build.py. Exercise the compiled, self-contained editor.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const app = pathToFileURL(process.argv[2] || 'dist/Lukis.html').href;
const errors = [];
const choices = '#paletteChoices label:has(input[type=radio])';
const state = (p) =>
  p.evaluate(() => ({
    scene: design(),
    approvals: doc.approved,
    edits: undo.length,
    theme: document.documentElement.dataset.theme,
    stored: localStorage.getItem('lukis.theme'),
    svg: exportFrame(design()).svg,
  }));

// Keep imported artwork, locked paint, and all non-colour fields intact.
async function checkScenes() {
  const base = make(row());
  const vector = await parseVector(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4">' +
      '<rect width="4" height="4" fill="' +
      base.bg +
      '"/></svg>',
  );
  const photo = document.createElement('canvas');
  photo.width = photo.height = 4;
  photo.getContext('2d').fillRect(0, 0, 4, 4);
  const layer = base.layers[0];
  const protectedLayers = [
    { ...layer, locked: true },
    { ...layer, id: 'vector-1', kind: 'vector', text: vector.text, fill: vector.fill },
    { ...layer, id: 'photo-1', kind: 'image', text: photo.toDataURL() },
  ];
  const prints = Prints.groups.flat().map(([id]) => Prints.fromId('print1-' + id + '-12345678'));
  const samples = [...TEMPLATES, ...prints].map((t) => t.build(base));
  for (const palette of Object.keys(RestaurantKit.palettes)) {
    for (const kind of ['menu', 'logo', 'box']) {
      samples.push(RestaurantKit.build(base, { ...RestaurantKit.defaults, palette }, kind));
    }
  }
  const lockedArt = {
    ...base,
    layers: base.layers.map((l) => ({ ...l, locked: l.kind === 'art' })),
  };
  samples.push(lockedArt);
  samples.push(
    { ...base, template: 'blank', layers: [], bg: '#FFFFFF' },
    { ...base, layers: protectedLayers },
  );
  const structure = (s) => JSON.stringify(s.layers.map(({ fill, ...rest }) => rest));
  let count = 0;
  for (const source of samples) {
    const before = JSON.stringify(source);
    const colours = new Set();
    for (const palette of Object.values(artworkPalettes)) {
      const next = recolourScene(source, palette);
      if (JSON.stringify(source) !== before || structure(source) !== structure(next))
        throw Error('Palette modified source data or layout');
      if (
        source.layers === protectedLayers &&
        JSON.stringify(next.layers) !== JSON.stringify(protectedLayers)
      )
        throw Error('Palette changed a locked layer or imported artwork');
      if (source === lockedArt && next.accent !== source.accent)
        throw Error('A locked illustration changed accent');
      if (
        source.template === 'restaurant-box' &&
        next.layers.some((l) => l.kind === 'text' && inspectionRatio(l.fill, '#FFF6DF') < 4.5)
      )
        throw Error('Low contrast on cream packaging');
      if (palette.dark !== undefined) {
        const stock = palette.dark ? palette.ink : palette.paper;
        if (source.template !== 'restaurant-box' && next.bg !== stock)
          throw Error(palette.name + ' lost its background');
        // Locked paint cannot follow a change of background.
        if (
          source.layers !== protectedLayers &&
          inspectScene(next, null).some((issue) => issue.code === 'contrast')
        )
          throw Error(palette.name + ' has low contrast on sample ' + samples.indexOf(source));
      }
      if (!versionEqual(next, recolourScene(next, palette)))
        throw Error('Reapplying a palette drifted on sample ' + samples.indexOf(source));
      colours.add(exportFrame(next).svg);
      count++;
    }
    if (colours.size !== 9)
      throw Error('Expected nine distinct colourways for sample ' + samples.indexOf(source));
  }
  return count;
}

(async () => {
  fs.mkdirSync('proof/palettes', { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const mobile of [false, true]) {
      const p = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: 'reduce',
      });
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('request', (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      const press = (id) => (mobile ? p.tap(id) : p.click(id));
      await p.goto(app);
      await p.waitForSelector('#poster svg');
      if (mobile) await press('#openRight');
      else {
        console.log(await p.evaluate(checkScenes), 'palette exports checked');
        const original = await state(p);
        await press('#editorThemes');
        await press('#themeChoices label:has(input[value="midnight"])');
        await press('#themeDone');
        assert.deepEqual(await state(p), { ...original, theme: 'midnight', stored: 'midnight' });
      }
      const other = await p.evaluate(() => {
        const id = key(doc.products[1]);
        doc.approved[key()] = doc.approved[id] = true;
        save();
        return id;
      });
      const before = await state(p);
      await press('#artworkPalettes');
      const labels = p.locator(choices);
      assert.equal(await labels.count(), 9);
      assert.deepEqual((await labels.allInnerTexts()).slice(0, 3), ['Volt', 'Sorbet', 'Ember']);
      assert(await p.evaluate(() => $('modal').scrollHeight <= $('modal').clientHeight + 1));
      assert.equal(
        new Set((await labels.allInnerTexts()).map((s) => s.trim()).filter(Boolean)).size,
        9,
      );
      const preview = p.locator('#palettePreview img, img#palettePreview');
      const sources = new Set();
      for (const i of [0, 1, 2]) {
        if (mobile) await labels.nth(i).tap();
        else await labels.nth(i).click();
        assert(await labels.nth(i).locator('input').isChecked());
        await preview.evaluate((img) => img.decode());
        sources.add(await preview.getAttribute('src'));
      }
      assert.equal(sources.size, 3);
      assert.deepEqual(await state(p), before);
      assert(await p.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth + 1));
      await p.screenshot({ path: 'proof/palettes/' + (mobile ? 'phone' : 'desktop') + '.png' });
      if (!mobile) {
        await press('#comparePalette');
        assert(await p.isDisabled('#applyPalette'));
        assert.equal(
          await preview.evaluate((el) => decodeURIComponent(el.src.split(',').slice(1).join(','))),
          before.svg,
        );
        await labels.nth(2).click();
        assert(await p.isEnabled('#applyPalette'));
        await press('#cancelPalette');
        assert.deepEqual(await state(p), before);
        await press('#artworkPalettes');
        await labels.nth(2).click();
      }
      const expected = await p.evaluate(() =>
        recolourScene(design(), Object.values(artworkPalettes)[2]),
      );
      await press('#applyPalette');
      assert(await p.isHidden('#modal'));
      const after = await state(p);
      assert.equal(after.edits, before.edits + 1);
      assert.deepEqual(after.approvals, { [other]: true });
      assert.equal(after.theme, before.theme);
      assert.equal(after.stored, before.stored);
      assert.deepEqual(after.scene, expected);
      assert.notEqual(after.svg, before.svg);
      assert(await p.evaluate(() => Object.keys(doc.scenes).length === 1 && !!doc.scenes[key()]));
      if (!mobile) {
        await press('#artworkPalettes');
        assert(await labels.nth(2).locator('input').isChecked());
        assert(await p.isDisabled('#applyPalette'));
        await p.keyboard.press('Escape');
        await press('#undo');
        assert.deepEqual(await state(p), before);
        await press('#redo');
        assert.deepEqual(await state(p), after);
        await p.reload();
        await p.waitForSelector('#poster svg');
        assert.deepEqual(await state(p), { ...after, edits: 0 });
        await press('#artworkPalettes');
        await p.keyboard.press('ArrowRight');
        assert(await p.isEnabled('#applyPalette'));
        // Simulate a pending import completing while the preview is open.
        await p.evaluate(() => {
          changeScene().layers[0].label = 'Imported';
        });
        await press('#applyPalette');
        assert.equal(await p.evaluate(() => design().layers[0].label), 'Imported');
        assert.match(await p.innerText('#dialogBody'), /design changed/);
      }
      await p.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      'Palette preview, cancel, scoped apply, approvals, undo, redo, reload and touch passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

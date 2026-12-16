// Personal files stay closed. All fixtures and catalogue assets are bundled.
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

async function verify(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.goto(pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href);
  await page.waitForSelector('#poster svg');
  const before = await page.evaluate(() => [serializeProject(), undo.length, redo.length]);
  const brief = {
    title: 'Kopi Pagi',
    eyebrow: 'KUALA LUMPUR',
    subtitle: 'Freshly brewed, every morning.',
    price: 'RM 6.90',
    cta: 'Order now',
    style: 'Playful, retro Malaysian coffee shop',
  };
  const summary = await page.evaluate(async (brief) => {
    const result = [];
    for (const size of Object.keys(SIZES)) {
      const source = make(row(), 'ms', size);
      const privateCopy = 'DO NOT SHARE PRIVATE COPY';
      source.name = privateCopy;
      source.layers[0].text = privateCopy;
      source.layers[0].hidden = true;
      source.meta = privateCopy;
      const original = JSON.stringify(source);
      const items = await studioDirections(brief, source);
      if (original !== JSON.stringify(source) || JSON.stringify(items).includes(privateCopy))
        throw Error('Source leaked or changed');
      if (new Set(items.map((item) => item.name)).size !== 3)
        throw Error('Expected three unique names');
      if (new Set(items.map((item) => item.scene.layers.map((l) => l.kind).join('-'))).size !== 3)
        throw Error('Expected distinct layer compositions');
      for (const { scene } of items) {
        if (
          scene.size !== size ||
          scene.lang !== 'ms' ||
          scene.sku !== source.sku ||
          overflow(scene)
        )
          throw Error('Scene mismatch');
        const layers = scene.layers;
        for (const field of ['title', 'price', 'cta']) {
          const matches = layers.filter((l) => l.role === field);
          if (matches.length !== 1 || matches[0].text !== brief[field])
            throw Error('Missing semantic role ' + field);
        }
        for (const field of ['eyebrow', 'subtitle'])
          if (!layers.some((l) => l.kind === 'text' && l.text === brief[field]))
            throw Error('Missing ' + field);
        if (
          layers.some(
            (l) => ['title', 'cta', 'price'].includes(l.id) || l.component || l.brandLinks,
          )
        )
          throw Error('Unexpected campaign binding');
        if (
          layers
            .map(bounds)
            .some(
              (l) =>
                l.x < -0.01 || l.y < -0.01 || l.x + l.w > 1080.01 || l.y + l.h > SIZES[size] + 0.01,
            )
        )
          throw Error('Layer outside the artboard');
        result.push(scene.layers.length);
      }
    }
    return result;
  }, brief);
  assert.equal(summary.length, 9);
  assert.ok(
    await page.evaluate(async () => {
      const directions = await studioDirections(
        { title: 'Kopi Pagi' },
        make(row(), 'en', 'square'),
      );
      return directions.every(({ scene }) =>
        scene.layers.map(bounds).every((l) => l.y + l.h <= 1080.01),
      );
    }),
  );
  const brand = await page.evaluate(async () => {
    const kit = [
      { kind: 'colour', id: 'ublue', name: 'Blue', value: '#2335CC' },
      { kind: 'colour', id: 'ucream', name: 'Cream', value: '#FFF5DA' },
      { kind: 'colour', id: 'uorange', name: 'Orange', value: '#FF742E' },
      {
        kind: 'type',
        id: 'utitle',
        name: 'Headline',
        value: kitType({ font: 'sans', weight: 800, px: 170 }),
      },
      { kind: 'text', id: 'usecret', name: 'Private', value: 'Private brand text' },
    ];
    const form = { title: 'Bunga & Co.', style: 'Floral', asset_id: 'photo:vase' };
    const drafts = await studioDirections(form, design(), kit);
    const q = await studioDirections(form, design(), kit);
    if (!sameValues(q, drafts)) throw Error('Same inputs did not reproduce the same designs');
    if (JSON.stringify(drafts).includes('Private brand text')) throw Error('Unexpected brand data');
    const scenes = drafts.map((d) => d.scene);
    return {
      brand: scenes.every(
        (s) => kit.some((k) => kitLinked(s, k)) && s.layers.some((l) => l.brandLinks?.colour),
      ),
      fonts: scenes.map((s) => s.layers.find((l) => l.role === 'title').font),
      photo: scenes[1].layers.find((l) => l.kind === 'image').photoId,
      noPlaceholder: scenes.every((s) => !s.layers.some((l) => ['price', 'cta'].includes(l.role))),
    };
  });
  assert.deepEqual(brand, {
    brand: true,
    fonts: ['sans', 'sans', 'sans'],
    photo: 'vase',
    noPlaceholder: true,
  });
  const catalogue = await page.evaluate(async () => {
    const result = [];
    for (const key of [
      'photo:mist',
      'art:bao',
      'icon:music-notes',
      'icon:coffee-regular',
      'icon:coffee-duotone',
    ]) {
      const layer = await studioAssetLayer(key);
      render({ ...design(), layers: [layer] });
      result.push(layer.kind);
    }
    return result;
  });
  assert.deepEqual(catalogue, ['image', 'art', 'icon', 'icon', 'icon']);
  for (const broken of [
    { title: ' ' },
    { title: 'x'.repeat(121) },
    { title: 'x', price: 'hidden\ncopy' },
    { title: 'x', asset_id: 'photo:../../secret' },
    { title: 'x', asset_id: 'icon:constructor' },
    { title: 'x', asset_id: 'photo:unknown' },
    { title: 'x', asset_id: 'art:unknown' },
    { title: 'x', asset_id: 'https://example.org/image' },
  ])
    await assert.rejects(page.evaluate((b) => studioDirections(b, design()), broken));

  // Verify native export parity for each of the three distinct layouts.
  const output = path.resolve('proof/directions');
  fs.mkdirSync(output, { recursive: true });
  const items = await page.evaluate(
    async (brief) =>
      (await studioDirections(brief, design())).map(({ name, scene }) => ({
        name,
        scene,
        svg: render(scene),
      })),
    brief,
  );
  for (const [i, { scene, svg }] of items.entries()) {
    const file = path.join(output, 'poster-' + i);
    fs.writeFileSync(file + '.json', JSON.stringify(scene));
    execFileSync('target/release/lukis', ['render', file + '.json', file + '.svg'], {
      stdio: 'pipe',
    });
    assert.ok(
      fs.readFileSync(file + '.svg', 'utf8').trim() === svg.trim(),
      'Native and WASM output differ for ' + i,
    );
  }
  assert.deepEqual(
    await page.evaluate(() => [serializeProject(), undo.length, redo.length]),
    before,
  );
  assert.deepEqual(errors, []);
  console.log(
    'Directions checks passed. Three layouts × three formats, local assets, brand styling, input boundaries, native parity and no canvas edits.',
  );
}
(async () => {
  const browser = await chromium.launch();
  try {
    await verify(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

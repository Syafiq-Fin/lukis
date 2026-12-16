// Exercise the same SVG path, browser rasterizer and issue payload used by AI Studio.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/i.test(r.url())) errors.push(r.url());
    });
    p.setDefaultTimeout(12000);
    await p.goto(pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    const results = await p.evaluate(async () => {
      const session = serializeProject(),
        history = undo.length;
      const source = make(row(), 'en', 'portrait'),
        original = JSON.stringify(source);
      const frame = {
        ...source.layers.find((l) => l.id === 'title'),
        id: 'sample',
        kind: 'text',
        x: 64,
        y: 260,
        w: 520,
        h: 84,
        px: 64,
        fill: '#000000',
        text: 'Private words',
      };
      const offer = (...layers) => ({ ...source, bg: '#FFFFFF', layers });
      const codes = (x) => x.map((i) => i.code);
      const compare = async (scene) => {
        const snapshot = JSON.stringify(scene);
        const before = await studioProof(scene);
        if (JSON.stringify(before.scene) !== snapshot || before.fixes.length)
          throw Error('Analysis changed the design.');
        const result = await studioProof(scene, { refine: true });
        if (
          JSON.stringify(scene) !== snapshot ||
          result.scene === scene ||
          result.scene.layers === scene.layers
        )
          throw Error('Refinement changed the source.');
        if (result.scene.layers.some((l, i) => l.text !== scene.layers[i].text))
          throw Error('Refinement changed copy.');
        if (JSON.stringify(result.beforeIssues) !== JSON.stringify(before.issues))
          throw Error('Before report is stale.');
        const final = await studioProof(result.scene);
        if (JSON.stringify(result.issues) !== JSON.stringify(final.issues))
          throw Error('Returned issues did not match a fresh scan.');
        const report = JSON.stringify([result.issues, result.beforeIssues, result.fixes]);
        if (/Private words|data:image|Confidential|\\x3csvg|Server secret/i.test(report))
          throw Error('An issue leaked artwork or copy.');
        return {
          was: codes(before.issues),
          now: codes(result.issues),
          fixes: result.fixes.length,
          changed: JSON.stringify(result.scene) !== snapshot,
        };
      };
      const low = { ...frame, fill: '#FFFFFE' };
      const hidden = { ...low, id: 'Confidential', text: 'Server secret', hidden: true };
      const protectedChecks = [];
      for (const extra of [
        { locked: true },
        { component: { id: 'master', group: 'copy' } },
        { flow: { id: 'stack' } },
        { brandLinks: { colour: 'brand' } },
        { group: 'group' },
      ]) {
        protectedChecks.push(await compare(offer({ ...low, ...extra })));
      }
      const square = { ...frame, kind: 'rect', text: '', w: 36, h: 36, y: 600 };
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 20;
      const g = canvas.getContext('2d');
      g.fillStyle = '#000000';
      g.fillRect(0, 0, 20, 20);
      const photo = {
        ...square,
        kind: 'image',
        id: 'picture',
        x: 0,
        y: 0,
        w: 1080,
        h: 1080,
        text: canvas.toDataURL(),
      };
      const result = {
        generated: await compare(source),
        hidden: await compare(
          offer(
            frame,
            hidden,
            { ...hidden, id: 'Confidential2', hidden: false, opacity: 0 },
            { ...hidden, id: 'Confidential3', hidden: false, x: 1350 },
          ),
        ),
        low: await compare(offer(low)),
        double: await compare(offer({ ...low, x: -40 })),
        overflow: await compare(offer({ ...frame, h: 3 })),
        overlap: await compare(offer(frame, { ...frame, id: 'duplicate' })),
        sparse: await compare(
          offer(
            { ...frame, text: 'I', align: 'left' },
            { ...frame, id: 'right', text: 'I', align: 'right' },
          ),
        ),
        hiddenByRectangle: await compare(
          offer(frame, { ...square, id: 'cover', x: 0, y: 0, w: 1080, h: 1350 }),
        ),
        unfixable: await compare(offer({ ...frame, text: 'Private words'.repeat(24), w: 1, h: 1 })),
        spacing: await compare(
          offer(...[100, 180, 302].map((x, i) => ({ ...square, id: 'r' + i, x }))),
        ),
        changedPrice: await compare({
          ...source,
          layers: source.layers.map((l) => (l.id === 'price' ? { ...l, text: 'RM 11.58' } : l)),
        }),
        photoDark: await compare(offer(photo, frame)),
        photoLight: await compare(offer(photo, low)),
        protectedChecks,
      };
      if (
        JSON.stringify(source) !== original ||
        serializeProject() !== session ||
        undo.length !== history
      )
        throw Error('Proofing changed the editor state.');
      return result;
    });
    for (const k of ['generated', 'hidden', 'sparse', 'photoLight']) {
      assert.deepEqual(results[k], { was: [], now: [], fixes: 0, changed: false }, k);
    }
    for (const [k, code] of [
      ['low', 'contrast'],
      ['double', 'clip'],
      ['overflow', 'overflow'],
      ['overlap', 'overlap'],
      ['spacing', 'spacing'],
    ]) {
      assert.ok(results[k].was.includes(code), k + JSON.stringify(results[k]));
      assert.deepEqual(results[k].now, [], k);
      assert.ok(results[k].changed && results[k].fixes > 0, k);
    }
    for (const [k, code] of [
      ['hiddenByRectangle', 'covered'],
      ['changedPrice', 'price'],
      ['unfixable', 'overflow'],
      ['photoDark', 'photo'],
    ]) {
      assert.ok(results[k].now.includes(code), k);
      assert.equal(results[k].changed, false, k);
    }
    for (const test of results.protectedChecks)
      assert.deepEqual(test, { was: ['contrast'], now: ['contrast'], fixes: 0, changed: false });
    assert.deepEqual(errors, []);
    console.log(
      'AI Studio proofing passed. Rust glyph overlap, clipping, contrast, spacing, sampled photo backgrounds, scope protection and independent rechecks.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

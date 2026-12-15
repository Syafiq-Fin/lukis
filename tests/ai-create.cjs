// Exercise the bundled editor, its Rust renderer and native Undo. No model calls.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const { actionHelp } = await import('../site/invite-help.mjs');
  const example = JSON.parse(actionHelp.split('Example\n')[1]).designs[0];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(process.env.LUKIS_HTML || 'dist/Lukis.html').href);
    await page.waitForSelector('#poster svg', { timeout: 7000 });
    if (process.env.LUKIS_INJECT_DRAFT) await page.addScriptTag({ path: 'web/ai-create.js' });
    const result = await page.evaluate(async (example) => {
      const check = (value, details) => {
        if (!value) throw Error(details);
      };
      let refused = 0;
      function rejects(fn, message) {
        try {
          fn();
        } catch (e) {
          if (message && !message.test(e.message)) throw e;
          refused++;
          return;
        }
        throw Error('Expected the draft to be refused.');
      }
      const sample = { name: 'Kedai Pagi', preset: 'logo', mascot: 'bao', palette: 'pandan' };
      const before = serializeProject();
      const initial = undo.length;
      for (const invalid of [
        null,
        {},
        { designs: [] },
        { designs: [sample], raw: 'SVG' },
        { designs: Array(4).fill(sample) },
        { designs: [sample, null] },
        { designs: [{ ...sample, palette: 'constructor' }] },
        { designs: [{ ...sample, preset: 'evil' }] },
        { designs: [{ ...sample, mascot: '__proto__' }] },
        { designs: [{ ...sample, name: '<img>' }] },
        { designs: [{ ...example, layers: [] }] },
        { designs: [{ ...example, bg: 'url(#paint)' }] },
        { designs: [{ ...example, size: '__proto__' }] },
        { designs: [{ ...example, sku: sku }] },
        { designs: [{ ...example, layers: Array(37).fill(example.layers[0]) }] },
      ])
        rejects(() => aiCreateDraft(invalid));
      for (const invalid of [
        { kind: 'vector' },
        { kind: 'image' },
        { kind: 'art', text: 'unknown' },
        { kind: 'motif', text: 'unknown' },
        { fill: 'red' },
        { x: NaN },
        { y: -1 },
        { w: 5000 },
        { h: null },
        { px: Infinity },
        { font: 'external' },
        { align: 'flex' },
        { weight: 200.5 },
        { italic: 1 },
        { tracking: 900 },
        { text: 'X\nY' },
        { text: '<svg>' },
        { text: 'a'.repeat(241) },
        { text: 'This does not fit', w: 5, h: 5 },
        { opacity: 0 },
        { locked: true },
        { id: 'title' },
        { original: 'private' },
        { rotation: 700 },
        JSON.parse('{"__proto__":{}}'),
      ])
        rejects(() =>
          aiCreateDraft({
            designs: [sample, { ...example, layers: [{ ...example.layers[1], ...invalid }] }],
          }),
        );
      const poster = {
        name: 'Pagi',
        size: 'story',
        bg: '#F7F6CE',
        accent: '#E76037',
        layers: [
          { kind: 'rect', x: 0, y: 0, w: 1080, h: 250, fill: '#181814' },
          { kind: 'ellipse', x: 200, y: 450, w: 680, h: 680, fill: '#E76037', opacity: 70 },
          { kind: 'motif', text: 'spark', x: 730, y: 340, w: 170, h: 170, rotation: -6 },
          {
            kind: 'text',
            text: 'Pagi',
            font: 'serif',
            align: 'left',
            italic: true,
            weight: 700,
            tracking: 2,
            x: 110,
            y: 270,
            w: 780,
            h: 340,
          },
          {
            kind: 'button',
            text: 'Order now',
            font: 'mono',
            x: 160,
            y: 1470,
            w: 750,
            h: 116,
            px: 70,
          },
        ],
      };
      const first = aiCreateDraft({ designs: [example, poster, sample] });
      const other = aiCreateDraft({
        designs: ['box', 'menu'].map((preset) => ({ ...sample, preset })),
      });
      check(
        serializeProject() === before && undo.length === initial,
        'Preview changed the document',
      );
      const renders = first.scenes.map((s) => render(s.scene));
      check(
        renders.every((s) => s.startsWith('<svg') && s.includes('data-overflow="false"')),
        'Bad preview',
      );
      const history = versionIdentity();
      versionRecall({ ...history, branch: 'other' });
      rejects(() => first.apply(), /branch/);
      versionRecall(history);
      const saveMarker = localStorage.getItem(versionsPointer);
      localStorage.setItem(versionsPointer, 'another tab');
      rejects(() => first.apply(), /another tab/);
      localStorage.setItem(versionsPointer, saveMarker);
      // A designer can make changes between agent previews and acceptance.
      edit(() => {
        doc.name = 'A human edit';
      });
      const afterHuman = serializeProject();
      const ids = first.apply();
      check(
        key() === ids[0] &&
          ids.length === 3 &&
          ids.every((id, i) => id === first.scenes[i].id && render(doc.scenes[id]) === renders[i]),
        'Published a different design',
      );
      check(
        undo.length === initial + 2 && doc.name === 'A human edit',
        'Non-atomic insertion or lost human edit',
      );
      rejects(() => first.apply(), /already/);
      const read = aiCapture('page');
      const layerId = read.snapshot.layers.find((l) => l.type === 'text').id;
      const revision = await read.prepare({ layer: layerId, text: 'KOPI PAGI' });
      check(
        revision.changed.length === 1 && revision.changed[0] === key(),
        'Cannot edit the draft',
      );
      const afterFirst = serializeProject();
      const nextIds = other.apply();
      const all = [...ids, ...nextIds];
      check(
        all.every((id) => boardMap.has(id)) &&
          new Set(all.map((id) => doc.layout[id].x)).size === 5,
        'Pages overlap',
      );
      check(
        undo.length === initial + 3 && doc.name === 'A human edit',
        'Second assistant overwrote current work',
      );
      const final = serializeProject();
      validate(JSON.parse(final));
      historyStep(undo, redo);
      check(serializeProject() === afterFirst, 'Undo crossed a draft boundary');
      historyStep(undo, redo);
      check(serializeProject() === afterHuman, 'Undo overwrote the designer');
      historyStep(redo, undo);
      historyStep(redo, undo);
      check(serializeProject() === final, 'Redo changed the draft');
      return { refused, all };
    }, example);
    await page.reload();
    await page.waitForSelector('#poster svg', { timeout: 7000 });
    assert(
      await page.evaluate(
        (ids) => ids.every((id) => boardMap.has(id) && !!render(doc.scenes[id])),
        result.all,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      'Draft creation passed. ' +
        result.refused +
        ' invalid or stale requests refused. Five editable pages passed preview, insertion, edit, undo, redo and reload checks.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

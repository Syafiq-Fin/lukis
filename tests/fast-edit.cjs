// Pin the DOM, history, approval and thumbnail invariants of incremental edits.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 954 } });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    await p.waitForFunction(() => !document.querySelector('#boot'));
    await p.evaluate(async () => {
      const check = (v, m) => {
        if (!v) throw Error(m);
      };
      const verify = (where) => {
        const tmp = document.createElement('div');
        tmp.innerHTML = render(design());
        check(tmp.innerHTML === $('poster').innerHTML, 'SVG mismatch after ' + where);
        check(projectChars() === JSON.stringify(doc).length, 'Length mismatch after ' + where);
        check(!$('modal').open, 'Unexpected dialog ' + $('modal').innerText.slice(0, 80));
      };
      go('K17-ms-story');
      edit(() => {
        doc.approved[key()] = true;
        doc.approved['K16-en-portrait'] = true;
      });
      pick('title');
      const before = serializeProject(),
        root = $('poster').firstElementChild,
        fixed = root.querySelector('[data-layer="price"]');
      const id = key(),
        start = layer().x;
      const other = boardMap.get('K16-en-portrait');
      const preview = mini(other);
      for (let i = 1; i <= 8; i++) {
        changeLayer((a) => (a.x += 1), 'move');
        check(
          layer().x === start + i && +$('dimx').value === Math.round(start + i),
          'Position panel',
        );
        check(root.isConnected && fixed.isConnected, 'Unchanged SVG was replaced');
        check(
          undo.at(-1).pages?.length === 1 && !undo.at(-1).json,
          'Layer edit stored full checkpoint',
        );
        check(!doc.approved[id] && doc.approved[other.id], 'Approval scope');
        verify('move ' + i);
      }
      for (let i = 0; i < 8; i++) {
        historyStep(undo, redo);
        verify('undo ' + i);
      }
      check(
        sameValues(JSON.parse(serializeProject()), JSON.parse(before)),
        'Undo did not restore original assignment',
      );
      for (let i = 0; i < 8; i++) {
        historyStep(redo, undo);
        verify('redo ' + i);
      }
      check(mini(other) === preview, 'Unrelated preview invalidated');
      const movedX = layer().x;
      const next = doc.products.map((p) =>
        p.sku === 'K17' ? { ...p, price_myr: '10.90' } : { ...p },
      );
      const stable = doc.products[0];
      importProducts(next);
      verify('price update');
      check(doc.products[0] === stable && mini(other) === preview, 'Unchanged CSV row invalidated');
      check(
        doc.csvChanges.length === 6 && doc.csvChanges.every((k) => k.startsWith('K17-')),
        'Price scope',
      );
      check(design().layers.find((l) => l.id === 'title').x === movedX, 'Lost custom layout');
      check(
        undo.at(-1).pages.length === 6 && undo.at(-1).rows.length === 1,
        'Expected one-row patch',
      );
      historyStep(undo, redo);
      verify('CSV undo');
      check(row().price_myr === '12.90', 'Price undo');
      historyStep(redo, undo);
      verify('CSV redo');
      check(row().price_myr === '10.90', 'Price redo');
      const translated = doc.products.map((p) =>
        p.sku === 'K17' ? { ...p, name_en: 'Latte ice' } : { ...p },
      );
      importProducts(translated);
      verify('English only');
      check(
        doc.csvChanges.length === 3 && doc.csvChanges.every((k) => k.startsWith('K17-en-')),
        'Translation scope',
      );
      importProducts(translated);
      verify('same prices');
      check(!doc.csvChanges.length, 'No-change import');
      const count = undo.length;
      importProducts(translated);
      check(undo.length === count, 'Spurious undo');
      pick('title');
      const state = serializeProject();
      changeLayer((a) => (a.w = -1));
      check(
        $('modal').open && serializeProject() === state && undo.length === count,
        'Failure was not atomic',
      );
      closeDialog();
      verify('invalid size rollback');
      pick('title');
      changeLayer((a) => (a.fill = '#ff2222'));
      verify('colour');
      changeLayer((a) => (a.opacity = 50));
      verify('opacity');
      changeLayer((a) => (a.rotation = 31));
      verify('rotation');
      changeLayer((a) => (a.hidden = true));
      verify('hide');
      historyStep(undo, redo);
      verify('undo hide');
      const active = key(),
        pageState = JSON.stringify(design());
      go('K01-en-square');
      historyStep(undo, redo);
      check(key() === active, 'Undo should return to edited page');
      historyStep(redo, undo);
      check(
        key() === 'K01-en-square' && JSON.stringify(doc.scenes[active]) === pageState,
        'Redo applied to incorrect page',
      );
      verify('cross-page redo');
      historyStep(undo, redo);
      edit(() => {
        doc.name = 'New title';
      });
      historyStep(undo, redo);
      verify('undo full checkpoint');
      historyStep(undo, redo);
      verify('undo previous patch');
      historyStep(redo, undo);
      verify('redo patch');
      historyStep(redo, undo);
      verify('redo full checkpoint');
    });
    assert.deepEqual(errors, []);
    console.log(
      'Incremental SVG parity, project sizes, cache, revisions, validation rollback and mixed history passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

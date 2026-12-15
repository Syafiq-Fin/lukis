// Focused coverage of grouped movement, preview re-use and stale queued jobs.
// Run after build.py with node tests/camera.cjs [editor.html].
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 954 } });
    const errors = [];
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(pathToFileURL(resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    await p.waitForFunction(() => !document.querySelector('#boot'));
    await p.evaluate(() => {
      go('K17-ms-story');
      showLibrary('pages');
    });
    const ready = () =>
      p.waitForFunction(() => {
        const image = document.querySelector('#tiles img[data-key="K01-en-portrait"]');
        return (
          image?.naturalWidth === 1080 &&
          nearby.size === 179 &&
          [...nearby.values()].every((n) => n.lastChild.naturalWidth === 1080)
        );
      });
    const progress = await p.evaluate(async () => {
      // Keep scheduling the next camera update *before* the image frame.
      // Cancelling that frame on every move would starve thumbnails here.
      invalidate();
      const tick = () => new Promise(requestAnimationFrame);
      let frames = 0,
        loaded = 0;
      function move() {
        if (++frames >= 10) {
          loaded = [...nearby.values()].filter((node) => node.lastChild.hasAttribute('src')).length;
          return;
        }
        requestAnimationFrame(move);
        cam.x += 0.25 / cam.z;
        camera();
      }
      requestAnimationFrame(move);
      overview();
      // An edit before the first frame must cancel this stale thumbnail.
      const stale = nearby.get('K02-en-story').lastChild;
      invalidateBoards(['K02-en-story']);
      camera();
      while (frames < 10) await tick();
      return { loaded, staleAssigned: stale.hasAttribute('src') };
    });
    assert(progress.loaded > 0, 'thumbnail processing starved during a pan');
    assert.equal(progress.staleAssigned, false);
    await ready();
    // First capture any existing cache entries, then edit one visible design.
    await p.evaluate(() => {
      window.oldTiles = new Map(nearby);
      window.oldURLs = new Map([...nearby].map(([id, node]) => [id, node.lastChild.src]));
      window.oldPreviews = new Map(
        [...document.querySelectorAll('#tiles img[data-key][src]')].map((img) => [
          img.dataset.key,
          img.src,
        ]),
      );
      const id = 'K01-en-portrait',
        tile = boardMap.get(id);
      doc.scenes[id] = { ...design(tile.p, tile.lang, tile.size), bg: '#abcdef' };
      invalidateBoards(new Set([id]));
      camera();
    });
    await ready();
    await p.waitForFunction(() => {
      const id = 'K01-en-portrait';
      const preview = document.querySelector('#tiles img[data-key="K01-en-portrait"]');
      return window.oldURLs.get(id) !== preview.src && nearby.get(id).lastChild.src === preview.src;
    });
    const changed = await p.evaluate(() => {
      const modified = [];
      let sidebarChanged = 0;
      for (const [id, node] of nearby) {
        if (node !== oldTiles.get(id) || node.lastChild.src !== oldURLs.get(id)) modified.push(id);
      }
      for (const img of document.querySelectorAll('#tiles img[data-key][src]'))
        if (oldPreviews.has(img.dataset.key) && oldPreviews.get(img.dataset.key) !== img.src)
          sidebarChanged++;
      const page = document.querySelector('#tiles img[data-key="K01-en-portrait"]');
      return { modified, sidebarChanged, bg: page.parentElement.style.backgroundColor };
    });
    assert.deepEqual(changed, {
      modified: ['K01-en-portrait'],
      sidebarChanged: 1,
      bg: 'rgb(171, 205, 239)',
    });
    // Verify the next frame uses current product records even if the sidebar
    // was rebuilt after invalidation and before the new previews were drawn.
    await p.evaluate(() => {
      window.six = [...boardMap.keys()].filter((id) => id.startsWith('K01-'));
      delete doc.scenes['K01-en-portrait'];
      invalidateBoards(six);
      doc.products[0] = { ...doc.products[0], name_en: 'Toast', price_myr: '7.50' };
      indexBoards();
      tiles();
      camera();
    });
    await ready();
    await p.waitForFunction(() => {
      const img = document.querySelector('#tiles img[data-key="K01-en-portrait"]');
      return img.src === nearby.get(img.dataset.key).lastChild.src;
    });
    assert(
      await p.evaluate(
        () =>
          six.length === 6 &&
          [...nearby].every(([id, node]) =>
            six.includes(id)
              ? node.lastChild.src !== oldURLs.get(id) && pasteboard.get(id).src === doc.products[0]
              : node === oldTiles.get(id) && node.lastChild.src === oldURLs.get(id),
          ) &&
          nearby.get('K01-en-portrait').title.includes('Toast'),
      ),
      'only six linked thumbnails should be rebuilt',
    );
    await p.click('[data-scene="K01-en-portrait"]');
    assert.equal(await p.evaluate(() => key()), 'K01-en-portrait');
    assert.equal(await p.evaluate(() => $('neighbors').style.transform), '');
    assert.deepEqual(errors, []);
    console.log(
      'Camera queue, stale images, one-board and six-board preview updates, sidebar and hit target passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

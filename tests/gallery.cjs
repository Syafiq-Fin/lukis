// Headless UI regression for the local art director and pending MCP proposals.
const { chromium } = require('playwright');
const { strict: assert } = require('node:assert');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const main = async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
    const errors = [];
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/i.test(r.url())) errors.push(r.url());
    });
    await p.goto(pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    const original = await p.evaluate(() => serializeProject());
    const open = async () => {
      await p.click('#launchStudio');
      await p.waitForSelector('#galleryGrid');
    };
    const close = async () => {
      await p.keyboard.press('Escape');
      await p.waitForSelector('#studioGallery', { state: 'detached' });
    };
    const select = (i) => p.click('[data-gallery-select="' + i + '"]');
    const inspect = (i) => p.click('.glStage[data-gallery-view="' + i + '"]');
    await open();
    assert.equal(await p.locator('#galleryGrid .glStage').count(), 3);
    assert.ok(await p.isDisabled('#galleryUseBrand'));
    assert.equal(await p.locator('.glChosen').count(), 1);
    // Layer replay is an isolated transient representation of the actual SVG.
    if ((await p.textContent('#galleryReplay')) === 'Skip') await p.click('#galleryReplay');
    await p.click('#galleryReplay');
    await p.waitForSelector('.glCursor');
    assert.ok(
      await p.evaluate(() =>
        [...document.querySelector('.glArt').shadowRoot.querySelectorAll('[data-layer]')].some(
          (g) => g.style.visibility === 'hidden',
        ),
      ),
    );
    await p.click('#galleryReplay');
    assert.equal(await p.locator('.glCursor').count(), 0);
    await select(0);
    assert.ok(await p.isDisabled('#galleryApply'));
    await select(1);
    await select(2);
    assert.equal(await p.locator('.glChosen').count(), 2);
    await p.click('#gallerySelectAll');
    assert.equal(await p.locator('.glChosen').count(), 3);
    await inspect(0);
    await p.click('#galleryZoom');
    assert.equal(await p.locator('.glMainArt .glArt').evaluate((el) => el.offsetWidth), 1080);
    await p.click('#galleryZoom');
    await p.click('#galleryNext');
    assert.match(await p.locator('.glItemName').innerText(), /Editorial/i);
    await p.keyboard.press('Escape');
    await p.waitForSelector('#galleryGrid');
    await p.click('#galleryUsePage');
    assert.ok(await p.isDisabled('#galleryApply'));
    assert.equal(await p.inputValue('[name=title]'), 'Espresso');
    await p.fill('#galleryBrief [name=title]', 'Roti & Co');
    await p.selectOption('#galleryBrief [name=asset_id]', 'icon:leaf');
    await p.click('#galleryGenerate');
    await p.waitForSelector('#galleryApply:enabled');
    assert.ok(
      await p.evaluate(() =>
        [...document.querySelectorAll('.glArt')].every((el) =>
          el.shadowRoot.querySelector('[data-layer]'),
        ),
      ),
    );
    await p.click('#galleryDiscard');
    assert.equal(await p.evaluate(() => serializeProject()), original);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await open();
    assert.equal(await p.isVisible('#galleryReplay'), false);
    assert.equal(await p.locator('.glCursor').count(), 0);
    await p.click('#gallerySelectAll');
    await p.click('#galleryApply');
    assert.deepEqual(
      await p.evaluate(() => {
        validate(doc);
        return [doc.boards.length, undo.length];
      }),
      [3, 1],
    );
    await p.click('#undo');
    assert.equal(await p.evaluate(() => serializeProject()), original);
    await open();
    await inspect(0);
    await p.click('#galleryCampaign');
    await p.waitForSelector('#gallerySummary:not([hidden])');
    assert.match(await p.textContent('#gallerySummary'), /180/);
    assert.equal(await p.evaluate(() => serializeProject()), original);
    await p.click('#galleryDiscard');
    assert.equal(await p.evaluate(() => serializeProject()), original);

    // A local synthetic owner models the editor callback contract. No client
    // credentials, transport or external model is required here.
    await p.evaluate(() => {
      window.reviewLog = [];
      window.reviewAllowed = true;
      window.reviewCurrent = true;
      window.startReview = () => {
        const scene = design(),
          altered = { ...scene, bg: '#EEEEEE' };
        const sample = {
          name: 'Test <brand>',
          scene: altered,
          original: scene,
          description: 'A compact headline',
          issues: [],
          beforeIssues: [{ severity: 'warning', message: 'Light text <test>.' }],
          fixes: ['Increased contrast'],
        };
        const plan = {
          items: [sample],
          agent: 'Agent <foo>',
          title: 'Review draft',
          mode: 'edit',
          cleared: [key()],
          original: scene,
          current: () => reviewCurrent,
          apply: (ids) => reviewLog.push(ids),
        };
        window.stopReview = reviewStudio(
          plan,
          () => reviewLog.push('approved'),
          () => reviewLog.push('discarded'),
          () => reviewAllowed,
        );
      };
      startReview();
    });
    assert.equal(await p.locator('#galleryGrid .glArt').count(), 2);
    assert.equal(await p.locator('#studioGallery brand,#studioGallery foo').count(), 0);
    assert.match(await p.textContent('#gallerySummary'), /1 approval/);
    await inspect(0);
    await p.click('#galleryRaw');
    assert.ok(await p.isDisabled('#galleryApply'));
    assert.match(await p.innerText('.glReadout'), /Light text <test>/);
    await p.click('#galleryRefined');
    assert.match(await p.innerText('.glReadout'), /Increased contrast/);
    await p.click('#galleryBack');
    await close();
    assert.deepEqual(await p.evaluate(() => reviewLog), []);
    await p.evaluate(() => {
      startReview();
      stopReview();
    });
    assert.deepEqual(await p.evaluate(() => reviewLog), []);
    for (const flag of ['reviewCurrent', 'reviewAllowed']) {
      await p.evaluate((name) => {
        startReview();
        window[name] = false;
      }, flag);
      await p.click('#galleryApply');
      assert.ok(await p.isVisible('#galleryWarning'));
      await close();
      await p.evaluate((name) => (window[name] = true), flag);
    }
    await p.evaluate(() => startReview());
    await p.click('#galleryDiscard');
    await p.evaluate(() => startReview());
    await p.click('#galleryApply');
    assert.deepEqual(await p.evaluate(() => reviewLog), ['discarded', [0], 'approved']);
    assert.equal(await p.evaluate(() => serializeProject()), original);
    await open();
    for (const width of [1280, 850, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 800 });
      const fits = () =>
        p.evaluate(() =>
          ['modal', 'dialogBody', 'studioGallery'].every(
            (id) => $(id).scrollWidth <= $(id).clientWidth + 1,
          ),
        );
      assert.ok(await fits(), width + 'px direction grid');
      if (width <= 820) {
        await p.click('#galleryEditBrief');
        assert.ok(await fits(), width + 'px brief');
        await p.click('#galleryEditBrief');
      }
      await inspect(0);
      assert.ok(await fits(), width + 'px detail');
      await p.click('#galleryBack');
    }
    await close();
    assert.deepEqual(errors, []);
    console.log(
      'AI Studio gallery passed. Brief, three-way selection, editable add, undo, campaign review, replay, stale grant, reduced motion and widths 320–1440.',
    );
  } finally {
    await browser.close();
  }
};
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

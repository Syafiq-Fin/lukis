// Run against the built offline homepage, or pass live to check lukis.io.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const live = process.argv.includes('live');
const url = live ? 'https://lukis.io/' : pathToFileURL(path.resolve('dist/index.html')).href;
const widths = [320, 360, 390, 430, 480, 600, 760, 761, 820, 940, 1024, 1140, 1360, 1728];
const keys = ['versions', 'inspect', 'campaign', 'handoff', 'pack', 'view', 'export'];
const choose = (key) => '#tab-' + key;
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({
      acceptDownloads: true,
      viewport: { width: 1360, height: 890 },
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(15000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url()) && (!live || new URL(r.url()).origin !== 'https://lukis.io'))
        errors.push(r.url());
    });
    await p.goto(url + '#studio');
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.locator('#studio [role=tab]').count(), 7);
    assert.equal(await p.getAttribute('#tab-versions', 'aria-selected'), 'true');
    const download = async (id, name) => {
      const [d] = await Promise.all([p.waitForEvent('download'), p.click(id + ' a[download]')]);
      assert.equal(d.suggestedFilename(), name);
      const buffer = fs.readFileSync(await d.path());
      assert(buffer.equals(fs.readFileSync(path.join('fixtures', name))), name);
    };
    await p.uncheck('#fix-title');
    assert.match(await p.innerText('#branch-state'), /clipped/);
    await p.check('#fix-price');
    assert.match(await p.innerText('#branch-state'), /12.90/);
    await p.check('#fix-title');
    await p.uncheck('#fix-price');
    assert.equal(await p.innerText('#branch-state'), 'Title restored · RM 10.90 kept');
    await download('#design-git', 'Campaign-review.lukis-history');
    await p.focus('#tab-versions');
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.getAttribute('#tab-inspect', 'aria-selected'), 'true');
    assert.equal(new URL(p.url()).hash, '#inspect');
    await p.click('#scan-fix');
    assert.match(await p.innerText('#issue-title'), /fixed/);
    await p.click('#scan-fix');
    assert.match(await p.innerText('#issue-title'), /1 issue/);
    await p.click('#tab-campaign');
    await p.click('[data-price="890"]');
    assert.equal(await p.locator('#gallery img[alt*="8.90"]').count(), 6);
    assert((await p.getAttribute('#review', 'href')).endsWith('#offer=8.90'));
    await p.click('#tab-handoff');
    await p.selectOption('#sample-price', '1290');
    assert.equal(await p.locator('#client-editor img[alt*="12.90"]').count(), 2);
    await p.click('#tab-pack');
    await p.click('#demo-background button:last-child');
    assert(await p.isVisible('#icon-samples.dark'));
    assert.equal(await p.locator('#icon-samples img').count(), 15);
    await download('#asset-packs', 'Lukis-Reactions-Pack.zip');
    await p.click('#tab-view');
    for (const mode of ['Story', 'Dim', 'Feed']) {
      await p.locator('#demo-mode').getByText(mode, { exact: true }).click();
      assert.equal(await p.getAttribute('#scene-preview', 'data-mode'), mode);
    }
    await p.click('#tab-export');
    await download('#export', 'Lukis-exports.zip');
    await p.focus('#tab-export');
    await p.keyboard.press('Home');
    assert(await p.isVisible('#design-git'));
    await p.keyboard.press('End');
    assert(await p.isVisible('#export'));
    await p.goto(url + '#asset-packs');
    await p.waitForSelector('#asset-packs');
    await p.reload();
    await p.waitForSelector('#asset-packs');
    await p.goto(url + '#bilingual');
    await p.waitForSelector('#bilingual');
    for (const width of widths) {
      await p.setViewportSize({ width, height: 865 });
      const bad = await p.evaluate(async (keys) => {
        const problems = [];
        for (const key of keys) {
          const tab = document.getElementById('tab-' + key);
          tab.click();
          const panel = document.getElementById(tab.getAttribute('aria-controls'));
          if (
            !panel.offsetWidth ||
            document.querySelectorAll('[role=tabpanel]:not([hidden])').length !== 1
          )
            problems.push('active ' + key);
          await Promise.all([...panel.querySelectorAll('img')].map((img) => img.decode()));
          const studio = document.getElementById('studio').getBoundingClientRect();
          for (const el of document.querySelectorAll(
            '#studio, .tour-tabs, .tour-tabs button,[role=tabpanel]:not([hidden]),[role=tabpanel]:not([hidden]) *',
          )) {
            if (!el.offsetWidth || el.closest('svg')) continue;
            const r = el.getBoundingClientRect();
            if (
              r.x < studio.x - 1 ||
              r.right > studio.right + 1 ||
              (el.scrollWidth > el.clientWidth + 2 &&
                el.clientWidth > 0 &&
                el.tagName !== 'IMG' &&
                el.tagName !== 'INPUT' &&
                el.tagName !== 'I')
            ) {
              problems.push([
                key,
                el.id || el.className || el.tagName,
                Math.round(r.x),
                el.clientWidth,
                el.scrollWidth,
              ]);
            }
          }
          if (document.documentElement.scrollWidth > innerWidth) problems.push('page ' + key);
        }
        return problems;
      }, keys);
      if (bad.length) errors.push([width, bad.slice(0, 12)]);
    }
    assert.deepEqual(errors, []);
    console.log(
      'Tour passed',
      live ? 'production' : 'offline',
      widths.length,
      'widths, seven panels, keyboard navigation, saved links, restore, inspection, price, preview and all three downloads.',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

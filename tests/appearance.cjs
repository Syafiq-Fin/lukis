// Exercise both the bundled page at a simulated origin and isolated local files.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  const base = 'https://lukis.test';
  const errors = [];
  const front = pathToFileURL('dist/index.html').href;
  const picked = async (page, name) => {
    assert.equal(await page.getAttribute('html', 'data-colour'), name);
    assert(await page.isChecked('#homeColours input[value=' + name + ']'));
  };
  try {
    const p = await browser.newPage({ reducedMotion: 'reduce' });
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname === '/api/github-stars') return route.fulfill({ status: 204 });
      if (!['/', '/editor'].includes(url.pathname)) return route.abort();
      const name = url.pathname === '/' ? 'index' : 'editor';
      return route.fulfill({ path: 'dist/public/' + name + '.html', contentType: 'text/html' });
    });
    await p.goto(base);
    await picked(p, 'volt');
    assert.equal(await p.locator('#homeColours input').count(), 2);
    assert.equal(await p.evaluate(() => localStorage.getItem('lukis.theme')), null);
    await p.focus('input[value=volt]');
    await p.keyboard.press('ArrowRight');
    await picked(p, 'sorbet');
    for (const id of ['sorbet', 'volt']) {
      await p.goto(base);
      await p.click('label[data-chip=' + id + ']');
      await p.reload();
      await picked(p, id);
      await p.evaluate(() => document.fonts.ready);
      for (const width of [320, 360, 366, 375, 390, 415, 465, 466, 760, 761, 820, 821, 840, 935,
        936, 961, 1061, 1101, 1141, 1200, 1201, 1300, 1301, 1440, 1728]) {
        await p.setViewportSize({ width, height: 844 });
        const fits = await p.evaluate(() => {
          const box = sel => document.querySelector(sel).getBoundingClientRect();
          return document.documentElement.scrollWidth <= innerWidth &&
            box('.logo').right < box('.navend').left &&
            [...document.querySelectorAll('#homeColours input')].every(el => {
              const r = el.getBoundingClientRect();
              return r.width >= 44 && r.height >= 44 &&
                document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
            }) &&
            (innerWidth <= 760 || (box('#nav').left > box('.logo').right + 6 &&
              box('#nav').right < box('.navend').left - 5 && box('#nav').height < 56));
        });
        assert(fits, id + ' at ' + width);
      }
      await p.getByRole('link', {name: 'Open editor', exact: true}).first().click();
      await p.waitForSelector('#poster svg');
      assert.equal(await p.getAttribute('html', 'data-theme'), id);
    }
    await p.evaluate(() => localStorage.setItem('lukis.theme', 'midnight'));
    await p.goto(base);
    await picked(p, 'volt');
    await p.click('header a.ink');
    await p.waitForSelector('#poster svg');
    assert.equal(await p.getAttribute('html', 'data-theme'), 'midnight');
    await p.goBack();
    await p.click('input[value=volt]');
    assert.equal(await p.evaluate(() => localStorage.getItem('lukis.theme')), 'volt');

    for (const blocked of [false, true]) {
      const local = await browser.newPage({
        offline: true, isMobile: true, hasTouch: true, viewport: {width: 390, height: 844},
      });
      local.on('pageerror', e => errors.push(e.message));
      if (blocked) await local.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() { throw new DOMException('Storage disabled', 'SecurityError'); },
        });
      });
      await local.goto(front);
      await picked(local, 'volt');
      await local.getByRole('radio', {name: 'Sorbet'}).tap();
      await picked(local, 'sorbet');
      await local.tap('.hero .left .print');
      await local.waitForSelector('#newFromTemplate');
      assert.equal(await local.getAttribute('html', 'data-theme'), 'sorbet');
      await local.tap('#newFromTemplate');
      assert.equal(await local.evaluate(() => design().template), 'stereo');
    }
    assert.deepEqual(errors, []);
    console.log('Volt and Sorbet passed 25 widths, keyboard, touch, storage fallback and theme handoff.');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

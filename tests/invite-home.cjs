// Run after site/publish.py. The browser never sends a real invitation.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const home = process.argv[2] || 'dist/public/index.html';
const site = 'https://lukis.test';
const widths = [320, 360, 390, 440, 441, 480, 600, 760, 761, 768, 805, 840, 841, 910,
  911, 960, 961, 1024, 1140, 1141, 1200, 1440, 1728];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('file:')) return route.continue();
      if (url === site + '/') return route.fulfill({ contentType: 'text/html', body: readFileSync(home) });
      if (url === site + '/editor') return route.fulfill({ contentType: 'text/html', body: 'Editor' });
      if (!url.startsWith(site + '/api/github-stars')) errors.push(url);
      return route.fulfill({status: 204});
    });
    await page.goto(pathToFileURL(home).href);
    assert(await page.isHidden('#inviteHome'));
    assert.equal(await page.getAttribute('#inviteOffline a', 'href'), 'https://lukis.io/editor#invite');
    await page.goto(site + '/');
    await page.evaluate(() => document.fonts.ready);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      const issues = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflow');
        if (box('h1').height > 2.35 * parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight))
          issues.push('headline wrap');
        if (box('#copyInvite').right > box('.intro').right + 1) issues.push('copy overflow');
        if (innerWidth > 760 && (box('#nav').left < box('.logo').right + 8 ||
            box('#nav').right > box('.navend').left - 8 || box('#nav').height > 56)) issues.push('header');
        for (const b of document.querySelectorAll('#inviteHome button')) {
          const r = b.getBoundingClientRect();
          if (r.height < 44 || r.width < 44 || r.right > innerWidth || r.bottom > innerHeight)
            issues.push('button ' + b.textContent);
        }
        return issues;
      });
      assert.deepEqual(issues, [], width + ': ' + issues.join(', '));
    }
    const ids = new Set();
    for (const [agent, blocked] of [['codex', ''], ['claude', ''], ['codex', 'clipboard'], ['claude', 'storage']]) {
      await page.goto(site + '/');
      await page.evaluate(reason => {
        sessionStorage.clear();
        if (reason === 'storage') Storage.prototype.setItem = () => { throw Error('disabled'); };
        Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) {
          if (reason === 'clipboard') throw Error('permission denied');
          window.name = text;
        } } });
        window.name = '';
      }, blocked);
      const pick = '#inviteAgents [data-agent="' + agent + '"]';
      await page.focus(pick);
      await page.keyboard.press('Space');
      assert.equal(await page.getAttribute(pick, 'aria-pressed'), 'true');
      assert((await page.innerText('#inviteHint')).includes(await page.innerText(pick)));
      assert.equal(await page.innerText('#inviteCursor'), agent === 'codex' ? 'Codex' : 'Claude');
      await page.click('#copyInvite');
      await page.waitForURL(site + '/editor#invite');
      const { invite, copied } = await page.evaluate(() => ({
        invite: JSON.parse(sessionStorage.getItem('lukis.pendingInvite')),
        copied: window.name,
      }));
      if (blocked === 'storage') {
        assert.equal(invite, null);
        assert.equal(copied, '');
        continue;
      }
      assert.equal(invite.agent, agent);
      assert.match(invite.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      assert(!ids.has(invite.id));
      ids.add(invite.id);
      assert.equal(invite.copied, !blocked);
      if (blocked) assert.equal(copied, '');
      else assert(copied.includes(invite.id));
    }
    assert.deepEqual(errors, []);
    console.log('Homepage passed', widths.length, 'layouts, both agents, clipboard/storage fallback and offline link');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

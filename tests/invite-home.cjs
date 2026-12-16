// Run after site/publish.py. The browser never sends a real invitation.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const home = process.argv[2] || 'dist/public/index.html';
const site = 'https://lukis.test';
const widths = [320, 360, 369, 370, 390, 404, 405, 440, 441, 480, 511, 512, 600, 760, 761, 768, 805, 840, 841, 910,
  911, 955, 956, 960, 961, 1024, 1140, 1141, 1200, 1440, 1728];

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
    assert.equal(await page.getAttribute('#promptOnline', 'href'), 'https://lukis.io/editor#invite');
    assert.equal(await page.getAttribute('#pairEditor', 'href'), 'https://lukis.io/editor#connect');
    assert.equal(await page.inputValue('#mcpUrl'), 'https://lukis.io/mcp');
    assert(await page.isVisible('#promptOnline'));
    assert(await page.isVisible('#mcpBar'));

    await page.goto(site + '/');
    await page.evaluate(() => document.fonts.ready);
    assert(await page.isVisible('#inviteHome'));
    assert.equal(await page.inputValue('#mcpUrl'), site + '/mcp');
    assert.equal(await page.getAttribute('#pairEditor', 'href'), '/editor#connect');
    assert.equal(await page.getAttribute('#pairEditor', 'target'), '_blank');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        async writeText(url) { window.name = url; },
      } });
    });
    await page.click('#copyMcp');
    assert.equal(await page.evaluate(() => window.name), site + '/mcp');
    assert.match(await page.innerText('#toast'), /MCP URL copied/);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('lukis.pendingInvite')), null);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    });
    await page.click('#copyMcp');
    assert.match(await page.innerText('#toast'), /manually/);
    assert(await page.locator('#mcpUrl').evaluate(el => document.activeElement === el &&
      el.selectionStart === 0 && el.selectionEnd === el.value.length));
    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      const issues = await page.evaluate(() => {
        const issues = [];
        const bar = document.querySelector('#mcpBar');
        const rect = bar.getBoundingClientRect();
        const field = document.querySelector('#mcpUrl');
        if (rect.height > 62 || field.scrollWidth > field.clientWidth) issues.push('URL fit');
        if (!rect.width || bar.scrollWidth > bar.clientWidth) issues.push('bar');
        for (const el of bar.querySelectorAll('a,button,input')) {
          if (el.hidden) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 44 || r.height < 44 || r.left < rect.left || r.right > rect.right ||
              !el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)))
            issues.push(el.id);
        }
        for (const badge of document.querySelectorAll('.right .assistantMarks')) {
          if (badge.closest('[hidden]')) continue;
          const marks = [...badge.children];
          if (marks.map(img => img.alt).join(',') !== 'ChatGPT,Claude,DeepSeek' ||
            marks.some(img => !img.naturalWidth || !img.src.startsWith('data:image/svg+xml;')))
            issues.push('cursor logos');
        }
        return issues;
      });
      assert.deepEqual(issues, [], 'MCP at ' + width + ': ' + issues.join(', '));
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      const issues = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflow');
        if (box('h1').height > 2.35 * parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight))
          issues.push('headline wrap');
        if (box('#copyInvite').right > box('#inviteHome').right + 1) issues.push('copy overflow');
        if (innerWidth > 760 && (box('#nav').left < box('.logo').right + 8 ||
            box('#nav').right > box('.navend').left - 8 || box('#nav').height > 56)) issues.push('header');
        for (const b of document.querySelectorAll('#inviteHome button')) {
          const r = b.getBoundingClientRect();
          if (r.height < 44 || r.width < 44 || r.left < 0 || r.right > innerWidth || r.bottom > box('#inviteHome').bottom + 1)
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
      assert.equal(await page.locator('#inviteCursor img').count(), 3);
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
    console.log('Homepage passed', widths.length, 'layouts, MCP setup, cursor marks, both agents, clipboard/storage fallback and offline links');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});

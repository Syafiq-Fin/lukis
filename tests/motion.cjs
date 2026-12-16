// Run with "node tests/motion.cjs" after site/build.py, or append "live" to check production.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const url = process.argv[2] === 'live' ? 'https://lukis.io/' : pathToFileURL('dist/index.html').href;

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'no-preference',
    });
    const errors = [];
    p.on('pageerror', (err) => errors.push(String(err)));
    p.setDefaultTimeout(12000);
    const poster = p.locator('.hero .left .print');
    const desk = p.locator('.worktop');
    const state = async (desired) =>
      p.waitForFunction((s) => {
        const a = document.querySelector('.sun').getAnimations()[0];
        return a && !a.pending && a.playState === s;
      }, desired);

    await p.goto(url);
    await p.evaluate(() => document.fonts.ready);
    await state('running');
    await p.waitForFunction(() => document.querySelector('.sun').getAnimations()[0].currentTime > 280);
    assert.equal(await p.locator('#motion').count(), 0);
    await poster.focus();
    await state('paused');
    assert(await poster.evaluate((el) => el.matches(":focus")));
    const clock = () => p.evaluate(() => document.querySelector('.sun').getAnimations()[0].currentTime);
    const then = await clock();
    await p.waitForTimeout(130);
    assert.equal(await clock(), then);

    const widths = [320, 360, 390, 480, 600, 760, 761, 768, 820, 960, 1024, 1200, 1440, 1728];
    await p.evaluate(() => window.scrollTo(0, 0));
    for (const width of widths) {
      await p.setViewportSize({ width, height: 900 });
      const issues = await p.evaluate(() => {
        const el = (s) => document.querySelector(s === '.hero' ? s : '.hero ' + s);
        const animations = el('.hero')
          .getAnimations({ subtree: true })
          .filter((a) => a.effect.getTiming().iterations === Infinity);
        const issues = [];
        const seek = (t) => animations.forEach((a) => (a.currentTime = t));
        const opacity = (s) => Number(getComputedStyle(el(s)).opacity);
        const xy = (s) => {
          const r = el(s).getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2];
        };
        function near(a, b, t) {
          const [x, y] = xy(a),
            [u, v] = xy(b);
          if (Math.hypot(x - u, y - v) > 2) issues.push(['misaligned', t, a, b, x - u, y - v]);
        }
        for (const t of [
          0, 860, 1450, 1850, 2250, 2560, 2900, 3280, 3820, 4510, 4930, 5320, 6100, 6700, 7210, 8500,
          10300, 11080, 13160, 15550, 17199,
        ]) {
          seek(t);
          for (const side of ['.left', '.right']) {
            const cursor = el(side + ' .cursor').getBoundingClientRect();
            if (cursor.left < 0 || cursor.right > innerWidth)
              issues.push(['clipped', side, t, cursor.left, cursor.right]);
            const [x, y] = xy(side + ' .art');
            if (document.elementFromPoint(x, y)?.closest('a') !== el(side + ' .print'))
              issues.push(['blocked', side, t]);
          }
          if ([1450, 1850, 2250, 2560, 10300, 11080].includes(t))
            near('.left .pulse', '.sun-box b:nth-child(3)', t);
          if (t === 3820) near('.right .pulse', '.bloom + g', t);
          if (t === 4510) near('.right .pulse', '.palette b:nth-child(2)', t);
          if (t === 13160) near('.right .pulse', '.palette b:first-child', t);
          if (t === 2250 && (opacity('.guides') < 0.8 || opacity('.sun-box') !== 1))
            issues.push('guides');
          if (t === 4930 && opacity('.violet-petals') !== 1) issues.push('color');
          if (t === 6100 && opacity('.highlight') !== 1) issues.push('text selection');
          const count = (word) =>
            [...el(word).querySelectorAll('path')].filter((l) => getComputedStyle(l).opacity === '1')
              .length;
          if (
            t === 6700 &&
            (count('.beats') !== 2 || count('.nights') !== 0 || opacity('.caret') !== 1)
          )
            issues.push('typing');
          if (t === 8500 && count('.beats') !== 5) issues.push('beats');
          if (t === 17199 && (count('.nights') !== 6 || opacity('.violet-petals') !== 0))
            issues.push('reset');
        }
        if (document.documentElement.scrollWidth > innerWidth) issues.push('overflow');
        return issues;
      });
      assert.deepEqual(issues, [], 'width ' + width + ' ' + JSON.stringify(issues));
    }

    const intro = p.locator('#copyMcp');
    await intro.focus();
    assert(await intro.evaluate(el => el === document.activeElement));
    await state('running');
    await poster.hover();
    await state('paused');
    await p.mouse.move(2, 2);
    await state('running');
    const examples = desk.locator('.print:visible');
    const links = () => examples.evaluateAll((els) => els.map((el) => el.hash));
    const opening = ['#template=print1-ritma-0000021e', '#template=print1-kebun-00000227'];
    assert.deepEqual(await links(), opening);
    const onDesk = () => desk.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const deskState = (s) => p.waitForFunction((state) => {
      const clock = document.querySelector('.worktop').getAnimations()[0];
      return clock && !clock.pending && clock.playState === state;
    }, s);
    await onDesk();
    await deskState('running');
    await examples.first().hover();
    await deskState('paused');
    await p.mouse.move(2, 2);
    await deskState('running');
    await p.evaluate(() => scrollTo(0, 0));
    await deskState('paused');
    await onDesk();
    // Jump the clock, keeping all normal page and editor handlers intact.
    const advance = async () => {
      await deskState('running');
      const prior = await desk.evaluate((el) => {
        const before = el.innerText;
        el.getAnimations()[0].finish();
        return before;
      });
      await p.waitForFunction((s) => document.querySelector('.worktop').innerText !== s, prior);
    };
    const ids = new Set();
    const editor = await browser.newPage({ reducedMotion: 'reduce' });
    editor.setDefaultTimeout(6500);
    editor.on('pageerror', (err) => errors.push(String(err)));
    for (let i = 0; i < 8; i++) {
      if (i >= 2) await advance();
      const link = examples.nth(i % 2);
      await link.focus();
      await deskState('paused');
      const { href, name, id, layers } = await link.evaluate((el) => {
        const id = new URLSearchParams(el.hash.slice(1)).get('template');
        const scene = Prints.fromId(id).build({ size: 'portrait' });
        return { href: el.href, id, name: el.querySelector('.art-label').textContent, layers: scene.layers };
      });
      assert.match(id, /^print1-[a-z]+-[a-f0-9]{8}$/);
      assert.equal(await link.getAttribute('aria-label'), 'Edit the ' + name + ' template');
      ids.add(name);
      // A new navigation, as from the landing page, not a hash change in an open editor.
      await editor.goto('about:blank');
      await editor.goto(href);
      console.log('Checking', name);
      await editor.getByRole('button', { name: 'Add as new artboard' }).click();
      await editor.waitForFunction(id => design().template === id, id);
      const result = await editor.evaluate(() => ({
        size, name: row().name_en, layers: design().layers, independent: row().independent,
        clipped: render(design()).includes('data-overflow="true"'),
      }));
      assert.equal(result.name, name);
      assert.equal(result.size, 'portrait');
      assert.equal(result.independent, true);
      assert.equal(result.clipped, false);
      assert.deepEqual(result.layers, layers);
      assert.equal(await link.evaluate((el) => el.href), href);
      await p.locator('#allPrints').focus();
    }
    assert.equal(ids.size, 8);
    await editor.close();
    const lastPair = await links();
    const all = p.locator('#allPrints');
    await all.click();
    assert.equal(await all.getAttribute('aria-expanded'), 'true');
    const grid = await links();
    assert.equal(grid.length, 8);
    assert.deepEqual(grid.slice(0, 2), lastPair);
    assert.equal(new Set(grid.map(s => s.split('-')[1])).size, 8);
    assert.equal(await desk.evaluate(el => el.getAnimations().length), 0);
    await p.click('#shufflePrints');
    const shuffled = await links();
    assert.equal(new Set(shuffled.map(s => s.split('-')[1])).size, 8);
    assert(shuffled.every(id => !grid.includes(id)));
    await all.click();
    assert.deepEqual(await links(), shuffled.slice(0, 2));
    await advance();
    await p.evaluate(() => window.scrollTo(0, 0));
    await state('running');
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await state('paused');
    await p.evaluate(() => window.scrollTo(0, 0));
    await state('running');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForFunction(() => !document.querySelector('.worktop').getAnimations().length);
    assert.deepEqual(
      await p.evaluate(() => [
        document.querySelector('.hero').getAnimations({ subtree: true }).length,
        getComputedStyle(document.querySelector('.beats')).opacity,
        getComputedStyle(document.querySelector('.nights path')).opacity,
        getComputedStyle(document.querySelector('.violet-petals')).opacity,
      ]),
      [0, '0', '1', '0'],
    );
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await state('running');
    await onDesk();
    await advance();
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForFunction(() => !document.querySelector('.worktop').getAnimations({subtree:true}).length);
    const still = await links();
    await p.click('#shufflePrints');
    assert.notDeepEqual(await links(), still);
    assert.equal(await desk.evaluate(el => el.getAnimations({subtree:true}).length), 0);
    await p.setViewportSize({width:390, height:844});
    await all.click();
    assert.equal((await links()).length, 8);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.waitForSelector('.sun');
    for (const [side, template, width] of [
      ['right', 'flower-market', 390],
      ['left', 'stereo', 1440],
    ]) {
      await p.setViewportSize({ width, height: 900 });
      await p.locator('.hero .' + side + ' .print').click();
      await p.click('#newFromTemplate');
      assert.equal(await p.evaluate(() => design().template), template);
      await p.goto(url);
    }
    assert.deepEqual(errors, []);
    console.log(
      'Poster motion verified',
      url,
      widths.length,
      'widths, two passes, edit targets, reduced motion, playback, eight generated artboards, both template links',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

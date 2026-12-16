// Exercise the bundled editor with real motion, including interrupted slides.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const proof = 'proof/sidebars';
fs.mkdirSync(proof, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const width of [1440, 1024, 390]) {
      const phone = width <= 980;
      const page = await browser.newPage({
        viewport: { width, height: phone ? 844 : 954 },
        hasTouch: phone, isMobile: phone, reducedMotion: 'no-preference',
      });
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(pathToFileURL('dist/Lukis.html').href);
      await page.waitForSelector('#poster svg');
      await page.evaluate(() => document.fonts.ready);
      const shot = (name) => page.screenshot({ path: proof + '/' + width + '-' + name + '.png' });
      const settle = () => page.evaluate(async () => {
        const motion = document.getAnimations().filter((a) => a.effect.getTiming().iterations === 1);
        motion.forEach((a) => a.finish());
        await Promise.allSettled(motion.map((a) => a.finished));
      });
      async function slide(button, panel, direction, label) {
        const data = await page.evaluate(({ button, panel, phone }) => {
          const measure = () => {
            const r = $(panel).getBoundingClientRect(), h = holder.getBoundingClientRect();
            return { pos: phone ? r.y : r.x, width: r.width, x: h.x, w: h.width, rail: $('rail').getBoundingClientRect().x };
          };
          const before = measure();
          $(button).click();
          const start = measure();
          const motions = document.getAnimations().filter((a) => a.effect.getTiming().iterations === 1);
          const slide = motions.find((a) => a.effect.target === $(panel) && a.transitionProperty === 'transform');
          for (const a of motions) {
            a.pause();
            a.currentTime = a.effect.getTiming().duration * 0.35;
          }
          return { before, start, mid: measure(), duration: slide?.effect.getTiming().duration };
        }, { button, panel, phone });
        if (width !== 1024) await shot(label);
        await settle();
        const end = await page.locator('#' + panel).evaluate((el, phone) => {
          const r = el.getBoundingClientRect();
          return phone ? r.y : r.x;
        }, phone);
        const { before, start, mid, duration } = data;
        assert(duration > 0 && duration <= 300, label + ' needs a slide');
        assert(Math.abs(start.pos - before.pos) < 1, label + ' jumped at the start');
        assert(direction * (mid.pos - start.pos) > 1 && direction * (end - mid.pos) > 1, label);
        assert(Math.abs(mid.width - before.width) < 0.01, 'panel content resized');
        if (!phone) {
          assert(Math.abs(start.x - before.x) < 1 && Math.abs(start.w - before.w) < 1, 'artboard jumped');
          if (panel === 'libraryBody') assert.equal(mid.rail, 0);
        }
        console.log(width, label, duration + 'ms', [start.pos, mid.pos, end].map(Math.round));
      }
      await settle();
      const restore = page.locator('#restoreRight');
      assert(await restore.isHidden());
      await shot('rest');
      if (phone) {
        await slide('openLeft', 'left', -1, 'library-in');
        await shot('open');
        await slide('closeLib', 'left', 1, 'library-out');
        await slide('openRight', 'right', -1, 'inspector-in');
        await slide('shade', 'right', 1, 'inspector-out');
        assert(await page.isHidden('#shade'));
      } else {
        await slide('closeLib', 'libraryBody', -1, 'library-out');
        await shot('closed');
        assert(await page.isHidden('#catalog'));
        await slide('rail-products', 'libraryBody', 1, 'products-in');
        await slide('closeProducts', 'libraryBody', -1, 'products-out');
        await slide('rail-templates', 'libraryBody', 1, 'library-in');
        await slide('toggleRight', 'right', 1, 'inspector-out');
        const edge = await restore.boundingBox();
        const desk = await page.locator('#desk').boundingBox();
        assert(edge && edge.x + edge.width === width);
        assert.equal(edge.y + edge.height / 2, desk.y + desk.height / 2);
        await shot('inspector-tab');
        await slide('restoreRight', 'right', -1, 'inspector-in');
        assert(await restore.isHidden());
        await page.focus('#toggleRight');
        await page.keyboard.press('Enter');
        await settle();
        assert(await restore.evaluate((button) => button === document.activeElement));
        await page.keyboard.press('Shift+f');
        await settle();
        assert(await restore.isHidden());
        await page.keyboard.press('Escape');
        await settle();
        await restore.focus();
        await page.keyboard.press('Enter');
        await settle();
        assert(await page.isVisible('#right'));
        assert(await page.locator('#toggleRight').evaluate((button) => button === document.activeElement));
        await slide('focusMode', 'left', -1, 'focus');
        assert(await page.isHidden('#right'));
        await slide('focusMode', 'left', 1, 'restore');
        assert(await page.isVisible('#right'));
        await page.fill('#query', 'flower');
        const jump = await page.evaluate(() => {
          $('closeLib').click();
          for (const a of document.getAnimations()) {
            a.pause();
            a.currentTime = 60;
          }
          const x = () => [$('libraryBody'), holder].map((el) => el.getBoundingClientRect().left);
          const first = x();
          $('rail-templates').click();
          return x().map((n, i) => Math.abs(n - first[i]));
        });
        assert(jump.every((n) => n < 1), 'reversing a slide jumped by ' + jump);
        await settle();
        assert(await page.isVisible('#catalog'));
        assert.equal(await page.inputValue('#query'), 'flower');
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.click(phone ? '#openRight' : '#toggleRight');
      assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
      assert.equal(await page.isVisible('#right'), phone);
      assert.equal(await restore.isVisible(), !phone);
      await shot('reduced');
      await page.click(phone ? '#closeRight' : '#focusMode');
      assert.equal(await page.isVisible('#right'), !phone);
      assert(await restore.isHidden());
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });

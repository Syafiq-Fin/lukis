// Run after build.py with Playwright and Chromium.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(process.argv[2] || 'dist/Lukis.html').href;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [844, 390],
      [568, 320],
    ]) {
      const touch = width <= 980;
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: 'reduce',
      });
      page.setDefaultTimeout(10000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(url);
      await page.waitForSelector('#poster svg');
      if (touch) {
        await page.tap('#openLeft');
        await page.tap('#rail-icons');
      } else await page.click('#rail-icons');

      const picker = page.locator('#iconfilter[role="combobox"]');
      const list = page.locator('#iconCategories[role="listbox"]');
      const option = (name) => list.getByRole('option', { name, exact: true });
      const tiles = page.locator('#tiles .symbol');
      const expanded = async (open) => {
        assert.equal(await picker.getAttribute('aria-expanded'), String(open));
        assert.equal(await list.isVisible(), open);
      };
      const highlight = async (name) => {
        const id = await option(name).getAttribute('id');
        assert(id);
        assert.equal(await picker.getAttribute('aria-activedescendant'), id, name);
      };
      assert.equal(await tiles.count(), 225);
      if (touch) {
        await picker.tap();
        await expanded(true);
        const box = await list.boundingBox();
        assert(
          box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height,
        );
        const targets = page.locator('#iconfilter, #iconCategories [role="option"]');
        assert.equal(await targets.count(), 10);
        const smallest = await targets.evaluateAll((els) =>
          Math.min(...els.flatMap((el) => [el.offsetWidth, el.offsetHeight])),
        );
        assert(smallest >= 44, 'Touch target too small');
        await option('Business').tap();
        await expanded(false);
        assert.equal(await tiles.count(), 30);
        const first = await tiles.first().boundingBox();
        assert(first.y + first.height <= height, 'First result should fit below filters');
        assert.equal(await page.textContent('#iconCount'), '30 icons');
        await page.close();
        continue;
      }

      await tiles.first().click();
      const artwork = () => page.evaluate(() => ({ selected, layers: design().layers }));
      const before = await artwork();
      assert(before.selected);
      const press = (key) => page.keyboard.press(key);
      await picker.focus();
      await press('Space');
      await expanded(true);
      await press('End');
      await highlight('Interface');
      await press('ArrowUp');
      await highlight('Business');
      await press('Home');
      await highlight('All categories');
      await press('ArrowDown');
      await highlight('Essentials');
      await press('Escape');
      await expanded(false);
      assert(await page.isVisible('#iconfilter:focus'));
      assert.deepEqual(await artwork(), before);
      assert.equal(await tiles.count(), 225);

      await press('Enter');
      await page.keyboard.type('business');
      await highlight('Business');
      assert.equal(await option('All categories').getAttribute('aria-selected'), 'true');
      assert.equal(await tiles.count(), 225);
      await press('Enter');
      await expanded(false);
      assert.equal(await tiles.count(), 30);
      await press('ArrowDown');
      await expanded(true);
      assert.equal(await option('Business').getAttribute('aria-selected'), 'true');
      await press('Tab');
      await expanded(false);
      await picker.click();
      await page.click('#query');
      await expanded(false);
      await page.fill('#query', 'coffee');
      await page.click('#i-duotone');
      assert.equal(await tiles.count(), 0);
      await picker.click();
      await option('Food').click();
      await expanded(false);
      assert(await page.isVisible('[data-symbol="coffee-duotone"]'));
      assert.deepEqual(await artwork(), before);
      await page.fill('#query', 'no such icon');
      await page.click('#clearFilters');
      assert.equal(await tiles.count(), 225);
      assert.equal(await page.getAttribute('#i-duotone', 'aria-pressed'), 'true');
      await picker.click();
      await option('All categories').click();
      await expanded(false);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('Icon categories passed with mouse, keyboard and touch.');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

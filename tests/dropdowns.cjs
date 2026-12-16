// Run after build.py, or pass a hosted editor URL. Each browser context starts clean.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const target = process.argv[2] || 'dist/Lukis.html';
const url = /^https?:/.test(target) ? target : pathToFileURL(target).href;
const errors = [];

async function open(browser, width, height) {
  const touch = width < 981;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector('#poster svg');
  const list = page.locator('.editorDropdown[role=listbox]:visible');
  const option = (text) => list.locator('[role=option]').filter({ hasText: text });
  return { page, list, option };
}

async function desktop(browser) {
  const { page, list, option } = await open(browser, 1440, 960);
  const press = (key) => page.keyboard.press(key);
  await page.click('#export');
  await page.click('#scope');
  await list.waitFor();
  assert(await list.evaluate((el) => document.activeElement === el));
  assert.equal(await page.getByRole('option', { name: 'Current design', exact: true }).count(), 1);
  assert.match(await list.locator('[aria-selected=true]').innerText(), /Current design/);
  await press('End');
  await press('Escape');
  assert(!(await list.isVisible()));
  assert(await page.isVisible('#modal[open] #scope:focus'));
  assert.equal(await page.inputValue('#scope'), 'one');

  // Simulate a temporarily unavailable choice in this isolated copy of the export dialog.
  await page.locator('#scope option[value=visible]').evaluate((el) => (el.disabled = true));
  await page.click('#scope');
  assert.equal(await option('All visible layers').getAttribute('aria-disabled'), 'true');
  await press('Home');
  await press('ArrowDown');
  await press('Enter');
  assert.equal(await page.inputValue('#scope'), 'six');
  assert.match(await page.innerText('#outCount'), /^6 files/);

  await page.click('#exportExtras summary');
  await page.fill('#presetName', 'Proof set');
  await page.click('#presetSave');
  await page.click('#presetList');
  assert.equal(await option('Proof set').getAttribute('aria-selected'), 'true');
  await option('Choose a preset').click();
  assert.equal(await page.inputValue('#presetName'), '');
  await page.click('#presetList');
  await option('Proof set').click();
  assert.equal(await page.inputValue('#presetName'), 'Proof set');
  await page.click('#close');

  await page.click('#hit .target[data-id="title"]');
  await page.click('#font');
  await option('Playfair Display').click();
  assert.equal(await page.inputValue('#font'), 'serif');
  await page.press('#weight', 'Enter');
  await list.waitFor();
  await press('Home');
  await press('ArrowDown');
  await press('Enter');
  assert.equal(await page.inputValue('#weight'), '400');
  assert.deepEqual(await page.evaluate(() => [layer().font, layer().weight]), ['serif', 400]);

  await page.focus('#zoomMenu');
  await press('Enter');
  await press('End');
  assert(await page.isVisible('#vDots:focus'));
  await press('ArrowDown');
  assert(await page.isVisible('#vFit:focus'));
  await press('Escape');
  assert(await page.isVisible('#zoomMenu:focus'));

  // The same picker works inside a review without applying a proposed change.
  await page.evaluate(async () => {
    const draft = await aiCapture('product').prepare({ price_myr: '10.90' });
    draft.review(
      () => {},
      () => {},
      () => true,
    );
  });
  await page.waitForSelector('#aiApply:enabled');
  await page.click('#reviewPage');
  await press('End');
  await press('Enter');
  assert.equal(await page.inputValue('#reviewPage'), '5');
  await page.click('#aiDiscard');
  await page.waitForSelector('#modal', { state: 'hidden' });

  await page.click('#launchStudio');
  await page.waitForSelector('#galleryGrid');
  const artwork = '#galleryBrief [name=asset_id]';
  await page.click(artwork);
  const labels = await list.innerText();
  assert.match(labels, /Editorial photos/i);
  assert.match(labels, /Illustration icons/i);
  await option(/^Leaf$/i).click();
  assert.equal(await page.inputValue(artwork), 'icon:leaf');
  assert(await page.isDisabled('#galleryApply'), 'The brief should be marked as edited');
  await page.click('#galleryUsePage');
  await page.click(artwork);
  assert.equal(await option('Automatic').getAttribute('aria-selected'), 'true');
  await page.close();
}

async function mobile(browser, width, height) {
  const { page, list, option } = await open(browser, width, height);
  await page.tap('#export');
  await page.tap('#scope');
  await list.waitFor();
  const box = await list.boundingBox();
  assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height);
  const rows = list.locator('[role=option]');
  assert((await rows.count()) >= 4);
  assert(await rows.evaluateAll((items) => items.every((el) => el.offsetHeight >= 44)));
  await option('This product').tap();
  assert(!(await list.isVisible()));
  assert.equal(await page.inputValue('#scope'), 'six');
  assert.match(await page.innerText('#outCount'), /^6 files/);
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await desktop(browser);
    await mobile(browser, 390, 844);
    await mobile(browser, 844, 390);
    assert.deepEqual(errors, []);
    console.log('Editor dropdowns passed with mouse, keyboard, portrait and landscape touch.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

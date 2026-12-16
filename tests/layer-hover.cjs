// Run after python3 build.py with Playwright and Chromium.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const app = pathToFileURL(path.resolve('dist/Lukis.html')).href;
const proof = path.resolve(process.argv[2] || 'proof', 'layers');
const errors = [];

async function open(browser, phone = false) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    isMobile: phone,
    hasTouch: phone,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  // Fixed recipe with 37 layers, including several overlapping ellipses.
  await page.goto(app + '#template=print1-ritma-000003b2');
  await page.click('#newFromTemplate');
  await page.waitForFunction(() => design().template === 'print1-ritma-000003b2');
  await page.evaluate(() => document.fonts.ready);
  if (phone) await page.tap('#openRight');
  await page.click('#tabLayers');
  await page.waitForSelector('#layerStack .ly-row');
  return page;
}

async function desktop(browser) {
  const page = await open(browser);
  assert.equal(await page.getAttribute('html', 'data-theme'), 'volt');
  const rows = page.locator('#layerStack .ly-row[data-layer]');
  assert.equal(await rows.count(), 37);
  const vinyl = rows.filter({ hasText: 'VINYL SESSION' });
  const title = rows.filter({ hasText: 'RITMA' });
  const vinylId = await vinyl.getAttribute('data-layer');
  const titleId = await title.getAttribute('data-layer');
  const target = (id) => page.locator('#hit .target[data-id="' + id + '"]');
  const outline = page.locator('#hit .ly-outline');
  const matched = page.locator('#layerStack .ly-hover');
  const state = () =>
    page.evaluate(() => ({
      selected,
      selection: [...selection],
      tab,
      history: [undo.length, redo.length],
      project: serializeProject(),
      poster: $('poster').innerHTML,
    }));
  const clear = async () => {
    await page.mouse.move(2, 2);
    assert.equal(await matched.count(), 0);
    assert.equal(await outline.count(), 0);
  };
  await rows.first().locator('[data-action="grip"]').click();
  const before = await state();
  assert.equal(before.selection.length, 1);
  await vinyl.locator('.item').hover();
  assert.equal(await outline.getAttribute('data-hover-id'), vinylId);
  assert.deepEqual(await outline.boundingBox(), await target(vinylId).boundingBox());
  assert.equal(await outline.evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
  await page.screenshot({ path: path.join(proof, 'ritma-hover.png'), animations: 'disabled' });
  await clear();

  // The row must come into view even when the user has scrolled to the bottom.
  const inView = () =>
    title.evaluate((el) => {
      const list = el.closest('#layerStack').getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
    });
  await page.locator('#layerStack').evaluate((el) => (el.scrollTop = el.scrollHeight));
  assert.equal(await inView(), false);
  await target(titleId).hover();
  assert.equal(await matched.getAttribute('data-layer'), titleId);
  assert.equal(await inView(), true);
  await page.screenshot({ path: path.join(proof, 'ritma-canvas.png'), animations: 'disabled' });
  await clear();
  assert.deepEqual(await state(), before);

  // Locked objects remain identifiable from Layers. Hidden artwork stays hidden.
  await vinyl.locator('[data-action="lock"]').click();
  assert.equal(await target(vinylId).count(), 0);
  await vinyl.locator('.item').hover();
  assert.equal(await outline.getAttribute('data-hover-id'), vinylId);
  await vinyl.locator('[data-action="eye"]').click();
  await vinyl.locator('.item').hover();
  assert.equal(await outline.count(), 0);
  await page.close();
}

async function mobile(browser) {
  const page = await open(browser, true);
  const row = page.locator('#layerStack .ly-row').first();
  await row.locator('[data-action="grip"]').tap();
  assert.equal(await page.locator('#layerStack .ly-selected').count(), 1);
  await row.locator('.item').hover();
  assert.equal(await page.locator('#hit .ly-outline, #layerStack .ly-hover').count(), 0);
  await page.close();
}

(async () => {
  fs.mkdirSync(proof, { recursive: true });
  const browser = await chromium.launch();
  try {
    await desktop(browser);
    await mobile(browser);
    assert.deepEqual(errors, []);
    console.log('Layer hover passed in both directions, with offscreen rows, locks and touch.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

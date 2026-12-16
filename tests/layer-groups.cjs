'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const app = pathToFileURL(path.resolve('dist/Lukis.html')).href;
const proof = path.resolve(process.argv[2] || 'proof', 'layers');
fs.mkdirSync(proof, { recursive: true });

async function check(browser, phone = false) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(app + '#template=print1-ritma-000003b2');
  await page.click('#newFromTemplate');
  await page.waitForFunction(() => design().layers.length === 37);
  const open = async () => {
    if (phone) await page.tap('#openRight');
    await page.click('#tabLayers');
  };
  await open();
  const children = page.locator('.ly-child');
  const folders = page.locator('.ly-group');
  const group = page.locator('#layerPanel [data-action="group"]');
  const rows = page.locator('#layerStack [data-layer]');
  const row = (id) => page.locator('#layerStack [data-layer="' + id + '"]');
  const tool = (el, action) => el.locator('[data-action="' + action + '"]');
  const target = (id) => page.locator('#hit .target[data-id="' + id + '"]');
  const pick = async (locator) => (phone ? locator.tap() : locator.click());
  const selectionIds = () => page.evaluate(() => [...selection].sort());
  const ids = await rows.evaluateAll((els) => els.map((el) => el.dataset.layer));
  const [a, b, c, title, vinyl] = ids;
  const before = await page.evaluate(() => render(design()));
  await pick(tool(row(a), 'grip'));
  if (phone) {
    await pick(tool(row(b), 'grip'));
    await pick(tool(row(c), 'grip'));
  } else await tool(row(c), 'grip').click({ modifiers: ['Shift'] });
  assert.deepEqual(await selectionIds(), [a, b, c].sort());
  assert.equal(await group.textContent(), 'Group');
  await pick(group);
  assert.equal(await folders.count(), 1);
  assert.equal(await children.count(), 3);
  assert.equal(await page.evaluate(() => render(design())), before);
  assert.equal(await group.textContent(), 'Ungroup');
  await pick(tool(folders, 'rename'));
  await page.fill('.ly-input', 'Colour dots');
  await page.keyboard.press('Enter');
  assert.equal(await folders.locator('.ly-name').textContent(), 'Colour dots');
  if (phone) {
    for (const w of [390, 320, 430]) {
      await page.setViewportSize({ width: w, height: 844 });
      assert(
        await page.evaluate(() =>
          ['layerPanel', 'layerStack'].every((id) => $(id).scrollWidth <= $(id).clientWidth + 1),
        ),
      );
      assert(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll('.ly-group button,.ly-child button,[data-action="group"]'),
          ].every((el) => el.offsetWidth >= 44 && el.offsetHeight >= 44),
        ),
      );
      if (w === 390) await page.screenshot({ path: path.join(proof, 'group-mobile.png') });
    }
    await pick(tool(folders, 'fold'));
    assert.equal(await children.first().isVisible(), false);
    await pick(group);
    assert.equal(await folders.count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
    return;
  }
  await folders.locator('.item').hover();
  assert.equal(await page.locator('#hit .ly-outline').count(), 3);
  await page.screenshot({ path: path.join(proof, 'group.png') });
  await tool(folders, 'fold').click();
  assert.equal(await children.first().isVisible(), false);
  await target(a).hover();
  assert(await folders.evaluate((el) => el.classList.contains('ly-hover')));
  await page.screenshot({ path: path.join(proof, 'group-closed.png') });
  await tool(folders, 'inspect').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(
    await page.evaluate(() => document.activeElement.closest('.ly-row').dataset.layer),
    title,
  );
  await tool(folders, 'fold').click();
  await tool(row(a), 'eye').click();
  await tool(folders, 'eye').click();
  assert.equal(await page.locator('#hit .target').count(), 34);
  await tool(folders, 'eye').click();
  assert.equal(await target(a).count(), 0);
  await tool(row(a), 'eye').click();
  await tool(folders, 'lock').click();
  assert.deepEqual(await selectionIds(), []);
  assert.equal(await page.locator('#hit .target').count(), 34);
  await tool(folders, 'lock').click();
  await tool(folders, 'inspect').click();
  assert.deepEqual(await selectionIds(), [a, b, c].sort());
  // One save/reopen cycle with a real group, then drag the artwork.
  await page.reload();
  await page.waitForSelector('#poster svg');
  await open();
  assert.equal(await folders.locator('.ly-name').textContent(), 'Colour dots');
  const coords = () =>
    page.evaluate(() =>
      design()
        .layers.slice(-3)
        .map((l) => [l.x, l.y]),
    );
  const pos = await coords();
  const box = await target(a).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 42, box.y + 64, { steps: 5 });
  await page.mouse.up();
  assert.deepEqual(await selectionIds(), [a, b, c].sort());
  const delta = (await coords()).map(([x, y], i) => [x - pos[i][0], y - pos[i][1]]);
  assert.notDeepEqual(delta[0], [0, 0]);
  assert.deepEqual(delta[0], delta[2]);
  assert.equal(await page.locator('#groupLayers').textContent(), 'Ungroup');
  await target(b).dblclick();
  assert.deepEqual(await selectionIds(), [b]);
  await open();
  await folders.locator('.item').click();
  await page.keyboard.press('Control+d');
  const info = () =>
    page.evaluate(() =>
      [...componentGroups(design().layers, 'layerGroup').values()].map((ls) => ls.length),
    );
  assert.deepEqual(await info(), [3, 3]);
  await page.keyboard.press('Control+Shift+g');
  assert.deepEqual(await info(), [3]);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await info(), [3, 3]);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await info(), [3]);
  await open();
  await tool(row(title), 'grip').click();
  await tool(row(ids[6]), 'grip').click();
  const svg = await page.evaluate(() => render(design()));
  await page.keyboard.press('Control+g');
  assert.deepEqual(await info(), [2, 3]);
  assert.equal(await page.evaluate(() => render(design())), svg);
  await tool(row(vinyl), 'grip').click();
  assert.equal(await group.textContent(), 'Add to group');
  await group.click();
  assert.deepEqual(await info(), [3, 3]);
  await tool(folders.last(), 'inspect').focus();
  await page.keyboard.press('Alt+End');
  assert.deepEqual(
    await page.evaluate(() =>
      design()
        .layers.slice(0, 3)
        .map((l) => l.id),
    ),
    [ids[6], vinyl, title],
  );
  await tool(folders.first(), 'inspect').click();
  await group.click();
  assert.deepEqual(await info(), [3]);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await info(), [3, 3]);
  await page.keyboard.press('Control+Shift+z');
  assert.deepEqual(await info(), [3]);

  // A folded header can be dragged with no child rows on screen.
  await open();
  await tool(folders, 'fold').click();
  // Put both the starting row and the drop destination inside the scrollport.
  await tool(folders, 'inspect').focus();
  await page.keyboard.press('Alt+Home');
  await page.keyboard.press('Alt+ArrowDown');
  await page.locator('#layerStack').evaluate((el) => (el.scrollTop = 0));
  const from = await tool(folders, 'inspect').boundingBox();
  assert(from && from.y > 0);
  const [first] = await rows.evaluateAll((els) =>
    els.filter((el) => !el.hidden).map((el) => el.dataset.layer),
  );
  const firstRow = row(first);
  const point = await firstRow.boundingBox();
  const groupIds = await children.evaluateAll((els) => els.map((el) => el.dataset.layer));
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(point.x + 20, point.y + 1, { steps: 12 });
  await page.mouse.up();
  assert.deepEqual(
    await page.evaluate(() =>
      design()
        .layers.slice(-3)
        .reverse()
        .map((l) => l.id),
    ),
    groupIds,
  );
  await page.locator('#layerPanel [data-action=clear]').click();
  await tool(row(a), 'grip').click();
  await tool(row(c), 'grip').click({ modifiers: ['Shift'] });
  await group.click();
  await tool(folders.first(), 'inspect').click({ modifiers: ['Shift'] });
  assert.equal(await group.textContent(), 'Merge groups');
  await group.click();
  assert.deepEqual(await info(), [6]);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await info(), [3, 3]);
  assert.deepEqual(errors, []);
  await page.close();
}
(async () => {
  const browser = await chromium.launch();
  try {
    await check(browser);
    await check(browser, true);
    console.log('Layer groups passed on desktop and touch.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

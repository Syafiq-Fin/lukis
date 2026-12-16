// Run after building dist/Lukis.html. The suite uses a private browser profile.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const output = path.resolve(process.argv[2] || 'proof', 'components');
  fs.mkdirSync(output, { recursive: true });
  const screenshot = (name) =>
    page.locator('#modal').screenshot({ path: path.join(output, name + '.png') });
  await page.goto(pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href);
  await page.waitForSelector('#poster svg');
  const click = (id) => page.click('#' + id);
  const rows = (id) => page.evaluate((id) => doc.scenes[id].layers, id);
  const history = (backward) =>
    page.evaluate((b) => historyStep(...(b ? [undo, redo] : [redo, undo])), backward);
  const approved = (id) => page.evaluate((id) => !!doc.approved[id], id);
  const valid = () =>
    page.evaluate(() => {
      validate(JSON.parse(serializeProject()));
      return projectChars() === JSON.stringify(doc).length;
    });

  const source = await page.evaluate(() => {
    if ($('modal').open) closeDialog();
    addBoard('blank', 'Source', 'portrait');
    changeLayer((_, s) => {
      const base = {
        kind: 'rect',
        text: '',
        w: 200,
        h: 120,
        x: 170,
        y: 300,
        px: 36,
        font: 'sans',
        align: 'center',
        hidden: false,
      };
      s.layers.push(
        { ...base, id: 'a', fill: '#7938FF' },
        { ...base, id: 'b', kind: 'ellipse', x: 420, w: 90, h: 90, fill: '#FF7E23' },
        { ...base, id: 'c', x: 560, h: 60, w: 240, kind: 'text', text: 'DESIGN', fill: '#171124' },
      );
    });
    pick('a');
    pick('b', false, true);
    pick('c', false, true);
    return key();
  });
  await click('objLayout');
  await page.check('input[name="flowAxis"][value="x"]');
  await page.fill('#flowGap', '32');
  await page.fill('#flowPad', '12');
  await page.check('input[name="flowAlign"][value="end"]');
  await screenshot('row-preview');
  assert(!(await rows(source))[0].flow, 'Preview should be reversible');
  await click('flowApply');
  let items = await rows(source);
  assert.deepEqual(
    items.map((l) => [l.x, l.y]),
    [
      [182, 312],
      [414, 342],
      [536, 372],
    ],
  );
  await click('objLayout');
  await click('flowApply');
  assert.deepEqual(
    (await rows(source)).map((l) => [l.x, l.y]),
    [
      [182, 312],
      [414, 342],
      [536, 372],
    ],
    'Padding must not accumulate',
  );
  await page.evaluate(() => {
    pick('a');
    changeLayer((a) => (a.w += 40));
  });
  assert.equal((await rows(source))[1].x, 454, 'Width changes should reflow siblings');
  await page.evaluate(() => pick());
  const a = page.locator('#hit [data-id="a"]');
  await a.dblclick();
  assert.deepEqual(await page.evaluate(() => [...selection]), ['a']);
  await page.evaluate(() => pick());
  await a.click();
  assert.deepEqual(await page.evaluate(() => [...selection]), ['a', 'b', 'c']);

  await click('objComponent');
  const label = 'Footer <b>special</b>';
  await page.fill('#cpName', label);
  await page.press('#cpName', 'Enter');
  items = await rows(source);
  assert(items.every((l) => l.component.id === l.component.group && l.component.name === label));
  const target = await page.evaluate(() => {
    addBoard('blank', 'Destination', 'square');
    componentsDialog();
    return key();
  });
  assert.equal(await page.locator('#cpJump0 b').textContent(), label);
  assert.equal(await page.locator('#cpJump0 b b').count(), 0);
  await click('cpInsert0');
  const copy = await rows(target);
  assert.equal(copy.length, 3);
  assert(
    copy.every(
      (l, i) =>
        l.component.group !== items[i].component.group &&
        l.component.id === items[i].component.id &&
        l.component.part === items[i].component.part,
    ),
  );
  assert(await valid());

  // Changing a source updates the right copy and is one atomic page patch.
  const historyCount = await page.evaluate((id) => {
    go(id);
    pick('a');
    edit(() => {
      for (const p of doc.boards) doc.approved[key(p, p.lang, p.size)] = true;
    });
    const count = undo.length;
    changeLayer((l) => (l.fill = '#236211'));
    return undo.length - count;
  }, source);
  assert.equal(historyCount, 1);
  assert.equal((await rows(target))[0].fill, '#236211');
  assert.equal((await rows(target))[0].x, copy[0].x, 'Keep copy origin');
  assert(!(await approved(source)) && !(await approved(target)));
  assert(await valid());
  await history(true);
  assert.deepEqual(await rows(target), copy);
  assert((await approved(source)) && (await approved(target)));
  await history(false);
  assert.equal((await rows(target))[0].fill, '#236211');
  assert(await valid());

  // The copy retains an explicit local override until reset.
  await page.evaluate(
    ({ target, source }) => {
      go(target);
      pick(design().layers[0].id);
      changeLayer((l) => (l.fill = '#6644EE'));
      go(source);
      pick('a');
      changeLayer((l) => {
        l.fill = '#445566';
        l.w += 25;
      });
      go(target);
      pick(design().layers[0].id);
      componentsDialog();
    },
    { source, target },
  );
  assert.equal((await rows(target))[0].fill, '#6644EE');
  assert.equal((await rows(target))[0].w, 265);
  await screenshot('library');
  await click('cpReset');
  assert.equal((await rows(target))[0].fill, '#445566');
  assert(await valid());
  await page.evaluate(() => componentsDialog());
  await click('cpJump0');
  assert.equal(await page.evaluate(() => key()), source);
  await click('objLayout');
  await page.check('input[name="flowAxis"][value="y"]');
  await click('flowReverse');
  await click('flowApply');
  assert((await rows(target))[0].y > (await rows(target))[2].y);
  assert(await valid());
  await page.evaluate(() => autoLayoutDialog());
  await click('flowRemove');
  assert((await rows(target)).every((l) => !l.flow));
  await history(true);
  assert((await rows(target)).every((l) => l.flow));

  // Locked copies do not change. Unlocking catches up with the latest source.
  await page.evaluate(
    ({ source, target }) => {
      go(target);
      changeLayer((_, s) => (s.layers[0].locked = true), 'all', false);
      go(source);
      pick('a');
      changeLayer((l) => (l.fill = '#4F2694'));
    },
    { source, target },
  );
  assert.equal((await rows(target))[0].fill, '#445566');
  await page.evaluate((id) => {
    go(id);
    changeLayer((_, s) => (s.layers[0].locked = false), 'all', false);
  }, target);
  assert.equal((await rows(target))[0].fill, '#4F2694');
  assert(await valid());

  // Deep-copy metadata on duplicate. Partial duplicates are independent.
  await page.evaluate((id) => {
    go(id);
    componentFocus(design().layers);
    copyLayers();
    pasteLayers();
  }, source);
  let duplicated = await rows(source);
  assert.equal(duplicated.length, 6);
  assert.notEqual(duplicated[3].component.group, duplicated[0].component.group);
  assert.notEqual(duplicated[3].flow.id, duplicated[0].flow.id);
  await page.evaluate(() => {
    pick('a');
    copyLayers();
    pasteLayers();
  });
  duplicated = await rows(source);
  assert(!duplicated[6].component && !duplicated[6].flow);
  assert(await valid());
  assert(
    await page.evaluate(() => {
      const bad = JSON.parse(serializeProject());
      bad.scenes[key()].layers[0].flow.axis = 'diagonal';
      try {
        validate(bad);
        return false;
      } catch {
        return true;
      }
    }),
  );

  // Mobile dialogs fit and navigate without a pointer.
  await page.setViewportSize({ width: 375, height: 780 });
  await page.evaluate(() => {
    pick('a');
    componentsDialog();
  });
  await screenshot('mobile-library');
  assert(await page.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth + 1));
  await page.keyboard.press('Escape');
  await page.evaluate(() => autoLayoutDialog());
  await screenshot('mobile-layout');
  assert(await page.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth + 1));
  await page.keyboard.press('Escape');

  // Removing a source keeps artwork and detaches its linked copies.
  await page.evaluate(() => {
    pick('a');
    componentsDialog();
  });
  await click('cpDetach');
  assert((await rows(target)).every((l) => !l.component));
  await history(true);
  assert((await rows(target)).every((l) => l.component));
  assert(await valid());
  await page.evaluate(() => dropBoard());
  assert((await rows(target)).every((l) => !l.component));
  await history(true);
  assert((await rows(target)).every((l) => l.component));
  assert(await valid());
  assert.deepEqual(errors, []);
  console.log('Components and Auto Layout passed.');
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

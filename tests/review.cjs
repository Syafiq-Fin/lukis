// Test the review surface with the same kind of editable copy a local agent returns.
const fs = require('node:fs'),
  path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href;
const out = 'proof/review';
const errors = [];
const id = 'K17-ms-story';
fs.mkdirSync(out, { recursive: true });
function file(project) {
  return {
    name: 'K17-review.lukis',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  };
}
(async () => {
  const browser = await chromium.launch();
  const widths = [1440, 768, 390, 320];
  let p;
  async function start(width) {
    p = await browser.newPage({
      viewport: { width, height: width === 320 ? 640 : 844 },
      hasTouch: width < 800,
      isMobile: width < 800,
      reducedMotion: 'reduce',
    });
    // Keep the native chooser intercepted before keyboard shortcuts fire.
    p.on('filechooser', () => {});
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (r.url().startsWith('http')) errors.push(r.url());
    });
    p.setDefaultTimeout(12000);
    await p.goto(url);
    await p.waitForSelector('#poster svg');
    await p.evaluate(() => document.fonts.ready);
  }
  const inspect = () =>
    p.evaluate(() => ({
      content: serializeProject(),
      saved: localStorage.getItem('lukis.v3'),
      page: key(),
      undo: undo.length,
      redo: redo.length,
    }));
  const visible = async () => {
    await p.waitForSelector('#projectReview');
    await p.evaluate(() =>
      Promise.all([...document.querySelectorAll('.changeProofs img')].map((img) => img.decode())),
    );
  };
  const drop = async (project) => {
    await p.evaluate((d) => {
      const files = new DataTransfer();
      files.items.add(new File([JSON.stringify(d)], 'K17-review.lukis', { type: 'application/json' }));
      $('viewport').dispatchEvent(
        new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: files }),
      );
    }, project);
    await visible();
  };
  const hoverless = async (filename) => {
    await p.mouse.move(0, 0);
    await p.screenshot({ path: out + '/' + filename + '.png' });
  };
  try {
    await start(widths[0]);
    const before = await inspect();
    const changed = await p.evaluate((id) => {
      const draft = JSON.parse(serializeProject());
      const product = draft.products.find((p) => p.sku === 'K17');
      product.price_myr = '10.90';
      draft.focus = id;
      const s = (draft.scenes[id] = make(product, 'ms', 'story'));
      s.layers.find((l) => l.id === 'title').y = 234;
      draft.mcpChanges = ['K01-en-square']; // Ignore a misleading hint.
      draft.mcpSource = 'sample';
      return draft;
    }, id);
    await drop(changed);
    assert.equal(await p.locator('#reviewPage option').count(), 6);
    assert.equal(await p.locator('#changeCounts').innerText(), '6 changed\n174 unchanged');
    assert.match(await p.locator('#changeDetails').innerText(), /12.90.*10.90.*moved 28 px down/);
    assert.equal(await p.locator('.changeProofs img').count(), 2);
    assert.match(
      await p.locator('#reviewPage option:checked').innerText(),
      /K17.*Bahasa Melayu.*Story/,
    );
    await hoverless('desktop');
    assert.deepEqual(await inspect(), before);
    await p.click('#reviewNext');
    assert.match(await p.locator('#reviewPage option:checked').innerText(), /English.*Square/);
    await p.keyboard.press('ArrowLeft');
    assert.match(await p.locator('#reviewPage option:checked').innerText(), /Bahasa Melayu.*Story/);
    const [saved] = await Promise.all([p.waitForEvent('download'), p.click('#saveCurrent')]);
    assert.equal(fs.readFileSync(await saved.path(), 'utf8'), before.content);
    await p.keyboard.press('Escape');
    await p.waitForSelector('#projectReview', { state: 'detached' });
    assert.deepEqual(await inspect(), before);

    await p.click('#project');
    const [picker] = await Promise.all([p.waitForEvent('filechooser'), p.click('#reviewChanges')]);
    await picker.setFiles(file(changed));
    await visible();
    await p.click('#reviewNext');
    await p.click('#openIncoming');
    await p.waitForFunction(() => key() === 'K17-en-square');
    assert.equal(await p.evaluate(() => row().price_myr), '10.90');
    assert.equal((await inspect()).undo, before.undo + 1);
    await p.click('#undo');
    assert.equal((await inspect()).content, before.content);
    await p.click('#redo');
    assert.equal((await inspect()).page, 'K17-en-square');
    await p.click('#undo');
    await p.setInputFiles('#open', file(changed));
    await visible();
    await p.click('#dismissReview');
    await p.waitForSelector('#projectReview', { state: 'detached' });

    // Verify product-level vs language-only vs per-page changes. Saving a
    // generated scene explicitly or changing map key order has no impact.
    const cases = await p.evaluate(() => {
      function tally(fn) {
        const after = JSON.parse(serializeProject());
        fn(after);
        return compareProjects(doc, after).totals;
      }
      return {
        single: tally((d) => {
          const s = make(d.products[0], 'en', 'portrait');
          s.layers[0].x += 1;
          d.scenes['K01-en-portrait'] = s;
        }),
        language: tally((d) => (d.products[0].cta_ms = 'Baharu')),
        noChange: tally(
          (d) => (d.scenes[key()] = Object.fromEntries(Object.entries(design()).reverse())),
        ),
        approval: tally((d) => (d.approved[key()] = true)),
        guide: tally((d) => (d.guides = { [key()]: { x: [], y: [21] } })),
        more: tally((d) => d.products.push({ ...d.products[0], sku: 'NEW' })),
        fewer: tally((d) => d.products.pop()),
      };
    });
    assert.equal(cases.single.changed, 1);
    assert.equal(cases.language.changed, 3);
    assert.equal(cases.noChange.unchanged, 180);
    assert.equal(cases.approval.changed, 1);
    assert.equal(cases.guide.changed, 1);
    assert.equal(cases.more.added, 6);
    assert.equal(cases.fewer.removed, 6);

    await p.keyboard.press('Control+k');
    await p.fill('#findAction', 'MCP');
    await p.getByRole('button', { name: /Review changes/ }).waitFor();
    // Both Connect AI and Review changes match MCP. Choose the file action explicitly.
    await p.fill('#findAction', 'Review changes');
    const [quick] = await Promise.all([p.waitForEvent('filechooser'), p.keyboard.press('Enter')]);
    const fewer = JSON.parse(before.content);
    fewer.products.pop();
    await quick.setFiles(file(fewer));
    await visible();
    assert.equal(await p.locator('#incomingProof').innerText(), 'No design');
    assert.match(await p.locator('#changeCounts .danger').innerText(), /6 removed/);
    await p.click('#dismissReview');
    await p.waitForSelector('#projectReview', { state: 'detached' });
    await drop(JSON.parse(before.content));
    assert.match(await p.locator('#changeDetails').innerText(), /No design changes/);
    await p.click('#dismissReview');
    await p.waitForSelector('#projectReview', { state: 'detached' });
    await p.setInputFiles('#reviewFile', file({ version: -1 }));
    await p.waitForSelector('#okay');
    await p.click('#okay');
    assert.equal((await inspect()).content, before.content);

    const newCases = {};
    for (const input of ['', '{', 'null', '[]']) {
      await p.setInputFiles('#reviewFile', {
        name: 'empty.lukis',
        mimeType: 'application/json',
        buffer: Buffer.from(input),
      });
      await p.waitForSelector('#okay');
      await p.click('#okay');
      assert.equal((await inspect()).content, before.content);
    }
    newCases.rejectedBlankAndMalformed = true;
    const unusual = JSON.parse(before.content);
    unusual.name = '<i>Example & Co</i>';
    unusual.products[0].name_ms = '<b>Sample</b>';
    await p.setInputFiles('#reviewFile', { ...file(unusual), name: '<b>Copy</b>.lukis' });
    await visible();
    assert.equal(await p.locator('.changeInfo i,#incomingName b,#changeDetails b').count(), 0);
    assert.match(await p.locator('#changeDetails').innerText(), /<b>Sample<\/b>/);
    await p.click('#dismissReview');
    await p.waitForSelector('#projectReview', { state: 'detached' });
    assert.equal((await inspect()).content, before.content);
    newCases.fileTextEscaped = true;
    const free = await p.evaluate(() => {
      addBoard('copy', 'Weekly newsletter', 'portrait');
      const result = JSON.parse(serializeProject());
      result.scenes[result.focus].bg = '#354881';
      return result;
    });
    await drop(free);
    assert.match(await p.locator('#changeCounts').innerText(), /1 changed.*180 unchanged/s);
    assert.match(await p.locator('.changeNav').innerText(), /Weekly newsletter/);
    assert.match(await p.locator('#changeDetails').innerText(), /Colours changed/);
    await p.click('#openIncoming');
    await p.waitForFunction(() => standalone() && design().bg === '#354881');
    await p.click('#undo');
    assert.equal(await p.evaluate(() => standalone() && design().bg !== '#354881'), true);
    await p.click('#undo');
    assert.equal((await inspect()).content, before.content);
    newCases.independentBoard = true;
    if (process.env.LUKIS_03_PROJECT) {
      const oldFile = process.env.LUKIS_03_PROJECT;
      const oldDoc = JSON.parse(fs.readFileSync(oldFile, 'utf8'));
      await p.setInputFiles('#open', oldFile);
      await p.waitForFunction((focus) => key() === focus, oldDoc.focus);
      assert.equal(await p.locator('#projectReview').count(), 0);
      assert.deepEqual(JSON.parse((await inspect()).content), oldDoc);
      await p.click('#undo');
      assert.equal((await inspect()).content, before.content);
      newCases.legacyOpen = true;
    }
    if (process.env.LUKIS_03_ARTBOARD) {
      const old = JSON.parse(fs.readFileSync(process.env.LUKIS_03_ARTBOARD, 'utf8'));
      await p.setInputFiles('#reviewFile', process.env.LUKIS_03_ARTBOARD);
      await visible();
      assert.match(await p.locator('#changeCounts').innerText(), /1 added/);
      await p.click('#openIncoming');
      await p.waitForFunction((focus) => key() === focus, old.focus);
      assert.deepEqual(JSON.parse((await inspect()).content), old);
      await p.click('#undo');
      assert.equal((await inspect()).content, before.content);
      newCases.legacyArtboard = true;
    }
    let mcpCopy = false;
    if (process.env.LUKIS_MCP_COPY) {
      await p.setInputFiles('#open', process.env.LUKIS_MCP_COPY);
      await visible();
      assert.equal(await p.locator('#reviewPage option').count(), 6);
      await hoverless('agent');
      await p.click('#openIncoming');
      await p.waitForFunction(() => key() === 'K17-ms-story');
      assert.equal(await p.evaluate(() => row().price_myr), '10.90');
      assert.equal(await p.evaluate(() => design().layers.find((l) => l.id === 'title').y), 234);
      await p.click('#undo');
      assert.equal((await inspect()).content, before.content);
      mcpCopy = true;
    }
    await p.close();
    for (const width of widths.slice(1)) {
      await start(width);
      await p.setInputFiles('#reviewFile', file(changed));
      await visible();
      const issues = await p.evaluate(() =>
        ['modal', 'dialogBody', 'projectReview', 'changeCounts', 'openIncoming'].filter(
          (id) => $(id).scrollWidth > $(id).clientWidth + 2,
        ),
      );
      assert.deepEqual(issues, [], 'horizontal overflow at ' + width + ' on ' + issues.join(','));
      if (width < 500) await hoverless('mobile-' + width);
      await p.tap('#openIncoming');
      await p.waitForFunction(() => key() === 'K17-ms-story');
      await p.tap('#undo');
      assert.equal(await p.evaluate(() => key()), 'K01-en-portrait');
      await p.close();
    }
    assert.deepEqual(errors, []);
    const result = {
      status: 'passed',
      widths,
      checks: [
        'drop',
        'file chooser',
        'MCP quick action',
        'save original',
        'escape',
        'cancel',
        'jump to changed page',
        'undo/redo',
        'mislabeled scope',
        'invalid input',
      ],
      cases,
      newCases,
      mcpCopy,
      errors,
    };
    fs.writeFileSync(out + '/report.json', JSON.stringify(result, null, 2));
    console.log(result);
  } catch (e) {
    if (p && !p.isClosed()) await hoverless('failed');
    console.error(errors);
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

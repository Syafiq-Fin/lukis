// Run with node tests/picker.cjs after building the offline editor.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const app = pathToFileURL(process.env.LUKIS_HTML || 'dist/Lukis.html').href;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open(mobile = false) {
    const p = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 954 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(app);
    await p.waitForSelector('#poster svg');
    return p;
  }

  try {
    const p = await open();
    const state = () => p.evaluate(() => ({ scene: design(), history: undo.length }));
    const preview = (hex) =>
      p.waitForFunction((c) => $('poster').innerHTML.toLowerCase().includes(c), hex.toLowerCase());
    const restored = async (id) => {
      await p.waitForSelector('#colourPicker', { state: 'hidden' });
      await p.waitForFunction((id) => document.activeElement.id === id, id);
    };
    const before = await state();
    const hex = p.locator('#pickHex');
    const apply = p.locator('#pickConfirm');
    await p.click('button#bg');
    await p.waitForSelector('#colourPicker');
    await p.click('#pickPad');
    const mid = await hex.inputValue();
    await p.press('#pickPad', 'ArrowLeft');
    assert.notEqual(await hex.inputValue(), mid);
    const shade = await hex.inputValue();
    await p.press('#pickHue', 'ArrowRight');
    assert.notEqual(await hex.inputValue(), shade);
    await preview(await hex.inputValue());
    assert.deepEqual(await state(), before);
    await p.click('#pickCancel');
    await restored('bg');
    await preview(before.scene.bg);
    assert.deepEqual(await state(), before);

    const originalAccent = await p.inputValue('#accentHex');
    await p.click('button#accent');
    await hex.fill('#196a70');
    await preview('#196a70');
    await p.keyboard.press('Escape');
    await restored('accent');
    // A blur caused by closing the dialog must not repaint a stale preview.
    await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await p.inputValue('#accentHex'), originalAccent);
    assert(!(await p.locator('#poster').innerHTML()).toLowerCase().includes('#196a70'));
    assert.deepEqual(await state(), before);

    // Restoring the original colour must not create an undo step.
    await p.click('#bg');
    await p.click('#pickPad');
    await p.click('#pickOriginal');
    assert.equal((await hex.inputValue()).toUpperCase(), before.scene.bg.toUpperCase());
    if (await apply.isEnabled()) await apply.click();
    else await p.click('#pickCancel');
    assert.deepEqual(await state(), before);

    await p.click('#bg');
    await hex.fill('#12');
    assert(await apply.isDisabled());
    await hex.fill('#123456');
    assert(await apply.isEnabled());
    await p.fill('#pickR', '256');
    assert(await apply.isDisabled());
    await p.fill('#pickR', '101');
    await p.fill('#pickG', '43');
    await p.fill('#pickB', '30');
    await preview('#652b1e');
    assert.deepEqual(await state(), before);
    await apply.click();
    const after = await state();
    assert.equal(after.scene.bg.toLowerCase(), '#652b1e');
    assert.equal(after.history, before.history + 1);
    await p.click('#undo');
    assert.deepEqual(await state(), before);
    await p.click('#redo');
    assert.deepEqual(await state(), after);

    await p.click('.target[data-id="title"]');
    await p.click('button#fill');
    await hex.fill('#4ab');
    await hex.press('Enter');
    await p.waitForSelector('#colourPicker', { state: 'hidden' });
    assert.equal(await p.evaluate(() => layer().fill.toLowerCase()), '#44aabb');
    await p.evaluate(() => packMenu());
    await p.waitForSelector('#packZip:enabled');
    await p.selectOption('#packInk', 'pair');
    const ink = await p.evaluate(() => $('packLight').value);
    await p.click('#packLight');
    await hex.fill('#216854');
    await p.waitForFunction(() => $('packLight').value === '#216854');
    await p.keyboard.press('Escape');
    await restored('packLight');
    assert(await p.isVisible('#modal'));
    assert.equal(await p.evaluate(() => $('packLight').value), ink);
    await p.close();

    const phone = await open(true);
    await phone.tap('#openRight');
    await phone.tap('button#bg');
    const card = phone.locator('#colourPicker');
    await card.waitFor();
    assert(await card.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
        el.scrollWidth <= el.clientWidth + 1;
    }), 'Picker exceeds mobile viewport');
    await phone.tap('#pickPad');
    const picked = await phone.inputValue('#pickHex');
    await phone.tap('#pickConfirm');
    assert.equal(await phone.evaluate(() => design().bg.toLowerCase()), picked.toLowerCase());
    assert.deepEqual(errors, []);
    console.log('PASS colour previews, cancellation, keyboard, history, RGB/hex and touch');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

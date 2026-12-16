// Build the portable editor first. All checks use its embedded offline assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const app = pathToFileURL(process.argv[2] || 'dist/Lukis.html').href;
const themes = ['sunset', 'volt', 'sorbet', 'ember', 'lukis', 'classic', 'clay', 'midnight', 'lagoon', 'plum'];
const errors = [];
const current = (p) => p.locator('html').getAttribute('data-theme');
const choice = (id) => '#themeChoices input[value="' + id + '"]';
async function snapshot(p) {
  return p.evaluate(async () => {
    const frame = exportFrame(design());
    const digest = async (bytes) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
    return {
      project: await digest(enc.encode(serializeProject())),
      history: await digest(enc.encode(JSON.stringify([undo, redo]))),
      svg: await digest(await encodeFrame(frame, 'svg')),
      png: await digest(await encodeFrame(frame, 'png')),
    };
  });
}
async function shot(p, name) {
  await p.mouse.move(0, 0);
  assert(
    await p.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('dialog[open]')].every(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      ),
    ),
    name + ' overflows',
  );
  await p.screenshot({ path: 'proof/themes/' + name + '.png', animations: 'disabled' });
}

(async () => {
  fs.mkdirSync('proof/themes', { recursive: true });
  const browser = await chromium.launch();
  async function open(phone = false, blocked = false) {
    const p = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    if (blocked)
      await p.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Storage blocked', 'SecurityError');
          },
        });
      });
    await p.goto(app);
    await p.waitForSelector('#poster svg');
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await current(p), 'sunset');
    return p;
  }
  try {
    const p = await open();
    await shot(p, 'sunset-default');
    // Keep an actual edit in history to catch accidental history resets.
    await p.fill('#price', '6.50');
    await p.keyboard.press('Tab');
    assert(await p.isEnabled('#undo'));
    const before = await snapshot(p);
    await p.click('#editorThemes');
    await p.waitForSelector('#themeChoices');
    await shot(p, 'picker');
    assert.equal(await p.locator('#themeChoices input[type=radio]').count(), themes.length);
    assert(await p.isChecked(choice('sunset')));
    await p.focus(choice('sunset'));
    await p.keyboard.press('ArrowRight');
    assert.equal(await current(p), 'volt');
    await p.keyboard.press('Escape');
    assert(await p.isHidden('#modal'));

    await p.keyboard.press('Control+k');
    await p.fill('#findAction', 'dark mode');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#themeChoices');
    const palettes = new Set();
    for (const id of themes) {
      if (!(await p.isVisible('#themeChoices'))) await p.click('#editorThemes');
      await p.locator('#themeChoices label:has(input[value="' + id + '"])').click();
      assert(await p.isChecked(choice(id)));
      assert.equal(await current(p), id);
      assert.equal(await p.evaluate(() => localStorage.getItem('lukis.theme')), id);
      palettes.add(
        await p.evaluate(() =>
          [document.body, $('desk'), $('export')]
            .map((el) => getComputedStyle(el).backgroundColor)
            .join('/'),
        ),
      );
      const lowContrast = await p.evaluate(() => {
        const style = getComputedStyle(document.body);
        const colour = (k) =>
          style
            .getPropertyValue('--' + k)
            .trim()
            .replace(/^#fff$/, '#ffffff');
        const failures = [];
        for (const fg of ['ink', 'muted', 'action', 'hover', 'good', 'bad', 'warning']) {
          for (const bg of ['paper', 'board', 'cool', 'soft']) {
            if (inspectionRatio(colour(fg), colour(bg)) < 4.5) failures.push([fg, bg]);
          }
        }
        if (colour('themeTop')) {
          for (const [fg, bg] of [
            ['ink', 'themeTop'], ['muted', 'themeTop'], ['brand-loop', 'themeTop'],
            ['action', 'themeTop'], ['good', 'themeTop'], ['bad', 'themeTop'],
            ['muted', 'themeRail'], ['action', 'themeRail'], ['spotInk', 'themeSpot'],
            ['toolIcon', 'dock'], ['activeToolIcon', 'toolbar'],
          ]) {
            if (inspectionRatio(colour(fg), colour(bg)) < 4.5) failures.push([fg, bg]);
          }
        }
        return failures;
      });
      assert.deepEqual(lowContrast, [], 'Low contrast in ' + id);
      await p.click('#themeDone');
      assert(await p.isHidden('#modal'));
      if (['sunset', 'classic', 'midnight', 'sorbet', 'ember', 'volt'].includes(id)) await shot(p, id);
      assert.deepEqual(await snapshot(p), before, id + ' changed design, history or exports');
    }
    assert.equal(palettes.size, themes.length);
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert.equal(await current(p), 'plum');
    await p.evaluate(() => localStorage.setItem('lukis.theme', 'unknown'));
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert.equal(await current(p), 'sunset');
    await p.close();

    const phone = await open(true);
    await phone.tap('#studioTools');
    await phone.tap('#tool-themes');
    await shot(phone, 'phone-picker');
    await phone.setViewportSize({ width: 320, height: 568 });
    for (const id of ['volt', 'sorbet', 'ember']) {
      await phone.locator('#themeChoices label:has(input[value="' + id + '"])').tap();
      assert.equal(await current(phone), id);
      assert(await phone.locator('#themeChoices label').evaluateAll((labels) =>
        labels.every((el) => el.scrollWidth <= el.clientWidth + 1)
      ), 'Narrow theme label overflow');
    }
    await shot(phone, 'compact-picker');
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.locator('#themeChoices label:has(input[value="lagoon"])').tap();
    await phone.tap('#themeDone');
    assert.equal(await current(phone), 'lagoon');
    await shot(phone, 'phone-lagoon');
    await phone.close();

    const blocked = await open(false, true);
    await blocked.click('#editorThemes');
    await blocked.locator('label:has(input[value="midnight"])').click();
    await blocked.click('#themeDone');
    assert.equal(await current(blocked), 'midnight');
    assert.deepEqual(errors, []);
    console.log(
      'Nine editor themes, keyboard, touch, storage fallback and identical project/history/SVG/PNG passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

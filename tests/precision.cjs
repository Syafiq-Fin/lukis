// Run after python3 build.py. Exercise the real SVG and pointer paths.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 954 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(pathToFileURL(resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');

    // Preview the live layer without touching history or the canvas.
    await p.evaluate(() => pick('title'));
    const state = () => p.evaluate(() => [layer(), undo.length, $('poster').innerHTML]);
    const original = await state();
    const preview = () =>
      p.evaluate(
        () =>
          document.querySelector('.facePreview').shadowRoot.querySelector('[data-layer="title"]')
            .innerHTML,
      );
    await p.click('#browseFonts');
    const initial = await preview();
    await p.hover('[data-face="serif"]');
    assert.notEqual(await preview(), initial);
    assert.deepEqual(await state(), original);
    await p.keyboard.press('Escape');
    assert.deepEqual(await state(), original);
    await p.evaluate(() => fontDialog());
    await p.click('[data-face="sans"]');
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.getAttribute('[data-face="serif"]', 'aria-checked'), 'true');
    await p.focus('#faceWeight');
    await p.keyboard.press('Home');
    await p.keyboard.press('ArrowRight');
    await p.fill('#faceTracking', '-0.7');
    await p.fill('#faceLeading', '9');
    assert(await p.isDisabled('#faceApply'));
    await p.fill('#faceLeading', '1.16');
    await p.fill('#faceSize', '190');
    const expected = await preview();
    await p.click('#faceApply');
    const [changed, steps] = await state();
    assert.equal(steps, original[1] + 1);
    assert.equal(changed.font, 'serif');
    assert.equal(changed.weight, 401);
    assert.equal(changed.tracking, -0.7);
    assert.equal(changed.leading, 1.16);
    assert.equal(changed.px, 190);
    assert.equal(await p.locator('#poster [data-layer="title"]').innerHTML(), expected);
    await p.click('#undo');
    assert.deepEqual(await state(), original);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => {
      pick('cta');
      fontDialog();
    });
    assert(await p.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth));
    await p.click('[data-face="condensed"]');
    await p.click('#faceCancel');
    assert.equal(await p.evaluate(() => undo.length), original[1]);
    await p.setViewportSize({ width: 1440, height: 954 });

    const target = (id) => p.locator('#hit .target[data-id="' + id + '"]');
    const selection = () => p.evaluate(() => [...selection].sort());
    const point = async (id) => {
      const b = await target(id).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const z = await p.evaluate(() => {
      const rect = (id, x, y) => ({ ...shape('rect', '', '#097866', x, y, 110, 110), id });
      changeScene().layers = [rect('a', 120, 260), rect('b', 540, 260), rect('drag', 820, 260)];
      cam.snap = true;
      pick();
      centerBoard();
      return cam.z;
    });
    const move = async (id, dx, dy) => {
      const [x, y] = await point(id);
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx * z, y + dy * z, { steps: 4 });
    };
    const labels = () => p.locator('#guides .equalGap span').allTextContents();
    await move('drag', -486, 0);
    assert.deepEqual(await labels(), ['100 px', '100 px']);
    await p.mouse.up();
    assert.equal(await p.evaluate(() => layer().x), 330);
    assert.equal(await p.locator('#guides > *').count(), 0);
    await p.click('#undo');
    await p.keyboard.down('Alt');
    await move('drag', -486, 0);
    assert.equal(await p.locator('#guides > *').count(), 0);
    await p.mouse.up();
    await p.keyboard.up('Alt');
    assert.notEqual(await p.evaluate(() => layer().x), 330);
    await p.evaluate(() => {
      const scene = changeScene();
      for (const [i, l] of scene.layers.entries())
        Object.assign(l, { x: 100, y: [170, 380, 830][i] });
      pick();
    });
    await move('drag', 0, -236);
    assert.deepEqual(await labels(), ['100 px', '100 px']);
    await p.mouse.up();
    assert.equal(await p.evaluate(() => layer().y), 590);
    await p.evaluate(() => {
      const ls = changeScene().layers;
      ls.forEach((l) => Object.assign(l, { x: 360, y: 360 }));
      ls[0].rotation = 45;
      ls.push({ ...ls[1], id: 'locked', locked: true }, { ...ls[1], id: 'hidden', hidden: true });
      pick();
    });
    const click = await point('drag');
    await p.keyboard.down('Control');
    for (const id of ['b', 'a', 'drag']) {
      await p.mouse.click(...click);
      assert.deepEqual(await selection(), [id]);
    }
    await p.keyboard.up('Control');
    await p.evaluate(() => {
      const ls = changeScene().layers;
      ls.splice(2);
      ls.forEach((l, i) =>
        Object.assign(l, {
          x: 110 + 210 * i,
          rotation: 0,
          component: { id: 'sample', group: 'sample', part: l.id, name: 'Example' },
        }),
      );
      pick();
    });
    await target('a').click();
    assert.deepEqual(await selection(), ['a', 'b']);
    await target('b').dblclick();
    assert.deepEqual(await selection(), ['b']);
    await p.keyboard.press('Shift+a');
    assert.match(await p.textContent('#dialogTitle'), /Auto Layout/i);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Control+Alt+k');
    assert.match(await p.textContent('#dialogTitle'), /Component/i);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Control+k');
    assert.match(await p.textContent('#dialogTitle'), /Quick actions/i);
    assert.deepEqual(errors, []);
    console.log(
      'Type previews and undo, spacing guides, Alt bypass, depth cycling, group selection and shortcuts passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

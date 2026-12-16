// Run after building the native and offline editors. No server needed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const app = pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href;
const out = 'proof/resize';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch(),
    errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 940 } });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/i.test(r.url())) errors.push(r.url());
    });
    await p.goto(app);
    await p.waitForSelector('#poster svg');
    const report = await p.evaluate(() => {
      const initial = sku,
        sizes = Object.keys(SIZES);
      let variants = 0,
        templates = 0;
      const overflowIds = [];
      for (const product of doc.products) {
        sku = product.sku;
        for (const language of langs)
          for (const from of sizes) {
            const source = make(product, language, from);
            const frozen = JSON.stringify(source);
            for (const to of sizes.filter((z) => z !== from)) {
              const copy = resizedScene(source, to, 'adapt');
              if (copy.size !== to || copy.layers.some((l, i) => l.text !== source.layers[i].text))
                throw Error('Copy lost source information');
              if (overflow(copy)) overflowIds.push(key(product, language, from) + '-' + to);
              variants++;
            }
            if (frozen !== JSON.stringify(source)) throw Error('Source changed');
          }
      }
      sku = initial;
      for (const tpl of TEMPLATES) {
        const source = tpl.build(make(row()));
        source.template = tpl.id;
        for (const mode of ['fit', 'adapt'])
          for (const z of ['square', 'story']) {
            const copy = resizedScene(source, z, mode);
            render(copy);
            if (copy.layers.length !== source.layers.length) throw Error('Layer count changed');
            templates++;
          }
      }
      // Homepage prints open in the same picker as library templates. Compare
      // shape proportions and the relative offsets of a whole print, not just
      // individual circles. Include the original green Ritma example.
      const prints = Prints.groups.flat().map(([id]) => findTemplate('print1-' + id + '-0000021e'));
      const near = (x, y) => Math.abs(x - y) < 0.001;
      for (const tpl of [...TEMPLATES, ...prints]) {
        const portrait = tpl.build(make(row(), lang, 'portrait')).layers;
        for (const size of ['square', 'story']) {
          const scene = tpl.build(make(row(), lang, size));
          const layers = scene.layers;
          const print = prints.includes(tpl);
          const scale = layers[0].w / portrait[0].w;
          // Two rules, three type runs and three ink swatches frame every print.
          const artCount = print ? portrait.length - 8 : 0;
          for (const [i, l] of layers.entries()) {
            const a = portrait[i];
            const name = tpl.id + '/' + size + '/' + l.id;
            if (i < artCount) {
              if (!near(l.w / a.w, scale) || !near(l.h / a.h, scale) ||
                  !near(l.x - layers[0].x, (a.x - portrait[0].x) * scale) ||
                  !near(l.y - layers[0].y, (a.y - portrait[0].y) * scale))
                throw Error('Distorted illustration ' + name);
            }
            // Small Batch uses its background arch as a page-filling panel.
            if ((l.kind === 'ellipse' || (l.kind === 'motif' && tpl.id !== 'counter') ||
                l.rotation || l.kind === 'art') && !near(l.w / l.h, a.w / a.h))
              throw Error('Changed proportions ' + name);
          }
          if (overflow(scene)) throw Error('Clipped text in ' + tpl.id);
        }
      }
      let printCopies = 0;
      for (const tpl of prints) {
        const build = (size) => tpl.build(make(row(), lang, size));
        for (const from of sizes) {
          const source = build(from);
          source.template = tpl.id;
          source.layers[0].fill = '#EEEEEE';
          source.layers.find((l) => l.kind === 'text').text = 'Edited';
          const frozen = JSON.stringify(source);
          for (const to of sizes.filter((size) => size !== from)) {
            const copy = resizedScene(source, to, 'adapt');
            const expected = build(to);
            for (const [i, l] of copy.layers.entries()) {
              const frame = expected.layers[i];
              if (l.id !== frame.id || l.fill !== source.layers[i].fill ||
                  l.text !== source.layers[i].text ||
                  ['x', 'y', 'w', 'h', 'px'].some((k) => !near(l[k], frame[k])))
                throw Error('Adapt differs from picker for ' + tpl.id + '/' + from + '/' + to);
            }
            printCopies++;
          }
          if (JSON.stringify(source) !== frozen) throw Error('Original print changed');
        }
      }
      // A saved Story from before the fix has stretched frames. Adapt repairs
      // the unmodified rings, while respecting a deliberately moved layer.
      const ritma = findTemplate('print1-ritma-0000021e');
      const old = ritma.build(make(row(), lang, 'portrait'));
      old.template = ritma.id;
      old.size = 'story';
      for (const l of old.layers) {
        l.y *= SIZES.story / SIZES.portrait;
        l.h *= SIZES.story / SIZES.portrait;
      }
      old.layers[0].x += 40;
      const repaired = resizedScene(old, 'square', 'adapt');
      const square = ritma.build(make(row(), lang, 'square'));
      if (!near(repaired.layers[1].w, repaired.layers[1].h) ||
          near(repaired.layers[0].x, square.layers[0].x))
        throw Error('Legacy print repair lost manual positioning or kept an oval');
      return { variants, templates, printCopies, overflowIds };
    });
    console.log(report);
    assert.equal(report.variants, 360);
    assert.equal(report.printCopies, 48);
    assert.deepEqual(report.overflowIds, []);
    const cameraReport = await p.evaluate(async () => {
      const bounds = view.getBoundingClientRect(),
        x = 600 - bounds.left,
        y = 330 - bounds.top;
      const point = () => [
        cam.x + (x - view.clientWidth / 2) / cam.z,
        cam.y + (y - view.clientHeight / 2) / cam.z,
      ];
      const from = point(),
        draw = camera;
      let calls = 0;
      camera = () => {
        calls++;
        draw();
      };
      try {
        for (let i = 0; i < 20; i++)
          view.dispatchEvent(
            new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              ctrlKey: true,
              deltaY: -2,
              clientX: x + bounds.left,
              clientY: y + bounds.top,
            }),
          );
        await new Promise(requestAnimationFrame);
        return { calls, shift: Math.hypot(...point().map((v, i) => v - from[i])) };
      } finally {
        camera = draw;
        centerBoard();
      }
    });
    assert.equal(cameraReport.calls, 1);
    assert.ok(cameraReport.shift < 1e-6);
    console.log('20 wheel events', cameraReport);
    const original = await p.evaluate(() => {
      doc.approved[key()] = true;
      return serializeProject();
    });
    await p.keyboard.press('Control+k');
    await p.fill('#findAction', 'smart resize');
    await p.keyboard.press('Enter');
    await p.click('#resize-square');
    assert.ok(await p.isDisabled('#resizeCreate'));
    await p.click('#resize-story');
    await p.click('#resize-square');
    await p.click('#fitResize');
    await p.click('#adaptResize');
    await p.waitForFunction(() =>
      [...document.querySelectorAll('#resizeGrid img')].every((im) => im.naturalWidth === 1080),
    );
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => serializeProject()), original);
    await p.click('#smartResize');
    await p.click('#resize-story');
    await p.click('#resizeCreate');
    const [boards, changes, scene, svg, saved] = await p.evaluate(() => {
      const saved = serializeProject();
      validate(JSON.parse(saved));
      return [doc.boards.length, undo.length, design(), render(design()), saved];
    });
    assert.equal(boards, 2);
    assert.equal(changes, 1);
    assert.ok(scene.layers.every((l) => !['title', 'price', 'cta'].includes(l.id)));
    assert.equal(JSON.parse(saved).approved['K01-en-portrait'], true);
    fs.writeFileSync(out + '/scene.json', JSON.stringify(scene));
    execFileSync('target/release/lukis', ['render', out + '/scene.json', out + '/scene.svg']);
    assert.ok(svg === fs.readFileSync(out + '/scene.svg', 'utf8').trim());
    await p.click('#undo');
    assert.equal(await p.evaluate(() => serializeProject()), original);
    await p.click('#redo');
    assert.equal(await p.evaluate(() => serializeProject()), saved);
    await p.evaluate(() => {
      pick('fixed-title');
    });
    await p.keyboard.press('Control+k');
    await p.fill('#findAction', 'Playfair Display');
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => layer().font), 'serif');
    assert.equal(await p.evaluate(() => design().layers.length), scene.layers.length);
    await p.click('#undo');
    assert.equal(await p.evaluate(() => serializeProject()), saved);
    await p.evaluate(() => {
      pick();
      changeLayer((_, s) => {
        const art = s.layers.find((l) => l.id === 'art');
        art.kind = 'ellipse';
        art.w = art.h = 235;
        art.x = 240;
        art.y = 420;
        art.rotation = 24;
        art.hidden = true;
        art.locked = true;
      });
      for (const method of ['fit', 'adapt']) {
        const s = resizedScene(design(), 'story', method),
          a = s.layers.find((l) => l.id === 'art');
        if (a.w !== a.h || a.rotation !== 24 || !a.hidden || !a.locked)
          throw Error('Rotated geometry lost');
      }
    });
    for (const width of [320, 390, 768]) {
      await p.setViewportSize({ width, height: 780 });
      await p.click('#studioTools');
      await p.click('#tool-resize');
      assert.ok(
        await p.evaluate(() =>
          [$('modal'), $('dialogBody'), $('resizeGrid')].every(
            (el) => el.scrollWidth <= el.clientWidth + 1,
          ),
        ),
      );
      await p.keyboard.press('Escape');
    }
    // The bundled starter exercises all three systems with a real file.
    await p.setViewportSize({ width: 1440, height: 940 });
    await p.setInputFiles('#open', 'fixtures/Stereo-Nights.lukis');
    await p.waitForFunction(() => doc.name === 'Stereo Nights');
    const venues = (text) =>
      p.evaluate(
        (v) => Object.values(doc.scenes).filter((s) => s.layers.some((l) => l.text === v)).length,
        text,
      );
    await p.click('#openKit');
    await p.click('[data-kit="text"]');
    await p.click('[data-variable="uvenue"]');
    await p.fill('#bkText', 'DEWAN BARU, KL');
    await p.click('#bkSave');
    assert.equal(await venues('DEWAN BARU, KL'), 6);
    await p.click('#undo');
    assert.equal(await venues('REX ROOFTOP, KL'), 6);
    await p.click('#smartResize');
    await p.click('#resize-story');
    await p.click('#resizeCreate');
    assert.equal(
      await p.evaluate(() => {
        validate(doc);
        return doc.boards.filter((product) => {
          const scene = doc.scenes[key(product, product.lang, product.size)];
          return (
            scene.layers.every((l) => !l.component) &&
            scene.layers.some((l) => l.flow) &&
            scene.layers.some((l) => l.brandLinks?.text === 'uvenue')
          );
        }).length;
      }),
      2,
    );
    await p.click('#undo');
    await p.evaluate(() => {
      componentFocus(design().layers.slice(0, 3));
      panel();
      hit();
    });
    await p.click('#objLayout');
    await p.fill('#flowGap', '100');
    await p.click('#flowApply');
    assert.equal(
      await p.evaluate(
        () => Object.values(doc.scenes).filter((s) => s.layers[1].flow.gap === 100).length,
      ),
      6,
    );
    assert.deepEqual(errors, []);
    console.log('Smart resize, undo, native parity, zoom, quick font and mobile controls passed.');
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { pathToFileURL } = require('node:url'),
  { execFileSync } = require('node:child_process');
const base = path.resolve(process.argv[2]),
  trial = process.argv[3];
function stats(array) {
  const a = [...array].sort((a, b) => a - b);
  return {
    n: a.length,
    median_ms: +((a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2).toFixed(3),
    p95_ms: +a[Math.ceil(a.length * 0.95) - 1].toFixed(3),
    max_ms: +a.at(-1).toFixed(3),
  };
}
(async () => {
  const b = await chromium.launch(),
    result = { engine: b.version() };
  function write() {
    fs.writeFileSync(base + '/browser-' + trial + '.json', JSON.stringify(result, null, 2));
  }
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 954 }, acceptDownloads: true });
    let workers = 0;
    p.on('worker', () => workers++);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (r.url().startsWith('http')) errors.push(r.url());
    });
    await p.goto(pathToFileURL(path.join(base, 'editor.html')).href);
    await p.waitForSelector('#poster svg');
    await p.waitForFunction(() => !document.querySelector('#boot'));
    const job = await p.evaluate(async () => {
      const all = doc.products.flatMap((p) =>
        langs.flatMap((l) => Object.keys(SIZES).map((s) => [p, l, s])),
      );
      const frames = all.map((a) => design(...a));
      const single = [],
        groups = [];
      let n = 0;
      for (let i = 0; i < 5; i++) {
        let start = performance.now();
        for (const args of all) {
          const svg = render(design(...args));
          n += svg.includes('data-overflow="false"') ? 1 : 0;
        }
        groups.push(performance.now() - start);
        await new Promise(requestAnimationFrame);
      }
      for (const scene of frames) {
        const t = performance.now();
        const svg = render(scene);
        single.push(performance.now() - t);
        if (!svg.includes('<svg')) throw Error('SVG failed');
      }
      return { single, groups, verified: n, products: doc.products.length };
    });
    assert.equal(job.verified, 900);
    assert.equal(job.products, 30);
    result.wasm_render = stats(job.single);
    result.wasm_generate_180 = job.groups;
    result.products = job.products;
    console.log('browser', result);
    write();
    await p.click('#rail-products');
    await p.locator('#search').fill('K17');
    await p.click('.product');
    await p.click('#ms');
    await p.click('[data-format="story"]');
    const t = p.locator('.target[data-id="title"]');
    const at = await t.boundingBox(),
      x = at.x + at.width / 2,
      y = at.y + at.height / 2;
    const getY = () => p.evaluate(() => design().layers.find((l) => l.id === 'title').y);
    const startY = await getY();
    await p.evaluate(() => {
      window.moves = [];
      let t = -1;
      document.addEventListener(
        'pointermove',
        (e) => {
          if (e.buttons === 1) t = performance.now();
        },
        true,
      );
      document.addEventListener('pointermove', (e) => {
        if (e.buttons === 1 && t >= 0) {
          window.moves.push(performance.now() - t);
          t = -1;
        }
      });
    });
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 6, y + 6);
    for (let j = 0; j < 3; j++) {
      await p.mouse.move(x + 26, y + 36, { steps: 20 });
      await p.mouse.move(x + 8, y + 9, { steps: 20 });
    }
    await p.mouse.up();
    assert.notEqual(await getY(), startY);
    const moves = await p.evaluate(() => window.moves);
    assert(moves.length >= 100);
    result.drag_event = stats(moves);
    const csv = fs.readFileSync('fixtures/products.csv', 'utf8');
    const imports = await p.evaluate(async (csv) => {
      const samples = [];
      for (let i = 0; i < 22; i++) {
        const price = i % 2 ? '10.90' : '11.90';
        const next = csv
          .split('\n')
          .map((s) => (s.startsWith('K17,') ? s.replace('12.90', price) : s))
          .join('\n');
        const t = performance.now();
        importProducts(call({ op: 'csv', input: next }));
        const elapsed = performance.now() - t;
        if (
          row().price_myr !== price ||
          doc.csvChanges.length !== 6 ||
          !$('poster').innerHTML.includes('data-price="' + price + '"')
        )
          throw Error('Unexpected CSV delta ' + row().price_myr + ' ' + doc.csvChanges.length);
        if (i >= 2) samples.push(elapsed);
        await new Promise(requestAnimationFrame);
      }
      return samples;
    }, csv);
    result.csv_6_edit = stats(imports);
    console.log('drag and edit', result.drag_event, result.csv_6_edit);
    write();
    for (const format of ['svg', 'png']) {
      await p.click('#export');
      await p.selectOption('#scope', 'all');
      if (format === 'svg') {
        await p.uncheck('#out-png');
        await p.check('#out-svg');
      } else {
        await p.check('#out-png');
        await p.uncheck('#out-svg');
      }
      await p.evaluate(() => {
        window.gaps = [];
        let last = performance.now();
        window.timer = setInterval(() => {
          const now = performance.now();
          gaps.push(now - last);
          last = now;
        }, 16);
      });
      const before = workers;
      const dl = p.waitForEvent('download', { timeout: 110000 });
      const t = performance.now();
      await p.locator('#go').evaluate((el) => el.click());
      const download = await dl;
      const file = await download.path();
      const duration = performance.now() - t;
      const pauses = await p.evaluate(() => {
        clearInterval(window.timer);
        return window.gaps;
      });
      if (trial === '1') fs.copyFileSync(file, path.join(base, format + '.zip'));
      const check = execFileSync('python3', [
        '-c',
        'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert len(z.infolist())==180 and len(set(z.namelist()))==180 and all(k.endswith(sys.argv[2]) for k in z.namelist()) and z.testzip()==None;print(len(z.infolist()))',
        file,
        '.' + format,
      ])
        .toString()
        .trim();
      result['zip_' + format] = {
        ms: +duration.toFixed(1),
        designs: +check,
        bytes: fs.statSync(file).size,
        workers: workers - before,
        timer_interval: stats(pauses),
        over_50ms: pauses.filter((x) => x > 50).length,
      };
      console.log(format, result['zip_' + format]);
      write();
      await download.delete();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

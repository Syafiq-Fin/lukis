// Run from the project root with node tests/perf/startup.cjs proof/fluid.
// Compare matching offline files under {baseline,candidate}/editor.html.
// Timings start at browser navigation and use the page clock, never the
// Playwright round trip or an arbitrary wait for a network-idle threshold.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const dir = path.resolve(process.argv[2] || 'proof/fluid');
const variants = ['baseline', 'candidate'];
const filename = (variant) => path.join(dir, variant, 'editor.html');

async function measure(browser, variant, trial) {
  // Each page gets a new browser context. No saved drafts or cached resources.
  const page = await browser.newPage({ viewport: { width: 1440, height: 954 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.setDefaultTimeout(20000);
  try {
    await page.addInitScript(() => {
      const watch = new MutationObserver(() => {
        if (document.getElementById('boot')) return;
        const title = document.querySelector('#hit [data-id="title"]');
        if (typeof title?.onpointerdown !== 'function' || !document.querySelector('#poster svg'))
          return;
        watch.disconnect();
        const ready = performance.now();
        requestAnimationFrame(() => {
          window.lukisStartup = {
            ready_ms: +ready.toFixed(2),
            frame_ms: +performance.now().toFixed(2),
          };
        });
      });
      watch.observe(document, { childList: true, subtree: true });
    });
    await page.goto(pathToFileURL(filename(variant)).href);
    const sample = await page.waitForFunction(() => window.lukisStartup);
    const timings = await sample.jsonValue();
    const [products, boards, zoom] = await page.evaluate(() => [
      doc.products.length,
      boardMap.size,
      cam.z,
    ]);
    assert.equal(products, 30);
    assert.equal(boards, 180);
    await page.click('#more');
    assert((await page.evaluate(() => cam.z)) > zoom, 'Editor failed zoom interaction');
    assert.deepEqual(errors, []);
    return { trial, variant, ...timings };
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    const runs = [];
    for (let trial = 1; trial <= 3; trial++) {
      for (const variant of trial === 2 ? [...variants].reverse() : variants)
        runs.push(await measure(browser, variant, trial));
    }
    const summary = {};
    for (const variant of variants) {
      const file = fs.readFileSync(filename(variant));
      const rows = runs.filter((r) => r.variant === variant);
      const median = (key) => rows.map((r) => r[key]).sort((a, b) => a - b)[1];
      summary[variant] = {
        bytes: file.length,
        sha256: createHash('sha256').update(file).digest('hex'),
        ready_ms: median('ready_ms'),
        frame_ms: median('frame_ms'),
      };
    }
    const result = {
      engine: browser.version(),
      method:
        'Three alternating file:// navigations per build, fresh browser context, same Chromium process, 1440 × 954. Times in ms from navigation start to first interactive title and SVG with loader gone, then the next animation callback. Excludes browser launch and network. Zoom checked after timing. No physical display timing or OS cache reset.',
      runs,
      summary,
    };
    fs.writeFileSync(path.join(dir, 'startup.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

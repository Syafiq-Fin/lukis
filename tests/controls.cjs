// Run against the bundled editor. The artwork hit regions deliberately track
// their original shapes. This test measures the controls around the artwork.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const url = pathToFileURL(process.argv[2] || 'dist/Lukis.html').href;
const widths = [
  320, 335, 336, 360, 374, 375, 390, 412, 435, 436, 465, 600, 670, 671, 768, 780, 781, 820, 980,
  981, 1024, 1091, 1101, 1200, 1231, 1280, 1281, 1291, 1366, 1381, 1440, 1536, 1728,
];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: 'reduce',
      });
      page.setDefaultTimeout(6000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(url);
      await page.waitForSelector('#poster svg');
      await page.evaluate(() => document.fonts.ready);
      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 390 ? 600 : 844 });
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        const issues = await page.evaluate((touch) => {
          const problems = [];
          const box = (el) => el.getBoundingClientRect();
          const near = (a, b) => Math.abs(a - b) < 0.51;
          const rect = (s) => box(document.querySelector(s));
          const mobile = innerWidth <= 980;
          const min = touch || mobile ? 44 : 24;
          const buttons = document.querySelectorAll(
            'header button,#canvasBar button,.tools button,#caption button',
          );
          for (const el of buttons) {
            const r = box(el);
            if (!r.width || !r.height) continue;
            const id = el.id || el.dataset.format;
            const centre = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (!el.contains(centre))
              problems.push(id + ' covered by ' + (centre?.id || centre?.tagName));
            // Translated boards can return fractional DOMRect values like 43.99997.
            if (
              r.left < 0 ||
              r.right > innerWidth ||
              r.width < min - 0.001 ||
              r.height < min - 0.001
            )
              problems.push(id + ' bounds ' + [r.left, r.right, r.width, r.height]);
            if (el.scrollWidth > el.clientWidth + 1) problems.push(id + ' text overflow');
          }
          for (const sel of ['header', '#canvasBar', '.tools']) {
            const el = document.querySelector(sel);
            if (el.scrollWidth > el.clientWidth + 1) problems.push(sel + ' overflows');
          }
          const bar = rect('#canvasBar'),
            caption = rect('#caption');
          if (bar.top < innerHeight / 2 && caption.height && caption.top < bar.bottom + 7)
            problems.push('caption too close to top bar');
          if (rect('#holder').bottom > rect('.tools').top - 7)
            problems.push('dock too close to page');
          const sizes = Array.from(document.querySelectorAll('#formats [data-format]'), box);
          if (
            sizes.length !== 3 ||
            sizes.some((r) => !near(r.width, sizes[0].width) || !near(r.height, sizes[0].height))
          )
            problems.push('unequal format buttons');
          if (mobile) {
            const f = rect('#formats');
            const gaps = [
              sizes[0].left - f.left,
              f.right - sizes[2].right,
              sizes[1].left - sizes[0].right,
              sizes[2].left - sizes[1].right,
              sizes[0].top - f.top,
              f.bottom - sizes[0].bottom,
            ];
            if (gaps.some((gap) => !near(gap, 4))) problems.push('format insets ' + gaps);
            for (const el of document.querySelectorAll('#formats button')) {
              const r = box(el),
                i = box(el.querySelector('svg'));
              if (
                !near(i.left + i.right, r.left + r.right) ||
                !near(i.top + i.bottom, r.top + r.bottom)
              )
                problems.push('off-centre format glyph');
            }
          }
          return problems;
        }, touch);
        if (issues.length) errors.push([width, touch ? 'touch' : 'mouse', issues]);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      if (touch) {
        await page.tap('[data-format=square]');
        assert.equal(await page.getAttribute('[data-format=square]', 'aria-pressed'), 'true');
        assert(await page.isHidden('#tip'));
      } else {
        await page.hover('[data-format=square]');
        await page.waitForSelector('#tip');
        const bounds = await page.locator('#tip').boundingBox();
        assert(bounds.x >= 0 && bounds.x + bounds.width <= 390);
        await page.keyboard.press('Tab');
        await page.focus('[data-format=story]');
        await page.keyboard.press('Enter');
        assert(await page.isVisible('[data-format=story][aria-pressed=true]:focus-visible'));
        await page.focus('#zoomMenu');
        await page.keyboard.press('Enter');
        assert(await page.isVisible('#vFit:focus-visible'));
        await page.keyboard.press('Escape');
        assert(await page.isVisible('#zoomMenu:focus-visible[aria-expanded=false]'));
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      'Controls passed ' +
        widths.length +
        ' widths with mouse and touch, keyboard focus and format alignment.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

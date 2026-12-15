// Run after build.py with Playwright and Chromium. Optionally compare the
// renderer against an older portable editor by supplying its path.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await page.waitForSelector('#poster svg');
    if (process.argv[2])
      await page.addScriptTag({ content: fs.readFileSync('web/export-render.js', 'utf8') });

    const files = await page.evaluate(async () => {
      const check = (pass, reason) => {
        if (!pass) throw Error(reason);
      };
      const scene = design();
      const pageSvg = render(scene);
      check(exportFrame(scene).svg === pageSvg, 'Opaque SVG changed');
      check(
        !exportFrame(scene, null, true).svg.includes('><rect width="1080" height="'),
        'Page background',
      );
      const text = scene.layers.find((l) => l.kind === 'text');
      const offPage = { ...text, x: -2000, y: 4500 };
      let blocked = false;
      try {
        exportFrame({ ...scene, layers: [offPage] });
      } catch (e) {
        blocked = /text fit/.test(e.message);
      }
      check(blocked, 'Page overflow should block exports');
      check(exportFrame(scene, offPage, true).svg.includes('<path'), 'Missing glyphs');
      const shape = {
        ...offPage,
        kind: 'ellipse',
        rotation: 90,
        w: 128,
        h: 64,
        fill: '#FF0000',
        opacity: 100,
      };
      const rotated = exportFrame(scene, { ...shape, rotation: -45 }, true);
      check(rotated.width === 136 && rotated.height === 136, 'Diagonal crop');
      const frame = exportFrame(scene, shape, true);
      check(frame.width === 64 && frame.height === 128, 'Right angle rotation');
      check(!/data-(sku|price|name|cta|lang|size)|<rect/.test(frame.svg), 'Extra layer content');
      const svg = await encodeFrame(frame, 'svg');
      check(new TextDecoder().decode(svg) === frame.svg, 'SVG encoding');
      const pdfs = [];
      for (const [format, scale] of [
        ['png', 1],
        ['webp', 2],
        ['jpg', 4],
        ['pdf', 1],
        ['pdf', 4],
      ]) {
        const bytes = await encodeFrame(frame, format, scale);
        if (format === 'pdf') {
          pdfs.push(Array.from(bytes));
          continue;
        }
        const bitmap = await createImageBitmap(new Blob([bytes]));
        check(bitmap.width === 64 * scale && bitmap.height === 128 * scale, format + ' dimensions');
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const corner = ctx.getImageData(0, 0, 1, 1).data;
        const centre = ctx.getImageData(32 * scale, 64 * scale, 1, 1).data;
        check(centre[0] > 245 && centre[1] < 10 && centre[3] === 255, format + ' isolated shape');
        check(format === 'jpg' ? corner.every((v) => v > 245) : !corner[3], format + ' matte');
      }
      let refused = false;
      try {
        await encodeFrame({ ...frame, width: 8192, height: 8192 }, 'png', 4);
      } catch (e) {
        refused = /too large/.test(e.message);
      }
      check(refused, 'Did not reject oversized canvas');
      const encode = HTMLCanvasElement.prototype.toBlob;
      let refusedFallback = false;
      try {
        HTMLCanvasElement.prototype.toBlob = function (cb) {
          return encode.call(this, cb, 'image/png');
        };
        await encodeFrame(frame, 'webp');
      } catch (e) {
        refusedFallback = /cannot export WEBP/.test(e.message);
      } finally {
        HTMLCanvasElement.prototype.toBlob = encode;
      }
      check(refusedFallback, 'A PNG fallback cannot be saved as WebP');
      check(render(scene) === pageSvg, 'Export changed the document');
      return pdfs;
    });

    assert.equal(files.length, 2);
    for (const [index, file] of files.entries()) {
      const binary = Buffer.from(file);
      const pdf = binary.toString('latin1');
      assert.ok(pdf.startsWith('%PDF-1.4'));
      assert.ok(pdf.includes('/MediaBox [0 0 48 96]'));
      assert.ok(pdf.includes(index ? '/Width 256 /Height 512' : '/Width 64 /Height 128'));
      const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
      assert.equal(pdf.slice(xref, xref + 4), 'xref');
      const entries = [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n /g)];
      assert.equal(entries.length, 5);
      entries.forEach((entry, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, Number(entry[1]))));
      const info = spawnSync('pdfinfo', ['-'], { input: binary });
      if (info.error?.code !== 'ENOENT') {
        assert.equal(info.status, 0, String(info.stderr));
        assert.match(String(info.stdout), /Page size:\s+48 x 96 pts/);
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      'Export renderer passed. SVG, PNG, JPEG, WebP, PDF, rotations, alpha, overflow and bounds.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

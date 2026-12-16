// Rebuild the checked-in share card and icon files from the Loop master and the editor's artwork.
// Run after python3 build.py with Playwright and its Chromium browser available.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const out = 'assets/brand/';
const master = fs.readFileSync(out + 'loop.svg', 'utf8');
const wordmark = fs.readFileSync(out + 'wordmark.svg', 'utf8');
const path = master.match(/<path [^>]*\/>/)[0];
const home = fs.readFileSync('site/index.html', 'utf8');
const styles = fs.readFileSync('site/page.css', 'utf8');
const volt = styles.match(/:root\[data-colour="volt"\]\s*\{([^}]+)\}/)[1];
const ground = volt.match(/--cream:\s*(#[a-f0-9]+)/i)[1];
const brand = master.match(/fill="(#[a-f0-9]+)"/i)[1];
// Let the single Loop fill a tab at 16 px, with extra safe area under iOS corner masks.
const icon = (touch) => {
  const fit = touch ? 'translate(9.5 9.5) scale(.84)' : 'translate(6.5 6.5) scale(.90)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="${brand}"><rect width="100" height="100" rx="${touch ? 0 : 23}" fill="${ground}"/><g transform="${fit}">${path}</g></svg>`;
};
const font = (name) =>
  'data:font/ttf;base64,' + fs.readFileSync('fonts/' + name + '.ttf').toString('base64');

function card() {
  const { posters } = JSON.parse(
    execFileSync(process.execPath, ['site/render.cjs'], { maxBuffer: 16 * 1024 * 1024 }),
  );
  // Use the same colours, flourishes and selection handles as the homepage.
  // The wordmark and product description fit the centre 630 px for square crops.
  const css = styles.replace('__SANS__', font('DMSans')).replace('__ITALIC__', font('PlayfairDisplay-Italic'));
  const rays = home.match(/<svg class="rays".*?<\/svg>/s)[0];
  const curl = home.match(/<svg class="curl".*?<\/svg>/s)[0];
  const mouse = home.match(/<symbol id="mouse".*?<\/symbol>/s)[0];
  const art = (name) => posters[name].replace('<svg ', '<svg class="art" ');
  return `<!doctype html><html lang="en" data-colour="volt"><meta charset="utf-8">
  <style>${css}
    body{margin:0;overflow:hidden;background:var(--cream)}
    .hero{position:relative;isolation:isolate;display:grid;place-items:center;padding:0;
      margin:0;width:1200px;max-width:none;height:630px;min-height:0}
    .paper{width:224px;position:absolute}
    .paper.left{top:159px;left:64px}
    .paper.right{top:187px;right:71px}
    .paper.left .cursor{top:95%;left:81%;font:700 21px/1.15 DM;transform:rotate(-8deg)}
    .copy{text-align:center;transform:translateY(-4px)}
    .copy svg{display:block;width:510px;height:auto;fill:var(--brand-loop);stroke:none;margin:auto}
    .copy p{font:650 39px/1.1 DM;letter-spacing:-.024em;margin-top:22px;color:var(--ink)}
  </style><body>
  <svg width="0" height="0" style="display:none">${mouse}</svg>
  <main class="hero">
    <div class="paper left"><div class="print">${art('stereo')}</div>${rays}
      <div class="cursor"><svg><use href="#mouse"/></svg><span>You</span></div></div>
    <div class="copy">${wordmark}<p>Open-source design studio</p></div>
    <div class="paper right"><div class="print">${art('market')}<i></i><i></i><i></i><i></i></div>${curl}</div>
  </main></body></html>`;
}

// ICO directory with PNG payloads, one for each common browser and desktop size.
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header[at] = header[at + 1] = size;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((img) => img.png)]);
}

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(card());
    await page.evaluate(async () => {
      await document.fonts.ready;
      const title = document.querySelector('.copy').getBoundingClientRect();
      if (!document.fonts.check('650 39px DM') || title.left < 285 || title.right > 915)
        throw new Error('The Lukis wordmark and description must fit a square crop');
    });
    await page.screenshot({ path: out + 'lukis-share.png' });
    if (process.argv.includes('--card-only')) return;
    fs.writeFileSync(out + 'favicon.svg', icon(false) + '\n');
    const images = [];
    for (const size of [16, 32, 48, 180]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        '<style>body{margin:0}svg{width:100%;display:block}</style>' + icon(size === 180),
      );
      const png = await page.screenshot({ omitBackground: true });
      if (size === 180) fs.writeFileSync(out + 'apple-touch-icon.png', png);
      else images.push({ size, png });
    }
    fs.writeFileSync(out + 'favicon.ico', ico(images));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

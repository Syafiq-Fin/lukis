// Rebuild the checked-in share card and icon files from the Loop master and the editor's artwork.
// Run after python3 build.py with Playwright and its Chromium browser available.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const out = 'assets/brand/';
const master = fs.readFileSync(out + 'loop.svg', 'utf8');
const wordmark = fs.readFileSync(out + 'wordmark.svg', 'utf8');
const path = master.match(/<path [^>]*\/>/)[0];
const ground = '#1532db';
const brand = master.match(/fill="(#[a-f0-9]+)"/i)[1];
const icon = (radius) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="${brand}"><rect width="100" height="100" rx="${radius}" fill="${ground}"/><g transform="translate(9 9) scale(.82)">${path}</g></svg>`;
const font = (name) =>
  'url(data:font/ttf;base64,' + fs.readFileSync('fonts/' + name + '.ttf').toString('base64') + ')';

function card() {
  const { posters } = JSON.parse(
    execFileSync(process.execPath, ['site/render.cjs'], { maxBuffer: 16 * 1024 * 1024 }),
  );
  return `<!doctype html><meta charset="utf-8"><style>
    :root{--action:${brand};--desk:#11145e;--dot:#4147ae;--tick:#8b8be6}
    @font-face{font-family:DM;font-weight:100 1000;src:${font('DMSans')}}
    body{margin:0;background:${ground};color:#fffef7;font:500 36px/1.12 DM}
    main{width:1200px;height:630px;display:grid;grid-template-columns:49% 51%}
    header{align-self:center;padding-left:56px}
    h1{margin:0;display:flex;align-items:center;font-size:148px;font-weight:840;gap:24px;letter-spacing:-.045em}
    h1 svg{width:436px;height:auto}
    p{margin:24px 0 0 8px;font-size:44px;letter-spacing:-.025em;font-weight:720}
    p span{color:#d6d0ff}
    section{display:flex;align-items:center;gap:32px;justify-content:center;position:relative;
      background:radial-gradient(var(--dot) 1.3px,transparent 1.5px) center/18px 18px,var(--desk)}
    section::before{content:"";position:absolute;inset:0;
      background:repeating-linear-gradient(90deg,var(--tick) 0 1px,transparent 1px 10px) top/100% 8px no-repeat,
      repeating-linear-gradient(var(--tick) 0 1px,transparent 1px 10px) left/8px 100% no-repeat}
    article{width:250px;height:312.5px;box-shadow:0 12px 26px -10px #0509339c}
    article svg{display:block;width:100%;height:100%}
    .stereo{transform:translateY(-54px);outline:1px solid #d6d0ff85}
    .market{transform:translateY(54px);outline:2px solid var(--action);outline-offset:5px}
    i{width:10px;height:10px;border:2px solid var(--action);background:var(--desk);position:absolute;top:-13px;left:-13px}
    i:nth-of-type(even){left:auto;right:-13px}
    i:nth-of-type(n+3){top:auto;bottom:-13px}
  </style><main>
  <header><h1>${wordmark}</h1><p><span>Open-source</span><br>design studio</p></header>
  <section><article class="stereo">${posters.stereo}</article>
  <article class="market">${posters.market}<i></i><i></i><i></i><i></i></article></section></main>`;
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
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: out + 'lukis-share.png' });
    if (process.argv.includes('--card-only')) return;
    fs.writeFileSync(out + 'favicon.svg', icon(23) + '\n');
    const images = [];
    for (const size of [16, 32, 48, 180]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        '<style>body{margin:0}svg{width:100%;display:block}</style>' + icon(size === 180 ? 0 : 23),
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

// Rebuild the checked-in share card and icon files from the Loop master and the editor's artwork.
// Run after python3 build.py with Playwright and its Chromium browser available.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const out = 'assets/brand/';
const master = fs.readFileSync(out + 'loop.svg', 'utf8');
const path = master.match(/<path [^>]*\/>/)[0];
const violet = master.match(/fill="(#[a-f0-9]+)"/i)[1];
const icon = (radius) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="white"><rect width="100" height="100" rx="${radius}" fill="${violet}"/><g transform="translate(9 9) scale(.82)">${path}</g></svg>`;
const font = (name) =>
  'url(data:font/ttf;base64,' + fs.readFileSync('fonts/' + name + '.ttf').toString('base64') + ')';

function card() {
  const { posters } = JSON.parse(
    execFileSync(process.execPath, ['site/render.cjs'], { maxBuffer: 16 * 1024 * 1024 }),
  );
  const pointer = `<svg viewBox="0 0 33 36"><path d="M2 2 13 32l4-13 13-4Z" fill="currentColor" stroke="white" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
  return `<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:DM;font-weight:100 1000;src:${font('DMSans')}}
    @font-face{font-family:Play;font-style:italic;font-weight:100 1000;src:${font('PlayfairDisplay-Italic')}}
    body{margin:0;overflow:hidden;--paper:#fdfcf8;--ink:#19181c;--loop:${violet};--orange:#ff663b;color:var(--ink);font:500 36px/1 DM;
      background:radial-gradient(circle,#dddae7 1.3px,transparent 1.5px) 50% 50%/26px 26px,var(--paper)}
    main{width:1200px;height:630px;display:grid;place-content:center;text-align:center;position:relative;background:radial-gradient(ellipse 410px 242px at center,var(--paper) 47%,transparent)}
    h1{margin:0;display:flex;align-items:center;justify-content:center;gap:23px;letter-spacing:-.049em;font-size:154px;font-weight:840;line-height:1;padding-right:13px}
    h1 svg{width:169px;height:169px}p{margin:19px 0 0;font-weight:570;font-size:39px;letter-spacing:-.03em}
    em{font:580 italic 1.07em/.9 Play;letter-spacing:-.035em;margin:0 .055em;color:var(--loop)}
    article{position:absolute;width:318px;height:397.5px;background:white;box-shadow:0 21px 38px -14px #241a403b}
    article>svg:first-child{display:block;width:100%;height:100%}
    .stereo{left:-61px;top:129px;transform:rotate(-12deg)}
    .market{right:-62px;top:104px;transform:rotate(11deg);outline:3px solid var(--orange)}
    .market i{width:14px;height:14px;position:absolute;box-sizing:border-box;background:white;border:3px solid var(--orange);left:-8px;top:-8px}
    .market i:last-child{top:auto;bottom:-8px}
    .rays,.curl,.pointer{position:absolute}
    .rays{left:226px;top:43px;width:74px;color:var(--orange)}
    .curl{right:172px;bottom:46px;width:181px;color:var(--loop)}
    .pointer{width:44px;filter:drop-shadow(0 5px 4px #1c123425)}
    .first{left:258px;top:397px;color:var(--loop);transform:rotate(4deg)}
    .second{right:218px;top:153px;color:var(--orange);transform:scaleX(-1) rotate(-6deg)}
  </style><main>
  <article class="stereo">${posters.stereo}</article>
  <article class="market">${posters.market}<i></i><i></i></article>
  <svg class="rays" viewBox="0 0 80 70"><path d="M15 51 7 17m21 35Q32 31 46 9M43 58l26-22" stroke="currentColor" fill="none" stroke-width="7" stroke-linecap="round"/></svg>
  <svg class="curl" viewBox="0 0 190 96"><path d="M6 54Q59 30 94 38C142 48 105 87 71 84S5 26 80 20Q129 14 182 36" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/></svg>
  <div class="pointer first">${pointer}</div><div class="pointer second">${pointer}</div>
  <h1>${master}Lukis</h1><p>Open-source <em>design</em> studio</p></main>`;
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

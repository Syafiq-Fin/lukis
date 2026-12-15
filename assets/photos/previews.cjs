// Run from the project root with Playwright and Chromium. Previews are for
// the catalogue only. Exported scenes always start from the original JPEG.
const fs = require('node:fs');
const { chromium } = require('playwright');
const dir = __dirname;
const list = JSON.parse(fs.readFileSync(dir + '/index.json', 'utf8'));

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const previews = {};
    for (const { id, file } of list) {
      const jpeg = fs.readFileSync(dir + '/' + file).toString('base64');
      previews[id] = await page.evaluate(async (data) => {
        const img = new Image();
        img.src = 'data:image/jpeg;base64,' + data;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 224;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        const size = Math.min(img.width, img.height);
        ctx.drawImage(
          img,
          (img.width - size) / 2,
          (img.height - size) / 2,
          size,
          size,
          0,
          0,
          224,
          224,
        );
        return canvas.toDataURL('image/jpeg', 0.78);
      }, jpeg);
    }
    fs.writeFileSync(dir + '/previews.json', JSON.stringify(previews, null, 2) + '\n');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

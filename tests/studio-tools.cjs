// Run with Playwright after build.py. No project files leave the local browser.
const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const errors = [];
    context.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    context.on('weberror', (e) => {
      errors.push(e.error().message);
      console.error(e.error().message);
    });
    const open = async (file) => {
      const page = await context.newPage();
      page.setDefaultTimeout(16000);
      await page.goto(pathToFileURL(path.resolve(file)).href);
      return page;
    };
    const get = async (page, selector) => {
      const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
      return fs.readFileSync(await file.path());
    };
    const page = await open('dist/Lukis.html');
    await page.waitForSelector('#poster svg');
    const launch = async (name) => {
      await page.click('#studioTools');
      await page.click('#tool-' + name);
    };
    await page.evaluate(() => {
      edit(() => {
        const m = changeScene();
        m.bg = '#123456';
        m.layers.find((a) => a.id === 'title').y += 10;
        doc.products[1].name_en = 'FORBIDDEN-OTHER-PRODUCT';
        m.layers[0].original = 'data:image/png;base64,PRIVATEORIGINAL';
        m.layers.push({
          ...m.layers[0],
          hidden: true,
          id: 'hiddenPart',
          text: 'FORBIDDEN-HIDDEN-LAYER',
        });
        const local = make(row(), 'ms', 'portrait');
        local.layers.find((a) => a.id === 'title').y += 40;
        doc.scenes[key(row(), 'ms', 'portrait')] = local;
      });
    });
    await launch('sync');
    await page.check('#st-position');
    assert.match(await page.textContent('#syncReport'), /1 with local differences/);
    await page.click('#syncApply');
    assert.deepEqual(
      await page.evaluate(() => [
        sixScenes(row()).filter((x) => x.bg === '#123456').length,
        design(row(), 'ms', 'portrait').layers.find((a) => a.id === 'title').y,
      ]),
      [6, 180],
    );
    await page.evaluate(() =>
      edit(() => {
        changeScene().bg = '#abcdef';
        doc.scenes[key(row(), 'en', 'story')].bg = '#112233';
      }),
    );
    await launch('sync');
    await page.click('#syncApply');
    assert.deepEqual(
      await page.evaluate(() => [
        sixScenes(row()).filter((x) => x.bg === '#abcdef').length,
        design(row(), 'en', 'story').bg,
      ]),
      [5, '#112233'],
    );
    await page.click('#undo');
    assert.equal(await page.evaluate(() => design(row(), 'ms', 'story').bg), '#123456');
    await launch('sync');
    await page.click('#copyTab');
    await page.fill('#local-name_en', 'Unknown seasonal dessert');
    await page.click('#toMalay');
    assert.match(await page.textContent('#glossaryNote'), /No exact match/);
    await page.fill('#local-name_en', 'Iced coffee');
    await page.click('#toMalay');
    assert.equal(await page.inputValue('#local-name_ms'), 'Kopi ais');
    await page.click('#localApply');
    assert.equal(
      await page.evaluate(
        () => design(row(), 'ms', 'portrait').layers.find((a) => a.id === 'title').y,
      ),
      180,
    );
    console.log(
      'Shared style and layout sync, override detection, undo and offline glossary passed.',
    );
    await launch('client');
    await page.uncheck('#permit-name_ms');
    await page.check('#permit-photo');
    await page.selectOption('#bind-date', 'brand');
    await page.selectOption('#bind-branch', 'origin');
    const html = await get(page, '#issueClient');
    assert(!html.includes('github.com/enonforetsam/lukis'));
    assert(html.includes('Lukis source ZIP'));
    for (const marker of ['FORBIDDEN-OTHER-PRODUCT', 'FORBIDDEN-HIDDEN-LAYER', 'PRIVATEORIGINAL'])
      assert.ok(!html.includes(marker), marker);
    const project = JSON.parse(await get(page, '#storeBrief'));
    assert.ok(project.clientForms.K01.fields.includes('photo'));
    await page.evaluate((saved) => {
      doc = validate(saved);
    }, project);
    const client = await context.newPage();
    client.setDefaultTimeout(20000);
    await client.setContent(html.toString());
    await client.waitForFunction(
      () =>
        document.querySelectorAll('figure img').length === 6 &&
        [...document.images].every((i) => i.naturalWidth === 1080),
    );
    assert.equal(await client.locator('#name_ms').count(), 0);
    await client.fill('#price_myr', '15.90');
    await client.fill('#date', '28 Dec');
    await client.fill('#branch', 'Kajang');
    const photo = await client.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 60;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#213456';
      ctx.fillRect(0, 0, 60, 60);
      return c.toDataURL().split(',')[1];
    });
    await client.setInputFiles('#photo', {
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: Buffer.from(photo, 'base64'),
    });
    await client.waitForSelector('#clear:visible');
    await client.setViewportSize({ width: 390, height: 844 });
    assert.ok(await client.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const changes = JSON.parse(await get(client, '#send'));
    assert.equal(changes.changes.price_myr, '15.90');
    assert.ok(changes.changes.photo.startsWith('data:image/png;base64,'));
    const images = await get(client, '#print');
    assert.equal(images.readUInt16LE(images.length - 12), 6);
    console.log('Self-contained client editor rendered six previews and six downloadable PNGs.');
    const submit = async (proposal) =>
      page.setInputFiles('#clientReturn', {
        name: 'request.lukis-changes',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(proposal)),
      });
    await submit({ ...changes, changes: { name_ms: 'Not authorized' } });
    await page.waitForFunction(() =>
      document.getElementById('clientMessage')?.textContent.includes('locked'),
    );
    await submit(changes);
    await page.waitForSelector('#projectReview');
    assert.equal(await page.evaluate(() => row().price_myr), '5.90');
    assert.match(await page.textContent('#changeCounts'), /6 changed/);
    await page.click('#openIncoming');
    await page.waitForFunction(() => row().price_myr === '15.90');
    const result = await page.evaluate(() =>
      sixScenes(row()).map((s) => [
        s.layers.find((l) => l.id === 'brand').text,
        s.layers.find((l) => l.id === 'origin').text,
        s.layers.find((l) => l.id === 'art').kind,
      ]),
    );
    assert.deepEqual(result, Array(6).fill(['28 Dec', 'Kajang', 'image']));
    await page.click('#undo');
    assert.equal(await page.evaluate(() => row().price_myr), '5.90');
    await page.evaluate(() =>
      edit(() => {
        changeScene().bg = '#456789';
      }),
    );
    await launch('client');
    await submit(changes);
    await page.waitForFunction(() =>
      document.getElementById('clientMessage')?.textContent.includes('changed since'),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    const noClip = () =>
      page.evaluate(() => {
        const d = document.querySelector('dialog');
        return d.scrollWidth <= d.clientWidth + 1;
      });
    assert.ok(await noClip());
    await page.click('#close');
    await page.evaluate(() => masterMenu());
    assert.ok(await noClip());
    await page.click('#copyTab');
    assert.ok(await noClip());
    assert.deepEqual(errors, []);
    console.log(
      'Stale and disallowed proposals rejected. Authorized proposal opened for review. Mobile passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

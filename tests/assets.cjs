// Exercise the actual file input and actual browser downloads. No network or fixtures needed.
const { chromium } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const folder = path.resolve('proof/assets');
fs.mkdirSync(folder, { recursive: true });
const filename = (name) => path.join(folder, name);
const families = ['citrus', 'mint', 'peach', 'sky', 'plum'];
const moods = ['smile', 'wink', 'dream', 'love', 'laugh', 'cool', 'oops', 'sleep', 'kiss', 'blush'];
function reaction(tone, mood) {
  const [fill, shade] = [
    ['#FFCF4D', '#F39025'],
    ['#83DDC3', '#2AAD91'],
    ['#FFA38C', '#F7645D'],
    ['#96CEFB', '#4C99E8'],
    ['#C6A0FF', '#9867E2'],
  ][tone];
  const ink = '#251D31';
  const dot = (x, y, r, c = ink) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '" stroke="none"/>';
  const line = (d, w = 5, c = ink) =>
    '<path d="' + d + '" stroke="' + c + '" fill="none" stroke-width="' + w + '"/>';
  function eye(x) {
    if ((mood === 1 && x > 60) || mood === 2 || mood === 7 || mood === 9)
      return line('M' + (x - 7) + ' 59q7 ' + (mood === 7 ? '8' : '-10') + ' 14 0');
    if (mood === 3)
      return (
        '<path fill="#CE1751" stroke="none" transform="translate(' +
        x +
        ' 58)" d="M0 10C-17 0-11-14 0-6C11-14 17 0 0 10Z"/>'
      );
    if (mood === 4) return line('M' + (x - 6) + ' 51l12 7-12 5');
    if (mood === 5)
      return (
        '<rect x="' +
        (x - 15) +
        '" y="48" width="30" height="20" rx="9" stroke="none" fill="' +
        ink +
        '"/>' +
        line('M' + (x - 6) + ' 58l5-5', 3, '#fff')
      );
    return dot(x, 57, mood === 6 ? 8 : 6) + dot(x - 1, 55, 1.9, '#fff');
  }
  const mouth = [
    'M47 76q13 17 26 0',
    'M50 75q12 15 22-2',
    'M55 79q5 5 10 0',
    'M50 78q10 12 20 0',
    '',
    'M51 80q11 6 23-5',
    '',
    'M57 82h6',
    'M57 74q16 1 5 6q11 6-6 6',
    'M48 80q12 8 24 0',
  ][mood];
  const ears = [
    '',
    '<path d="M13 48L16 9Q19 5 46 24M75 22Q100 5 103 10L108 48"/>',
    '<circle cx="27" cy="30" r="18"/><circle cx="93" cy="30" r="18"/>',
    '<path d="M36 24C18-3 57-4 56 18C74-7 101 11 78 27Z"/>',
    '<path d="M27 28L32 6L49 21L60 4L73 21L89 7L94 32Z"/>',
  ][tone];
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><g stroke-linecap="round" stroke-linejoin="round" stroke="' +
    ink +
    '" stroke-width="4.5" fill="' +
    shade +
    '">' +
    ears +
    '<ellipse cx="60" cy="63" rx="51" ry="48"/><ellipse cx="60" cy="59.5" rx="48" ry="43" stroke="none" fill="' +
    fill +
    '"/>' +
    line('M31 32Q36 27 45 26', 5, '#FFF8DC') +
    dot(30, 72, mood === 9 ? 10 : 7, '#FF7575') +
    dot(90, 72, mood === 9 ? 10 : 7, '#FF7575') +
    eye(40) +
    eye(80) +
    (mood === 5 ? line('M52 55h16') : '') +
    (mouth
      ? line(mouth)
      : mood === 6
        ? dot(60, 80, 8)
        : '<path d="M40 74Q60 80 80 74C75 100 45 100 40 74Z" fill="' +
          ink +
          '"/>' +
          line('M53 88Q60 84 67 88', 4, '#FF8B95')) +
    '</g></svg>'
  );
}
const data = Array.from({ length: 50 }, (_, i) => {
  const a = Math.floor(i / 10),
    b = i % 10;
  return {
    name: families[a] + '-' + moods[b] + '.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(reaction(a, b)),
  };
});
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    acceptDownloads: true,
    reducedMotion: 'reduce',
  });
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  p.setDefaultTimeout(14000);
  const download = async (name, selector = '#go') => {
    const pending = p.waitForEvent('download', { timeout: 30000 });
    await p.click(selector);
    const dl = await pending;
    await dl.saveAs(filename(name));
    console.log('Downloaded', dl.suggestedFilename());
    return dl.suggestedFilename();
  };
  try {
    await p.goto(pathToFileURL(path.resolve('dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');
    await p.click('#project');
    await p.click('#new');
    await p.click('#project');
    await p.fill('#name', 'Reactions');
    await p.click('#rename');
    await p.click('#createDesign');
    await p.fill('#boardName', '50 reactions');
    await p.click('#createBoard');
    await p.waitForSelector('#startBlank');
    const picker = p.waitForEvent('filechooser');
    await p.click('#blankImage');
    const files = await picker;
    assert(files.isMultiple());
    await files.setFiles(data);
    await p.waitForFunction(() => selection.size === 50 || !!$('importFailures') || !!$('okay'));
    assert.equal(
      await p.evaluate(() => selection.size),
      50,
      await p.locator('#dialogBody').textContent(),
    );
    assert.equal(await p.evaluate(() => design().layers.every((l) => l.kind === 'vector')), true);
    await p.waitForSelector('#toast.on', { state: 'hidden' });
    await p.click('#exportArtwork');
    assert.equal(await p.inputValue('#scope'), 'layers');
    assert(await p.isChecked('#transparent'));
    await p.check('#out-svg');
    await p.check('input[name=density][value="2"]');
    await p.fill('#outName', '{n}-{name}');
    assert.match(await p.innerText('#outCount'), /100 files/);
    assert.match(await p.innerText('#outExample'), /01-citrus-smile.png/);
    await p.waitForFunction(() =>
      Array.from($('outPreview').children).every((i) => i.naturalWidth > 0),
    );
    await p.locator('#modal').screenshot({ path: filename('export.png') });
    await p.screenshot({ path: filename('desktop.png') });
    for (const width of [390, 320]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 650 });
      await p.waitForTimeout(160);
      const sizes = await p.locator('#modal').evaluate((e) => [e.clientWidth, e.scrollWidth]);
      assert(sizes[1] <= sizes[0] + 1, 'Horizontal overflow ' + sizes);
      await p.screenshot({ path: filename('mobile' + width + '.png') });
    }
    await p.setViewportSize({ width: 1440, height: 950 });
    await download('Reactions.zip');
    await download('Reactions.lukis', '#save');
    await p.click('#undo');
    await p.waitForFunction(() => design().layers.length === 0);
    await p.click('#redo');
    await p.waitForFunction(() => design().layers.length === 50);
    await p.click('#export');
    await p.selectOption('#scope', 'visible');
    await p.check('#out-svg');
    await p.click('#go');
    await p.click('#outCancel');
    await p.waitForFunction(() => $('outError').textContent.includes('cancelled'));
    await p.keyboard.press('Escape');
    await p.waitForSelector('#modal', { state: 'hidden' });
    await p.click('#undo');
    await p.waitForFunction(() => design().layers.length === 0);
    await p.setInputFiles('#image', [data[0], { ...data[1], name: 'CITRUS-SMILE.svg' }]);
    await p.waitForFunction(() => selection.size === 2);
    await p.click('#export');
    await p.uncheck('#out-png');
    assert(await p.isDisabled('#go'));
    for (const fmt of ['png', 'svg', 'jpg', 'webp', 'pdf', 'json']) await p.check('#out-' + fmt);
    await p.check('input[name=density][value="4"]');
    await p.fill('#outName', '../pack/{name}');
    assert.match(await p.innerText('#outCount'), /12 files/);
    await download('formats.zip');
    await p.click('#export');
    await p.selectOption('#scope', 'one');
    await p.check('#transparent');
    await p.fill('#outName', 'Both together.png');
    assert.equal(await download('both.png'), 'Both together.png');
    await p.click('#export');
    await p.selectOption('#scope', 'layers');
    await p.uncheck('#out-png');
    await p.check('#out-svg');
    assert(await p.isDisabled('input[name=density][value="2"]'));
    await p.fill('#outName', 'CON');
    await download('names.zip');
    assert.deepEqual(errors, []);
    console.log(
      '50 SVGs, file naming, two resolutions, cancellation, all formats, desktop and mobile passed.',
    );
  } catch (err) {
    console.log(
      'Dialog:',
      (await p.locator('#dialogBody').innerText()).slice(0, 600),
      errors.slice(0, 5),
    );
    await p.screenshot({ path: filename('failure.png') });
    throw err;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

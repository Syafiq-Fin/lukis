// Use the painted bounds of a transparent render, including strokes. The
// sampled box only affects placement. Exported paths remain paths.
async function packBounds(frame) {
  const probe = 224;
  const scale = probe / Math.max(frame.width, frame.height);
  const width = Math.max(1, Math.round(frame.width * scale)),
    height = Math.max(1, Math.round(frame.height * scale));
  const img = new Image();
  img.src = thumbSvg(frame.svg);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (pixels[(y * width + x) * 4 + 3] > 0) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
  if (right < 0) return null;
  return {
    x: (left * frame.width) / width,
    y: (top * frame.height) / height,
    w: ((right + 1 - left) * frame.width) / width,
    h: ((bottom + 1 - top) * frame.height) / height,
  };
}
function packSVG(item, n, padding, ink, stroke, variant) {
  const { frame, box, id } = item;
  const scale = (n * (1 - padding / 50)) / Math.max(box.w, box.h);
  const dx = n / 2 - (box.x + box.w / 2) * scale,
    dy = n / 2 - (box.y + box.h / 2) * scale;
  const prefix = variant + '-' + id + '-';
  // All source SVG comes from exportFrame (the typed renderer).
  let content = frame.svg
    .slice(frame.svg.indexOf('>') + 1, -6)
    .replace(/ id="/g, ' id="' + prefix)
    .replace(/xlink:href="#/g, 'xlink:href="#' + prefix)
    .replace(/url\(#/g, 'url(#' + prefix);
  if (ink)
    content = content.replace(
      / (stroke|fill|stop-color)="(#[\da-f]{6}|#[\da-f]{3}|black|white)"/gi,
      (_, name) => ' ' + name + '="' + ink + '"',
    );
  if (stroke)
    content = content.replace(/<path\b[^>]*>/g, (t) => {
      if (!/ stroke="(?!none")/.test(t)) return t;
      return t
        .replace(/ stroke-width="[^"]*"/g, '')
        .replace('<path ', '<path stroke-width="' + stroke + '" vector-effect="non-scaling-stroke" ');
    });
  const inner =
    '<g transform="translate(' + dx + ' ' + dy + ') scale(' + scale + ')">' + content + '</g>';
  const viewBox = '0 0 ' + n + ' ' + n;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
    n +
    '" height="' +
    n +
    '" viewBox="' +
    viewBox +
    '">' +
    inner +
    '</svg>';
  return {
    svg,
    width: n,
    height: n,
    symbol: '<symbol id="' + id + '" viewBox="' + viewBox + '">' + inner + '</symbol>',
  };
}
function packMenu() {
  const s = design(),
    layers = s.layers.filter((l) => !l.hidden);
  const picked = layers.filter((l) => selection.has(l.id));
  const pictures = layers.filter((l) => ['vector', 'image', 'icon', 'motif', 'art'].includes(l.kind));
  const sources = { selection: picked, art: pictures, all: layers };
  if (!layers.length) {
    dialog(
      'Asset pack studio',
      '<p>Add your SVGs or images. Each visible layer can become a separate asset.</p>' +
        button('packAdd', 'Upload artwork', 'upload', 'primary'),
    );
    act('packAdd', () => {
      closeDialog();
      $('image').click();
    });
    return;
  }
  const choices = [
    ['selection', 'Selection'],
    ['art', 'Icons and images'],
    ['all', 'All visible layers'],
  ]
    .filter(([k]) => sources[k].length)
    .map(([k, title]) => [k, title + ' (' + sources[k].length + ')']);
  dialog(
    'Asset pack studio',
    '<div id="packStudio"><div class="packControls">' +
      opts('packFrom', 'Layers', choices, choices[0][0]) +
      '<div class="packPair">' +
      opts(
        'packSize',
        'Size',
        [16, 24, 32, 48, 64, 128, 256, 512].map((n) => [String(n), n + ' px']),
        '64',
      ) +
      opts(
        'packSpace',
        'Padding',
        [
          ['0', 'None'],
          ['4', '4%'],
          ['8', '8%'],
          ['12', '12%'],
          ['16', '16%'],
        ],
        '8',
      ) +
      '</div>' +
      opts(
        'packInk',
        'Palette',
        [
          ['original', 'Original colours'],
          ['tint', 'Single colour'],
          ['pair', 'Light and dark pair'],
          ['swap', 'Replace a colour'],
        ],
        'original',
      ) +
      '<div id="packPaints" class="packPair" hidden><label><span id="packLightLabel">Ink</span>' +
      paintButton('packLight', '#221e34') +
      '</label><label id="packSecond"><span id="packDarkLabel">On dark</span>' +
      paintButton('packDark', '#f4f1ff') +
      '</label></div>' +
      opts(
        'packWeight',
        'SVG stroke weight',
        [
          ['0', 'Keep original'],
          ['1', '1 px'],
          ['1.5', '1.5 px'],
          ['2', '2 px'],
          ['3', '3 px'],
        ],
        '0',
      ) +
      '<p class="ex-hint">Recolouring and stroke settings apply to vector paint. Photos keep their colours.</p></div>' +
      '<section class="packResults"><div class="packTitle"><b id="packTotal"></b><span id="packHint"></span></div><div id="packGrid" aria-label="Actual size previews"></div><div id="packStatus" role="status"></div></section>' +
      '<div class="packOutput"><small>SVG · PNG · SVG sprite · React components · JSON manifest</small>' +
      button('packZip', 'Download pack', 'download', 'primary') +
      '</div></div>',
  );
  const panel = $('packStudio'),
    grid = $('packGrid'),
    status = $('packStatus'),
    submit = $('packZip'),
    settings = panel.querySelector('.packControls');
  let items = [],
    serial = 0,
    busy = false;
  const current = () => panel.isConnected && $('modal').open;
  function getOptions() {
    const mode = $('packInk').value;
    const variants =
      mode === 'pair'
        ? [
            ['light', $('packLight').value],
            ['dark', $('packDark').value],
          ]
        : [['assets', mode === 'tint' ? $('packLight').value : null]];
    return {
      mode,
      variants,
      n: +$('packSize').value,
      space: +$('packSpace').value,
      stroke: +$('packWeight').value,
      from: $('packLight').value,
      to: $('packDark').value,
    };
  }
  function asset(item, theme, ink, o) {
    const f = packSVG(item, o.n, o.space, ink, o.stroke, theme);
    if (o.mode === 'swap') {
      const swap = (value) =>
        value.replace(/ (fill|stroke|stop-color)="(#[a-f0-9]{6})"/gi, (match, k, v) =>
          v.toLowerCase() === o.from ? ' ' + k + '="' + o.to + '"' : match,
        );
      f.svg = swap(f.svg);
      f.symbol = swap(f.symbol);
    }
    return f;
  }
  function show() {
    if (!current() || busy) return;
    const o = getOptions();
    $('packPaints').hidden = o.mode === 'original';
    $('packSecond').hidden = o.mode === 'tint';
    $('packLightLabel').textContent =
      o.mode === 'pair' ? 'On light' : o.mode === 'swap' ? 'Replace' : 'Ink';
    $('packDarkLabel').textContent = o.mode === 'swap' ? 'With' : 'On dark';
    grid.replaceChildren();
    grid.style.setProperty('--sample', o.n + 'px');
    $('packTotal').textContent = items.length + (items.length === 1 ? ' asset' : ' assets');
    $('packHint').textContent = o.n + ' × ' + o.n + ' px';
    for (const item of items)
      for (const [theme, ink] of o.variants) {
        const tile = document.createElement('div'),
          img = new Image(),
          caption = document.createElement('small');
        img.alt = item.id;
        img.src = thumbSvg(asset(item, theme, ink, o).svg);
        caption.textContent = item.id;
        tile.title = item.id;
        tile.classList.toggle('onDark', theme === 'dark');
        tile.append(img, caption);
        grid.append(tile);
      }
  }
  async function prepare() {
    const run = ++serial;
    submit.disabled = true;
    const source = sources[$('packFrom').value],
      found = [];
    const used = new Set();
    grid.replaceChildren();
    items = [];
    busyText(status, 'Measuring artwork');
    try {
      let bytes = 0;
      for (const [i, l] of source.entries()) {
        if (!current() || run !== serial) return;
        const frame = exportFrame(s, l, true);
        bytes += frame.svg.length;
        if (bytes > 65000000)
          throw Error('Select a smaller set of images to keep previews responsive.');
        const box = await packBounds(frame);
        if (!box) continue;
        const slug =
          String(label(l))
            .toLowerCase()
            .normalize('NFKD')
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 48)
            .replace(/^-+|-+$/g, '') || 'asset';
        let id = 'icon-' + slug,
          k = 1;
        while (used.has(id)) id = 'icon-' + slug + '-' + ++k;
        used.add(id);
        found.push({ id, box, frame });
        if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      if (!current() || run !== serial) return;
      items = found;
      status.textContent =
        source.length === items.length
          ? 'Artwork centres on the painted area.'
          : source.length - items.length + ' empty layers skipped.';
      show();
      submit.disabled = !items.length;
    } catch (e) {
      if (run === serial) status.textContent = e.message;
    }
  }
  settings.oninput = (e) => {
    if (e.target.id === 'packFrom') prepare();
    else show();
  };
  submit.onclick = async () => {
    if (!items.length || busy) return;
    busy = true;
    submit.disabled = true;
    settings.querySelectorAll('input,select').forEach((el) => (el.disabled = true));
    try {
      const files = [],
        o = getOptions(),
        manifest = [];
      let bytes = 0;
      function add(name, data) {
        if (typeof data === 'string') data = enc.encode(data);
        bytes += data.length;
        if (bytes > 300000000) throw Error('Pack exceeds 300 MB. Select fewer assets.');
        files.push([name, data]);
      }
      for (const [theme, ink] of o.variants) {
        const symbols = [],
          components = [
            "import * as React from 'react';",
            "const sprite = new URL('./sprite.svg', import.meta.url).href;",
          ];
        const used = new Set();
        for (const [index, item] of items.entries()) {
          if (!current()) return;
          const { id } = item;
          busyText(status, cap(theme) + ' · ' + (index + 1) + ' / ' + items.length);
          const frame = asset(item, theme, ink, o);
          const base = id.split('-').map(cap).join('');
          let cname = base,
            k = 1;
          while (used.has(cname)) cname = base + ++k;
          used.add(cname);
          add(theme + '/' + id + '.svg', frame.svg);
          add(theme + '/' + id + '.png', await encodeFrame(frame, 'png', 1));
          symbols.push(frame.symbol);
          components.push(
            'export function ' +
              cname +
              '({size = ' +
              o.n +
              ', title, spriteUrl = sprite, ...props}) { return <svg width={size} height={size} viewBox="0 0 ' +
              o.n +
              ' ' +
              o.n +
              '" aria-hidden={title ? undefined : true} role={title ? "img" : undefined} {...props}>{title && <title>{title}</title>}<use href={spriteUrl + "#' +
              id +
              '"} /></svg>; }',
          );
          manifest.push({
            theme,
            id,
            component: cname,
            size: o.n,
            svg: theme + '/' + id + '.svg',
            png: theme + '/' + id + '.png',
          });
        }
        add(
          theme + '/sprite.svg',
          '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
            symbols.join('') +
            '</svg>',
        );
        add(theme + '/Icons.jsx', components.join('\n') + '\n');
      }
      add('manifest.json', JSON.stringify(manifest, null, 2));
      add(
        'README.txt',
        'Use the SVG and PNG files directly. For React, keep Icons.jsx next to sprite.svg and use a bundler that supports new URL with import.meta.url, or pass a same-origin spriteUrl. Component names are listed in manifest.json. Serve the sprite over HTTP. Stroke weight applies to stroked vector paths only.\n',
      );
      if (!current()) return;
      download('Lukis-assets-' + items.length + '.zip', zip(files), 'application/zip');
      closeDialog();
      toast(files.length + ' files exported');
    } catch (e) {
      status.textContent = e.message;
    } finally {
      busy = false;
      submit.disabled = false;
      settings.querySelectorAll('input,select').forEach((el) => (el.disabled = false));
    }
  };
  prepare();
}

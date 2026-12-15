// Approximate viewing conditions. All rendering and compression happen on device.
async function simulationMenu() {
  const scene = design();
  const modes = [
    ['feed', 'Instagram feed'],
    ['story', 'Story overlays'],
    ['chat', 'WhatsApp compression'],
    ['notice', 'Phone notification'],
    ['print', 'Printed poster'],
    ['board', 'Outdoor billboard'],
    ['dim', 'Dim room'],
  ];
  dialog(
    'Real-world preview',
    '<div id="simulation"><div id="simStage" aria-label="Simulated viewing environment"></div>' +
      '<section id="simControls">' +
      opts('simMode', 'View as', modes, scene.size === 'story' ? 'story' : 'feed') +
      opts(
        'simVision',
        'Colour simulation',
        [
          ['natural', 'Original'],
          ['gray', 'Greyscale'],
          ['protan', 'Reduced red sensitivity'],
          ['deutan', 'Reduced green sensitivity'],
          ['tritan', 'Reduced blue sensitivity'],
        ],
        'natural',
      ) +
      '<div id="simSpecific"></div><div id="simResults" role="status"></div>' +
      '<p class="ex-hint">Approximate viewing conditions. Your design and exports stay unchanged.</p>' +
      button('simInspect', 'Inspect this design', 'checkScan') +
      '</section></div>',
  );
  const panel = $('simulation'),
    stage = $('simStage'),
    output = $('simResults');
  const original = render(scene);
  const image = new Image();
  image.src = thumbSvg(original);
  let run = 0;
  const size = SIZES[scene.size];
  const modesInfo = {
    feed: 'A centred feed crop with a maximum portrait ratio of 4:5.',
    story: 'A 9:16 centre crop. Top and bottom controls can hide copy.',
    chat: 'Simulated JPEG. The actual messaging app can compress differently.',
    notice: 'Square thumbnail in a notification at a glance.',
    print: 'Paper proportions with a 10 mm margin. A screen preview cannot predict ink colour.',
    board: '6 × 3 m sign at an estimated viewing distance. A centred crop fills the frame.',
    dim: 'Low screen brightness against a dark background.',
  };
  function extra() {
    const mode = $('simMode').value,
      specific = $('simSpecific');
    specific.innerHTML =
      mode === 'chat'
        ? opts(
            'simQuality',
            'JPEG detail',
            [
              ['35', 'Low · 480 px'],
              ['58', 'Medium · 720 px'],
              ['82', 'High · 1080 px'],
            ],
            '58',
          )
        : mode === 'print'
          ? opts(
              'simPaper',
              'Sheet',
              [
                ['a4', 'A4 · 210 × 297 mm'],
                ['a3', 'A3 · 297 × 420 mm'],
              ],
              'a4',
            )
          : mode === 'board'
            ? opts(
                'simDistance',
                'Viewing distance',
                [
                  ['10', '10 m'],
                  ['30', '30 m'],
                  ['60', '60 m'],
                ],
                '30',
              )
            : '';
    specific.onchange = drawPreview;
    drawPreview();
  }
  async function drawPreview() {
    const ticket = ++run;
    const mode = $('simMode').value,
      vision = $('simVision').value;
    try {
      await image.decode();
      if (!panel.isConnected || ticket !== run) return;
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d');
      const quality = Number($('simQuality')?.value || 82);
      const w = mode === 'chat' ? { 35: 480, 58: 720, 82: 1080 }[quality] : 1080;
      const h = Math.round((w / 1080) * size);
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(image, 0, 0, w, h);
      if (vision !== 'natural') {
        // Simple channel mixes for a visual comparison, not a diagnostic model.
        const matrix = {
          gray: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
          protan: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
          deutan: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
          tritan: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
        }[vision];
        const pix = ctx.getImageData(0, 0, w, h);
        for (let i = 0; i < pix.data.length; i += 4) {
          const r = pix.data[i],
            g = pix.data[i + 1],
            b = pix.data[i + 2];
          for (let j = 0; j < 3; j++)
            pix.data[i + j] = r * matrix[3 * j] + g * matrix[3 * j + 1] + b * matrix[3 * j + 2];
        }
        ctx.putImageData(pix, 0, 0);
      }
      const source =
        mode === 'chat' ? canvas.toDataURL('image/jpeg', quality / 100) : canvas.toDataURL();
      canvas.width = canvas.height = 0;
      const art = '<img id="simImage" alt="Design preview" src="' + source + '">';
      const title = esc(doc.name);
      stage.dataset.mode = mode;
      let ratio = 1080 / size,
        display = 300;
      if (mode === 'feed') {
        ratio = Math.max(0.8, ratio);
        stage.innerHTML =
          '<div class="simFeed"><div><i></i><b>' +
          title +
          '</b>' +
          icon('dots') +
          '</div>' +
          art +
          '<div>' +
          icon('heart') +
          icon('plus') +
          icon('link') +
          '</div></div>';
      } else if (mode === 'story') {
        ratio = 9 / 16;
        stage.innerHTML =
          '<div class="simStory">' +
          art +
          '<div><span></span><b>' +
          title +
          '</b>' +
          icon('close') +
          '</div><footer><span>Send a message</span>' +
          icon('heart') +
          '</footer></div>';
      } else if (mode === 'chat') {
        stage.innerHTML =
          '<div class="simChat">' + art + '<div>09:41 ' + icon('check') + '</div></div>';
      } else if (mode === 'notice') {
        ratio = 1;
        stage.innerHTML =
          '<div class="simNotice"><div><small>Messages · now</small><b>' +
          title +
          '</b><span>Shared a photo</span></div>' +
          art +
          '</div>';
      } else if (mode === 'board') {
        const distance = Number($('simDistance').value);
        stage.innerHTML =
          '<div class="simSign" style="width:' +
          Math.min(92, 920 / distance) +
          '%">' +
          art +
          '</div>';
        ratio = 2;
      } else if (mode === 'print') {
        const a3 = $('simPaper').value === 'a3';
        stage.innerHTML =
          '<div class="simPaper" style="padding:' + (a3 ? '3.37' : '4.76') + '%">' + art + '</div>';
      } else stage.innerHTML = art;
      const el = $('simImage');
      if (mode === 'feed') el.style.aspectRatio = String(ratio);
      await el.decode();
      if (!panel.isConnected || ticket !== run) return;
      display = el.getBoundingClientRect().width;
      if (mode === 'print') display = Math.min(display, el.getBoundingClientRect().height * ratio);
      const cropH = Math.min(size, 1080 / ratio),
        cropW = Math.min(1080, size * ratio);
      const marginX = (1080 - cropW) / 2,
        marginY = (size - cropH) / 2 + (mode === 'story' ? cropH * 0.14 : 0);
      const visibleText = scene.layers.filter(
        (l) => !l.hidden && ['text', 'button'].includes(l.kind),
      );
      const covered = [],
        small = [];
      for (const l of visibleText) {
        const b = bounds(l);
        if (
          b.x < marginX - 0.01 ||
          b.y < marginY - 0.01 ||
          b.x + b.w > 1080 - marginX + 0.01 ||
          b.y + b.h > size - marginY + 0.01
        )
          covered.push(label(l));
        if ((l.px * display) / cropW < 10) small.push(label(l));
      }
      const lines = [];
      if (covered.length) lines.push('Crop or overlay risk · ' + covered.join(', '));
      if (small.length) lines.push('Small at this size · ' + small.join(', '));
      if (original.includes('data-overflow="true"')) lines.push('Text may exceed its frame.');
      if (!lines.length) lines.push('No obvious text clipping at this size.');
      output.innerHTML =
        '<p>' + modesInfo[mode] + '</p>' + lines.map((t) => '<div>' + esc(t) + '</div>').join('');
    } catch (e) {
      if (ticket === run) output.textContent = 'Unable to preview the design. ' + e.message;
    }
  }
  $('simMode').onchange = extra;
  $('simVision').onchange = drawPreview;
  act('simInspect', () => inspectMenu('one'));
  extra();
}

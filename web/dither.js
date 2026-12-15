// A preview is a temporary scene. Only Apply and Remove enter project history.
const ditherModes = { colour: 'Colour', mono: 'Mono', duotone: 'Duotone' };
function ditherLabel(d) {
  if (!d) return 'Off';
  const inks = d.mode === 'duotone' ? ' · ' + d.ink + ' / ' + d.paper : '';
  return ditherModes[d.mode] + ' · ' + d.cell + ' px · ' + d.amount + '%' + inks;
}

function ditherButton(d) {
  const status = d ? ditherModes[d.mode] + ' · ' + d.amount + '%' : 'Off';
  return (
    '<button id="artworkDither" type="button" class="border" aria-haspopup="dialog">' +
    icon('dither') +
    'Dither<small>' +
    esc(status) +
    '</small>' +
    icon('next') +
    '</button>'
  );
}

// The same miniature landscape in three print styles. The large preview
// below always uses the actual page and the export renderer.
function ditherSample(mode, ink, paper) {
  const colour = mode === 'colour';
  const dark = colour ? '#153D3A' : mode === 'mono' ? '#141414' : ink;
  const light = colour ? '#FFDF90' : mode === 'mono' ? '#FFFFFF' : paper;
  const sky = colour ? '#FF7958' : dark;
  const tile = 'lkSample' + mode;
  return `<svg viewBox="0 0 80 40" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs><pattern id="${tile}" width="4" height="4" patternUnits="userSpaceOnUse">
      <path fill="${sky}" d="M0 0h2v2H0zM2 2h2v2H2z"/>
    </pattern></defs>
    <rect width="80" height="40" fill="${light}"/>
    <rect width="80" height="40" fill="url(#${tile})"/>
    <circle cx="49" cy="17" r="11" fill="${light}"/>
    <path fill="${sky}" d="M0 27 16 13 38 34 64 18 80 30V40H0Z"/>
    <path fill="${dark}" d="M0 34 20 23 37 32 68 16 80 23V40H0Z"/>
  </svg>`;
}

function showDither() {
  const original = structuredClone(design());
  const id = key();
  const settings = original.dither ?? {
    mode: 'colour',
    cell: 6,
    amount: 70,
    ink: '#10372e',
    paper: '#ffdb8f',
  };
  const choices = Object.entries(ditherModes)
    .map(
      ([mode, title]) =>
        `<label><input type="radio" name="ditherMode" value="${mode}" ${mode === settings.mode ? 'checked' : ''}>
      ${ditherSample(mode, settings.ink, settings.paper)}<span>${title}${icon('check')}</span></label>`,
    )
    .join('');
  const range = (name, title, min, max, value) =>
    `<div class="ditherRange"><label for="${name}">${title}</label>
      <output for="${name}" id="${name}Value"></output>
      <input type="range" id="${name}" min="${min}" max="${max}" value="${value}"></div>`;
  dialog(
    'Dither',
    `
    <div id="ditherLayout">
      <div id="ditherStage"><canvas id="ditherPreview" role="img" aria-label="Dither preview" width="1080" height="${SIZES[original.size]}"></canvas></div>
      <div id="ditherOptions">
        <h3>Print style</h3>
        <div id="ditherModes" class="colourChoices" role="radiogroup" aria-label="Print style">${choices}</div>
        <div id="ditherInks" hidden>
          <label>Ink<input id="ditherInk" type="color" value="${settings.ink}"></label>
          <label>Paper<input id="ditherPaper" type="color" value="${settings.paper}"></label>
        </div>
        ${range('ditherCell', 'Pixel size', 2, 16, settings.cell)}
        ${range('ditherAmount', 'Strength', 1, 100, settings.amount)}
        <p>Applies to this design and its exports. Your layers stay editable.</p>
      </div>
    </div>
    <div class="ditherFooter">
      ${button('compareDither', 'Original', 'eye', '')}
      ${original.dither ? button('removeDither', 'Remove', '', '') : ''}
      ${button('cancelDither', 'Cancel')}
      ${button('applyDither', 'Apply', '', 'primary')}
    </div>`,
  );
  const preview = $('ditherPreview');
  const compare = $('compareDither');
  const checked = () => $('ditherModes').querySelector(':checked');
  const cell = $('ditherCell');
  const amount = $('ditherAmount');
  let next,
    comparing = false,
    frame = 0,
    generation = 0;
  function update(showOriginal = false) {
    comparing = showOriginal;
    next = {
      mode: checked().value,
      cell: cell.valueAsNumber,
      amount: amount.valueAsNumber,
      ink: $('ditherInk').value,
      paper: $('ditherPaper').value,
    };
    $('ditherInks').hidden = next.mode !== 'duotone';
    $('ditherCellValue').textContent = next.cell + ' px';
    $('ditherAmountValue').textContent = next.amount + '%';
    cell.setAttribute('aria-valuetext', next.cell + ' pixels');
    amount.setAttribute('aria-valuetext', next.amount + '%');
    compare.innerHTML = icon('eye') + (comparing ? 'Preview' : 'Original');
    compare.setAttribute('aria-pressed', String(comparing));
    $('applyDither').disabled = comparing || versionEqual(original.dither, next);
    // Rasterise at 1x before reducing to the dialog size. Sampling the Bayer
    // tile directly at thumbnail size would change its coverage as we resize.
    const request = ++generation;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(async () => {
      const current = () => request === generation && preview.isConnected && $('modal').open;
      if (!current()) return;
      const image = new Image();
      try {
        image.src = thumbSvg(render({ ...original, dither: comparing ? undefined : next }));
        await image.decode();
        if (!current()) return;
        preview.setAttribute(
          'aria-label',
          comparing ? 'Original without dither' : ditherLabel(next) + ' preview',
        );
        preview.getContext('2d').drawImage(image, 0, 0);
      } catch {
        if (current()) error('Could not preview this design. Close Dither and try again.');
      }
    });
  }
  function commit(effect) {
    if (key() !== id || !versionEqual(design(), original)) {
      error('The design changed. Reopen Dither to preview the latest version.');
      return;
    }
    closeDialog();
    changeLayer((_, scene) => {
      if (effect) scene.dither = effect;
      else delete scene.dither;
    });
    if (narrow()) {
      side();
      $('openRight').focus({ preventScroll: true });
    } else $('artworkDither')?.focus({ preventScroll: true });
  }
  $('ditherOptions').oninput = (event) => {
    update();
    if (event.target.type === 'color') {
      const sample = $('ditherModes').querySelector('label:last-child > svg');
      sample.outerHTML = ditherSample('duotone', next.ink, next.paper);
    }
  };
  $('ditherModes').onclick = (event) => {
    if (comparing && event.target.matches('input:checked')) update();
  };
  act('compareDither', () => update(!comparing));
  act('cancelDither', closeDialog);
  if (original.dither) act('removeDither', () => commit(null));
  act('applyDither', () => commit(next));
  update();
  checked().focus({ preventScroll: true });
}

// Plan a batch before allocating image buffers. Use the same names for preview
// and download, even when two original files differed only by case or extension.
const outputTypes = {
  png: ['PNG', 'image/png'],
  svg: ['SVG', 'image/svg+xml'],
  jpg: ['JPG', 'image/jpeg'],
  webp: ['WebP', 'image/webp'],
  pdf: ['PDF', 'application/pdf'],
  json: ['JSON', 'application/json'],
};
function outputStem(input) {
  const clean = String(input)
    .normalize('NFC')
    .replace(/[\x00-\x1f\x7f-\x9f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s]+$/g, '');
  // At most 180 UTF-8 bytes, leaving room for suffixes on common filesystems.
  const stem =
    Array.from(clean)
      .slice(0, 100)
      .join('')
      .replace(/[\s.]+$/g, '') || 'Design';
  let head = stem;
  while (enc.encode(head).length > 180) head = Array.from(head).slice(0, -1).join('');
  return /^(con|aux|prn|nul|com\d|lpt\d)(\.|$)/i.test(head) ? '_' + head : head;
}
function exportNames(items, pattern) {
  const used = new Set(),
    next = new Map();
  const custom = pattern.trim().replace(/\.(png|svg|jpg|jpeg|webp|pdf|json|zip)$/i, '');
  return items.map(({ b, layer }, index) => {
    const name = layer ? label(layer) : b.p.independent ? b.p.name_en : b.id;
    const values = {
      name,
      n: String(index + 1).padStart(2, '0'),
      lang: b.lang,
      size: b.size,
      sku: b.p.sku,
    };
    const base = outputStem(
      custom ? custom.replace(/\{(name|n|lang|size|sku)\}/g, (_, k) => values[k]) : name,
    );
    const id = base.toLowerCase();
    let stem = base,
      n = next.get(id) || 2;
    while (used.has(stem.toLowerCase())) stem = base + '-' + n++;
    next.set(id, n);
    used.add(stem.toLowerCase());
    return stem;
  });
}
function exportChoices() {
  const current = board();
  const visible = design()
    .layers.filter((l) => !l.hidden)
    .map((layer) => ({ b: current, layer }));
  const picked = visible.filter(({ layer }) => selection.has(layer.id));
  const campaign = doc.products.flatMap((p) =>
    langs.flatMap((l) => Object.keys(SIZES).map((z) => ({ b: boardMap.get(key(p, l, z)) }))),
  );
  const changes = new Set(doc.csvChanges || []);
  const extra = (doc.boards || []).map((p) => ({ b: boardMap.get(key(p, p.lang, p.size)) }));
  const choices = {
    one: ['Current design', [{ b: current }]],
    layers: ['Selected layers', picked],
    visible: ['All visible layers', visible],
    six: ['This product', standalone() ? [] : campaign.filter(({ b }) => b.p.sku === sku)],
    boards: ['Extra artboards', extra],
    all: ['All products', campaign],
    changes: ['Last import', campaign.filter(({ b }) => changes.has(b.id))],
  };
  return Object.fromEntries(Object.entries(choices).filter(([, [, list]]) => list.length));
}
function exportInspected(ids) {
  const boards = [...new Set(ids)].filter((id) => boardMap.has(id) && doc.approved[id]);
  if (!boards.length) return error('Approve at least one design first.');
  exportMenu('inspected', boards);
}
let exportRunning = false;
function exportMenu(requested, ids) {
  if (exportRunning) {
    toast('An export is already in progress.');
    return false;
  }
  const choices = exportChoices();
  if (requested === 'inspected')
    choices.inspected = ['Approved selection', ids.map((id) => ({ b: boardMap.get(id) }))];
  const initial =
    requested === 'inspected'
      ? 'inspected'
      : choices.layers && (requested === 'layers' || choices.layers[1].length > 1)
        ? 'layers'
        : 'one';
  const scopes = Object.entries(choices).map(([id, [text, list]]) => {
    if (list[0].layer) return [id, text + ' (' + list.length + ')'];
    return [
      id,
      text + (id === 'one' ? '' : ' · ' + list.length + (list.length === 1 ? ' design' : ' designs')),
    ];
  });
  const formats = Object.entries(outputTypes)
    .map(
      ([id, [text]]) =>
        '<label><input type="checkbox" name="format" value="' +
        id +
        '" id="out-' +
        id +
        '"' +
        (id === 'png' ? ' checked' : '') +
        '><span>' +
        text +
        '</span></label>',
    )
    .join('');
  const scales = [1, 2, 4]
    .map(
      (n) =>
        '<label><input type="radio" name="density" value="' +
        n +
        '"' +
        (n === 1 ? ' checked' : '') +
        '><span>' +
        n +
        '×</span></label>',
    )
    .join('');
  dialog(
    'Export files',
    '<form id="exportForm">' +
      '<fieldset id="exportFields">' +
      opts('scope', 'Export from', scopes, initial) +
      '<fieldset class="ex-options" id="outTypes"><legend>File types</legend>' +
      formats +
      '</fieldset>' +
      '<div class="ex-settings">' +
      '<fieldset class="ex-options" id="outSize"><legend>Resolution</legend>' +
      scales +
      '</fieldset>' +
      '<label id="outAlpha"><input type="checkbox" id="transparent"><span id="alphaText">Transparent background</span></label>' +
      '</div>' +
      '<div id="outNotes" class="ex-hint"></div>' +
      '<div class="ex-name"><label for="outName">File name</label>' +
      '<input type="text" id="outName" maxlength="100" autocomplete="off" spellcheck="false" aria-describedby="outPattern">' +
      '<div id="outPattern" class="ex-hint">Use {name} for the original name or {n} for a number.</div></div>' +
      advancedExportFields() +
      '<button type="button" id="exportCheck" hidden></button>' +
      '</fieldset>' +
      '<div class="ex-receipt"><div id="outPreview" aria-hidden="true"></div>' +
      '<div class="ex-totals" role="status"><strong id="outCount"></strong><small id="outExample"></small></div>' +
      '</div>' +
      '<div id="outError" class="alert" role="alert" hidden></div>' +
      '<div id="outProgress" hidden><progress id="progress" aria-label="Files prepared"></progress>' +
      '<span id="outStatus" hidden></span>' +
      '<button type="button" id="outBackground" class="border">Keep editing</button>' +
      '<button type="button" id="outCancel" class="border">Cancel</button></div>' +
      '<button type="submit" id="go" class="primary"></button>' +
      '</form>',
  );
  const form = $('exportForm'),
    fields = $('exportFields'),
    submit = $('go'),
    scope = $('scope'),
    transparent = $('transparent'),
    filename = $('outName'),
    warning = $('outError'),
    progress = $('progress'),
    counter = $('outCount'),
    example = $('outExample');
  let previousScope, lastPreview;
  const items = () => choices[scope.value][1];
  const types = () =>
    [...form.querySelectorAll('[name="format"]:checked')].map((input) => input.value);
  const scale = () => Number(form.elements.density.value);
  const hasAlpha = () => !transparent.disabled && transparent.checked;
  function inform(message) {
    warning.textContent = message;
    warning.hidden = !message;
  }
  function preview(list, alpha) {
    const hasClearPixels = alpha && types().some((t) => ['png', 'webp', 'svg'].includes(t));
    const cacheKey = scope.value + '/' + alpha + '/' + hasClearPixels;
    if (lastPreview === cacheKey) return;
    lastPreview = cacheKey;
    const tray = $('outPreview');
    tray.replaceChildren();
    tray.classList.toggle('alpha', hasClearPixels);
    const frames = list.slice(0, 3);
    for (const { b, layer } of frames) {
      const img = new Image();
      img.alt = '';
      try {
        const frame = exportFrame(design(b.p, b.lang, b.size), layer, alpha);
        img.src = thumbSvg(frame.svg);
      } catch {
        // Even a page with overflowing text can be saved as editable JSON.
        img.src = mini(b);
      }
      tray.append(img);
    }
  }
  function update() {
    const list = items(),
      first = list[0],
      pick = !!first.layer;
    const formats = types(),
      count = list.length * formats.length;
    if (previousScope !== scope.value) {
      transparent.checked = pick;
      previousScope = scope.value;
    }
    const sized = formats.some((t) => ['png', 'jpg', 'webp', 'pdf'].includes(t));
    const alpha = formats.some((t) => ['png', 'webp', 'svg'].includes(t));
    $('outSize').disabled = !sized;
    transparent.disabled = !(alpha || sized);
    $('alphaText').textContent = !alpha && sized ? 'White background' : 'Transparent background';
    $('outAlpha').classList.toggle('inactive', transparent.disabled);
    const notes = [];
    if (pick && design().dither) notes.push('Export the full design to include Dither.');
    if (formats.includes('pdf')) notes.push('PDF saves one flattened page per file.');
    if (alpha && (formats.includes('jpg') || formats.includes('pdf')) && hasAlpha())
      notes.push('JPG and PDF use white behind transparent areas.');
    if (formats.includes('svg') && !sized)
      notes.push('SVG scales to any size. Photos stay raster images.');
    if (formats.includes('json'))
      notes.push('Editable JSON keeps the original page settings and photo data.');
    $('outNotes').textContent = notes.join(' ');
    filename.placeholder = pick
      ? 'Layer name'
      : first.b.p.independent
        ? 'Artboard name'
        : 'Product code, language and size';
    preview(list, hasAlpha());
    exportOptions.refresh(list, formats);
    let dimensions = '';
    if (list.length === 1 && sized) {
      const box = pick ? bounds(first.layer) : { w: 1080, h: first.b.h };
      dimensions =
        ' · ' + Math.ceil(box.w - 1e-8) * scale() + ' × ' + Math.ceil(box.h - 1e-8) * scale() + ' px';
    }
    counter.textContent = count
      ? count + (count === 1 ? ' file' : ' files in one ZIP') + dimensions
      : 'Choose at least one file type';
    const firstName = exportNames([first], filename.value)[0];
    example.textContent = count
      ? firstName + '.' + formats[0] + (count > 1 ? '  + ' + (count - 1) + ' more' : '')
      : '';
    example.title = example.textContent;
    submit.disabled = !count;
    submit.innerHTML =
      icon('download') +
      (count > 1 ? 'Download ZIP' : count ? 'Download ' + outputTypes[formats[0]][0] : 'Download');
    inform('');
  }
  const exportOptions = wireExportExtras(form, choices, update);
  fields.oninput = update;
  // Some embedded WebViews fire change without input for select controls.
  scope.onchange = update;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (exportRunning || fields.disabled || !types().length) return;
    const list = items(),
      formats = types(),
      pattern = filename.value,
      names = exportNames(list, pattern),
      total = formats.length * list.length;
    const plan = {
      items: list.map(({ b, layer }, i) => ({
        name: names[i], product: b.p, lang: b.lang, size: b.size,
        scene: doc.scenes[b.id], layer,
      })),
      formats,
      density: scale(),
      alpha: hasAlpha(),
      editableImage: $('withRecovery').checked,
    };
    const controller = new AbortController(),
      modal = $('modal'),
      bar = $('outProgress'),
      status = $('outStatus'),
      minimize = $('outBackground'),
      cancel = $('outCancel');
    let background = false;
    const open = () => form.isConnected && modal.open;
    const checkDialog = () => {
      if (!background && !open()) controller.abort();
    };
    modal.addEventListener('close', checkDialog);
    cancel.onclick = () => controller.abort();
    minimize.hidden = total === 1;
    minimize.onclick = () => {
      background = true;
      minimize.hidden = true;
      status.hidden = false;
      document.body.append(bar);
      closeDialog();
      form.remove();
    };
    exportRunning = true;
    fields.disabled = true;
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    progress.max = total;
    progress.value = 0;
    bar.hidden = false;
    status.textContent = 'Exporting 0 / ' + total;
    busyText(submit, 'Preparing ' + total + (total === 1 ? ' file' : ' files'));
    cancel.focus({ preventScroll: true });
    inform('');
    submit.scrollIntoView({ block: 'nearest' });
    function report(count) {
      checkDialog();
      progress.value = count;
      status.textContent = 'Exporting ' + count + ' / ' + total;
      if (!background) busyText(submit, 'Preparing ' + count + ' of ' + total);
    }
    try {
      const output = await prepareExport(plan, report, controller.signal);
      if (controller.signal.aborted || (!background && !open())) return;
      if (total === 1)
        download(names[0] + '.' + formats[0], output, outputTypes[formats[0]][1]);
      else {
        const suffix = formats.length === 1 ? formats[0] : 'files';
        const stem = pattern.trim()
          ? outputStem(
              pattern
                .trim()
                .replace(/\.(png|svg|jpg|jpeg|webp|pdf|json|zip)$/i, '')
                .replace(/\{(name|n|lang|size|sku)\}/g, '')
                .replace(/[-_. /\\]+$/, '') || 'Lukis',
            )
          : 'Lukis';
        download(stem + '-' + total + '-' + suffix + '.zip', output, 'application/zip');
      }
      if (!background) closeDialog();
      toast(total === 1 ? 'File exported' : total + ' files exported');
    } catch (err) {
      if (background) toast(err.message);
      else if (open()) inform(err.message);
    } finally {
      exportRunning = false;
      modal.removeEventListener('close', checkDialog);
      const cancelled = controller.signal.aborted;
      if (background) {
        bar.remove();
        if (cancelled) toast('Export cancelled. No files downloaded.');
      } else if (open()) {
        fields.disabled = false;
        bar.hidden = true;
        submit.removeAttribute('aria-busy');
        const message = warning.textContent;
        update();
        inform(cancelled ? 'Export cancelled. No files downloaded.' : message);
        submit.focus();
      }
    }
  };
  update();
  scope.focus({ preventScroll: true });
  return true;
}

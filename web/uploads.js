// Only the validated parser handles SVG. Raster uploads keep the photo editor's
// normalised PNG copy. Nothing is inserted until the batch is ready to undo.
async function readArtwork(file) {
  if (!file.size) throw Error('The file is empty.');
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    if (file.size > 2 * 1024 * 1024) throw Error('Simplify this SVG to 2 MB or less.');
    return { kind: 'vector', ...parseVector(await file.text()) };
  }
  if (file.size > 60 * 1024 * 1024) throw Error('Choose a file up to 60 MB.');
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
    (file.type || !/\.(png|jpe?g|webp)$/i.test(file.name))
  )
    throw Error('Use an SVG, PNG, JPG or WebP file.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw Error('The browser could not open this image. Try saving it as a PNG.');
  }
  try {
    const { width, height } = bitmap;
    return {
      kind: 'image',
      width,
      height,
      text: flatten(bitmap, width, height),
      fill: design().accent,
    };
  } finally {
    bitmap.close();
  }
}

function artworkName(file) {
  const stem = file.name
    .replace(/\.(svg|png|jpe?g|webp)$/i, '')
    .replace(/[\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();
  return Array.from(stem).slice(0, 100).join('') || 'Artwork';
}

function placeArtwork(items, point, replace) {
  // Make square cells as large as the artboard allows. Centre each partial row.
  const count = items.length,
    height = SIZES[size];
  let columns = 1,
    cell = 0;
  for (let n = 1; n <= count; n++) {
    const fit = Math.min(1000 / n, (height - 80) / Math.ceil(count / n));
    if (fit > cell) {
      columns = n;
      cell = fit;
    }
  }
  const rows = Math.ceil(count / columns);
  // Spread empty cells across the bottom rows so a single icon is never
  // stranded when there are enough items to balance the last few rows.
  const short = Math.floor(count / rows),
    fullRows = count % rows;
  const fullCount = fullRows * (short + 1);
  return items.map((item, i) => {
    const { width, height: originalHeight, ...art } = item;
    const maxWidth = replace ? replace.w : count > 1 ? cell * 0.88 : 660;
    const maxHeight = replace ? 4320 : count > 1 ? cell * 0.88 : 750;
    const scale = Math.min(maxWidth / width, maxHeight / originalHeight);
    const w = Math.max(1, width * scale),
      h = Math.max(1, originalHeight * scale);
    const rowLength = i < fullCount ? short + 1 : short;
    const index = i < fullCount ? i : i - fullCount;
    const row = (i < fullCount ? 0 : fullRows) + Math.floor(index / rowLength);
    const xy = replace
      ? { x: replace.x + (replace.w - w) / 2, y: replace.y + (replace.h - h) / 2 }
      : count === 1
        ? dropLocation(w, h, point)
        : {
            x: (1080 - rowLength * cell - w) / 2 + ((index % rowLength) + 0.5) * cell,
            y: (height - rows * cell - h) / 2 + (row + 0.5) * cell,
          };
    return {
      ...art,
      ...xy,
      w,
      h,
      id: replace?.id || uid(),
      ...(replace?.layerGroup ? { layerGroup: { ...replace.layerGroup } } : {}),
      align: 'center',
      font: 'poster',
      px: 102,
      hidden: replace?.hidden || false,
      opacity: replace?.opacity ?? 100,
      rotation: replace?.rotation || 0,
    };
  });
}

function selectArtwork(items) {
  selection = new Set(items.map((a) => a.id));
  selected = items.at(-1).id;
  tab = 'design';
}

function artworkReport(added, issues) {
  const title = added
    ? 'Added ' + added + ' of ' + (added + issues.length) + ' files'
    : 'Could not add artwork';
  dialog(
    title,
    '<div id="importFailures" role="alert"><p>Skipped ' +
      issues.length +
      (issues.length === 1 ? ' file' : ' files') +
      '</p><ul>' +
      issues
        .slice(0, 100)
        .map(([name, message]) => '<li><b>' + esc(name) + '</b><p>' + esc(message) + '</p></li>')
        .join('') +
      '</ul>' +
      (issues.length > 100 ? '<p>Showing the first 100 skipped files.</p>' : '') +
      '</div>' +
      button('okay', added ? 'Continue editing' : 'Go back', '', 'primary'),
  );
  act('okay', closeDialog);
}

let importingArtwork = false;
async function importArtwork(files, point, replace) {
  if (!files.length || importingArtwork || $('modal').open) return;
  const target = key(),
    project = doc,
    items = [],
    issues = [];
  const slots = replace ? 1 : 100 - design().layers.length;
  if (slots < 1)
    return error('This design already has 100 layers. Remove a layer or create a new artboard.');
  importingArtwork = true;
  const upload = $('photo');
  upload.setAttribute('aria-busy', 'true');
  upload.disabled = true;
  // A quick upload never flashes a modal. Longer operations can be cancelled.
  let progress;
  const showProgress = setTimeout(() => {
    if ($('modal').open) return;
    dialog(
      'Preparing artwork',
      '<p role="status" id="artworkStatus"></p><progress aria-label="Files processed" id="artworkProgress"></progress>' +
        button('cancelUpload', 'Cancel'),
    );
    progress = $('artworkProgress');
    progress.max = files.length;
    progress.value = items.length + issues.length;
    busyText(
      $('artworkStatus'),
      'Preparing ' + files.length + (files.length === 1 ? ' file' : ' files'),
    );
    act('cancelUpload', closeDialog);
  }, 220);
  const current = () => (progress ? progress.isConnected && $('modal').open : !$('modal').open);
  try {
    let bytes = enc.encode(JSON.stringify(doc)).length;
    if (replace) bytes -= enc.encode(JSON.stringify(replace)).length;
    for (const file of files) {
      if (!current()) return;
      if (items.length >= slots) {
        issues.push([file.name, 'This design reached 100 layers. Use a second artboard.']);
        continue;
      }
      try {
        const artwork = await readArtwork(file);
        if (![artwork.width, artwork.height].every((n) => Number.isFinite(n) && n > 0))
          throw Error('The artwork needs a positive width and height.');
        const item = { ...artwork, label: artworkName(file) };
        const amount = enc.encode(JSON.stringify(item)).length + 320;
        if (bytes + amount > 60 * 1024 * 1024 - 512)
          throw Error('This would exceed the 60 MB project limit. Use a smaller file.');
        items.push(item);
        bytes += amount;
      } catch (e) {
        issues.push([file.name, e.message || 'Could not read the artwork.']);
      }
      if (progress && current()) {
        progress.value = items.length + issues.length;
        busyText($('artworkStatus'), progress.value + ' of ' + files.length + ' files processed');
      }
      if ((items.length + issues.length) % 5 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    if (!current()) return;
    if (progress) closeDialog();
    if (project !== doc || target !== key() || (replace && replace !== layer()))
      throw Error('The active artwork changed. Choose your files again.');
    if (items.length) {
      const added = placeArtwork(items, point, replace);
      tool('select');
      changeLayer((a, scene) => {
        if (replace) scene.layers.splice(scene.layers.indexOf(a), 1, ...added);
        else scene.layers.push(...added);
        selectArtwork(added);
      });
      if ($('modal').open) return; // The editor rolled back and is showing an error.
      side();
      if (!issues.length && !$('status').classList.contains('unsaved'))
        toast(
          replace
            ? 'Artwork replaced'
            : added.length === 1
              ? 'Artwork added'
              : added.length + ' layers added and selected',
        );
    }
    if (issues.length) artworkReport(items.length, issues);
  } catch (e) {
    error(e);
  } finally {
    clearTimeout(showProgress);
    importingArtwork = false;
    upload.removeAttribute('aria-busy');
    upload.disabled = false;
  }
}

// Keep even unusually large palettes navigable without creating thousands of
// input controls. One colour edit replaces matching fills and strokes together.
let vectorPage = { id: '', first: 0 };
function vectorPanel(l) {
  const colors = vectorColors(l),
    count = vectorPartCount(l);
  if (l.id !== vectorPage.id || vectorPage.first >= colors.length) vectorPage = { id: l.id, first: 0 };
  const first = vectorPage.first;
  const capacity = 101 - design().layers.length;
  const blocked = count > capacity;
  return (
    '<div class="row"><h3>SVG colours</h3><span class="sub">' +
    count +
    (count === 1 ? ' part' : ' parts') +
    '</span></div>' +
    '<div id="vectorSwatches">' +
    colors
      .slice(first, first + 12)
      .map((hex, i) => color('vectorColor' + i, 'SVG colour ' + (first + i + 1), hex))
      .join('') +
    '</div>' +
    (colors.length > 12
      ? '<div class="row vectorPager">' +
        toolButton('prevColors', 'leftedge', 'Previous colours') +
        '<span class="sub">' +
        (first + 1) +
        '–' +
        Math.min(first + 12, colors.length) +
        ' of ' +
        colors.length +
        '</span>' +
        toolButton('nextColors', 'rightedge', 'Next colours') +
        '</div>'
      : '') +
    '<div class="grid">' +
    button('ungroupVector', 'Ungroup', 'layers') +
    button('changePhoto', 'Replace', 'upload') +
    '</div>' +
    (count > 100
      ? '<p class="sub">Simplify the SVG to 100 parts or fewer to ungroup it.</p>'
      : blocked
        ? '<p class="sub">Only ' +
          capacity +
          ' of ' +
          count +
          ' parts fit here. Move the SVG to a new artboard to ungroup it.</p>'
        : count === 1
          ? '<p class="sub">This SVG is already a single part.</p>'
          : '')
  );
}
function wireVector(l) {
  const colors = vectorColors(l),
    first = vectorPage.first;
  colors.slice(first, first + 12).forEach((hex, i) => {
    const id = 'vectorColor' + i;
    $(id).dataset.vectorColor = hex;
    on(id, (value) => changeLayer((a) => recolorVector(a, hex, value)));
  });
  if ($('prevColors')) {
    $('prevColors').disabled = first === 0;
    $('nextColors').disabled = first + 12 >= colors.length;
    for (const [id, delta] of [
      ['prevColors', -12],
      ['nextColors', 12],
    ])
      act(id, () => {
        vectorPage.first += delta;
        panel();
        $('vectorColor0')?.focus();
      });
  }
  const count = vectorPartCount(l);
  $('ungroupVector').disabled = count <= 1 || count + design().layers.length > 101;
  act('ungroupVector', () => {
    changeLayer((a, scene) => {
      const parts = splitVector(a);
      if (parts.length < 2) throw Error('This SVG is already a single part.');
      scene.layers.splice(scene.layers.indexOf(a), 1, ...parts);
      selectArtwork(parts);
    });
  });
}

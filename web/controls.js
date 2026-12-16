// The same operations power a single selected layer and multi-selection.
function numeric(id, label, v, step = 1) {
  return field(id, label, v, 'number').replace(
    'type="number"',
    'type="number" step="' + step + '"',
  );
}
function toolButton(id, ic, title, pressed = false) {
  return (
    '<button id="' +
    id +
    '" type="button" aria-label="' +
    title +
    '" title="' +
    title +
    '" class="' +
    (pressed ? 'active' : '') +
    '">' +
    icon(ic) +
    '</button>'
  );
}
function typeUI(l) {
  const normal = ['poster', 'condensed'].includes(l.font);
  const weights = normal
    ? [400, 700]
    : l.font === 'serif'
      ? [400, 500, 600, 700, 800, 900]
      : Array.from({ length: l.font === 'mono' ? 8 : 10 }, (_, i) => (i + 1) * 100);
  if (l.weight && !weights.includes(l.weight)) weights.push(l.weight);
  const choices = [
    ['0', 'Auto'],
    ...weights.map((w) => [
      String(w),
      {
        400: 'Regular',
        500: 'Medium',
        600: 'Semibold',
        700: 'Bold',
        800: 'Extra bold',
        900: 'Black',
      }[w] || String(w),
    ]),
  ];
  return (
    '<div class="fontChoice">' +
    opts('font', 'Typeface', typefaces, l.font) +
    '<button id="browseFonts" type="button" aria-label="Preview fonts" title="Preview fonts" class="border">Aa</button></div>' +
    '<div class="grid">' +
    opts('weight', 'Weight', choices, String(l.weight || 0)) +
    numeric('px', 'Max size (px)', Math.round(l.px)) +
    '</div>' +
    '<div class="seg letters">' +
    '<button id="italic" aria-label="Italic" aria-pressed="' +
    !!l.italic +
    '" title="Italic" class="' +
    (l.italic ? 'active' : '') +
    '"><em>I</em></button>' +
    '<button id="underline" aria-label="Underline" aria-pressed="' +
    !!l.underline +
    '" title="Underline" class="' +
    (l.underline ? 'active' : '') +
    '"><u>U</u></button><i class="line"></i>' +
    ['left', 'center', 'right']
      .map((k) => toolButton('text-' + k, k, 'Align ' + k, l.align === k))
      .join('') +
    '</div>' +
    '<div class="grid">' +
    numeric('tracking', 'Tracking (px)', l.tracking || 0, 0.5) +
    numeric('leading', 'Line height', l.leading || '', 0.05).replace(
      'type="number"',
      'type="number" placeholder="Auto"',
    ) +
    '</div>'
  );
}
function wireType(l) {
  on('font', (v) => changeLayer((a) => setTypeface(a, v)));
  act('browseFonts', fontDialog);
  on('weight', (v) => changeLayer((a) => (a.weight = Number(v))));
  for (const [k, lo, hi] of [
    ['px', 12, 1600],
    ['tracking', -200, 500],
    ['leading', 0.4, 5],
  ])
    on(k, (v) =>
      changeLayer((a) => (a[k] = k === 'leading' && !Number(v) ? 0 : clamp(+v, lo, hi))),
    );
  for (const k of ['italic', 'underline']) act(k, () => changeLayer((a) => (a[k] = !a[k])));
  for (const k of ['left', 'center', 'right'])
    act('text-' + k, () => changeLayer((a) => (a.align = k)));
}
function alignUI() {
  return (
    '<div class="alignment"><h3>' +
    (selection.size > 1 ? 'Align selection' : 'Align to artboard') +
    '</h3><div class="seg">' +
    ['leftedge', 'middle', 'rightedge', 'topedge', 'centerline', 'botedge']
      .map((k, i) =>
        toolButton(
          'align' + i,
          k,
          [
            'Align left',
            'Centre horizontally',
            'Align right',
            'Align top',
            'Centre vertically',
            'Align bottom',
          ][i],
        ),
      )
      .join('') +
    '</div></div>'
  );
}
function wireAlign() {
  for (let i = 0; i < 6; i++) act('align' + i, () => alignSelection(i));
}
function extraUI(l) {
  let out = '';
  if (l.kind === 'icon')
    out += opts(
      'iconstyle',
      'Icon style',
      [
        ['regular', 'Line'],
        ['fill', 'Fill'],
        ['duotone', 'Duotone'],
      ],
      l.text.split('-').pop(),
    );
  if (l.kind === 'vector') out += vectorPanel(l);
  if (l.kind === 'image') {
    out +=
      button('editPhoto', 'Edit image', 'crop', 'primary') +
      button('cutPhoto', l.adjustments?.cutout ? 'Edit cutout' : 'Remove background', 'photo') +
      '<div class="grid">' +
      button('changePhoto', 'Replace', 'upload') +
      button('coverPage', 'Cover page', 'fit') +
      '</div>';
    const p = PHOTOS.find((p) => p.id === l.photoId);
    if (p) out += photoCredit(p);
  }
  if (['image', 'vector'].includes(l.kind))
    out += button('exportArtwork', 'Export layer', 'download');
  return (
    out +
    '<div class="grid">' +
    numeric('rotation', 'Rotation (°)', l.rotation || 0) +
    numeric('opacity', 'Opacity (%)', l.opacity ?? 100) +
    '</div>' +
    alignUI()
  );
}
function wireExtra(l) {
  wireAlign();
  on('rotation', (v) => changeLayer((a) => (a.rotation = +v % 360)));
  on('opacity', (v) => changeLayer((a) => (a.opacity = clamp(+v, 0, 100))));
  if (l.kind === 'icon')
    on('iconstyle', (v) =>
      changeLayer((a) => (a.text = a.text.slice(0, a.text.lastIndexOf('-') + 1) + v)),
    );
  if (['image', 'vector'].includes(l.kind)) {
    act('changePhoto', () => $('replaceImage').click());
    if (l.hidden) $('exportArtwork').hidden = true;
    else act('exportArtwork', () => exportMenu('layers'));
  }
  if (l.kind === 'vector') wireVector(l);
  if (l.kind === 'image') {
    act('editPhoto', () => openPhotoTools());
    act('cutPhoto', () => openPhotoTools(true));
    act('coverPage', () =>
      changeLayer((a, s) => {
        const scale = Math.max(1080 / a.w, SIZES[size] / a.h);
        a.w *= scale;
        a.h *= scale;
        a.cover = true;
        a.x = (1080 - a.w) / 2;
        a.y = (SIZES[size] - a.h) / 2;
        a.rotation = 0;
        s.layers.splice(s.layers.indexOf(a), 1);
        s.layers.unshift(a);
      }),
    );
  }
}
fileRead('replaceImage', (file) => importArtwork([file], undefined, layer()));
function multiPanel() {
  const layers = design().layers;
  const grouping = layerGroupAction(layers);
  const count = layers.filter((a) => selection.has(a.id) && !a.hidden).length;
  $('panel').innerHTML =
    '<div class="group"><div class="row"><h3>' +
    selection.size +
    ' layers</h3>' +
    button('done', 'Done', '', '') +
    '</div>' +
    (grouping ? button('groupLayers', grouping, 'layerFolder') : '') +
    (count
      ? button(
          'exportArtwork',
          count === 1 ? 'Export layer' : 'Export layers',
          'download',
          'primary',
        )
      : '') +
    (count < selection.size ? '<p class="sub">Hidden layers are excluded from export.</p>' : '') +
    alignUI() +
    (selection.size >= 3
      ? button('evenX', 'Space horizontally', 'middle') +
        button('evenY', 'Space vertically', 'centerline')
      : '') +
    button('duplicate', 'Duplicate', 'copy') +
    button('delete', 'Delete selection', 'trash', 'border danger') +
    '<p class="sub">Shift-click objects to add or remove them. Drag any selected object to move them together.</p></div>';
  wireAlign();
  act('done', () => pick());
  if (grouping) act('groupLayers', grouping === 'Ungroup' ? ungroupLayers : groupLayers);
  if (count) act('exportArtwork', () => exportMenu('layers'));
  act('duplicate', () => {
    copyLayers();
    pasteLayers();
  });
  act('delete', removeLayer);
  if (selection.size >= 3) {
    act('evenX', () => distribute('x'));
    act('evenY', () => distribute('y'));
  }
}

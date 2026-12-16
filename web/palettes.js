// These colours belong to the design. Keep their values independent of CSS,
// the chosen editor theme and the device's light/dark preference.
const artworkPalettes = [
  // Light stock, dark ink, accent, second spot colour, accent for small text, highlight.
  // The first three palettes specify their own light or dark background.
  // The others follow the tone of the original design.
  {
    name: 'Volt',
    dark: true,
    paper: '#CDFF24',
    ink: '#1532DB',
    accent: '#D6D0FF',
    spot: '#FF87BB',
    deep: '#0E052F',
    light: '#EEFFE4',
  },
  {
    name: 'Sorbet',
    dark: false,
    paper: '#FF92C5',
    ink: '#410B26',
    accent: '#FF5A19',
    spot: '#FFDA47',
    deep: '#800C45',
    light: '#FFF6D7',
  },
  {
    name: 'Ember',
    dark: true,
    paper: '#FF4694',
    ink: '#150F13',
    accent: '#FF692D',
    spot: '#FFCD70',
    deep: '#C22157',
    light: '#FFDFCF',
  },
  {
    name: 'Kaya',
    paper: '#FFE49A',
    ink: '#16382E',
    accent: '#F05B29',
    spot: '#269572',
    deep: '#972D16',
    light: '#FFF9DB',
  },
  {
    name: 'Bandung',
    paper: '#FFD4E2',
    ink: '#521931',
    accent: '#E62962',
    spot: '#FF932F',
    deep: '#A41048',
    light: '#FFFAE6',
  },
  {
    name: 'Limau',
    paper: '#D6F79C',
    ink: '#102F33',
    accent: '#048667',
    spot: '#FF6C32',
    deep: '#06574D',
    light: '#FEFFDC',
  },
  {
    name: 'Selat',
    paper: '#AFDFFF',
    ink: '#132759',
    accent: '#275CF0',
    spot: '#FF6546',
    deep: '#143EA3',
    light: '#FFF4D1',
  },
  {
    name: 'Orkid',
    paper: '#E9D5FF',
    ink: '#361654',
    accent: '#8442D7',
    spot: '#F85B91',
    deep: '#6921A4',
    light: '#FFF1C9',
  },
  {
    name: 'Senja',
    paper: '#FFB884',
    ink: '#421D32',
    accent: '#C12734',
    spot: '#6445C8',
    deep: '#8C1732',
    light: '#FFF3D9',
  },
];

function recolourScene(scene, palette) {
  const { paper, ink, accent, spot, deep, light } = palette;
  // The takeaway box has a fixed cream panel behind the text, regardless of
  // page colour. Its ink must stay dark even when the outer stock is dark.
  const carton = scene.layers.some((l) => l.kind === 'art' && l.text === 'carton');
  const dark =
    !carton &&
    (palette.dark ?? (inspectionRatio(scene.bg, '#FFFFFF') > inspectionRatio(scene.bg, '#000000')));
  // Cream button text needs a dark fill distinct from the dark page.
  const buttonInk = dark && palette.dark ? deep : ink;
  const bg = carton ? accent : dark ? ink : paper;
  const foreground = dark ? paper : ink;
  const editable = (l) => !l.locked && l.kind !== 'image' && l.kind !== 'vector';
  const fill = (l) => l.fill.toUpperCase();
  const layers = scene.layers.filter(editable);
  const text = layers.filter((l) => l.kind === 'text');
  const oldBg = scene.bg.toUpperCase();
  const oldAccent = scene.accent.toUpperCase();
  // A shared paint stays shared. In particular the cutouts in Stereo Nights
  // and the reverse type in Stride Club need to follow the page background.
  const colours = new Map([[oldBg, bg]]);
  const onType = text.some((l) => fill(l) === oldAccent);
  const displayAccent = onType ? (dark ? light : deep) : accent;
  if (oldAccent !== oldBg) colours.set(oldAccent, displayAccent);
  const primaryText = text.find((l) => !colours.has(fill(l)));
  if (primaryText) colours.set(fill(primaryText), foreground);
  // Keep secondary lettering legible and limit the swap to two additional
  // decorative paints. A complex custom illustration can have many more.
  for (const layer of text) {
    if (!colours.has(fill(layer))) colours.set(fill(layer), dark ? light : deep);
  }
  const extras = [spot, light];
  for (const layer of layers) {
    const source = fill(layer);
    if (colours.has(source)) continue;
    // Keep illustration outlines distinct from the reversed type on dark stock.
    if (layer.kind === 'art') colours.set(source, dark ? deep : ink);
    else if (layer.kind === 'button') colours.set(source, buttonInk);
    else if (![...colours.values()].includes(foreground)) colours.set(source, foreground);
    else if (extras.length) colours.set(source, extras.shift());
  }
  // Native illustrations share the scene accent. Freeze it when even one
  // illustration is locked, since changing it would also repaint that layer.
  const lockedArt = scene.layers.some((l) => l.locked && l.kind === 'art');
  return {
    ...scene,
    bg,
    accent: lockedArt ? scene.accent : displayAccent,
    layers: scene.layers.map((layer) => {
      if (!editable(layer)) return layer;
      let paint = colours.get(fill(layer)) || layer.fill;
      // The renderer uses fixed cream lettering and details for these layers.
      if (layer.kind === 'art' || layer.kind === 'button') {
        if (inspectionRatio(paint, '#FFF6DF') < 4.5) paint = buttonInk;
      }
      return { ...layer, fill: paint };
    }),
  };
}

function showArtworkPalettes() {
  const original = structuredClone(design());
  const originalId = key();
  const current = artworkPalettes.findIndex(
    (palette) =>
      [palette.ink, palette.paper, palette.accent].includes(original.bg) &&
      versionEqual(recolourScene(original, palette), original),
  );
  const options = artworkPalettes.map(
    ({ name, paper, ink, accent, spot, dark }, i) =>
      `<label>
      <input type="radio" name="palette" value="${i}" ${i === current ? 'checked' : ''}>
      <span>${name}</span>
      <span class="paletteStrip" aria-hidden="true">${(dark ? [ink, paper, accent, spot] : [paper, ink, accent, spot])
        .map((colour) => `<i style="background:${colour}"></i>`)
        .join('')}</span>
      ${icon('check')}
    </label>`,
  );
  dialog(
    'Artwork palettes',
    '<p>Only this design will change. Other sizes, languages and pages stay the same.</p>' +
      '<div id="paletteLayout"><div id="palettePreview"><img alt="Current design"></div>' +
      '<div id="paletteChoices" class="colourChoices" role="radiogroup" aria-label="Artwork palette">' +
      options.join('') +
      '</div></div>' +
      '<div class="paletteFooter">' +
      button('comparePalette', 'Original', 'eye', '') +
      button('cancelPalette', 'Cancel', '', 'border') +
      button('applyPalette', 'Apply palette', '', 'primary') +
      '</div>',
  );
  let next = original;
  const choices = $('paletteChoices');
  const img = $('palettePreview').querySelector('img');
  const compare = $('comparePalette');
  const apply = $('applyPalette');
  let name = '';
  function preview(showOriginal) {
    const sample = showOriginal ? original : next;
    img.alt = showOriginal ? 'Current design' : name + ' preview';
    img.src = thumbSvg(render(sample));
    const unchanged = versionEqual(next, original);
    compare.innerHTML = icon('eye') + (showOriginal && !unchanged ? 'Preview' : 'Original');
    compare.disabled = unchanged;
    apply.disabled = unchanged || showOriginal;
  }
  function select(input) {
    const palette = artworkPalettes[input.value];
    name = palette.name;
    next = recolourScene(original, palette);
    preview(false);
  }
  choices.onchange = (event) => select(event.target);
  // Clicking a selected radio after comparing the original fires no change.
  choices.onclick = (event) => {
    if (
      event.target.matches('input:checked') &&
      !compare.disabled &&
      apply.disabled &&
      artworkPalettes[event.target.value].name === name
    ) {
      preview(false);
    }
  };
  act('comparePalette', () => preview(!apply.disabled));
  act('cancelPalette', closeDialog);
  act('applyPalette', () => {
    // A photo import may have finished while the preview was open.
    if (key() !== originalId || !versionEqual(design(), original)) {
      error('The design changed. Reopen Artwork palettes to preview the latest version.');
      return;
    }
    closeDialog();
    changeLayer((_, scene) => {
      scene.bg = next.bg;
      scene.accent = next.accent;
      scene.layers.forEach((l, i) => {
        l.fill = next.layers[i].fill;
      });
    });
    if (narrow()) {
      side();
      $('openRight').focus({ preventScroll: true });
    } else $('artworkPalettes')?.focus({ preventScroll: true });
  });
  preview(true);
  (choices.querySelector(':checked') || choices.querySelector('input')).focus({
    preventScroll: true,
  });
}

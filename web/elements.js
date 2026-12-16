// All elements are bundled. Keep the original native layers editable as before.
const nativeShapes = {
  rect: 'square rectangle kotak segi empat tepat',
  ellipse: 'circle round oval bulat bulatan bujur',
  burst: 'sun starburst star seal badge matahari bintang',
  flower: 'daisy petal bunga kelopak',
  spark: 'twinkle sparkle star kilau bintang',
  arch: 'door window gerbang pintu',
  wave: 'squiggle wavy line ombak gelombang',
  grid: 'lines graph lattice petak kotak',
};
const cafeArt = {
  cup: 'mug hot coffee tea kopi teh cawan panas',
  cold: 'iced coffee drink kopi minuman ais sejuk',
  fruit: 'orange citrus drink juice buah oren jus',
  bake: 'bakery bread roti',
  pie: 'tart pai',
  pastry: 'croissant bakery pastri',
  cookie: 'biscuit chocolate chip biskut coklat',
  cake: 'dessert slice kek pencuci mulut',
  bao: 'steamed bun pau kukus',
  kopi: 'coffee hot panas',
  toast: 'bread butter mentega kaya roti bakar',
  breakfast: 'morning egg sarapan telur',
  carton: 'box packaging paper takeaway kotak bungkusan kertas',
};
function nativeElements(index, kind) {
  return Object.entries(index).map(([id, tags]) => ({
    id,
    name: cap(id),
    tags,
    kind: ['rect', 'ellipse'].includes(id) ? id : kind,
  }));
}

const elementGroups = [
  {
    id: 'shapes', title: 'Shapes', tags: 'bentuk',
    items: [...nativeElements(nativeShapes, 'motif'), ...ELEMENTS.shapes],
  },
  { id: 'flavours', title: 'Malaysian food', tags: 'makanan malaysia flavours', art: true },
  { id: 'garden', title: 'Tropical garden', tags: 'tumbuhan flora plant nature tropika', art: true },
  { id: 'labels', title: 'Labels & frames', tags: 'label bingkai sticker pelekat' },
  { id: 'marks', title: 'Arrows & marks', tags: 'doodle tanda' },
  { id: 'studio', title: 'Retro studio', tags: 'vintage retro', art: true },
  { id: 'patterns', title: 'Patterns', tags: 'texture corak tekstur background latar' },
  { id: 'cafe', title: 'Café illustrations', tags: 'kafe', art: true, items: nativeElements(cafeArt, 'art') },
];
function searchText(s) {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-_]+/g, ' ');
}
function elementSvg(item, ink = '#322D42') {
  const { w, h, body } = item;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' +
    body.replaceAll('#322D42', ink) + '</svg>';
}

function elementPreview(item) {
  if (!item.preview) {
    if (item.kind) {
      const art = item.kind === 'art';
      const s = make(doc.products[0], 'en', 'square');
      s.bg = art ? '#FFF3DB' : '#F6F6F8';
      s.layers = [
        art
          ? shape('art', item.id, '#271913', 0, 162, 1080, 756)
          : shape(item.kind, item.id, '#322D42', 120, 120, 840, 840),
      ];
      item.preview = thumbSvg(render(s));
    } else item.preview = thumbSvg(elementSvg(item));
  }
  return item.preview;
}

function placeElement(item, point) {
  if (item.kind) return element(item.kind, item.id, point);
  try {
    // Take the same validated, self-contained vector path as an uploaded SVG.
    const { text, fill, width, height } = parseVector(item.svg || elementSvg(item, tint(design().bg)));
    const scale = item.category === 'Icons' ? 280 / Math.max(width, height)
      : ELEMENTS.shapes.includes(item)
      ? 360 / Math.max(width, height)
      : Math.min(540 / width, 500 / height);
    const w = width * scale,
      h = height * scale;
    const { x, y } = dropLocation(w, h, point);
    const layer = { ...shape('vector', text, fill, x, y, w, h), label: item.name };
    tool('select');
    changeLayer((_, scene) => {
      scene.layers.push(layer);
      selectArtwork([layer]);
    });
    side();
  } catch (e) {
    error(e);
  }
}

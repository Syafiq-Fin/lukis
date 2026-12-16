// Use the editor's layout definitions and actual Rust core for every preview.
const fs = require('node:fs');
const vm = require('node:vm');
const templates = vm.runInNewContext(fs.readFileSync('web/templates.js', 'utf8') + '\nTEMPLATES');
const binary = fs.readFileSync('target/wasm32-unknown-unknown/release/lukis.wasm');
const wasm = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
function request(body) {
  const bytes = Buffer.from(JSON.stringify(body));
  const ptr = wasm.allocate(bytes.length);
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  const at = wasm.request();
  const response = JSON.parse(Buffer.from(wasm.memory.buffer, at, wasm.output_len()).toString());
  if ('Err' in response) throw Error(response.Err);
  return response.Ok;
}
const products = request({ op: 'csv', input: fs.readFileSync('fixtures/products.csv', 'utf8') });
const get = (sku) => products.find((p) => p.sku === sku);
const scenes = {};
const manifest = [];
for (const t of templates) {
  scenes[t.id] = t.build(
    request({ op: 'make', product: get('K01'), lang: 'en', size: 'portrait' }),
  );
  manifest.push({ id: t.id, name: t.name, category: t.category });
}
for (const cents of [1290, 1090, 890]) {
  for (const lang of ['en', 'ms'])
    for (const size of ['square', 'portrait', 'story']) {
      const product = { ...get('K17'), price_myr: (cents / 100).toFixed(2) };
      scenes[[cents, lang, size].join('-')] = request({ op: 'make', product, lang, size });
    }
}
// Outline both versions of the title with the same condensed typeface as the editor.
const stereo = scenes.stereo;
const title = stereo.layers.find((layer) => layer.text === 'NIGHTS');
const beats = { ...stereo, layers: [{ ...title, text: 'BEATS' }] };
const artwork = (scene) => request({ op: 'render', scene });
const posters = {
  stereo: artwork(stereo),
  market: artwork(scenes['flower-market']),
  beats: artwork(beats),
};
// Bake one set of type outlines per series and the five native motifs. All
// other layers are generated from the same seed as the editable scene.
const prints = vm.runInNewContext(fs.readFileSync('web/prints.js', 'utf8') + '\nPrints');
const lettering = {};
for (const [key] of prints.groups.flat()) {
  const scene = prints.fromId('print1-' + key + '-00000000').build(stereo);
  const type = scene.layers.filter((layer) => layer.kind === 'text');
  const svg = artwork({ ...scene, layers: type });
  if (!svg.includes('data-overflow="false"')) throw Error('Type overflow in ' + key);
  lettering[key] = svg.slice(svg.indexOf('<g data-layer='), svg.lastIndexOf('</svg>'))
    .replaceAll(type[0].fill, 'currentColor');
}
const marks = {};
for (const text of ['wave', 'spark', 'arch', 'burst', 'flower']) {
  const layer = { ...stereo.layers[2], kind: 'motif', x: 0, y: 0, w: 100, h: 100, text };
  const svg = artwork({ ...stereo, layers: [layer] });
  marks[text] = svg.slice(svg.indexOf('<path '), svg.indexOf('</g>'));
}
// Render the precise title offset in the sample branch. SVG clips it at the artboard.
const clipped = {};
for (const cents of [1090, 1290]) {
  const story = structuredClone(scenes[cents + '-ms-story']);
  story.layers.find(l => l.id === 'title').x = -180;
  clipped[cents === 1090 ? 'clipped' : 'clipped-main'] =
    'data:image/svg+xml;base64,' + Buffer.from(artwork(story)).toString('base64');
}
// Pre-render immutable outlines with the same native scene used by the editor.
// Keep the wordmark box and mascot transform so the site needs no Wasm download.
const kit = vm.runInNewContext(
  fs.readFileSync('web/brand-art.js', 'utf8') +
    '\n' +
    fs.readFileSync('web/restaurant.js', 'utf8') +
    '\nRestaurantKit',
);
const brandSets = {};
for (const [key, example] of Object.entries(kit.examples)) {
  const boards = {},
    faces = {};
  const config = kit.initial(key);
  const colours = example.palettes[config.palette];
  const paint = (svg) => colours.reduce((s, c, i) => s.replaceAll(c, 'var(--paint' + i + ')'), svg);
  for (const kind of Object.keys(example.pieces)) {
    const ref = request({
      op: 'make',
      product: get('K01'),
      lang: 'en',
      size: kind === 'menu' ? 'portrait' : 'square',
    });
    const scene = kit.build(ref, config, kind);
    const label = scene.layers.find((l) => l.id === 'restaurant-name');
    const mascot = scene.layers.find((l) => l.id === 'mascot');
    if (kind === 'logo') {
      for (const id of Object.keys(example.marks)) {
        const layer = { ...mascot, x: 0, y: 0, rotation: 0, w: 600, h: 420, text: id };
        if (layer.kind === 'icon') {
          layer.text += '-fill';
          // Reuse the mark at each piece's own ink colour.
          layer.fill = '#010203';
        }
        const svg = paint(artwork({ ...scene, layers: [layer] }));
        faces[id] = svg
          .slice(svg.indexOf('<g data-layer='), svg.lastIndexOf('</svg>'))
          .replaceAll('#010203', 'inherit');
      }
    }
    const { w, h, px } = label;
    label.kind = 'rect';
    mascot.kind = 'rect';
    boards[kind] = { svg: paint(artwork(scene)), w, h, px };
  }
  brandSets[key] = { boards, faces };
}
process.stdout.write(
  JSON.stringify({ scenes, manifest, posters, lettering, marks, clipped, brandSets }),
);

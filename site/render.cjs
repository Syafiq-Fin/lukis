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
  scenes[t.id] = t.build(request({ op: 'make', product: get('K01'), lang: 'en', size: 'portrait' }));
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
process.stdout.write(JSON.stringify({ scenes, manifest, posters }));

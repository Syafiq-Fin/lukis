// Explicit opt-in. PNG carries a private, ancillary, unsafe-to-copy chunk.
// SVG carries base64 metadata only. Never inject an incoming SVG into the DOM.
function recoveryCRC(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}
function embedDesign(bytes, type, scene, layer) {
  const layers = (layer ? [layer] : scene.layers.filter((l) => !l.hidden)).map((l) => {
    const { original, adjustments, ...visible } = l;
    return visible;
  });
  const { sku, lang, size, version, bg, accent } = scene;
  const included = new Set(layers.map((l) => l.id));
  const price = included.has('price') ? scene.price : '0.00';
  const name = included.has('title') ? scene.name : 'Recovered design';
  const cta = included.has('cta') ? scene.cta : 'Order now';
  const data = enc.encode(
    JSON.stringify({
      format: 'lukis-editable-1',
      scene: { sku, lang, size, price, name, cta, version, bg, accent, dither: layer ? undefined : scene.dither, layers },
    }),
  );
  const limit = 60 * 1024 * 1024;
  if (type === 'svg') {
    if (bytes.length + Math.ceil(data.length / 3) * 4 + 160 > limit)
      throw Error('File too large to recover. Use Save project instead.');
    const parts = [];
    for (let i = 0; i < data.length; i += 24576)
      parts.push(btoa(String.fromCharCode(...data.subarray(i, i + 24576))));
    const text = dec.decode(bytes);
    return enc.encode(
      text.slice(0, -6) + '<metadata id="lukis-editable">' + parts.join('') + '</metadata></svg>',
    );
  }
  if (bytes.length + data.length + 12 > limit)
    throw Error('File too large to recover. Use Save project instead.');
  const out = new Uint8Array(bytes.length + data.length + 12);
  const start = bytes.length - 12;
  const view = new DataView(out.buffer);
  out.set(bytes.subarray(0, start));
  view.setUint32(start, data.length);
  out.set(enc.encode('luKS'), start + 4);
  out.set(data, start + 8);
  view.setUint32(
    start + 8 + data.length,
    recoveryCRC(out.subarray(start + 4, start + 8 + data.length)),
  );
  out.set(bytes.subarray(start), start + 12 + data.length);
  return out;
}
function unpackArtwork(bytes) {
  const invalid =
    'No editable copy found. Use the original Lukis PNG or SVG exported with editing data enabled.';
  let data;
  if (bytes.length > 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 8; i <= bytes.length - 12; ) {
      const len = view.getUint32(i);
      if (len > bytes.length - i - 12) break;
      if (view.getUint32(i + 4) === 0x6c754b53) {
        const end = i + 8 + len;
        if (view.getUint32(end) !== recoveryCRC(bytes.subarray(i + 4, end)))
          throw Error('The embedded copy is damaged. Try the original file.');
        data = bytes.subarray(i + 8, end);
        break;
      }
      i += 12 + len;
    }
  } else {
    const text = dec.decode(bytes).trim();
    const tag = '<metadata id="lukis-editable">',
      pos = text.lastIndexOf(tag);
    if (pos >= 0 && text.startsWith('<svg ') && text.endsWith('</metadata></svg>')) {
      const binary = atob(text.slice(pos + tag.length, -17));
      data = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    }
  }
  if (!data) throw Error(invalid);
  let record;
  try {
    record = JSON.parse(dec.decode(data));
  } catch {
    throw Error('Could not read the embedded layers. Try the original file.');
  }
  if (record?.format !== 'lukis-editable-1' || !Array.isArray(record.scene?.layers))
    throw Error(invalid);
  render(record.scene);
  return record.scene;
}
async function recoverDesign(file) {
  const scene = unpackArtwork(new Uint8Array(await file.arrayBuffer()));
  const count = scene.layers.length;
  dialog(
    'Recover artwork',
    '<div id="recoverView"><img alt="Preview of recovered layers"><div><h3>' +
      esc(file.name) +
      '</h3><p>' +
      count +
      (count === 1 ? ' editable layer' : ' editable layers') +
      ' · ' +
      cap(scene.size) +
      '</p></div></div>' +
      '<p>Open a separate project at the original size. You can undo this switch. Save your current project first if you need a file copy.</p>' +
      button('saveBeforeRecovery', 'Save current project', 'save') +
      button('openRecovery', 'Open recovered design', 'reset', 'primary'),
  );
  $('recoverView').querySelector('img').src = thumbSvg(render(scene));
  act('saveBeforeRecovery', () => $('save').click());
  act('openRecovery', () => {
    closeDialog();
    try {
      loadProject(scene, null, file.name.replace(/\.(png|svg)$/i, '') || 'Recovered design');
    } catch (e) {
      error(e);
    }
  });
}

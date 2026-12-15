// Reuse the renderer for all formats. Keep the native page byte-for-byte when
// possible so the editor and CLI produce the same SVG. Only inspect the fixed
// outer wrapper written by Rust, never the contents of imported artwork.
function exportFrame(scene, layer = null, transparent = false) {
  if (layer?.hidden) throw Error('Show this layer before exporting it.');
  const local = layer && { ...layer, x: 0, y: 0 };
  // Dither is an artboard finish. Standalone assets retain their original paint.
  const raw = render(local ? { ...scene, dither: undefined, layers: [local] } : scene);
  const head = /^(<svg\b[^>]*>(?:<g filter="url\(#lkD[\w-]+\)">)?)<rect\b[^>]*\/>/.exec(raw);
  if (!head) throw Error('Missing the rendered artboard.');
  if (head[1].includes('data-overflow="true"') && !local)
    throw Error('Check text fit in ' + key(scene, scene.lang, scene.size) + ' before exporting.');
  if (!local)
    return {
      svg: transparent ? head[1] + raw.slice(head[0].length) : raw,
      width: 1080,
      height: SIZES[scene.size],
    };

  // A layer may lie partly or wholly beyond the page. Reframe its original
  // box about the rotation centre, keeping any padding inside its viewBox.
  const b = bounds(local);
  // Ignore floating point residue from right-angle rotations.
  const width = Math.ceil(b.w - 1e-7),
    height = Math.ceil(b.h - 1e-7),
    x = (local.w - width) / 2,
    y = (local.h - height) / 2;
  const art = raw.slice(head[0].length, -6);
  // Oversized text boxes can flag a page edge even when the glyphs fit.
  // Typesetting failures, unlike the edge warning, produce no glyphs.
  if (head[1].includes('data-overflow="true"') && !art.includes('<path'))
    throw Error('Check the text in this layer before exporting.');
  const background = transparent
    ? ''
    : `<rect width="${width}" height="${height}" fill="${scene.bg}"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    background +
    `<g transform="translate(${-x} ${-y})">${art}</g></svg>`;
  return { svg, width, height };
}

// A single JPEG stream per page. Scale changes detail, never paper size.
// Dimensions in CSS pixels map to PDF points at 72 / 96.
function framePdf(frame, jpeg, w, h) {
  const width = frame.width * 0.75,
    height = frame.height * 0.75;
  const draw = `q\n${width} 0 0 ${height} 0 0 cm\n/Art Do\nQ\n`;
  const chunks = [],
    offsets = [0];
  let length = 0;
  function append(part) {
    const bytes = typeof part === 'string' ? enc.encode(part) : part;
    chunks.push(bytes);
    length += bytes.byteLength;
  }
  function object(...contents) {
    const id = offsets.length;
    offsets.push(length);
    append(id + ' 0 obj\n');
    contents.forEach(append);
    append('\nendobj\n');
  }
  append('%PDF-1.4\n%âãÏÓ\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
      '/Resources << /XObject << /Art 4 0 R >> >> /Contents 5 0 R >>',
  );
  object(
    `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  object(`<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
  const start = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

async function encodeFrame(frame, format, scale = 1) {
  if (format === 'svg') return enc.encode(frame.svg);
  const mime = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', pdf: 'image/jpeg' }[
    format
  ];
  if (!mime || ![1, 2, 4].includes(scale)) throw Error('Choose a supported file type and scale.');
  const w = frame.width * scale,
    h = frame.height * scale;
  // Enough for a 4× story (4320 × 7680). Avoid allocating an unbounded
  // canvas for a large rotated layer or keeping a previous job's pixels.
  if (!(w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 33554432))
    throw Error('This export is too large. Choose a lower scale or use SVG.');
  const canvas = document.createElement('canvas');
  const image = new Image();
  // Set intrinsic dimensions before decoding so fine vector detail renders
  // at the requested resolution even in engines that rasterize on load.
  const svg = frame.svg.replace(/^<svg\b[^>]*>/, (tag) =>
    tag.replace(/ width="[^"]*"/, ` width="${w}"`).replace(/ height="[^"]*"/, ` height="${h}"`),
  );
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    image.src = url;
    await image.decode();
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Could not allocate the image. Choose a lower scale or use SVG.');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(image, 0, 0, w, h);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, mime, format === 'pdf' ? 0.97 : 0.95),
    );
    if (!blob) throw Error('Could not encode this image. Choose a lower scale or use SVG.');
    // Unsupported formats may silently produce PNG in some browsers.
    if (blob.type !== mime)
      throw Error(
        'This browser cannot export ' + format.toUpperCase() + '. Choose another file type.',
      );
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return format === 'pdf' ? framePdf(frame, bytes, w, h) : bytes;
  } finally {
    canvas.width = canvas.height = 0;
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

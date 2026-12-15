// Normalized static SVG paths come from the same Rust renderer that validates
// documents on open. Imported XML is never attached to the browser DOM.
async function parseVector(source) {
  const text = call({ op: 'vector', input: source });
  const drawing = JSON.parse(text);
  const [, , width, height] = drawing.viewport;
  const fill = vectorPalette(drawing)[0] || '#000000';
  return { text, fill, width, height };
}

function vectorPalette(drawing, replace) {
  const paints = new Set();
  function visit(node) {
    if (node.tag === 'clipPath') return;
    for (const key of ['fill', 'stroke', 'stop-color']) {
      const value = node.attrs[key];
      if (!/^#[0-9a-f]{6}$/i.test(value)) continue;
      let hex = value.toUpperCase();
      if (replace && hex === replace.from) node.attrs[key] = hex = replace.to;
      paints.add(hex);
    }
    node.children?.forEach(visit);
  }
  drawing.parts.forEach(visit);
  drawing.defs.forEach(visit);
  return Array.from(paints);
}

function vectorColors(layer) {
  return vectorPalette(JSON.parse(layer.text));
}

function recolorVector(layer, oldHex, newHex) {
  if (!/^#[0-9a-f]{6}$/i.test(newHex)) throw Error('Choose a valid SVG colour.');
  const drawing = JSON.parse(layer.text);
  const palette = vectorPalette(drawing, { from: oldHex.toUpperCase(), to: newHex.toUpperCase() });
  layer.text = JSON.stringify(drawing);
  layer.fill = palette[0] || layer.fill;
}

// Peel single wrappers (including a viewBox transform) until the first real
// grouping. Keep each wrapper when splitting so nested transforms still apply.
function vectorChildren(drawing) {
  const wrappers = [];
  let parts = drawing.parts;
  while (parts.length === 1 && parts[0].tag === 'g' && parts[0].children?.length) {
    wrappers.unshift(parts[0]);
    parts = parts[0].children;
  }
  const [x, y, w, h] = drawing.viewport;
  const children = [];
  for (const part of parts) {
    const [px, py, pw, ph] = part.bounds || drawing.viewport;
    const left = Math.max(px, x),
      top = Math.max(py, y);
    const width = Math.min(px + pw, x + w) - left;
    const height = Math.min(py + ph, y + h) - top;
    if (!(width > 0 && height > 0) || part.attrs.visibility === 'hidden') continue;
    const root = wrappers.reduce((child, group) => ({ ...group, children: [child] }), part);
    children.push({ root, viewport: [left, top, width, height] });
  }
  return children;
}

function vectorPartCount(layer) {
  return Math.max(1, vectorChildren(JSON.parse(layer.text)).length);
}

function splitVector(layer) {
  const drawing = JSON.parse(layer.text);
  const [left, top, width, height] = drawing.viewport;
  const sx = layer.w / width,
    sy = layer.h / height;
  const rad = ((layer.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad),
    sin = Math.sin(rad);
  const base = layer.label || 'SVG';
  const children = vectorChildren(drawing);
  if (children.length < 2) return [layer];
  if (children.length > 100) throw Error('Simplify this SVG to 100 parts or fewer to ungroup it.');
  return children.map(({ root, viewport }, i) => {
    const [vx, vy, vw, vh] = viewport;
    const w = Math.max(1, vw * sx),
      h = Math.max(1, vh * sy);
    const dx = (vx + vw / 2 - left) * sx - layer.w / 2;
    const dy = (vy + vh / 2 - top) * sy - layer.h / 2;
    const x = layer.x + layer.w / 2 + dx * cos - dy * sin - w / 2;
    const y = layer.y + layer.h / 2 + dx * sin + dy * cos - h / 2;
    // Drop unused definitions so unrelated gradient stops don't show in the inspector.
    const used = new Set();
    function references(node) {
      for (const v of Object.values(node.attrs)) {
        if (v.startsWith('url(#')) used.add(v.slice(5, -1));
      }
      node.children?.forEach(references);
    }
    references(root);
    const defs = drawing.defs.filter((d) => used.has(d.attrs.id));
    // The editor enforces a one-pixel minimum handle. Keep thin details
    // the same visual size by padding their box rather than stretching a path.
    if (w > vw * sx) {
      viewport[0] -= (w / sx - vw) / 2;
      viewport[2] = w / sx;
    }
    if (h > vh * sy) {
      viewport[1] -= (h / sy - vh) / 2;
      viewport[3] = h / sy;
    }
    const piece = { viewport, defs, parts: [root] };
    return {
      ...layer,
      id: uid(),
      label: base.slice(0, 52) + ' · ' + (i + 1),
      text: JSON.stringify(piece),
      fill: vectorPalette(piece)[0] || layer.fill,
      x,
      y,
      w,
      h,
    };
  });
}

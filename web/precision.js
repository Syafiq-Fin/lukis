// A gap only makes sense inside one row or column. Project the rotated bounds
// onto the drag axis and retain the overlap on the other axis for the ruler.
function gapAxis(box, axis) {
  const horizontal = axis === 'x';
  const start = horizontal ? box.x : box.y,
    near = horizontal ? box.y : box.x;
  return {
    start,
    end: start + (horizontal ? box.w : box.h),
    near,
    far: near + (horizontal ? box.h : box.w),
  };
}

// Precompute fixed geometry once per drag. The pointer loop only projects
// the moving selection and scans the two arrays for each axis.
function guideReferences(rest) {
  const fixed = rest.map(bounds),
    references = {};
  for (const axis of ['x', 'y']) {
    const max = axis === 'x' ? 1080 : SIZES[size];
    const objects = fixed.map((box) => gapAxis(box, axis));
    const points = [0, max / 2, max];
    for (const { start, end } of objects) points.push(start, (start + end) / 2, end);
    points.push(...(doc.guides?.[key()]?.[axis] || []));
    references[axis] = { objects, points };
  }
  return references;
}

function gapPlan(moving, objects, axis, tolerance) {
  const item = gapAxis(moving, axis);
  function neighbor(from, side) {
    let closest = null,
      distance = Infinity;
    for (const b of objects) {
      if (Math.min(b.far, item.far, from.far) <= Math.max(b.near, item.near, from.near)) continue;
      const d = side < 0 ? from.start - b.end : b.start - from.end;
      if (d >= 0 && d < distance) {
        distance = d;
        closest = b;
      }
    }
    return closest;
  }
  const left = neighbor(item, -1),
    right = neighbor(item, 1);
  let match = null;
  // Insert between two objects, or continue a rhythm beyond either end.
  function consider(a, b, c, delta) {
    if (
      Math.abs(delta) >= tolerance ||
      (left && item.start + delta < left.end) ||
      (right && item.end + delta > right.start)
    )
      return;
    const near = Math.max(a.near, b.near, c.near),
      far = Math.min(a.far, b.far, c.far);
    if (far <= near) return;
    match = { a, b, c, delta };
    tolerance = Math.abs(delta);
  }
  if (left && right)
    consider(left, item, right, (right.start - item.end - (item.start - left.end)) / 2);
  if (left) {
    const first = neighbor(left, -1);
    if (first) consider(first, left, item, left.start - first.end - (item.start - left.end));
  }
  if (right) {
    const last = neighbor(right, 1);
    if (last) consider(item, right, last, right.start - item.end - (last.start - right.end));
  }
  return { item, left, right, match };
}

function showDistances(axis, plan, shift) {
  const { item, left, right, match } = plan;
  const other = axis === 'x' ? 'y' : 'x';
  item.start += shift[axis];
  item.end += shift[axis];
  item.near += shift[other];
  item.far += shift[other];
  function mark(a, b, cross, equal) {
    const gap = b.start - a.end;
    if (gap <= 0 || (!equal && (gap * cam.z < 9 || gap * cam.z > 128))) return;
    const x = axis === 'x',
      el = document.createElement('div');
    el.className = 'gapMeasure ' + (x ? 'across' : 'down') + (equal ? ' equalGap' : '');
    el.style.left = (x ? a.end : cross) / 10.8 + '%';
    el.style.top = ((x ? cross : a.end) * 100) / SIZES[size] + '%';
    el.style[x ? 'width' : 'height'] = (gap * 100) / (x ? 1080 : SIZES[size]) + '%';
    const value = document.createElement('span');
    value.textContent = Math.round(gap * 10) / 10 + ' px';
    el.append(value);
    $('guides').append(el);
  }
  if (match && Math.abs(match.delta - shift[axis]) < 0.001) {
    const { a, b, c } = match;
    const near = Math.max(a.near, b.near, c.near),
      far = Math.min(a.far, b.far, c.far);
    if (far <= near) return;
    mark(a, b, (near + far) / 2, true);
    mark(b, c, (near + far) / 2, true);
  } else {
    // Keep the canvas quiet. Show just the nearest neighbour on this axis.
    const before = left && (!right || item.start - left.end < right.start - item.end);
    const adjacent = before ? left : right;
    if (!adjacent) return;
    const near = Math.max(item.near, adjacent.near),
      far = Math.min(item.far, adjacent.far);
    if (far <= near) return;
    mark(before ? adjacent : item, before ? item : adjacent, (near + far) / 2, false);
  }
}

// Selected handles sit above the art. Traverse the real scene order, rotating
// the pointer into each layer's local space instead of relying on DOM z-index.
function selectBehind(event) {
  const rect = holder.getBoundingClientRect();
  const x = ((event.clientX - rect.left) * 1080) / rect.width;
  const y = ((event.clientY - rect.top) * SIZES[size]) / rect.height;
  const stack = design()
    .layers.filter((l) => {
      if (l.hidden || l.locked) return false;
      const dx = x - l.x - l.w / 2,
        dy = y - l.y - l.h / 2;
      const a = ((l.rotation || 0) * Math.PI) / 180;
      return (
        Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= l.w / 2 &&
        Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= l.h / 2
      );
    })
    .reverse();
  if (!stack.length) return;
  const current = Math.max(
    0,
    stack.findIndex((l) => l.id === selected),
  );
  pick(stack[(current + 1) % stack.length].id);
}

function fontAxis(font) {
  if (font === 'poster' || font === 'condensed') return null;
  if (font === 'serif') return [400, 900, 650];
  if (font === 'mono') return [100, 800, 500];
  return [100, 1000, 850];
}
function setTypeface(layer, font) {
  const axis = fontAxis(font);
  layer.font = font;
  if (!axis) layer.weight = layer.weight >= 600 ? 700 : 400;
  else if (layer.weight) layer.weight = clamp(layer.weight, axis[0], axis[1]);
}

// The preview is a private copy of the active SVG. Only the chosen layer is
// rendered on each input. The rest of the board, including photos, stays put.
function fontDialog() {
  const original = layer(),
    page = key(),
    scene = design();
  if (
    selection.size !== 1 ||
    !original ||
    original.locked ||
    original.hidden ||
    !['text', 'button'].includes(original.kind)
  )
    return toast('Select one visible text layer first.');
  const style = {
    font: original.font,
    weight: original.weight || 0,
    px: original.px,
    tracking: original.tracking || 0,
    leading: original.leading || 0,
  };
  const choices = typefaces
    .map(
      ([id, name]) =>
        '<button type="button" data-face="' +
        id +
        '" role="radio" aria-label="' +
        name +
        '"><span>' +
        name +
        '</span><span class="sampleFace" aria-hidden="true"></span>' +
        icon('check') +
        '</button>',
    )
    .join('');
  dialog(
    'Preview fonts',
    '<div id="fontStudio"><div class="facePreview" aria-hidden="true"></div>' +
      '<div class="faceOptions" role="radiogroup" aria-label="Typeface">' +
      choices +
      '</div>' +
      '<div class="faceControls"><div class="faceAxis"></div>' +
      '<div class="faceDetails">' +
      numeric('faceSize', 'Max size (px)', style.px, 1) +
      numeric('faceTracking', 'Tracking (px)', style.tracking, 0.1) +
      numeric('faceLeading', 'Line height', style.leading || '', 0.01).replace(
        'type="number"',
        'type="number" placeholder="Auto"',
      ) +
      '</div></div>' +
      '<div class="faceFooter"><p id="faceNote" role="status"></p>' +
      button('faceCancel', 'Cancel') +
      button('faceApply', 'Apply type', 'check', 'primary') +
      '</div></div>',
  );
  const box = $('fontStudio'),
    faces = [...box.querySelectorAll('[data-face]')];
  const stage = box.querySelector('.facePreview').attachShadow({ mode: 'open' });
  const svg = $('poster').firstElementChild.cloneNode(true);
  svg.style.cssText = 'width:100%;height:100%;display:block';
  stage.append(svg);
  let group = svg.querySelector('[data-layer="' + CSS.escape(original.id) + '"]');
  const temp = document.createElement('template');
  function renderDraft(l) {
    temp.innerHTML = render({ ...scene, dither: undefined, layers: [l] });
    return temp.content.querySelector('[data-layer]');
  }
  const sample = [...original.text.trim().replace(/\s+/g, ' ')].slice(0, 12).join('') || 'Aa';
  for (const button of faces) {
    const slot = button.querySelector('.sampleFace');
    try {
      const example = {
        ...original,
        kind: 'text',
        x: 0,
        y: 0,
        w: 1080,
        h: 280,
        rotation: 0,
        opacity: 100,
        text: sample,
        px: 155,
        align: 'left',
        leading: 0,
        tracking: 0,
      };
      setTypeface(example, button.dataset.face);
      const row = renderDraft(example);
      row.removeAttribute('data-layer');
      for (const el of [row, ...row.querySelectorAll('[fill]')])
        el.setAttribute('fill', 'currentColor');
      for (const el of row.querySelectorAll('[stroke]')) el.setAttribute('stroke', 'currentColor');
      slot.innerHTML = '<svg viewBox="0 0 1080 280" preserveAspectRatio="xMinYMid meet"></svg>';
      slot.firstChild.append(row);
    } catch {
      slot.textContent = 'Unavailable';
    }
  }
  const fields = [
    ['faceSize', 'px', 12, 1600, 'Size'],
    ['faceTracking', 'tracking', -200, 500, 'Tracking'],
    ['faceLeading', 'leading', 0.4, 5, 'Line height'],
  ];
  for (const [id, , min, max] of fields) {
    const input = $(id);
    input.min = min;
    input.max = max;
    input.oninput = () => preview();
  }
  function preview(font = style.font) {
    const draft = { ...style };
    if (font !== draft.font) setTypeface(draft, font);
    const note = $('faceNote'),
      apply = $('faceApply');
    apply.disabled = true;
    try {
      for (const [id, prop, min, max, label] of fields) {
        const input = $(id);
        if (prop === 'leading' && !input.value && !input.validity.badInput) draft[prop] = 0;
        else {
          const value = input.valueAsNumber;
          if (!Number.isFinite(value) || value < min || value > max)
            throw Error(label + ' must be ' + min + ' to ' + max + '.');
          draft[prop] = value;
        }
      }
      const next = renderDraft({ ...original, ...draft });
      group.replaceWith(next);
      group = next;
      note.className = '';
      note.textContent =
        temp.content.firstElementChild.dataset.overflow === 'true'
          ? 'Check the text fit and page edges.'
          : typefaces.find(([id]) => id === font)[1] + (font === style.font ? '' : ' · Preview');
      apply.disabled = false;
      return draft;
    } catch (err) {
      note.className = 'danger';
      note.textContent = err.message;
    }
  }
  function showWeights() {
    const holder = box.querySelector('.faceAxis'),
      axis = fontAxis(style.font);
    if (!axis) {
      holder.innerHTML = opts(
        'faceWeight',
        'Weight',
        [
          ['400', 'Regular'],
          ['700', 'Bold'],
        ],
        style.weight > 600 ? '700' : '400',
      );
      on('faceWeight', (v) => {
        style.weight = Number(v);
        preview();
      });
      return;
    }
    const [min, max, base] = axis;
    holder.innerHTML =
      '<label for="faceWeight">Weight</label>' +
      '<input id="faceWeight" type="range" step="1" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      (style.weight || base) +
      '"><output for="faceWeight" id="faceValue"></output>' +
      '<button id="faceAuto" type="button" aria-label="Use automatic font weight">Auto</button>';
    function update() {
      $('faceWeight').value = style.weight || base;
      $('faceValue').textContent = $('faceWeight').value;
      $('faceAuto').setAttribute('aria-pressed', String(!style.weight));
    }
    update();
    $('faceWeight').oninput = (e) => {
      style.weight = Number(e.target.value);
      update();
      preview();
    };
    act('faceAuto', () => {
      style.weight = 0;
      update();
      preview();
    });
  }
  function choose(button) {
    for (const item of faces) {
      item.setAttribute('aria-checked', String(item === button));
      item.tabIndex = item === button ? 0 : -1;
    }
    if (button.dataset.face !== style.font) setTypeface(style, button.dataset.face);
    showWeights();
    preview();
  }
  faces.forEach((button, i) => {
    button.onpointerenter = (e) => {
      if (e.pointerType === 'mouse') preview(button.dataset.face);
    };
    button.onclick = () => choose(button);
    button.onkeydown = (e) => {
      const direction = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!direction) return;
      e.preventDefault();
      const next = faces[(i + direction + faces.length) % faces.length];
      choose(next);
      next.focus();
    };
  });
  box.querySelector('.faceOptions').onpointerleave = () => preview();
  act('faceCancel', closeDialog);
  act('faceApply', () => {
    const draft = preview();
    if (!draft) return;
    closeDialog();
    if (key() !== page || selected !== original.id || !sameValues(original, layer()))
      return toast('The selection changed. Preview the text again.');
    if (Object.keys(draft).some((k) => draft[k] !== (original[k] ?? 0)))
      changeLayer((a) => Object.assign(a, draft));
  });
  const current = faces.find((button) => button.dataset.face === style.font);
  choose(current);
  current.focus({ preventScroll: true });
}

// Selection geometry uses the axis-aligned bounds of rotated layers.
function bounds(a) {
  const rad = ((a.rotation || 0) * Math.PI) / 180,
    c = Math.abs(Math.cos(rad)),
    s = Math.abs(Math.sin(rad));
  const w = a.w * c + a.h * s,
    h = a.w * s + a.h * c;
  return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h };
}
function positions(a, axis) {
  const r = bounds(a),
    p = r[axis],
    u = axis === 'x' ? r.w : r.h;
  return [p, p + u / 2, p + u];
}
function span(list, axis) {
  const values = list.flatMap((x) => positions(x, axis));
  const min = Math.min(...values),
    max = Math.max(...values);
  return [min, (min + max) / 2, max];
}
function alignSelection(code) {
  const axis = code < 3 ? 'x' : 'y',
    i = code % 3;
  changeLayer((a, s) => {
    const ls = s.layers.filter((l) => selection.has(l.id));
    const anchor =
      ls.length === 1 ? ((axis === 'x' ? 1080 : SIZES[size]) * i) / 2 : span(ls, axis)[i];
    ls.forEach((l) => (l[axis] += anchor - positions(l, axis)[i]));
  });
}
function distribute(axis) {
  changeLayer((_, s) => {
    const ls = s.layers
      .filter((l) => selection.has(l.id))
      .sort((a, b) => positions(a, axis)[0] - positions(b, axis)[0]);
    if (ls.length < 3) return;
    const limits = span(ls, axis),
      length = (l) => bounds(l)[axis === 'x' ? 'w' : 'h'];
    const gap = (limits[2] - limits[0] - ls.reduce((n, l) => n + length(l), 0)) / (ls.length - 1);
    let x = limits[0];
    ls.forEach((l) => {
      l[axis] += x - positions(l, axis)[0];
      x += length(l) + gap;
    });
  });
}
function guides(rects, references, noSnap, resize) {
  const box = $('guides');
  box.replaceChildren();
  const shift = { x: 0, y: 0 };
  if (!cam.snap || noSnap) return shift;
  const plans = {};
  const tolerance = Math.min(6 / cam.z, 40);
  const [x, , right] = span(rects, 'x'),
    [y, , bottom] = span(rects, 'y');
  const moving = { x, y, w: right - x, h: bottom - y };
  for (const axis of ['x', 'y']) {
    const max = axis === 'x' ? 1080 : SIZES[size];
    const points = positions(moving, axis);
    const { points: refs, objects } = references[axis];
    let nearest = tolerance,
      target = null;
    for (const p of resize ? [points[resize.includes(axis === 'x' ? 'w' : 'n') ? 0 : 2]] : points)
      for (const q of refs) {
        const delta = q - p;
        if (Math.abs(delta) < nearest) {
          target = q;
          shift[axis] = delta;
          nearest = Math.abs(delta);
        }
      }
    if (!resize) {
      const plan = gapPlan(moving, objects, axis, tolerance);
      plans[axis] = plan;
      // Keep exact alignment with the artboard or a saved guide on ties.
      if (plan.match && Math.abs(plan.match.delta) < nearest) {
        shift[axis] = plan.match.delta;
        target = null;
      }
    }
    if (target !== null) {
      const line = document.createElement('div');
      line.className = 'guide ' + axis;
      line.style[axis === 'x' ? 'left' : 'top'] = (target / max) * 100 + '%';
      box.append(line);
    }
  }
  for (const axis in plans) showDistances(axis, plans[axis], shift);
  return shift;
}
function clearLines() {
  $('guides').replaceChildren();
}
function cleanSelection() {
  if (!selected || !layer() || layer().locked) {
    selection.clear();
    selected = '';
  } else if (!selection.has(selected)) selection = new Set([selected]);
  else
    for (const id of selection)
      if (!design().layers.some((a) => a.id === id && !a.locked)) selection.delete(id);
}
function position(b, l) {
  Object.assign(b.style, {
    left: l.x / 10.8 + '%',
    top: (100 * l.y) / SIZES[size] + '%',
    width: l.w / 10.8 + '%',
    height: (100 * l.h) / SIZES[size] + '%',
    transform: 'rotate(' + (l.rotation || 0) + 'deg)',
  });
}
function draw(scene = design(), svg = render(scene)) {
  $('poster').innerHTML = svg;
  const warning = $('warning');
  if (warning) warning.hidden = !svg.includes('data-overflow="true"');
}
function hit() {
  cleanSelection();
  $('hit').replaceChildren();
  const lines = doc.guides?.[key()];
  for (const axis of ['x', 'y'])
    for (const value of lines?.[axis] || []) {
      const line = document.createElement('div');
      line.className = 'guide saved ' + axis;
      line.style[axis === 'x' ? 'left' : 'top'] =
        (100 * value) / (axis === 'x' ? 1080 : SIZES[size]) + '%';
      $('hit').append(line);
    }
  for (const l of design().layers) {
    if (l.hidden || l.locked) continue;
    const b = document.createElement('button');
    b.className = 'target' + (selection.has(l.id) ? ' selected' : '');
    b.setAttribute('aria-label', 'Edit ' + label(l));
    b.dataset.id = l.id;
    if (l.kind === 'ellipse') b.classList.add('ellipse-target');
    if (l.id === selected && selection.size === 1)
      b.innerHTML =
        ['se', 'sw', 'ne', 'nw']
          .map(
            (d) =>
              '<span class="corner ' +
              d +
              (d === 'se' ? ' handle' : '') +
              '" data-corner="' +
              d +
              '"></span>',
          )
          .join('') +
        '<span class="turn" title="Rotate">' +
        icon('rot') +
        '</span>';
    position(b, l);
    b.onpointerdown = (e) => drag(e, b, l);
    b.onclick = (e) => {
      if (!e.detail) pick(l.id, true);
    };
    $('hit').append(b);
  }
  blankPage();
  showObjectActions();
}
function pick(id = '', reveal = false, add = false) {
  if (id && design().layers.find((l) => l.id === id)?.locked) return;
  if (!add) selection.clear();
  if (id) {
    if (add && selection.has(id)) selection.delete(id);
    else selection.add(id);
  }
  selected = selection.has(id) ? id : [...selection].pop() || '';
  tab = 'design';
  panel();
  draw();
  hit();
  if (reveal) {
    side('right');
    const el = $('copyText');
    if (el) {
      el.focus();
      el.select();
    }
  }
}
function cancelDrag() {
  endMeasure();
  if (!hitDrag) return;
  const el = hitDrag;
  el.onpointermove = null;
  el.onpointerup = null;
  el.onpointercancel = null;
  hitDrag = null;
  clearLines();
  draw();
  hit();
}
let lastHit = 0,
  lastId = '';
function drag(e, b, orig) {
  if (e.button !== 0 || cam.mode === 'pan' || cam.space) return;
  e.preventDefault();
  if ((e.metaKey || e.ctrlKey) && !e.target.closest('.turn,.corner')) {
    lastId = '';
    selectBehind(e);
    return;
  }
  if (e.shiftKey && !e.target.closest('.turn,.corner')) {
    lastId = '';
    if (orig.layerGroup) {
      const ids = folderPeers(design(), orig);
      const remove = ids.every((id) => selection.has(id));
      for (const id of ids) {
        if (remove) selection.delete(id);
        else selection.add(id);
      }
      selected = remove ? [...selection].pop() || '' : orig.id;
      tab = 'design';
      panel();
      hit();
    } else pick(orig.id, false, true);
    return;
  }
  const resize = e.target.closest('.corner'),
    turn = e.target.closest('.turn'),
    r = 1 / cam.z;
  const s = copyScene(design()),
    l = s.layers.find((x) => x.id === orig.id);
  const peers = componentPeers(s, l);
  const drill = peers.length > 1 && !(selection.size === 1 && selection.has(l.id));
  if (!selection.has(l.id)) selection = new Set(peers);
  selected = l.id;
  tab = 'design';
  const deskRect = $('desk').getBoundingClientRect(),
    rect = b.getBoundingClientRect(),
    cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2;
  const initial = Math.atan2(e.clientY - cy, e.clientX - cx);
  const items = s.layers.filter((a) => selection.has(a.id)),
    rest = s.layers.filter((a) => !selection.has(a.id) && !a.hidden);
  const start = items.map((a) => ({ ...a })),
    buttons = items.map((a) => document.querySelector('#hit [data-id="' + CSS.escape(a.id) + '"]'));
  // Rust puts translation first on each visible layer group. Keep the remaining
  // transforms and contents intact while dragging, then render on commit/cancel.
  const groupMotion = !resize && !turn && items.length > 1 && items.some((a) => a.layerGroup);
  const limits = groupMotion && {
    left: Math.min(0, Math.max(...start.map((a) => 8 - a.w - a.x))),
    right: Math.max(0, Math.min(...start.map((a) => 1072 - a.x))),
    top: Math.min(0, Math.max(...start.map((a) => 8 - a.h - a.y))),
    bottom: Math.max(0, Math.min(...start.map((a) => SIZES[size] - 8 - a.y))),
  };
  const translations =
    resize || turn
      ? []
      : items.map((a) => {
          const group = $('poster').querySelector('svg g[data-layer="' + CSS.escape(a.id) + '"]');
          const list = group?.transform?.baseVal;
          const transform = list?.numberOfItems && list.getItem(0);
          return transform?.type === SVGTransform.SVG_TRANSFORM_TRANSLATE
            ? { group, transform }
            : null;
        });
  let moved = false,
    references;
  b.setPointerCapture(e.pointerId);
  hitDrag = b;
  b.onpointermove = (ev) => {
    const dx = Math.round((ev.clientX - e.clientX) * r),
      dy = Math.round((ev.clientY - e.clientY) * r);
    if (!moved && Math.hypot(dx, dy) < 3 * r) return;
    moved = true;
    if (!turn && !references) references = guideReferences(rest);
    view.classList.add('moving');
    $('onObject').hidden = true;
    if (turn) {
      const degrees =
        (orig.rotation || 0) +
        ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - initial) * 180) / Math.PI;
      l.rotation = ev.shiftKey ? Math.round(degrees / 15) * 15 : Math.round(degrees);
    } else if (resize) {
      resizeCorner(l, orig, resize.dataset.corner, dx, dy, ev, references);
    } else {
      items.forEach((a, i) => {
        a.x = start[i].x + dx;
        a.y = start[i].y + dy;
      });
      const d = guides(items, references, ev.altKey, false);
      // A group must stop at the page edge together, even when one of its
      // members starts partly off the page.
      if (limits) {
        const moveX = clamp(dx + d.x, limits.left, limits.right);
        const moveY = clamp(dy + d.y, limits.top, limits.bottom);
        items.forEach((a, i) => {
          a.x = start[i].x + moveX;
          a.y = start[i].y + moveY;
        });
      } else {
        items.forEach((a) => {
          a.x = clamp(a.x + d.x, -a.w + 8, 1072);
          a.y = clamp(a.y + d.y, -a.h + 8, SIZES[size] - 8);
        });
      }
    }
    items.forEach((a, i) => {
      delete a.cover;
      if (buttons[i]) position(buttons[i], a);
    });
    measureAt(
      ev,
      turn
        ? Math.round(l.rotation) + '°'
        : resize
          ? Math.round(l.w) + ' × ' + Math.round(l.h)
          : 'X ' + Math.round(l.x) + '   Y ' + Math.round(l.y),
      deskRect,
    );
    if (translations.length && translations.every((t) => t?.group.isConnected)) {
      translations.forEach(({ transform }, i) => transform.setTranslate(items[i].x, items[i].y));
    } else draw(s);
  };
  b.onpointerup = () => {
    hitDrag = null;
    b.onpointermove = null;
    clearLines();
    endMeasure();
    const dbl = !turn && !resize && !moved && lastId === l.id && performance.now() - lastHit < 420;
    lastId = moved || dbl ? '' : l.id;
    lastHit = performance.now();
    if (moved)
      changeLayer(
        (_, scene) => {
          scene.layers = s.layers;
        },
        !resize && !turn ? 'move' : 'all',
      );
    else if (drill && !dbl) {
      selection = new Set(peers);
      panel();
      hit();
    } else if (drill) pick(l.id);
    else if (dbl && l.kind === 'image') openPhotoTools();
    else if (dbl && ['text', 'button'].includes(l.kind)) beginInline(l.id);
    else pick(l.id, dbl);
  };
  b.onpointercancel = cancelDrag;
}
function saveGuide(axis) {
  const max = axis === 'x' ? 1080 : SIZES[size],
    value = Number($('guideValue').value);
  if (doc.guides?.[key()]?.[axis]?.length >= 1000) return toast('Clear guides before adding more.');
  if (!Number.isFinite(value) || value < 0 || value > max)
    return toast('Enter a value between 0 and ' + max + ' px.');
  edit(() => {
    const lines = ((doc.guides ??= {})[key()] ??= { x: [], y: [] });
    if (!lines[axis].includes(value)) lines[axis].push(value);
  });
}
function manageGuides() {
  const lines = doc.guides?.[key()] || { x: [], y: [] };
  dialog(
    'Alignment guides',
    '<p>Drag near a guide or between objects to snap. Matching gaps show paired distances. Hold Alt to move freely. Guides never export.</p>' +
      opts(
        'guideAxis',
        'Direction',
        [
          ['x', 'Vertical'],
          ['y', 'Horizontal'],
        ],
        'x',
      ) +
      field('guideValue', 'Position in pixels', 540, 'number') +
      button('putGuide', 'Add guide', 'plus', 'primary') +
      button('wipeGuides', 'Clear guides (' + (lines.x.length + lines.y.length) + ')', 'trash'),
  );
  act('putGuide', () => {
    saveGuide($('guideAxis').value);
    closeDialog();
  });
  act('wipeGuides', () => {
    edit(() => {
      if (doc.guides) delete doc.guides[key()];
    });
    closeDialog();
  });
}
function copyLayers() {
  clip = structuredClone(design().layers.filter((l) => selection.has(l.id)));
  if (clip.length) toast(clip.length + ' copied');
}
function pasteLayers() {
  if (!clip.length) return;
  changeLayer((_, s) => {
    selection.clear();
    for (const l of clip) {
      selected = uid();
      selection.add(selected);
      s.layers.push({
        ...structuredClone(l),
        id: selected,
        x: l.x + 20,
        y: l.layerGroup ? l.y + 20 : clamp(l.y + 20, 0, SIZES[size] - 24),
      });
    }
    tab = 'design';
  });
}
function toggleSelectedHidden() {
  changeLayer((a, s) => {
    const hide = !a.hidden;
    s.layers.filter((l) => selection.has(l.id)).forEach((l) => (l.hidden = hide));
  });
}
function shortcuts(e) {
  if ($('modal').open) return;
  if (e.target.matches('input,textarea,select,[role=combobox]')) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      e.target.blur();
      if (!$('modal').open) $('save').click();
    }
    return;
  }
  const k = e.key.toLowerCase(),
    mod = e.metaKey || e.ctrlKey;
  let action;
  // On macOS Option + K can produce a dead key instead of the letter K.
  if (mod && e.altKey && (e.code === 'KeyK' || k === 'k')) action = componentsDialog;
  else if (mod) {
    action = {
      k: commandMenu,
      g: e.shiftKey ? ungroupLayers : groupLayers,
      z: () => historyStep(...(e.shiftKey ? [redo, undo] : [undo, redo])),
      y: () => historyStep(redo, undo),
      s: () => $('save').click(),
      c: copyLayers,
      v: pasteLayers,
      d: () => {
        if (selection.size) {
          copyLayers();
          pasteLayers();
        }
      },
      a: () => {
        selection = new Set(
          design()
            .layers.filter((l) => !l.hidden && !l.locked)
            .map((l) => l.id),
        );
        selected = [...selection].pop() || '';
        tab = 'design';
        panel();
        hit();
      },
    }[k];
  } else if (e.code === 'Space' && !e.target.matches('button:focus-visible')) {
    cam.space = true;
    tool(cam.mode);
    e.preventDefault();
    return;
  } else if (e.shiftKey && e.code === 'Digit1') action = overview;
  else if (e.shiftKey && k === 'a') action = autoLayoutDialog;
  else if (e.shiftKey && k === 'f') action = toggleFocus;
  else if (k === 'enter' && selected && selection.size === 1 && e.target === document.body)
    action = editCurrent;
  else if (k === 'escape')
    action = () => {
      if (!$('viewMenu').hidden) {
        hideViews(true);
        return;
      }
      if (main.classList.contains('focusOnly')) {
        toggleFocus();
        return;
      }
      side();
      cancelDrag();
      pick();
      tool('select');
    };
  else if (selected && ['delete', 'backspace'].includes(k)) action = removeLayer;
  else if (selected && k.startsWith('arrow')) {
    const delta = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[
      k
    ];
    action = () =>
      changeLayer(
        (_, s) =>
          s.layers
            .filter((l) => selection.has(l.id))
            .forEach((a) => {
              a.x += delta[0] * (e.shiftKey ? 10 : 1);
              a.y += delta[1] * (e.shiftKey ? 10 : 1);
            }),
        'move',
      );
  } else
    action = {
      0: centerBoard,
      '+': () => zoomAt(1.25),
      '=': () => zoomAt(1.25),
      '-': () => zoomAt(0.8),
      h: () => tool('pan'),
      s: () => $('snap').click(),
      v: () => $('select').click(),
      r: () => insert('rect'),
      o: () => insert('ellipse'),
      t: () => insert('text'),
      '?': help,
      p: () => previewDesign(),
      '/': commandMenu,
    }[k];
  if (action) {
    e.preventDefault();
    action();
  }
}
function help() {
  dialog(
    'Canvas shortcuts',
    '<p>Drag outside a page to pan. Drag from empty space inside a page to select multiple objects. Double-click text to edit it. Drag a title to move a whole page.</p><p><b>Ctrl or ⌘ + K</b> &nbsp; Quick actions<br><b>Shift + F</b> &nbsp; Toggle panels<br><b>P</b> &nbsp; Preview<br><b>H / V</b> &nbsp; Pan / select<br><b>0 / Shift 1</b> &nbsp; Fit active page / fit all<br><b>S / Alt</b> &nbsp; Toggle snapping / suspend<br><b>Shift + click</b> &nbsp; Select multiple objects<br><b>Ctrl or ⌘ + click</b> &nbsp; Cycle overlapping layers<br><b>Ctrl or ⌘ + G</b> &nbsp; Group layers<br><b>Ctrl or ⌘ + Shift + G</b> &nbsp; Ungroup<br><b>Double-click a group</b> &nbsp; Select one layer<br><b>Shift + A</b> &nbsp; Auto Layout<br><b>Ctrl or ⌘ + Alt + K</b> &nbsp; Components<br><b>Shift + rotate</b> &nbsp; 15° steps<br><b>Ctrl or ⌘ + D</b> &nbsp; Duplicate selection<br><b>T, R, O</b> &nbsp; Text, rectangle, ellipse</p>' +
      button('credits', 'Asset credits', 'file'),
  );
  act('credits', credits);
}

// Project pointer displacement onto the object's local axes and hold the opposite corner fixed.
function resizeCorner(l, orig, corner, dx, dy, ev, references) {
  const theta = ((orig.rotation || 0) * Math.PI) / 180,
    cos = Math.cos(theta),
    sin = Math.sin(theta);
  const sx = corner.endsWith('e') ? 1 : -1,
    sy = corner.startsWith('s') ? 1 : -1;
  const lock = ev.shiftKey || ['image', 'icon', 'art', 'vector'].includes(l.kind);
  let dw = sx * (dx * cos + dy * sin),
    dh = sy * (dy * cos - dx * sin);
  if (lock) {
    const k = clamp(
      (dw * orig.w + dh * orig.h) / (orig.w ** 2 + orig.h ** 2) + 1,
      8 / Math.min(orig.w, orig.h),
      4320 / Math.max(orig.w, orig.h),
    );
    dw = orig.w * (k - 1);
    dh = orig.h * (k - 1);
  }
  const place = () => {
    l.w = clamp(orig.w + dw, 8, 4320);
    l.h = clamp(orig.h + dh, 8, 4320);
    const ax = (l.w - orig.w) / 2,
      ay = (l.h - orig.h) / 2;
    l.x = orig.x - ax + cos * sx * ax - sin * sy * ay;
    l.y = orig.y - ay + cos * sy * ay + sin * sx * ax;
  };
  place();
  const d = guides([l], references, ev.altKey || !!theta, corner);
  if (lock) {
    if (d.x) {
      dw += d.x * sx;
      dh = (dw * orig.h) / orig.w;
    } else if (d.y) {
      dh += d.y * sy;
      dw = (dh * orig.w) / orig.h;
    }
  } else {
    dw += d.x * sx;
    dh += d.y * sy;
  }
  place();
}
function measureAt(e, value, r = $('desk').getBoundingClientRect()) {
  const m = $('measure');
  m.hidden = false;
  m.textContent = value;
  // A percentage translation uses the label's own width. Let CSS keep it
  // on the desk without forcing synchronous layout on every pointer move.
  const x = e.clientX - r.left + 15,
    y = clamp(e.clientY - r.top + 18, 4, r.height - 40);
  m.style.transform = `translate(clamp(4px, ${x}px, ${r.width - 6}px - 100%), ${y}px)`;
}
function endMeasure() {
  $('measure').hidden = true;
  view.classList.remove('moving');
}

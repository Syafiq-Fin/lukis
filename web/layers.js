// Scenes are painted back to front. This panel always works in front-to-back order.
Object.assign(icons, {
  layerGrip: 'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1',
  layerLocked: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 15v2',
  layerOpen: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 15v2',
  layerHidden: 'M3 3l18 18M10 5q7-1 12 7l-3 4M5 7l-3 5q8 12 15 6M9 10a3 3 0 0 0 5 5',
  layerDown: 'M12 4v16M5 13l7 7 7-7',
  layerSelect: 'M8 4H4v4M16 4h4v4M4 16v4h4M16 20h4v-4M8 12l3 3 5-6',
});

function drawLayers() {
  const panelEl = $('panel');
  const stack = [...design().layers].reverse();
  const ids = stack.map((l) => l.id);
  const available = stack.filter((l) => !l.locked).map((l) => l.id);
  const previous = $('layerStack');
  const scroll = previous?.scrollTop || 0;
  const name = (l) =>
    typeof l.label === 'string' && l.label ? l.label : String(label(l) || cap(l.kind));
  const kinds = {
    text: 'text',
    button: 'text',
    ellipse: 'ellipse',
    art: 'photo',
    image: 'photo',
    vector: 'shapes',
    motif: 'star',
    icon: 'shapes',
    checks: 'library',
  };
  const tool = (action, glyph, title) =>
    '<button type="button" data-action="' +
    action +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '">' +
    icon(glyph) +
    '</button>';

  panelEl.innerHTML =
    '<section id="layerPanel" aria-label="Layer order">' +
    '<div class="ly-head"><h3 class="ellipsis"></h3><span class="ly-count">' +
    stack.length +
    '</span>' +
    tool('all', 'layerSelect', 'Select all unlocked layers') +
    tool('help', 'help', 'Layer shortcuts') +
    '</div>' +
    '<div id="layerStack" role="list" aria-label="Layers, front to back"></div>' +
    '<div class="ly-footer" hidden>' +
    '<button type="button" data-action="edit"></button>' +
    tool('up', 'up', 'Move forward (Alt + ↑)') +
    tool('down', 'layerDown', 'Move backward (Alt + ↓)') +
    tool('clear', 'close', 'Clear selection (Esc)') +
    '</div>' +
    '<span class="ly-status" role="status"></span></section>';
  const root = $('layerPanel');
  const list = $('layerStack');
  const control = (action, el = root) => el.querySelector('[data-action="' + action + '"]');
  const heading = root.querySelector('h3');
  heading.title = heading.textContent = boardTitle(board());
  control('all').disabled = !available.length;
  if (!stack.length) {
    list.innerHTML = '<p class="ly-empty">No layers yet. Add text, a shape or a photo.</p>';
  }

  // A rename changes only the project label, never the visible or CSV-linked text.
  function updateName(el, l) {
    const text = name(l);
    el.querySelector('.ly-name').textContent = text;
    for (const b of el.querySelectorAll('button')) {
      const action = {
        grip: 'Select or drag',
        inspect: l.locked ? 'Locked' : 'Edit',
        rename: 'Rename',
        lock: l.locked ? 'Unlock' : 'Lock',
        eye: l.hidden ? 'Show' : 'Hide',
      }[b.dataset.action];
      b.title = action + ' ' + text;
      b.setAttribute('aria-label', b.title);
    }
  }
  const rows = stack.map((l) => {
    const el = document.createElement('div');
    el.className = 'ly-row';
    el.dataset.layer = l.id;
    el.setAttribute('role', 'listitem');
    el.classList.toggle('ly-hidden', !!l.hidden);
    el.classList.toggle('ly-locked', !!l.locked);
    el.innerHTML =
      tool('grip', 'layerGrip', '') +
      '<button type="button" data-action="inspect" class="item">' +
      icon(kinds[l.kind] || 'rect') +
      '<span class="ly-name ellipsis"></span></button>' +
      tool('rename', 'pencil', '') +
      tool('lock', l.locked ? 'layerLocked' : 'layerOpen', '') +
      tool('eye', l.hidden ? 'layerHidden' : 'eye', '');
    control('grip', el).disabled = !!l.locked;
    control('inspect', el).setAttribute('aria-disabled', !!l.locked);
    updateName(el, l);
    list.append(el);
    return el;
  });

  function refresh() {
    for (const el of rows) {
      const active = selection.has(el.dataset.layer);
      const grip = control('grip', el);
      el.classList.toggle('ly-selected', active);
      grip.setAttribute('aria-pressed', active);
      grip.innerHTML = icon(active ? 'check' : 'layerGrip');
    }
    const count = selection.size;
    root.querySelector('.ly-footer').hidden = !count;
    control('edit').textContent = count === 1 ? 'Edit layer' : 'Edit ' + count + ' layers';
    control('up').disabled = ids.slice(0, count).every((id) => selection.has(id));
    control('down').disabled = ids.slice(ids.length - count).every((id) => selection.has(id));
  }
  refresh();
  list.scrollTop = scroll;
  if (!previous && selected) rows[ids.indexOf(selected)]?.scrollIntoView({ block: 'nearest' });

  function choose(next, primary) {
    selection = new Set(next);
    selected = selection.has(primary) ? primary : [...selection].pop() || '';
    refresh();
    hit();
  }
  function toggle(id) {
    if (!available.includes(id)) return;
    const next = new Set(selection);
    if (!next.delete(id)) next.add(id);
    choose(next, id);
  }
  function refocus(id, action, message) {
    const el = [...document.querySelectorAll('#layerStack .ly-row')].find(
      (r) => r.dataset.layer === id,
    );
    if (!el) return;
    control(action, el).focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
    if (message) $('layerPanel').querySelector('.ly-status').textContent = message;
  }
  function flip(id, action) {
    const hide = action === 'eye';
    edit(() => {
      const l = changeScene().layers.find((a) => a.id === id);
      if (hide) {
        l.hidden = !l.hidden;
        delete doc.approved[key()];
      } else {
        l.locked = !l.locked;
        if (l.locked && selection.delete(id) && selected === id)
          selected = [...selection].pop() || '';
      }
    });
    refocus(id, action);
  }
  function rename(el, l) {
    if (el.querySelector('input')) return;
    const input = document.createElement('input');
    input.className = 'ly-input';
    input.setAttribute('aria-label', 'Layer name');
    input.maxLength = 100;
    input.value = name(l);
    el.append(input);
    input.focus();
    input.select();
    function finish(commit, focus) {
      input.onblur = null;
      input.remove();
      const value = input.value.trim();
      if (commit && value !== name(l) && (value || l.label)) {
        // A blur can be the first half of a click on another row. Keep its DOM intact.
        edit(() => {
          const target = changeScene().layers.find((a) => a.id === l.id);
          if (value) target.label = value;
          else delete target.label;
          stack[ids.indexOf(l.id)] = target;
          updateName(el, target);
        }, 'field');
      }
      if (focus) control('inspect', el).focus();
    }
    input.onblur = () => finish(true, false);
    input.onkeydown = (e) => {
      if (e.isComposing || !['Enter', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      finish(e.key === 'Enter', true);
    };
  }

  // Pointer drops move the selection as a block. Arrow steps move each run
  // one place while retaining gaps between non-adjacent selected layers.
  function reorder(id, move) {
    if (!available.includes(id)) return;
    const moving = selection.has(id) ? selection : new Set([id]);
    const before = [...ids];
    let order;
    if (move === 'up' || move === 'down') {
      if (move === 'down') before.reverse();
      for (let i = 1; i < before.length; i++) {
        if (moving.has(before[i]) && !moving.has(before[i - 1])) {
          [before[i - 1], before[i]] = [before[i], before[i - 1]];
        }
      }
      order = move === 'down' ? before.reverse() : before;
    } else {
      order = ids.filter((k) => !moving.has(k));
      const index = ids.slice(0, move).filter((k) => !moving.has(k)).length;
      order.splice(index, 0, ...ids.filter((k) => moving.has(k)));
    }
    if (ids.every((k, i) => k === order[i])) return;
    edit(() => {
      const scene = changeScene();
      const byId = new Map(scene.layers.map((a) => [a.id, a]));
      scene.layers = [...order].reverse().map((k) => byId.get(k));
      delete doc.approved[key()];
      selection = moving;
      selected = id;
    });
    refocus(
      id,
      'inspect',
      'Layer moved to position ' + (order.indexOf(id) + 1) + ' of ' + ids.length,
    );
  }
  function inspect() {
    tab = 'design';
    panel();
    $('done')?.focus({ preventScroll: true });
  }
  function helpLayers() {
    dialog(
      'Layer shortcuts',
      '<p>The top layer appears in front. Drag a grip to reorder, or click it to add a layer to your selection.</p>' +
        '<p><b>↑ / ↓</b> &nbsp; Focus a layer<br><b>Space or Shift + click</b> &nbsp; Toggle selection' +
        '<br><b>Enter</b> &nbsp; Edit in Design<br><b>F2</b> &nbsp; Rename' +
        '<br><b>H / L</b> &nbsp; Hide or lock<br><b>Alt + ↑ / ↓</b> &nbsp; Move one step' +
        '<br><b>Alt + Home / End</b> &nbsp; Bring to front or send to back</p>',
    );
  }
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const action = b.dataset.action;
    const el = b.closest('.ly-row');
    const id = el?.dataset.layer;
    switch (action) {
      case 'all':
        return choose(available);
      case 'help':
        return helpLayers();
      case 'clear':
        choose([]);
        return control('all').focus();
      case 'edit':
        return inspect();
      case 'up':
      case 'down':
        return reorder(selected, action);
      case 'lock':
      case 'eye':
        return flip(id, action);
      case 'rename':
        return rename(el, stack[ids.indexOf(id)]);
      case 'grip':
        return toggle(id);
      case 'inspect':
        if (!available.includes(id)) return control('lock', el).focus();
        if (e.shiftKey || e.ctrlKey || e.metaKey) return toggle(id);
        if (selection.size > 1 && selection.has(id)) return inspect();
        return pick(id);
    }
  };
  root.onkeydown = (e) => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey) return;
    const el = e.target.closest('.ly-row');
    const id = el?.dataset.layer;
    const i = ids.indexOf(id);
    const key = e.key.toLowerCase();
    const nav = { arrowup: 'up', arrowdown: 'down', home: 0, end: ids.length };
    let act;
    if (key === 'escape' && selection.size) act = () => choose([]);
    else if (!el) return;
    else if (Object.hasOwn(nav, key)) {
      const move = nav[key];
      if (e.altKey) act = () => reorder(id, move);
      else {
        const pos = move === 'up' ? i - 1 : move === 'down' ? i + 1 : move;
        act = () => control('inspect', rows[clamp(pos, 0, ids.length - 1)]).focus();
      }
    } else if (key === 'f2') act = () => rename(el, stack[i]);
    else if (key === 'l' || key === 'h') act = () => flip(id, key === 'l' ? 'lock' : 'eye');
    else if (key === ' ' && e.target.matches('.item')) act = () => toggle(id);
    else if (key.startsWith('arrow')) act = () => {};
    if (act) {
      e.stopPropagation();
      e.preventDefault();
      act();
    }
  };
  list.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const handle = e.target.closest('button');
    if (!handle || !['grip', 'inspect'].includes(handle.dataset.action)) return;
    if (e.pointerType === 'touch' && handle.dataset.action !== 'grip') return;
    const id = handle.closest('.ly-row').dataset.layer;
    if (!available.includes(id)) return;
    dragLayerRow(e, handle, list, rows, selection.has(id) ? selection : new Set([id]), (slot) =>
      reorder(id, slot),
    );
  };
}

function dragLayerRow(start, handle, list, rows, moving, drop) {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const marker = document.createElement('div');
  marker.className = 'ly-drop';
  const pointer = start.pointerId;
  let frame = 0,
    slot = -1,
    x = start.clientX,
    y = start.clientY;
  function place() {
    const box = list.getBoundingClientRect();
    const outside = x < box.left || x > box.right || y < box.top - 12 || y > box.bottom + 12;
    marker.hidden = outside;
    if (outside) {
      slot = -1;
      return;
    }
    const local = list.scrollTop + y - box.top;
    const first = rows[0];
    const step = first.offsetHeight;
    slot = clamp(Math.round((local - first.offsetTop) / step), 0, rows.length);
    marker.style.top = first.offsetTop + slot * step + 'px';
  }
  function scroll() {
    if (!list.isConnected) return stop();
    const box = list.getBoundingClientRect();
    if (!marker.hidden && (y < box.top + 28 || y > box.bottom - 28)) {
      list.scrollTop += y < box.top + 28 ? -6 : 6;
      place();
    }
    frame = requestAnimationFrame(scroll);
  }
  function stop() {
    controller.abort();
    cancelAnimationFrame(frame);
    if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
    if (!marker.isConnected) return;
    marker.remove();
    list.classList.remove('ly-dragging');
    for (const row of rows) row.classList.remove('ly-lifted');
    // A captured pointer can also dispatch click after release, even on a cancelled drop.
    handle.addEventListener('click', (e) => e.stopPropagation(), {
      once: true,
      signal: suppress.signal,
    });
    setTimeout(() => suppress.abort(), 0);
  }
  const suppress = new AbortController();
  handle.setPointerCapture(pointer);
  handle.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== pointer) return;
      x = e.clientX;
      y = e.clientY;
      if (!marker.isConnected) {
        if (Math.hypot(x - start.clientX, y - start.clientY) < 5) return;
        list.append(marker);
        list.classList.add('ly-dragging');
        for (const row of rows) row.classList.toggle('ly-lifted', moving.has(row.dataset.layer));
        frame = requestAnimationFrame(scroll);
      }
      place();
    },
    options,
  );
  handle.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== pointer) return;
      const commit = marker.isConnected && slot >= 0;
      stop();
      if (commit) drop(slot);
    },
    options,
  );
  handle.addEventListener('lostpointercapture', stop, options);
  handle.addEventListener('pointercancel', stop, options);
  window.addEventListener('blur', stop, options);
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      stop();
    },
    { ...options, capture: true },
  );
}

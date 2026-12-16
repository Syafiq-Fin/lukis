// Scenes are painted back to front. This panel always works in front-to-back order.
Object.assign(icons, {
  layerFolder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  layerExpand: 'M6 9l6 6 6-6',
  layerRight: 'M9 6l6 6-6 6',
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
    '<button type="button" data-action="group" hidden></button>' +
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

  // Display a folder at its frontmost member. Only an explicit reorder
  // changes the flat paint order, even for a non-contiguous selection.
  const groups = componentGroups(stack, 'layerGroup');
  const entries = [];
  for (const l of stack) {
    const members = groups.get(l.layerGroup?.id);
    if (!members || members.length < 2) entries.push({ layer: l });
    else if (members[0] === l) {
      entries.push({ folder: l.layerGroup, members });
      for (const layer of members) entries.push({ layer, parent: l.layerGroup.id });
    }
  }
  const entryFor = (el) => entries.find((entry) => entry.el === el);
  const membersOf = (entry) => entry.members || [entry.layer];
  const editable = (entry) =>
    membersOf(entry)
      .filter((l) => !l.locked)
      .map((l) => l.id);
  const titleOf = (entry) => entry.folder?.name || name(entry.layer);
  const state = (entry, prop) => membersOf(entry).every((l) => l[prop]);
  const folded = (id) => collapsedLayerGroups.has(layerGroupKey(id));
  function updateName(entry) {
    const { el, folder } = entry;
    const text = titleOf(entry);
    el.querySelector('.ly-name').textContent = text;
    for (const b of el.querySelectorAll('button')) {
      const action = {
        grip: 'Select or drag',
        fold: folder && folded(folder.id) ? 'Expand' : 'Collapse',
        inspect: state(entry, 'locked') ? 'Locked' : folder ? 'Select group' : 'Edit',
        rename: 'Rename',
        lock: state(entry, 'locked') ? 'Unlock' : 'Lock',
        eye: state(entry, 'hidden') ? 'Show' : 'Hide',
      }[b.dataset.action];
      b.title = action + ' ' + text;
      b.setAttribute('aria-label', b.title);
      if (b.dataset.action === 'grip') b.title += ' · Shift-click to select a range';
    }
  }
  function disclosure(entry) {
    const { el, folder } = entry;
    const closed = folded(folder.id);
    const button = control('fold', el);
    button.setAttribute('aria-expanded', !closed);
    button.innerHTML = icon(closed ? 'layerRight' : 'layerExpand');
    updateName(entry);
  }
  function fold(entry, closed = !folded(entry.folder.id)) {
    const id = entry.folder.id;
    if (closed) collapsedLayerGroups.add(layerGroupKey(id));
    else collapsedLayerGroups.delete(layerGroupKey(id));
    for (const row of entries) if (row.parent === id) row.el.hidden = closed;
    disclosure(entry);
  }
  for (const entry of entries) {
    const { layer, folder, parent, members } = entry;
    const el = (entry.el = document.createElement('div'));
    const locked = state(entry, 'locked'),
      hidden = state(entry, 'hidden');
    el.className = 'ly-row';
    if (layer) el.dataset.layer = layer.id;
    if (folder || parent) el.dataset.group = folder?.id || parent;
    if (folder) el.classList.add('ly-group');
    if (parent) {
      el.classList.add('ly-child');
      el.hidden = folded(parent);
    }
    el.setAttribute('role', 'listitem');
    el.classList.toggle('ly-hidden', hidden);
    el.classList.toggle('ly-locked', locked);
    el.innerHTML =
      (folder ? tool('fold', 'layerExpand', '') : tool('grip', 'layerGrip', '')) +
      '<button type="button" data-action="inspect" class="item">' +
      icon(folder ? 'layerFolder' : kinds[layer.kind] || 'rect') +
      '<span class="ly-name ellipsis"></span>' +
      (folder ? '<span class="ly-total">' + members.length + '</span>' : '') +
      '</button>' +
      tool('rename', 'pencil', '') +
      tool('lock', locked ? 'layerLocked' : 'layerOpen', '') +
      tool('eye', hidden ? 'layerHidden' : 'eye', '');
    if (folder) disclosure(entry);
    else {
      control('grip', el).disabled = locked;
      updateName(entry);
    }
    control('inspect', el).setAttribute('aria-disabled', locked);
    list.append(el);
  }

  function refresh() {
    for (const entry of entries) {
      const { el, folder } = entry;
      const ids = editable(entry);
      const active = !!ids.length && ids.every((id) => selection.has(id));
      el.classList.toggle('ly-selected', active);
      const toggle = control(folder ? 'inspect' : 'grip', el);
      toggle.setAttribute('aria-pressed', active);
      if (!folder) toggle.innerHTML = icon(active ? 'check' : 'layerGrip');
    }
    const count = selection.size;
    const action = layerGroupAction(stack);
    const group = control('group');
    group.hidden = !action;
    group.textContent = action;
    group.title =
      action === 'Ungroup' ? 'Ungroup (Ctrl or ⌘ + Shift + G)' : action + ' (Ctrl or ⌘ + G)';
    root.querySelector('.ly-footer').hidden = !count;
    control('edit').textContent = count === 1 ? 'Edit layer' : 'Edit ' + count + ' layers';
    control('up').disabled = ids.slice(0, count).every((id) => selection.has(id));
    control('down').disabled = ids.slice(ids.length - count).every((id) => selection.has(id));
  }
  const activeRow = () => entries.find((entry) => entry.layer?.id === selected);
  refresh();
  list.scrollTop = scroll;
  if (!previous && selected) {
    const row = activeRow();
    const visible = row?.el.hidden ? entries.find((e) => e.folder?.id === row.parent) : row;
    visible?.el.scrollIntoView({ block: 'nearest' });
  }

  function choose(next, primary) {
    selection = new Set(next);
    selected = selection.has(primary) ? primary : [...selection].pop() || '';
    refresh();
    hit();
  }
  function toggle(entry, range = false) {
    let ids = editable(entry);
    if (!ids.length) return;
    const next = new Set(selection);
    if (range && activeRow()) {
      const a = entries.indexOf(activeRow()),
        b = entries.indexOf(entry);
      ids = entries.slice(Math.min(a, b), Math.max(a, b) + 1).flatMap(editable);
    }
    const remove = !range && ids.every((id) => selection.has(id));
    for (const id of ids) {
      if (remove) next.delete(id);
      else next.add(id);
    }
    choose(next, editable(entry)[0]);
  }
  function refocus(entry, action, message) {
    const selector = entry.folder
      ? '.ly-group[data-group="' + CSS.escape(entry.folder.id) + '"]'
      : '[data-layer="' + CSS.escape(entry.layer.id) + '"]';
    const el = $('layerStack')?.querySelector(selector);
    if (!el) return;
    control(action, el).focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
    if (message) $('layerPanel').querySelector('.ly-status').textContent = message;
  }
  function flip(entry, action) {
    const prop = action === 'eye' ? 'hidden' : 'locked';
    const on = !state(entry, prop);
    const ids = new Set(membersOf(entry).map((l) => l.id));
    changeLayer(
      (_, scene) => {
        // Preserve an individual lock or hidden state across a folder toggle.
        const previous =
          on || !entry.folder
            ? false
            : scene.layers.some((l) => ids.has(l.id) && l.layerGroup[prop]);
        for (const l of scene.layers) {
          if (!ids.has(l.id)) continue;
          if (entry.folder && on && !l[prop]) l.layerGroup[prop] = true;
          if (!previous || l.layerGroup[prop]) l[prop] = on;
          if (l.layerGroup && (!entry.folder || !on)) delete l.layerGroup[prop];
          if (l.locked) selection.delete(l.id);
        }
        if (!selection.has(selected)) selected = [...selection].pop() || '';
      },
      'all',
      prop === 'hidden',
    );
    refocus(entry, action);
  }
  function rename(entry) {
    const { el, folder, layer } = entry;
    if (el.querySelector('input')) return;
    const input = document.createElement('input');
    input.className = 'ly-input';
    input.setAttribute('aria-label', folder ? 'Group name' : 'Layer name');
    input.maxLength = 100;
    input.value = titleOf(entry);
    el.append(input);
    input.focus();
    input.select();
    function finish(commit, focus) {
      input.onblur = null;
      input.remove();
      const value = input.value.trim();
      if (commit && value !== titleOf(entry) && (value || layer?.label)) {
        // A blur can be the first half of a click on another row. Keep its DOM intact.
        changeLayer(
          (_, scene) => {
            if (folder) {
              for (const l of scene.layers)
                if (l.layerGroup?.id === folder.id) l.layerGroup.name = value;
              entry.folder = { ...folder, name: value };
            } else {
              const target = scene.layers.find((a) => a.id === layer.id);
              if (value) target.label = value;
              else delete target.label;
              entry.layer = stack[ids.indexOf(layer.id)] = target;
            }
            updateName(entry);
          },
          'field',
          false,
        );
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
  const visibleRows = () => entries.filter((e) => !e.el.hidden);
  function movingIds(entry) {
    const ids = editable(entry);
    return ids.length && ids.every((id) => selection.has(id)) ? selection : new Set(ids);
  }

  // Moving one child within a folder swaps only that folder's paint slots.
  // A folder drag or a multi-selection drop explicitly gathers the selected
  // layers into a block, retaining their internal order.
  function reorder(entry, move, moving = movingIds(entry)) {
    if (!moving.size) return;
    const inside = entry.parent && groups.get(entry.parent);
    const within =
      inside &&
      moving.size < inside.length &&
      inside.filter((l) => moving.has(l.id)).length === moving.size;
    const before = within ? inside.map((l) => l.id) : [...ids];
    let order;
    if (move === 'up' || move === 'down') {
      if (move === 'down') before.reverse();
      // Step past a neighbouring folder as one unit. Do not split its
      // contiguous members when moving another layer up or down.
      const units = [];
      const parent = new Map(stack.map((l) => [l.id, l.layerGroup?.id]));
      for (const id of before) {
        const prev = units.at(-1)?.[0];
        if (
          !within &&
          parent.get(id) &&
          parent.get(id) === parent.get(prev) &&
          moving.has(id) === moving.has(prev)
        )
          units.at(-1).push(id);
        else units.push([id]);
      }
      for (let i = 1; i < units.length; i++) {
        if (moving.has(units[i][0]) && !moving.has(units[i - 1][0]))
          [units[i - 1], units[i]] = [units[i], units[i - 1]];
      }
      order = move === 'down' ? units.flat().reverse() : units.flat();
    } else {
      order = before.filter((k) => !moving.has(k));
      const index = before.slice(0, move).filter((k) => !moving.has(k)).length;
      order.splice(index, 0, ...before.filter((k) => moving.has(k)));
    }
    if (within) {
      const children = new Set(before);
      let i = 0;
      const sorted = order;
      order = ids.map((id) => (children.has(id) ? sorted[i++] : id));
    }
    if (ids.every((k, i) => k === order[i])) return;
    changeLayer((_, scene) => {
      const byId = new Map(scene.layers.map((a) => [a.id, a]));
      scene.layers = [...order].reverse().map((k) => byId.get(k));
      selection = new Set(moving);
      selected = editable(entry)[0];
    });
    const focus = entry.el.hidden ? entries.find((e) => e.folder?.id === entry.parent) : entry;
    refocus(focus, 'inspect', 'Moved ' + titleOf(focus));
  }
  function inspect() {
    tab = 'design';
    panel();
    $('done')?.focus({ preventScroll: true });
  }
  function helpLayers() {
    dialog(
      'Layer shortcuts',
      '<p>Hover a layer or its artwork to find the other. Click a grip to select a layer. Shift-click another grip to select a range.</p>' +
        '<p><b>Ctrl or ⌘ + G</b> &nbsp; Group selected layers<br><b>Ctrl or ⌘ + Shift + G</b> &nbsp; Ungroup</p>' +
        '<p>Click a folder name to select its layers. Drag the name to reorder them together. Double-click the artwork to select a single member.</p>' +
        '<p><b>↑ / ↓</b> &nbsp; Focus a layer<br><b>Space or Shift + click</b> &nbsp; Toggle selection' +
        '<br><b>Enter</b> &nbsp; Select group or edit layer<br><b>F2</b> &nbsp; Rename' +
        '<br><b>H / L</b> &nbsp; Hide or lock<br><b>Alt + ↑ / ↓</b> &nbsp; Move one step' +
        '<br><b>Alt + Home / End</b> &nbsp; Bring to front or send to back</p>',
    );
  }
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const action = b.dataset.action;
    const entry = entryFor(b.closest('.ly-row'));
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
      case 'group':
        return layerGroupAction() === 'Ungroup' ? ungroupLayers() : groupLayers();
      case 'fold':
        return fold(entry);
      case 'up':
      case 'down':
        return reorder(activeRow(), action);
      case 'lock':
      case 'eye':
        return flip(entry, action);
      case 'rename':
        return rename(entry);
      case 'grip':
        return toggle(entry, e.shiftKey);
      case 'inspect': {
        const ids = editable(entry);
        if (!ids.length) return control('lock', entry.el).focus();
        if (e.shiftKey || e.ctrlKey || e.metaKey) return toggle(entry);
        if (entry.folder) return choose(ids, ids[0]);
        if (!entry.parent && selection.size > 1 && selection.has(ids[0])) return inspect();
        return pick(ids[0]);
      }
    }
  };
  root.onkeydown = (e) => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey) return;
    const entry = entryFor(e.target.closest('.ly-row'));
    const rows = visibleRows();
    const i = rows.indexOf(entry);
    const key = e.key.toLowerCase();
    const nav = {
      arrowup: 'up',
      arrowdown: 'down',
      home: 0,
      end: Math.max(ids.length, rows.length),
    };
    let act;
    if (key === 'escape' && selection.size) act = () => choose([]);
    else if (!entry) return;
    else if (Object.hasOwn(nav, key)) {
      const move = nav[key];
      if (e.altKey) act = () => reorder(entry, move);
      else {
        const pos = move === 'up' ? i - 1 : move === 'down' ? i + 1 : move;
        act = () => control('inspect', rows[clamp(pos, 0, rows.length - 1)].el).focus();
      }
    } else if (key === 'f2') act = () => rename(entry);
    else if (key === 'l' || key === 'h') act = () => flip(entry, key === 'l' ? 'lock' : 'eye');
    else if (key === ' ' && e.target.matches('.item')) act = () => toggle(entry);
    else if (entry.folder && ['arrowleft', 'arrowright'].includes(key))
      act = () => fold(entry, key === 'arrowleft');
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
    const entry = entryFor(handle.closest('.ly-row'));
    if (e.pointerType === 'touch' && handle.dataset.action !== 'grip' && !entry.folder) return;
    if (!editable(entry).length) return;
    const moving = movingIds(entry);
    const rows = visibleRows();
    dragLayerRow(
      e,
      handle,
      list,
      rows.map((e) => e.el),
      moving,
      (slot) => {
        const target = rows[slot];
        if (entry.parent) {
          const children = groups.get(entry.parent);
          if (
            moving.size < children.length &&
            children.filter((l) => moving.has(l.id)).length === moving.size
          ) {
            const start = rows.findIndex((row) => row.parent === entry.parent);
            return reorder(entry, clamp(slot - start, 0, children.length), moving);
          }
        }
        const at = !target ? ids.length : ids.indexOf(membersOf(target)[0].id);
        reorder(entry, at, moving);
      },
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
        for (const row of rows)
          row.classList.toggle(
            'ly-lifted',
            moving.has(row.dataset.layer) ||
              (row.classList.contains('ly-group') && row.contains(handle)),
          );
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

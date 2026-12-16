// A component is a set of ordinary, renderable layers. The source owns the
// group matching its own id. A part id survives copies, the layer id does not.
// Keep metadata in the document so SVG, PNG and offline Rust need no resolver.
function componentGroups(layers, field = 'component') {
  const result = new Map();
  for (const l of layers) {
    const ref = l[field];
    if (!ref) continue;
    const id = field === 'component' ? ref.group : ref.id;
    if (!result.has(id)) result.set(id, []);
    result.get(id).push(l);
  }
  return result;
}

function componentPeers(scene, layer) {
  if (layer.layerGroup) return folderPeers(scene, layer);
  const items = layer.component
    ? scene.layers.filter((l) => l.component?.group === layer.component.group)
    : layer.flow
      ? scene.layers.filter((l) => l.flow?.id === layer.flow.id)
      : [layer];
  if (items.some((l) => l.locked)) return [layer.id];
  return items.filter((l) => !l.hidden).map((l) => l.id);
}

function componentLibrary(project = doc, working = null) {
  const library = new Map();
  for (const [id, saved] of Object.entries(project.scenes)) {
    const scene = working && id === key() ? working : saved;
    for (const [group, layers] of componentGroups(scene.layers)) {
      const c = layers[0].component;
      if (group === c.id) library.set(group, { id, scene, layers, name: c.name, count: 0 });
    }
  }
  return library;
}

// Independent board copies keep their local layout, never a second source.
function separateComponents(scene) {
  for (const l of scene.layers) delete l.component;
  for (const items of componentGroups(scene.layers, 'flow').values()) {
    const id = uid();
    for (const l of items) l.flow = { ...l.flow, id };
  }
}

function validateComponents(project) {
  const valid = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
  const seen = new Set();
  const reject = () => {
    throw Error('Invalid component or Auto Layout group.');
  };
  for (const scene of Object.values(project.scenes)) {
    for (const l of scene.layers) {
      const c = l.component,
        f = l.flow,
        g = l.layerGroup;
      if (g !== undefined && (!g || !valid(g.id) || typeof g.name !== 'string' ||
          !g.name.trim() || g.name.length > 100 ||
          (g.locked !== undefined && typeof g.locked !== 'boolean') ||
          (g.hidden !== undefined && typeof g.hidden !== 'boolean')))
        throw Error('Invalid layer group.');
      if (
        c !== undefined &&
        (!c ||
          ![c.id, c.group, c.part].every(valid) ||
          typeof c.name !== 'string' ||
          !c.name.trim() ||
          c.name.length > 60 ||
          (c.overrides !== undefined &&
            (!Array.isArray(c.overrides) ||
              c.overrides.length > 32 ||
              !c.overrides.every((k) => componentProperties.includes(k)))) ||
          ['title', 'price', 'cta'].includes(l.id))
      )
        reject();
      if (
        f !== undefined &&
        (!f ||
          !valid(f.id) ||
          !['x', 'y'].includes(f.axis) ||
          !['start', 'center', 'end'].includes(f.align) ||
          ![f.gap, f.pad].every((v) => Number.isFinite(v) && v >= 0 && v <= 2000) ||
          !Number.isInteger(f.order) ||
          f.order < 0 ||
          f.order > 99)
      )
        reject();
    }
    for (const [group, list] of componentGroups(scene.layers)) {
      if (
        seen.has(group) ||
        new Set(list.map((l) => l.component.part)).size !== list.length ||
        list.some((l) => l.component.id !== list[0].component.id)
      )
        reject();
      seen.add(group);
    }
    for (const list of componentGroups(scene.layers, 'flow').values()) {
      const first = list[0].flow;
      if (
        new Set(list.map((l) => l.flow.order)).size !== list.length ||
        list.some((l) => ['axis', 'align', 'gap', 'pad'].some((k) => l.flow[k] !== first[k]))
      )
        reject();
    }
  }
}

// The outer frame starts at the upper-left visual bound minus padding. Use
// rotated bounds, so tilted type and icons have the same gap as straight ones.
function flowFrame(items, pad = 0) {
  const x = span(items, 'x'),
    y = span(items, 'y');
  return { x: x[0] - pad, y: y[0] - pad, w: x[2] - x[0] + 2 * pad, h: y[2] - y[0] + 2 * pad };
}
function flowPlace(items, frame) {
  const visible = items.filter((l) => !l.hidden).sort((a, b) => a.flow.order - b.flow.order);
  if (!visible.length) return;
  const { axis, gap, pad, align } = visible[0].flow;
  const cross = axis === 'x' ? 'y' : 'x';
  const extent = (l) => bounds(l)[axis === 'x' ? 'h' : 'w'];
  const limit = Math.max(...visible.map(extent));
  let cursor = frame[axis] + pad;
  for (const l of visible) {
    const rect = bounds(l);
    const offset = (limit - extent(l)) * { start: 0, center: 0.5, end: 1 }[align];
    l[axis] += cursor - rect[axis];
    l[cross] += frame[cross] + pad + offset - rect[cross];
    cursor += rect[axis === 'x' ? 'w' : 'h'] + gap;
    delete l.cover;
  }
}

function reflowScene(scene, before) {
  const previous = before && componentGroups(before.layers, 'flow');
  for (const [id, items] of componentGroups(scene.layers, 'flow')) {
    if (items.length < 2) {
      delete items[0].flow;
      continue;
    }
    if (items.some((l) => l.locked)) continue;
    const old = previous?.get(id)?.filter((l) => !l.hidden);
    const visible = items.filter((l) => !l.hidden);
    if (!visible.length) continue;
    // Translating the entire selection keeps the new origin. Editing a child
    // instead reflows its siblings from the original outer edge.
    const prior = new Map(old?.map((l) => [l.id, l]));
    const movedTogether =
      old?.length === visible.length &&
      visible.every((l) => {
        const a = prior.get(l.id),
          b = prior.get(visible[0].id);
        return (
          a &&
          b &&
          a.w === l.w &&
          a.h === l.h &&
          a.rotation === l.rotation &&
          Math.abs(l.x - a.x - (visible[0].x - b.x)) < 0.001 &&
          Math.abs(l.y - a.y - (visible[0].y - b.y)) < 0.001
        );
      });
    if (movedTogether && !previous.get(id).some((l) => l.locked)) continue;
    const base = old?.length ? old : visible;
    flowPlace(items, flowFrame(base, base[0].flow.pad));
  }
}

// Local copy edits are explicit overrides, never changes to the original.
// Keep this allow-list narrow so arbitrary imported keys cannot be assigned.
const componentProperties = [
  'text',
  'fill',
  'font',
  'align',
  'px',
  'weight',
  'italic',
  'underline',
  'tracking',
  'leading',
  'rotation',
  'opacity',
  'hidden',
  'w',
  'h',
  'label',
  'original',
  'adjustments',
  'photoId',
  'brandLinks',
];
function rememberComponentChanges(before, items) {
  for (const l of items) {
    const old = before.get(l.id);
    if (!old) continue;
    const overrides = new Set(l.component.overrides);
    for (const k of componentProperties) if (!sameValues(old[k], l[k])) overrides.add(k);
    if (overrides.size) l.component.overrides = [...overrides];
  }
}

function componentPartsMatch(items, source) {
  if (!source || items.length !== source.layers.length) return false;
  const parts = new Set(source.layers.map((l) => l.component.part));
  return items.every((l) => parts.has(l.component.part));
}

function mirrorComponent(scene, items, source, reset = false) {
  if (!componentPartsMatch(items, source)) {
    // Removing a source never deletes someone else's artwork.
    for (const l of items) delete l.component;
    return;
  }
  if (items.some((l) => l.locked)) return;
  const origin = flowFrame(items),
    master = flowFrame(source.layers);
  const byPart = new Map(source.layers.map((l) => [l.component.part, l]));
  const group = items[0].component.group;
  const copies = new Map();
  for (const item of items) {
    const l = byPart.get(item.component.part);
    const next = structuredClone(l);
    next.id = item.id;
    if (item.layerGroup) next.layerGroup = item.layerGroup;
    else delete next.layerGroup;
    next.component.group = group;
    delete next.locked;
    if (next.flow) next.flow.id = group;
    next.x = origin.x + (l.x - master.x);
    next.y = origin.y + (l.y - master.y);
    const keys = !reset && item.component.overrides;
    if (keys?.length) {
      next.component.overrides = keys;
      for (const k of keys) {
        if (Object.hasOwn(item, k)) next[k] = item[k];
        else delete next[k];
      }
    }
    copies.set(item.component.part, next);
  }
  // Reorder within the copy's existing stack slots, preserving the layers
  // above, below and between them. A partial style override stays local.
  const ordered = source.layers.map((l) => copies.get(l.component.part));
  if (ordered.some((l) => l.component.overrides?.length)) {
    if (ordered.every((l) => l.flow)) flowPlace(ordered, flowFrame(ordered, ordered[0].flow.pad));
    if (ordered.some((l) => l.brandLinks)) detachBrandOverrides({ layers: ordered });
  }
  let index = 0;
  scene.layers = scene.layers.map((l) => (l.component?.group === group ? ordered[index++] : l));
}

function cleanOrphanComponents() {
  const library = componentLibrary();
  for (const [id, scene] of Object.entries(doc.scenes)) {
    const orphan = new Set();
    for (const items of componentGroups(scene.layers).values()) {
      const c = items[0].component;
      if (c.group !== c.id && !componentPartsMatch(items, library.get(c.id))) orphan.add(c.group);
    }
    if (!orphan.size) continue;
    const next = copyScene(scene);
    for (const l of next.layers) if (orphan.has(l.component?.group)) delete l.component;
    doc.scenes[id] = next;
  }
}

// Full-document edits (brand variable changes and layout settings) already
// have one undo checkpoint. Invalidate approvals only when artwork changed.
function refreshAllComponents() {
  const library = componentLibrary();
  for (const [id, scene] of Object.entries(doc.scenes)) {
    if (!scene.layers.some((l) => l.component && l.component.group !== l.component.id)) continue;
    const next = copyScene(scene);
    for (const items of componentGroups(next.layers).values()) {
      const c = items[0].component;
      if (c.group !== c.id) mirrorComponent(next, items, library.get(c.id));
    }
    if (sameValues(scene, next)) continue;
    const svg = render(next);
    if (doc.approved[id] && svg !== render(scene)) delete doc.approved[id];
    doc.scenes[id] = next;
  }
}

function syncComponents(before, after, step) {
  const grouped = (l) => l.component || l.flow;
  if (!after.layers.some(grouped) && !before.layers.some(grouped)) return;
  const previous = new Map(before.layers.map((l) => [l.id, l]));
  const added = after.layers.filter((l) => !previous.has(l.id) && grouped(l));
  let library;
  // Clipboard and inspector duplicates use fresh identities. Partial
  // selections are regular, independent layers.
  for (const items of componentGroups(added, 'flow').values()) {
    const id = uid();
    for (const l of items) {
      if (items.length > 1) l.flow = { ...l.flow, id };
      else delete l.flow;
    }
  }
  for (const items of componentGroups(added).values()) {
    library ??= componentLibrary();
    const source = library.get(items[0].component.id);
    const group = uid();
    for (const l of items) l.component = { ...l.component, group };
    mirrorComponent(after, items, source);
  }
  reflowScene(after, before);
  const old = componentGroups(before.layers);
  const groups = componentGroups(after.layers);
  const changed = new Set();
  for (const [id, items] of old) {
    if (items[0].component.id === id && !sameValues(items, groups.get(id))) changed.add(id);
  }
  for (const [id, items] of groups) {
    const c = items[0].component;
    if (id === c.id || !old.has(id)) continue;
    if (old.get(id).length !== items.length) {
      for (const l of items) delete l.component;
      continue;
    }
    rememberComponentChanges(previous, items);
    if (changed.has(c.id) || items.some((l) => previous.get(l.id)?.locked && !l.locked)) {
      library ??= componentLibrary(doc, after);
      mirrorComponent(after, items, library.get(c.id));
    }
  }
  // Unlock is normally a metadata-only operation. An unlocked copy that
  // catches up to a newer original may have changed its artwork too.
  if (
    doc.approved[key()] &&
    after.layers.some((l) => previous.get(l.id)?.locked && !l.locked) &&
    render(before) !== render(after)
  )
    delete doc.approved[key()];
  if (!changed.size) return;
  // Capture linked boards in the same inverse patch as the active edit. Do
  // not write through to any object already held by the undo stack.
  const sources = componentLibrary(doc, after);
  const updates = new Map();
  for (const [id, scene] of Object.entries(doc.scenes)) {
    if (id === key() || !scene.layers.some((l) => l.component && changed.has(l.component.id)))
      continue;
    const next = copyScene(scene);
    for (const items of componentGroups(next.layers).values()) {
      const c = items[0].component;
      if (changed.has(c.id) && c.group !== c.id) mirrorComponent(next, items, sources.get(c.id));
    }
    if (sameValues(next, scene)) continue;
    updates.set(id, next);
  }
  if (!updates.size) return;
  const extra = capturePages([...updates.keys()]);
  step.pages.push(...extra.pages);
  step.cost += extra.cost;
  for (const [id, next] of updates) {
    const svg = render(next);
    if (doc.approved[id] && svg !== render(doc.scenes[id])) delete doc.approved[id];
    doc.scenes[id] = next;
  }
}
function componentFocus(items) {
  selection = new Set(items.filter((l) => !l.locked && !l.hidden).map((l) => l.id));
  selected = [...selection].at(-1) || '';
  tab = 'design';
}
function componentJump(source) {
  closeDialog();
  go(source.id);
  componentFocus(source.layers);
  panel();
  hit();
  if (!selected) toast('Open Layers to show or unlock the source.');
}

// Crop a preview to the selected artwork. Keep rendered SVG in an image to
// avoid colliding with layer ids and filters on the main canvas.
function componentPreview(scene, layers, pad = 0) {
  const visible = layers.filter((l) => !l.hidden);
  const frame = flowFrame(visible.length ? visible : layers, pad);
  const svg = render({ ...scene, dither: undefined, layers })
    .replace(
      /width="1080" height="\d+" viewBox="[^"]+"/,
      'viewBox="' + [frame.x, frame.y, frame.w, frame.h].join(' ') + '"',
    )
    .replace(/<rect width="1080" height="\d+" fill="[^"]+"\/>/, '');
  return (
    '<img alt="" style="background:' +
    esc(scene.bg) +
    '" src="data:image/svg+xml,' +
    encodeURIComponent(svg) +
    '">'
  );
}

function createComponent(items, name) {
  closeDialog();
  const group = uid();
  const ids = new Set(items.map((l) => l.id));
  changeLayer(
    (_, scene) => {
      for (const l of scene.layers)
        if (ids.has(l.id)) {
          l.component = { id: group, group, part: uid(), name };
        }
    },
    'all',
    false,
  );
  if (!$('modal').open) toast('Component created · ' + name);
}

function insertComponent(source) {
  const fresh = structuredClone(source.layers);
  const frame = flowFrame(fresh);
  const adjust = source.id === key();
  const dx = adjust
    ? frame.x + frame.w + 40 < 1080
      ? 40
      : -40
    : Math.round(540 - frame.w / 2 - frame.x);
  const dy = adjust
    ? frame.y + frame.h + 40 < SIZES[size]
      ? 40
      : -40
    : Math.round(SIZES[size] / 2 - frame.h / 2 - frame.y);
  for (const l of fresh) {
    l.id = uid();
    l.x += dx;
    l.y += dy;
    delete l.locked;
  }
  closeDialog();
  tool('select');
  changeLayer((_, scene) => {
    if (scene.layers.length + fresh.length > 100)
      throw Error(
        'This board has room for ' +
          (100 - scene.layers.length) +
          ' more layers. Insert on another board.',
      );
    scene.layers.push(...fresh);
    componentFocus(fresh);
  });
  if (!$('modal').open) toast('Linked copy added · ' + source.name);
}

function componentsDialog() {
  const scene = design(),
    chosen = scene.layers.filter((l) => selection.has(l.id));
  const library = componentLibrary();
  for (const s of Object.values(doc.scenes)) {
    for (const [group, items] of componentGroups(s.layers)) {
      const id = items[0].component.id;
      if (id !== group && library.has(id)) library.get(id).count++;
    }
  }
  const current = chosen[0]?.component;
  const group =
    current &&
    chosen.every((l) => l.component?.group === current.group) &&
    scene.layers.filter((l) => l.component?.group === current.group);
  const source = group && library.get(current.id);
  const original = source && current.id === current.group;
  const layoutId = chosen[0]?.flow?.id;
  let hint = '',
    tools = '';
  if (group) {
    hint = !source
      ? 'This copy has lost its source. Detach it to reuse these layers.'
      : original
        ? 'Edit this original to update linked copies. Removing the component keeps all artwork.'
        : 'Text and style edits stay on this copy. Reset to follow every edit to the original.';
    if (group.some((l) => l.locked))
      hint = 'Unlock the full component in Layers to change its links.';
    else
      tools =
        '<div class="cpActions">' +
        (!original && source ? button('cpReset', 'Reset copy', 'reset') : '') +
        button('cpDetach', original ? 'Remove component' : 'Detach copy', 'link') +
        '</div>';
  } else if (!chosen.length)
    hint = 'Select artwork to make a component, or insert a linked copy from this project.';
  else if (chosen.some((l) => l.component))
    hint = 'Choose one component or select unlinked layers to create a new one.';
  else if (
    chosen.some(
      (l) =>
        ['price', 'title', 'cta'].includes(l.id) ||
        (l.id === 'restaurant-name' && row().restaurantKit),
    )
  )
    hint =
      'The selection includes live campaign fields. Duplicate them first to work with independent text.';
  else if (chosen.some((l) => l.hidden || l.locked))
    hint = 'Show and unlock the selection in Layers first.';
  else if (
    chosen.some((l) => l.flow?.id !== layoutId) ||
    (layoutId && scene.layers.some((l) => l.flow?.id === layoutId && !selection.has(l.id)))
  )
    hint = 'Select the entire Auto Layout group, or remove its layout first.';
  else {
    const initial =
      chosen.length === 1
        ? label(chosen[0]).trim().slice(0, 60)
        : 'Component ' + (library.size + 1);
    tools =
      '<form id="cpCreate" class="cpCreate"><label>Component name<input id="cpName" maxlength="60" required autocomplete="off" value="' +
      esc(initial) +
      '"></label><button class="primary">' +
      icon('plus') +
      'Create</button></form>';
    hint =
      'Use these ' +
      chosen.length +
      ' layer' +
      (chosen.length === 1 ? '' : 's') +
      ' as the original. Edits here update linked copies on every board.';
  }
  const cards = [...library.values()];
  if (source) cards.sort((a, b) => Number(b === source) - Number(a === source));
  dialog(
    'Components',
    '<div class="cpBody"><section class="cpIntro">' +
      (group
        ? '<h3>' +
          esc(current.name) +
          ' <span> · ' +
          (original ? 'Original' : 'Linked copy') +
          '</span></h3>'
        : '') +
      '<p>' +
      esc(hint) +
      '</p>' +
      tools +
      '</section>' +
      (cards.length
        ? '<div class="row"><h3>In this project · ' +
          cards.length +
          '</h3>' +
          (cards.length > 6
            ? '<input type="search" id="cpSearch" aria-label="Filter components" placeholder="Search components">'
            : '') +
          '</div><div id="cpLibrary"></div>'
        : '') +
      '</div>',
  );
  if ($('cpCreate')) {
    const input = $('cpName');
    input.focus();
    input.select();
    input.oninput = () => input.setCustomValidity('');
    $('cpCreate').onsubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) {
        input.setCustomValidity('Enter a component name.');
        input.reportValidity();
        return;
      }
      createComponent(chosen, name);
    };
  }
  if ($('cpDetach'))
    act('cpDetach', () => {
      closeDialog();
      changeLayer(
        (_, s) => {
          for (const l of s.layers) if (l.component?.group === current.group) delete l.component;
        },
        'all',
        false,
      );
      if (!$('modal').open) toast(original ? 'Component removed · artwork kept' : 'Copy detached');
    });
  if ($('cpReset'))
    act('cpReset', () => {
      closeDialog();
      edit(() => {
        const next = copyScene(design());
        const items = next.layers.filter((l) => l.component?.group === current.group);
        mirrorComponent(next, items, source, true);
        if (render(next) !== render(design())) delete doc.approved[key()];
        doc.scenes[key()] = next;
      });
    });
  if (!cards.length) return;
  function showCards(limit = 8) {
    const term = $('cpSearch')?.value.trim().toLowerCase() || '';
    const matches = cards.filter((s) => s.name.toLowerCase().includes(term));
    const rows = matches.slice(0, limit);
    $('cpLibrary').innerHTML =
      rows
        .map(
          (s, i) =>
            '<div class="cpCard"><div class="cpThumb">' +
            componentPreview(s.scene, s.layers) +
            '</div>' +
            '<button class="cpJump" id="cpJump' +
            i +
            '" title="Go to original · ' +
            esc(s.name) +
            '"><b>' +
            esc(s.name) +
            '</b><span>Original ↗ · ' +
            s.count +
            ' ' +
            (s.count === 1 ? 'copy' : 'copies') +
            '</span></button>' +
            button('cpInsert' + i, 'Insert', 'plus') +
            '</div>',
        )
        .join('') +
      (matches.length > limit
        ? button('cpMore', 'Show more', 'down', '')
        : !rows.length
          ? '<p>No components match this search.</p>'
          : '');
    rows.forEach((s, i) => {
      act('cpJump' + i, () => componentJump(s));
      act('cpInsert' + i, () => insertComponent(s));
      $('cpInsert' + i).setAttribute('aria-label', 'Insert ' + s.name);
    });
    if ($('cpMore')) act('cpMore', () => showCards(limit + 8));
  }
  if ($('cpSearch')) $('cpSearch').oninput = () => showCards();
  showCards();
}

function autoLayoutDialog() {
  const scene = design();
  let chosen = scene.layers.filter((l) => selection.has(l.id));
  const flow = chosen[0]?.flow;
  const c = chosen[0]?.component;
  if (c && chosen.every((l) => l.component?.group === c.group))
    chosen = scene.layers.filter((l) => l.component?.group === c.group);
  else if (flow && chosen.every((l) => l.flow?.id === flow.id))
    chosen = scene.layers.filter((l) => l.flow?.id === flow.id);
  const visible = chosen.filter((l) => !l.hidden);
  const empty = (message) => {
    dialog('Auto Layout', '<p>' + message + '</p>' + button('flowOkay', 'Back to canvas', 'prev'));
    act('flowOkay', closeDialog);
  };
  if (chosen.some((l) => l.locked)) return empty('Unlock the group in Layers before arranging it.');
  if (chosen.some((l) => l.component?.group !== c?.group || l.flow?.id !== flow?.id))
    return empty(
      'Select one group or a set of ungrouped layers. Remove existing layouts before combining groups.',
    );
  if (c && c.id !== c.group) {
    const source = componentLibrary().get(c.id);
    if (!source) return empty('Detach this copy in Components before arranging it.');
    dialog(
      'Auto Layout',
      '<p>This group follows ' +
        esc(source.name) +
        '. Edit its original to arrange every copy, or detach this copy in Components.</p>' +
        button('flowSource', 'Go to original', 'link', 'primary') +
        button('flowCopies', 'Components', 'box'),
    );
    act('flowSource', () => componentJump(source));
    act('flowCopies', componentsDialog);
    return;
  }
  if (chosen.length < 2 || (!flow && visible.length < 2))
    return empty(
      'Shift-click at least two visible layers or select them in Layers. Arrange them in a row or column with a fixed gap.',
    );
  const frame = flowFrame(visible.length ? visible : chosen, flow?.pad || 0);
  const initial = flow?.axis || (frame.w > frame.h ? 'x' : 'y');
  const id = flow?.id || uid();
  const options = (name, caption, choices, current) =>
    '<fieldset class="cpOptions"><legend>' +
    caption +
    '</legend><div>' +
    choices
      .map(
        ([value, title]) =>
          '<label><input type="radio" name="' +
          name +
          '" value="' +
          value +
          '" ' +
          (current === value ? 'checked' : '') +
          '><span>' +
          title +
          '</span></label>',
      )
      .join('') +
    '</div></fieldset>';
  const number = (id, title, value) =>
    '<label>' +
    title +
    ' (px)<input type="number" id="' +
    id +
    '" min="0" max="2000" step="any" required value="' +
    value +
    '"></label>';
  dialog(
    'Auto Layout',
    '<form id="flowPanel" class="cpBody">' +
      '<div class="cpPreview"><div id="flowPreview"></div></div>' +
      '<div class="row"><p id="flowInfo" aria-live="polite"></p>' +
      button('flowReverse', 'Reverse', 'reset') +
      '</div>' +
      options(
        'flowAxis',
        'Direction',
        [
          ['x', 'Row'],
          ['y', 'Column'],
        ],
        initial,
      ) +
      options(
        'flowAlign',
        'Align across the group',
        [
          ['start', 'Start'],
          ['center', 'Centre'],
          ['end', 'End'],
        ],
        flow?.align || 'center',
      ) +
      '<div class="grid">' +
      number('flowGap', 'Gap', flow?.gap ?? 24) +
      number('flowPad', 'Padding', flow?.pad ?? 0) +
      '</div>' +
      '<p>Resize a layer to reflow the group. Padding starts at the top left of the frame.' +
      (c ? ' This updates linked copies.' : '') +
      '</p>' +
      '<div class="cpActions">' +
      (flow ? button('flowRemove', 'Remove layout', 'minus') : '') +
      '<button class="primary" id="flowApply">' +
      icon('check') +
      (flow ? 'Update layout' : 'Apply layout') +
      '</button></div></form>',
  );
  const form = $('flowPanel');
  let reversed = false;
  function proposal() {
    const axis = form.elements.flowAxis.value,
      align = form.elements.flowAlign.value;
    const gap = +$('flowGap').value,
      pad = +$('flowPad').value;
    const items = structuredClone(chosen).sort((a, b) =>
      flow ? a.flow.order - b.flow.order : positions(a, axis)[0] - positions(b, axis)[0],
    );
    if (reversed) items.reverse();
    items.forEach((l, order) => (l.flow = { id, axis, align, gap, pad, order }));
    flowPlace(items, frame);
    return items;
  }
  function preview() {
    const info = $('flowInfo');
    if (!form.checkValidity()) {
      info.textContent = 'Enter 0 to 2,000 px.';
      info.classList.add('alert');
      return;
    }
    const draft = proposal();
    const shown = draft.filter((l) => !l.hidden);
    const pad = draft[0].flow.pad;
    const box = flowFrame(shown.length ? shown : draft, pad);
    const outside =
      box.w + box.x > 1080.01 ||
      box.h + box.y > SIZES[size] + 0.01 ||
      box.x < -0.01 ||
      box.y < -0.01;
    info.classList.toggle('alert', outside);
    info.textContent =
      Math.round(box.w) +
      ' × ' +
      Math.round(box.h) +
      ' px' +
      (outside ? ' · Outside board' : ' · ' + shown.length + ' visible');
    const holder = $('flowPreview');
    holder.style.aspectRatio = box.w + ' / ' + box.h;
    holder.style.width = 'min(100%, calc(var(--previewHeight) * ' + box.w / box.h + '))';
    try {
      holder.innerHTML = componentPreview(scene, draft, pad);
    } catch {
      holder.replaceChildren();
      info.textContent = 'Reduce the gap or padding to fit this layout.';
    }
  }
  form.oninput = preview;
  act('flowReverse', () => {
    reversed = !reversed;
    preview();
  });
  function apply(items) {
    closeDialog();
    edit(() => {
      const stage = copyScene(design());
      const initial = render(stage);
      const byId = new Map(items.map((l) => [l.id, l]));
      stage.layers = stage.layers.map((l) => byId.get(l.id) || l);
      if (render(stage) !== initial) delete doc.approved[key()];
      doc.scenes[key()] = stage;
      if (c) refreshAllComponents();
      componentFocus(items);
    });
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    apply(proposal());
  };
  if (flow) act('flowRemove', () => apply(chosen.map(({ flow, ...layer }) => layer)));
  preview();
}

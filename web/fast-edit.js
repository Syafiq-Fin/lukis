// Small edits keep an inverse patch for the affected pages. Document switches,
// changes to the product set and template operations use full checkpoints.
let measuredDoc, measuredChars;
function projectChars() {
  if (measuredDoc !== doc) setProjectChars(JSON.stringify(doc).length);
  return measuredChars;
}
function setProjectChars(n) {
  measuredDoc = doc;
  measuredChars = n;
}
function checkProjectSize(n) {
  if (n > 30000000 && enc.encode(JSON.stringify(doc)).length > 60 * 1024 * 1024 - 512)
    throw Error('This project would exceed 60 MB. Use a smaller image or start a second project.');
}
function pushHistory(stack, step) {
  stack.push(step);
  let total = stack.reduce((n, x) => n + (x.json?.length ?? x.cost), 0);
  while (stack.length > 50 || (stack.length > 2 && total > 20000000)) {
    const first = stack.shift();
    total -= first.json?.length ?? first.cost;
  }
}
function copyScene(scene) {
  // Do not duplicate multi-megabyte image strings. Nested edit settings are mutable.
  return {
    ...scene,
    ...(scene.dither ? { dither: { ...scene.dither } } : {}),
    layers: scene.layers.map((l) => {
      const copy = { ...l };
      for (const k in copy)
        if (copy[k] && typeof copy[k] === 'object') copy[k] = structuredClone(copy[k]);
      return copy;
    }),
  };
}
function sameValues(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => Object.hasOwn(b, k) && sameValues(a[k], b[k]))
  );
}
// A valid embedded PNG is ASCII and needs no JSON escaping. Count it without
// walking its bytes again on every drag. Other strings use the JSON encoder.
function pageChars(page, omitPhotos = false) {
  if (!page) return 0;
  let extra = 0;
  const str = JSON.stringify(page, (k, v) => {
    if (typeof v === 'string' && v.startsWith('data:image/png;base64,')) {
      if (!omitPhotos) extra += v.length;
      return '';
    }
    return v;
  });
  return str.length + extra;
}
function capturePages(ids, indices = [], csv = false) {
  const pages = ids.map((id) => ({ id, scene: doc.scenes[id], approved: doc.approved[id] }));
  const rows = indices.map((i) => [i, doc.products[i]]);
  return {
    pages,
    rows,
    csv,
    changes: csv ? doc.csvChanges : undefined,
    historyRef: versionIdentity(),
    sku,
    lang,
    size,
    chars: projectChars(),
    sceneCount: Object.keys(doc.scenes).length,
    approvedCount: Object.keys(doc.approved).length,
    cost:
      pages.reduce((n, x) => n + pageChars(x.scene, true) + x.id.length + 32, 0) +
      JSON.stringify(rows).length +
      (csv ? JSON.stringify(doc.csvChanges || []).length : 0),
  };
}
function finishPages(step) {
  // Track serialized lengths to enforce the same project limits as a full edit.
  let length = step.chars;
  for (const { id, scene, approved } of step.pages) {
    const next = doc.scenes[id];
    if (scene !== next) {
      length += pageChars(next) - pageChars(scene);
      length += (Number(!!next) - Number(!!scene)) * (id.length + 3);
      if (scene)
        for (const l of scene.layers) {
          const b = next?.layers.find((a) => a.id === l.id);
          for (const k of ['original', 'text'])
            if (l[k] !== b?.[k] && l[k]?.startsWith('data:image/png;base64,'))
              step.cost += l[k].length;
        }
    }
    const value = (v) => (v === undefined ? 0 : id.length + 3 + JSON.stringify(v).length);
    length += value(doc.approved[id]) - value(approved);
  }
  const commas = (n) => Math.max(n - 1, 0);
  length += commas(Object.keys(doc.scenes).length) - commas(step.sceneCount);
  length += commas(Object.keys(doc.approved).length) - commas(step.approvedCount);
  for (const [i, p] of step.rows)
    length += JSON.stringify(doc.products[i]).length - JSON.stringify(p).length;
  if (step.csv) {
    const size = (c) => (c === undefined ? 0 : JSON.stringify(c).length + ',"csvChanges":'.length);
    length += size(doc.csvChanges) - size(step.changes);
  }
  checkProjectSize(length);
  setProjectChars(length);
}
function putPages(step) {
  const set = (o, k, v) => {
    if (v === undefined) delete o[k];
    else o[k] = v;
  };
  for (const x of step.pages) {
    set(doc.scenes, x.id, x.scene);
    set(doc.approved, x.id, x.approved);
  }
  for (const [i, p] of step.rows) doc.products[i] = p;
  if (step.csv) set(doc, 'csvChanges', step.changes);
  setProjectChars(step.chars);
  versionRecall(step.historyRef);
  ({ sku, lang, size } = step);
}
function pageHistory(src, dst) {
  const step = src.pop(),
    ids = step.pages.map((x) => x.id);
  const previous = key(),
    before = design();
  const inverse = capturePages(
    ids,
    step.rows.map(([i]) => i),
    step.csv,
  );
  putPages(step);
  // The redo entry must operate on the edited pages even if focus moved elsewhere.
  for (const { id, scene } of inverse.pages) {
    if (scene)
      for (const l of scene.layers) {
        const restored = doc.scenes[id]?.layers.find((a) => a.id === l.id);
        for (const k of ['original', 'text'])
          if (l[k] !== restored?.[k] && l[k]?.startsWith('data:image/png;base64,'))
            inverse.cost += l[k].length;
      }
  }
  pushHistory(dst, inverse);
  const switched = ids.length > 1 || step.rows.length || step.csv || previous !== key() || ids[0] !== key();
  const keep =
    !switched && selection.size === 1 && selected && layer() && !layer().hidden && !layer().locked;
  if (!keep) {
    selected = '';
    selection.clear();
    tab = 'design';
  }
  save();
  invalidateBoards(ids);
  if (switched) {
    $('search').value = '';
    paint();
  } else {
    const after = design(),
      patch = patchRender(before, after);
    const moved = keep && patch.changed?.size === 1 && patch.transforms.has(selected);
    refreshPage(before, after, moved ? 'move' : 'all', patch);
  }
}

// Validate the modified objects through Rust. Include all text for the global
// overflow flag. Keep untouched SVG groups (including decoded photos) alive.
function patchRender(before, after) {
  if (
    !before ||
    before.bg !== after.bg ||
    before.accent !== after.accent ||
    !sameValues(before.dither, after.dither) ||
    before.layers.length !== after.layers.length ||
    before.layers.some(
      (l, i) => l.id !== after.layers[i].id || !!l.hidden !== !!after.layers[i].hidden,
    )
  )
    return { svg: render(after) };
  const changed = new Set(),
    transforms = new Set(),
    layers = [];
  for (const [i, l] of after.layers.entries()) {
    const old = before.layers[i];
    if (!sameValues(l, old)) {
      changed.add(l.id);
      // Geometry-only edits reuse the existing paths and image payload. A
      // lightweight rectangle lets Rust validate and serialize the exact
      // group transform without round-tripping an unchanged photo through WASM.
      if (
        !l.hidden &&
        sameValues({ ...old, x: l.x, y: l.y, rotation: l.rotation }, { ...l, rotation: l.rotation })
      ) {
        transforms.add(l.id);
        if (l.kind !== 'text' && l.kind !== 'button') {
          layers.push({ ...l, kind: 'rect', text: '' });
          continue;
        }
      }
    }
    if (changed.has(l.id) || l.kind === 'text' || l.kind === 'button') layers.push(l);
  }
  const svg = render({ ...after, layers });
  return { svg, changed, transforms };
}
function updatePoster(scene, patch) {
  const root = $('poster').firstElementChild;
  if (!patch.changed || !root) return draw(scene, patch.changed ? render(scene) : patch.svg);
  // A move can update the original groups directly. The Rust renderer puts
  // each validated layer ID immediately before its transform. If that schema
  // changes, fall back to the ordinary parsed patch below.
  if (
    patch.transforms.size &&
    patch.transforms.size === patch.changed.size &&
    root.dataset.sku === scene.sku &&
    root.dataset.size === scene.size &&
    root.dataset.lang === scene.lang
  ) {
    const pending = [];
    for (const id of patch.transforms) {
      const group = root.querySelector('g[data-layer="' + CSS.escape(id) + '"]');
      const prefix = '<g data-layer="' + id + '" transform="';
      const at = patch.svg.indexOf(prefix);
      if (!group || at < 0) break;
      const start = at + prefix.length,
        end = patch.svg.indexOf('"', start);
      if (end < 0) break;
      pending.push([group, patch.svg.slice(start, end)]);
    }
    if (pending.length === patch.transforms.size) {
      for (const [group, transform] of pending)
        if (group.getAttribute('transform') !== transform)
          group.setAttribute('transform', transform);
      const overflow = patch.svg.includes('data-overflow="true"') ? 'true' : 'false';
      if (root.dataset.overflow !== overflow) root.dataset.overflow = overflow;
      return;
    }
  }
  const fragment = document.createElement('template');
  fragment.innerHTML = patch.svg;
  const next = fragment.content.firstElementChild;
  // Dithering wraps the visible groups, leaving the threshold tile in defs.
  const groups = new Map([...root.querySelectorAll('g[data-layer]')].map((el) => [el.dataset.layer, el]));
  const incoming = [...next.querySelectorAll('g[data-layer]')];
  if (
    root.dataset.sku !== next.dataset.sku ||
    root.dataset.lang !== next.dataset.lang ||
    root.dataset.size !== next.dataset.size ||
    incoming.some((el) => el.dataset.layer && !groups.has(el.dataset.layer))
  )
    return draw(scene);
  for (const attr of ['name', 'price', 'cta', 'overflow'])
    if (root.dataset[attr] !== next.dataset[attr]) root.dataset[attr] = next.dataset[attr];
  for (const el of incoming) {
    const id = el.dataset.layer;
    if (patch.transforms.has(id)) {
      const target = groups.get(id);
      target.setAttribute('transform', el.getAttribute('transform'));
    } else if (patch.changed.has(id)) groups.get(id).replaceWith(el);
  }
  if ($('warning')) $('warning').hidden = root.dataset.overflow !== 'true';
}
function refreshPortrait(id) {
  if (id !== key(row(), lang, 'portrait')) return;
  thumbCache.delete(id);
  const p = row();
  const img = $('products').querySelector('img[data-id="' + CSS.escape(sku) + '"]');
  if (!img?.hasAttribute('src')) return;
  requestAnimationFrame(() => {
    if (img.isConnected && doc.products.includes(p) && id === key(p, lang, 'portrait'))
      img.src = thumbnail(p);
  });
}
let actionFrame = 0;
function refreshPage(before, after, what, patch = patchRender(before, after)) {
  updatePoster(after, patch);
  refreshPortrait(key());
  if (
    what === 'move' &&
    patch.changed?.size === 1 &&
    selection.size === 1 &&
    $('panel').dataset.selected === selected &&
    $('dimx') &&
    $('hit').querySelector('.target.selected')?.dataset.id === selected
  ) {
    const l = layer();
    for (const k of ['x', 'y', 'w', 'h']) {
      const input = $('dim' + k),
        value = String(Math.round(l[k]));
      if (input.value !== value) input.value = value;
    }
    if ($('rotation') && +$('rotation').value !== (l.rotation || 0))
      $('rotation').value = l.rotation || 0;
    const target = $('hit').querySelector('.target.selected');
    position(target, l);
    target.onpointerdown = (e) => drag(e, target, l);
    // Settle the floating controls once before paint, after all pointer and
    // keyboard updates this frame. Canvas and inspector values are synchronous.
    if (!actionFrame)
      actionFrame = requestAnimationFrame(() => {
        actionFrame = 0;
        positionActions();
      });
  } else {
    cleanSelection();
    if (what !== 'field') panel();
    hit();
  }
  if ($('warning')) $('warning').hidden = $('poster').firstElementChild.dataset.overflow !== 'true';
  if (what !== 'move') markTemplate();
}
function changeLayer(fn, what = 'all', clearApproval = true) {
  const id = key(),
    before = design(),
    step = capturePages([id]);
  const after = copyScene(before);
  let patch;
  try {
    fn(
      after.layers.find((l) => l.id === selected),
      after,
    );
    if (before.layers.some(l => l.layerGroup) || after.layers.some(l => l.layerGroup))
      syncLayerGroups(before, after);
    detachBrandOverrides(after);
    syncComponents(before, after, step);
    if (step.pages.length === 1 && sameValues(after, before) && (!clearApproval || !doc.approved[id])) {
      draw(before);
      hit();
      return;
    }
    patch = patchRender(before, after);
    doc.scenes[id] = after;
    if (clearApproval) delete doc.approved[id];
    finishPages(step);
  } catch (err) {
    putPages(step);
    cleanSelection();
    draw();
    hit();
    panel();
    error(err);
    return;
  }
  pushHistory(undo, step);
  redo = [];
  invalidateBoards(step.pages.map((page) => page.id));
  if (step.pages.length > 1) {
    productList();
    camera();
  }
  save();
  refreshPage(before, after, what, patch);
}

// Compare normalized fields first. A price fans out to both languages, while
// a translation only affects the three sizes of its own language.
function variantChanged(old, p, l) {
  return (
    old.price_myr !== p.price_myr ||
    old['name_' + l] !== p['name_' + l] ||
    old['cta_' + l] !== p['cta_' + l]
  );
}
function changeProduct(next, what) {
  const rows = doc.products.slice();
  const index = rows.indexOf(row());
  if (index < 0) return;
  rows[index] = next;
  updateCampaign(rows, what);
}
function updateCampaign(products, what) {
  const csv = what === 'csv';
  const indices = [],
    ids = [];
  products.forEach((p, i) => {
    const old = doc.products[i];
    if (p === old) return;
    const count = ids.length;
    for (const l of langs)
      if (variantChanged(old, p, l)) for (const z of Object.keys(SIZES)) ids.push(key(p, l, z));
    if (ids.length !== count) indices.push(i);
  });
  if (!ids.length && (!csv || doc.csvChanges?.length === 0)) {
    if (!csv) {
      if (what === 'linked') updateLinkedFields();
      else panel();
      draw();
    }
    return 0;
  }
  const step = capturePages(ids, indices, csv),
    active = key();
  const touchesActive = ids.includes(active),
    before = touchesActive && design();
  let after, patch;
  try {
    for (const i of indices) {
      syncProduct(doc.products[i], products[i]);
      doc.products[i] = products[i];
    }
    if (csv) doc.csvChanges = ids;
    if (touchesActive) {
      after = design();
      patch = patchRender(before, after);
    }
    finishPages(step);
  } catch (err) {
    putPages(step);
    panel();
    draw();
    error(err);
    return;
  }
  pushHistory(undo, step);
  redo = [];
  save();
  const resetPanel = csv && (selected || tab !== 'design' || selection.size);
  if (csv) {
    selected = '';
    selection.clear();
    tab = 'design';
  }
  // A price change on a single visible page needs no camera layout.
  const repaintCamera =
    ids.some((id) => nearby.has(id)) || (touchesActive && before.name !== after.name);
  invalidateBoards(ids);
  for (const id of ids) thumbCache.delete(id);
  // Retain every unchanged row and visible preview. The product list is
  // filtered by both translations, so a search needs to be reevaluated.
  if ($('search').value) {
    if (csv) $('search').value = '';
    productList();
  } else {
    const changed = new Map(indices.map((i) => [products[i].sku, products[i]]));
    for (const btn of $('products').querySelectorAll('.product')) {
      if (!changed.has(btn.dataset.sku)) continue;
      const p = changed.get(btn.dataset.sku);
      btn.querySelector('b span').textContent = p['name_' + lang];
      btn.querySelector('small').textContent = p.sku + '  ·  RM ' + p.price_myr;
      const img = btn.querySelector('img');
      const id = key(p, lang, 'portrait');
      if (img.hasAttribute('src') && !thumbCache.has(id))
        requestAnimationFrame(() => {
          if (img.isConnected && doc.products.includes(p) && id === key(p, lang, 'portrait'))
            img.src = thumbnail(p);
        });
    }
  }
  // Replace only changed product references, keeping unrelated camera nodes alive.
  for (const i of indices) {
    const p = products[i];
    for (const l of langs)
      for (const z of Object.keys(SIZES)) {
        const b = boardMap.get(key(p, l, z));
        if (b) b.p = p;
      }
  }
  if (touchesActive) updatePoster(after, patch);
  if (resetPanel || what === 'all') {
    cleanSelection();
    panel();
    hit();
  } else updateLinkedFields();
  if ($('warning')) $('warning').hidden = $('poster').firstElementChild.dataset.overflow !== 'true';
  if (repaintCamera) camera();
  return ids.length;
}

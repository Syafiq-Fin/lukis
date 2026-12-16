// The picker and the snapshot must agree on precisely which artboards are in scope.
function aiPageIds(scope) {
  const product = row();
  return scope === 'product' && !product.independent
    ? langs.flatMap((l) => Object.keys(SIZES).map((z) => key(product, l, z)))
    : [key(product)];
}

// The shared description and the preview pixels are the only outbound values.
// Full documents, image originals and history stay inside the editor.
function aiCapture(scope) {
  if (!['page', 'product'].includes(scope) || (scope === 'product' && row().independent))
    throw Error('Choose a single page for an independent design.');
  versionCheckSave();
  const current = serializeProject(),
    ref = versionIdentity(),
    write = versionLastWrite,
    p = row(),
    id = key(),
    s = design(),
    height = SIZES[size],
    page = { p, lang, size },
    ids = aiPageIds(scope);
  function guard() {
    versionGuard(current);
    if (write !== versionLastWrite || !versionEqual(ref, versionIdentity()))
      throw Error('The canvas or branch changed. Share the design again.');
  }
  function isCurrent() {
    try {
      guard();
      return true;
    } catch {
      return false;
    }
  }
  const visible = (a) => {
    if (a.hidden || a.opacity === 0) return false;
    const b = bounds(a);
    return b.x + b.w > 0 && b.y + b.h > 0 && b.x < 1080 && b.y < height;
  };
  const hasCopy = (a) => a.kind === 'text' || a.kind === 'button';
  const layers = s.layers.filter(visible).map((a) => {
    // Use an explicit allowlist. Never transmit a layer name, raw image,
    // embedded vector data, unrendered metadata or other custom extensions.
    const { id, kind, x, y, w, h, fill } = a;
    const out = { id, type: kind, x, y, w, h, fill, locked: !!a.locked };
    if (hasCopy(a)) out.text = a.text;
    return out;
  });
  const fields = [
    ['price_myr', 'price_myr', 'price'],
    ['title', 'name_' + lang, 'title'],
    ['cta', 'cta_' + lang, 'cta'],
  ];
  const linked = {};
  if (scope === 'product') {
    for (const [param, field, layer] of fields)
      if (layers.some((a) => a.id === layer && a.text !== undefined)) linked[param] = p[field];
  }
  const snapshot = {
    design: id,
    scope,
    ids: [...ids],
    width: 1080,
    height,
    bg: s.bg,
    accent: s.accent,
    linked,
    layers,
  };
  if (enc.encode(JSON.stringify(snapshot)).length > 48 * 1024)
    throw Error('This page has too much text to share. Try a simpler page.');

  function plan(changes) {
    if (!changes || Object.getPrototypeOf(changes) !== Object.prototype)
      throw Error('Supply a single object of edits.');
    const has = (k) => Object.hasOwn(changes, k);
    const layerKeys = ['x', 'y', 'fill', 'text'];
    const allowed = ['bg', 'accent', 'layer', ...layerKeys, ...fields.map((f) => f[0])];
    for (const [k, v] of Object.entries(changes)) {
      if (!allowed.includes(k)) throw Error('Unsupported edit. Check available fields.');
      if (k === 'x' || k === 'y') {
        if (!Number.isFinite(v) || Math.abs(v) > 8192)
          throw Error('Use numeric design coordinates.');
      } else if (
        typeof v !== 'string' ||
        !v.trim() ||
        /[\u0000-\u001f\u007f]/.test(v) ||
        enc.encode(v).length > 240
      )
        throw Error('Use a single line of text within 240 bytes.');
      if (['bg', 'accent', 'fill'].includes(k) && !/^#[a-f0-9]{6}$/i.test(v))
        throw Error('Use a six-digit hex colour.');
    }
    if (has('price_myr') && !/^\d{1,6}\.\d{2}$/.test(changes.price_myr))
      throw Error('Use a price with two decimal places, e.g. 10.90.');
    const ops = [],
      nextProduct = { ...p };
    for (const [param, field, layer] of fields) {
      if (!has(param)) continue;
      if (scope !== 'product')
        throw Error('Share the linked product to edit its price, title or call to action.');
      if (!Object.hasOwn(linked, param))
        throw Error('That field is missing or hidden on this page.');
      if (changes[param] === p[field]) continue;
      for (const l of langs)
        for (const z of Object.keys(SIZES)) {
          if (layer !== 'price' && page.lang !== l) continue;
          const linkedLayer = design(p, l, z).layers.find((a) => a.id === layer);
          if (linkedLayer?.locked || linkedLayer?.hidden || linkedLayer?.opacity === 0)
            throw Error('A linked field is hidden or locked. Check ' + key(p, l, z) + ' first.');
        }
      nextProduct[field] = changes[param];
      ops.push({ kind: 'field', field, layer, p: nextProduct });
    }
    for (const field of ['bg', 'accent']) {
      if (!has(field) || s[field] === changes[field]) continue;
      if (field === 'accent' && s.layers.some((a) => a.kind === 'art' && a.locked))
        throw Error('Unlock the illustration before changing its accent.');
      ops.push({ kind: 'style', field, value: changes[field], page, id });
    }
    if (has('layer') !== layerKeys.some(has))
      throw Error('Provide a layer ID and at least one change to that layer.');
    if (has('layer')) {
      const a = s.layers.find((a) => a.id === changes.layer && visible(a));
      if (!a || a.locked) throw Error('Choose a visible, unlocked layer from this design.');
      if (a.component || a.flow) throw Error('Edit grouped artwork in the editor to preserve linked copies.');
      if (has('text') && (!hasCopy(a) || (!p.independent && fields.some((f) => f[2] === a.id))))
        throw Error(
          'Only unlinked text and button labels accept text. Use linked fields for a campaign.',
        );
      if (has('fill') && ['image', 'vector', 'motif'].includes(a.kind))
        throw Error('This layer does not support a solid fill.');
      const value = { ...a };
      for (const k of layerKeys) if (has(k)) value[k] = changes[k];
      if (!visible(value)) throw Error('Keep the layer on the artboard.');
      if (!versionEqual(value, a)) {
        const updateCopy = ops.some((o) => o.kind === 'field' && o.layer === a.id);
        ops.push({ kind: 'layer', layer: a.id, value, page, id, linked: updateCopy });
      }
    }
    if (Object.keys(changes).length && !ops.length)
      throw Error('The proposal makes no change to this design.');
    return ops;
  }

  // Rasterise in the original tab. Never hand SVG or image buffers to the client.
  async function preview(scene) {
    const image = new Image();
    const url = URL.createObjectURL(new Blob([render(scene)], { type: 'image/svg+xml' }));
    try {
      image.src = url;
      await image.decode();
      const c = document.createElement('canvas');
      for (const width of [360, 270, 180, 120]) {
        c.width = width;
        c.height = Math.round((width * height) / 1080);
        c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/png').split(',')[1];
        if (data && data.length <= 204800) return data;
      }
      throw Error('Could not make a compact preview.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function prepare(changes = {}) {
    guard();
    const ops = plan(changes);
    const next = ops.length ? versionMerge(current, null, ops) : JSON.parse(current);
    const { entries, scene, totals } = compareProjects(doc, next);
    const changed = entries.filter((e) => e.status === 'changed').map((e) => e.id);
    if (entries.some((e) => !ids.includes(e.id) || !e.a || !e.b))
      throw Error('The change would exceed the approved scope.');
    // Use the actual modified scenes and actual affected approvals, not
    // counts or image data from the client.
    const cleared = changed.filter((i) => !!doc.approved[i] && !next.approved[i]);
    if (changed.length) {
      for (const entry of entries)
        if (overflow(scene(entry.b)))
          throw Error(
            'The text no longer fits on ' + entry.id + '. Shorten it or change its position.',
          );
    }
    const selected = entries.find((e) => e.id === id);
    if (!selected) throw Error('Select a design affected by this proposal.');
    const png = await preview(scene(selected.b));
    guard();
    return { changed: [...changed], cleared: [...cleared], png, review };

    function review(onApply = () => {}, onDiscard = () => {}, stillAllowed = () => true) {
      guard();
      if (!changed.length) throw Error('Preview a change before starting a review.');
      if (!stillAllowed()) throw Error('This sharing session has ended.');
      const n = changed.length;
      const name = (e) =>
        (e.a.p.independent
          ? e.a.p.name_en
          : e.a.p.sku + ' · ' + (e.a.lang === 'ms' ? 'Bahasa Melayu' : 'English')) +
        ' · ' +
        cap(e.a.size);
      const pages = entries
        .map((e, i) => '<option value="' + i + '">' + esc(name(e)) + '</option>')
        .join('');
      const scopeLabel =
        n === 1 ? 'This updates one design.' : 'This updates all ' + n + ' designs shown here.';

      dialog(
        'Review AI changes',
        '<div id="projectReview"><div class="changeSummary"><span>Proposed changes</span>' +
          '<div id="changeCounts"><span><b>' +
          n +
          '</b> changed</span><span><b>' +
          totals.unchanged +
          '</b> unchanged</span>' +
          (cleared.length
            ? '<span><b>' +
              cleared.length +
              '</b> approval' +
              (cleared.length === 1 ? '' : 's') +
              ' to clear</span>'
            : '') +
          '</div></div><div class="changeNav">' +
          (n === 1
            ? '<strong>' + esc(name(entries[0])) + '</strong>'
            : '<select id="reviewPage" aria-label="Compare design">' + pages + '</select>') +
          '<span id="reviewPosition"></span></div>' +
          '<div class="changeProofs"><figure><figcaption>Current</figcaption><div id="currentProof"></div></figure>' +
          '<figure><figcaption>Proposed</figcaption><div id="incomingProof"></div></figure></div>' +
          '<p id="changeDetails" role="status"></p><p id="versionAlert" role="alert" hidden></p>' +
          '<div class="changeFooter"><p>' +
          scopeLabel +
          ' You can undo this edit.</p>' +
          button('aiDiscard', 'Discard') +
          button('aiApply', 'Apply changes', 'check', 'primary') +
          '</div></div>',
      );
      const root = $('projectReview'),
        modal = $('modal'),
        btn = $('aiApply'),
        alert = $('versionAlert');
      const urls = [];
      let finished = false,
        busy = false,
        pageIndex = 0;
      const active = () => !finished && modal.open && root.isConnected;
      function revoke() {
        for (const url of urls) URL.revokeObjectURL(url);
        urls.length = 0;
      }
      function finish(applied = false) {
        if (finished) return;
        finished = true;
        revoke();
        modal.removeEventListener('close', dismissed);
        if (root.isConnected && modal.open) closeDialog();
        root.remove();
        if (applied) onApply();
        else onDiscard();
      }
      function dismissed() {
        if (!active()) finish();
      }
      modal.addEventListener('close', dismissed);
      async function show(i) {
        const token = ++pageIndex;
        btn.disabled = true;
        revoke();
        const entry = entries[i];
        if (n > 1) {
          $('reviewPage').value = String(i);
          $('reviewPosition').textContent = i + 1 + ' / ' + n;
        }
        try {
          const details = versionOperations(entry, next, scene);
          $('changeDetails').textContent =
            details.map((o) => o.title + ' · ' + o.detail).join('   •   ') ||
            entry.notes.join(' · ');
          const images = [];
          for (const [target, b, alt] of [
            ['currentProof', entry.a, 'Current'],
            ['incomingProof', entry.b, 'Proposed'],
          ]) {
            const img = new Image();
            img.alt = alt + ' · ' + entry.id;
            img.src = URL.createObjectURL(new Blob([render(scene(b))], { type: 'image/svg+xml' }));
            urls.push(img.src);
            $(target).replaceChildren(img);
            images.push(img.decode());
          }
          await Promise.all(images);
          if (token === pageIndex && active() && !busy) {
            btn.disabled = false;
            alert.hidden = true;
          }
        } catch {
          if (token === pageIndex && active()) {
            alert.hidden = false;
            alert.textContent =
              'Could not display this comparison. Discard it and request a new preview.';
          }
        }
      }
      act('aiDiscard', () => finish());
      if (n > 1) on('reviewPage', (i) => show(Number(i)));
      act('aiApply', async () => {
        if (!active() || busy || btn.disabled) return;
        busy = true;
        root.inert = true;
        root.setAttribute('aria-busy', 'true');
        try {
          guard();
          if (!stillAllowed()) throw Error('Sharing has ended. Discard this proposal.');
          await versionBackup(current, 'Before AI changes · ' + id);
          if (!active()) return;
          guard();
          if (!stillAllowed()) throw Error('Sharing has ended. Discard this proposal.');
          loadProject(next, ref);
          if (doc !== next) {
            finish();
            return;
          }
          finish(true);
          toast('Changes applied · Undo available');
        } catch (e) {
          if (active()) {
            alert.hidden = false;
            alert.textContent = e.message;
            btn.disabled = true;
          }
        } finally {
          root.inert = false;
          root.removeAttribute('aria-busy');
          busy = false;
        }
      });
      show(entries.indexOf(selected));
      modal.scrollTop = 0;
      return () => finish();
    }
  }
  return { snapshot, isCurrent, prepare };
}

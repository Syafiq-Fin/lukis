// Resolve the current rows and hit targets on demand. Both lists are rebuilt on
// edits, and hover must never change the selection, project or rendered SVG.
(() => {
  const desktop = matchMedia('(min-width: 981px) and (hover: hover) and (pointer: fine)');
  const hitArea = $('hit');
  let source, highlighted;
  const outlines = [];

  function clear() {
    highlighted?.classList.remove('ly-hover');
    for (const el of outlines) el.remove();
    outlines.length = 0;
    source = highlighted = null;
  }

  function trace(layer) {
    if (layer.hidden) return;
    // Locked layers have no interactive target. Use the same geometry without
    // enabling clicks or putting preview marks into artwork and downloads.
    const el = document.createElement('span');
    el.className = 'ly-outline';
    el.dataset.hoverId = layer.id;
    el.setAttribute('aria-hidden', 'true');
    if (layer.kind === 'ellipse') el.classList.add('ly-oval');
    position(el, layer);
    hitArea.append(el);
    outlines.push(el);
  }

  function hover(e) {
    const canvas = e.currentTarget === hitArea;
    if (
      tab !== 'layers' ||
      !desktop.matches ||
      e.pointerType === 'touch' ||
      e.buttons ||
      hitDrag ||
      pull ||
      (canvas && (cam.space || cam.mode === 'pan'))
    )
      return clear();
    const next = e.target.closest(canvas ? '.target[data-id]' : '.ly-row');
    if (!next) return clear();
    if (next === source && highlighted?.isConnected && outlines[0]?.isConnected) return;
    clear();
    const list = $('layerStack');
    if (!list || !list.clientHeight || list.classList.contains('ly-dragging')) return;
    const member = (id) => list.querySelector('.ly-row[data-layer="' + CSS.escape(id) + '"]');
    const row = canvas ? member(next.dataset.id) : next;
    if (!row || row.classList.contains('ly-hidden')) return;

    if (row.classList.contains('ly-group')) {
      for (const l of design().layers) if (l.layerGroup?.id === row.dataset.group) trace(l);
    } else {
      const layer = design().layers.find((l) => l.id === row.dataset.layer);
      if (layer) trace(layer);
    }
    if (!outlines.length) return;
    source = next;
    highlighted = row.hidden
      ? list.querySelector('.ly-group[data-group="' + CSS.escape(row.dataset.group) + '"]')
      : row;
    highlighted?.classList.add('ly-hover');
    if (canvas) highlighted?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  for (const area of [$('panel'), hitArea]) {
    area.addEventListener('pointerover', hover);
    area.addEventListener('pointermove', hover);
    area.addEventListener('pointerleave', clear);
  }
  for (const event of ['pointerdown', 'pointercancel', 'keydown', 'blur'])
    window.addEventListener(event, clear, true);
  desktop.addEventListener('change', clear);
})();

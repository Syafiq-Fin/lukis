icons.studioSpark =
  'M10 3c.6 6.4 2.2 8 8 9-5.8.9-7.4 2.6-8 9-1-6.4-2.6-8.1-8-9 5.4-1 7-2.6 8-9ZM19 2v6m-3-3h6M19 17v5m-2.5-2.5h5';
// One draft transaction for the offline art director and the paired MCP session.
// Build immutable review candidates first. Only the editor's Apply button commits.
function studioGuard() {
  versionCheckSave();
  const saved = serializeProject(),
    ref = versionIdentity();
  return () => {
    try {
      versionGuard(saved);
      return versionEqual(ref, versionIdentity()) && !pull && !hitDrag && !inlineSession;
    } catch {
      return false;
    }
  };
}

async function studioItem(input, refine) {
  const checked = await studioProof(input.scene, { refine: !!refine });
  return { ...input, ...checked, original: checked.fixes.length ? input.scene : undefined };
}

function studioPlan(items, options) {
  const {
    current,
    mode = 'create',
    agent = 'Lukis',
    title = 'AI Studio',
    summary = '',
    pages,
    commit,
    changed,
    cleared = [],
    original,
  } = options;
  let used = false;
  const pieces = commit
    ? []
    : (pages || items).map(({ scene, name }) =>
        independentCopy(copyScene(scene), [...name].slice(0, 58).join('')),
      );
  const ids = pieces.map(({ product: p }) => key(p, p.lang, p.size));
  const plan = {
    title,
    agent,
    mode,
    summary,
    items,
    original,
    changed: changed || ids,
    cleared,
    current: () => !used && current(),
    apply(indices) {
      if (!plan.current()) throw Error('The canvas changed. Request a new preview.');
      if (commit) {
        commit();
      } else {
        const wanted = new Set(indices);
        const batch = pages || mode === 'campaign';
        const chosen = pieces.filter((_, i) => batch || wanted.has(i));
        if (!chosen.length) throw Error('Choose a direction first.');
        if ((doc.boards?.length || 0) + chosen.length > 1000)
          throw Error('The project has room for fewer than the requested number of boards.');
        if (chosen.some(({ scene }) => overflow(scene)))
          throw Error('Check text fit on the draft before adding it.');
        const codes = new Set(
          [...doc.products, ...(doc.boards || [])].map((p) => p.sku.toLowerCase()),
        );
        for (const { product } of chosen) {
          if (codes.has(product.sku.toLowerCase())) throw Error('Request a fresh draft.');
          codes.add(product.sku.toLowerCase());
        }
        insertBoardSet(chosen);
        if (row() !== chosen[0].product)
          throw Error('Could not add the draft. Check the project size.');
      }
      used = true;
    },
    review(...args) {
      return reviewStudio(plan, ...args);
    },
  };
  return plan;
}
async function localStudioPlan(brief, { useBrand = false, refine = true } = {}) {
  const current = studioGuard();
  const items = await studioDirections(brief, design(), useBrand ? doc.brandKit || [] : []);
  const drafts = [];
  for (const item of items) drafts.push(await studioItem(item, refine));
  if (!current()) throw Error('The canvas changed. Generate the directions again.');
  return studioPlan(drafts, { current });
}

// Display real staged layers as a temporary overlay. It stays outside the
// editable SVG, selection targets, undo history and all export surfaces.
function studioLivePreview(plan, agent) {
  const item = plan.items[0];
  const edit = plan.mode === 'edit';
  const host = document.createElement('div');
  host.className = 'studioLive' + (edit ? ' onBoard' : '');
  host.setAttribute('aria-hidden', 'true');
  host.innerHTML = '<b></b><div></div><i></i>';
  host.firstChild.textContent = agent + ' · Draft';
  const wrap = host.children[1];
  wrap.innerHTML = render(item.scene);
  const svg = wrap.firstElementChild;
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  if (edit) $('holder').append(host);
  else $('desk').append(host);
  const layers = [...svg.querySelectorAll('[data-layer]')].filter((el) => {
    if (!edit) return true;
    const id = el.dataset.layer;
    return !sameValues(
      plan.original.layers.find((l) => l.id === id),
      item.scene.layers.find((l) => l.id === id),
    );
  });
  let frame, timer;
  const stop = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    host.remove();
    document.removeEventListener('pointerdown', stop, true);
    document.removeEventListener('keydown', stop, true);
  };
  document.addEventListener('pointerdown', stop, true);
  document.addEventListener('keydown', stop, true);
  const cursor = host.lastChild;
  if (layers.length && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    if (!edit) for (const el of layers) el.style.opacity = '0';
    const start = performance.now(),
      duration = Math.min(3200, 450 + layers.length * 145);
    let shown = 0;
    const reveal = (now) => {
      if (!host.isConnected) return;
      const target = Math.min(
        layers.length,
        Math.floor(((now - start) * layers.length) / duration) + 1,
      );
      while (shown < target) {
        const el = layers[shown++],
          l = item.scene.layers.find((a) => a.id === el.dataset.layer);
        el.style.opacity = '';
        if (l) {
          cursor.style.transform =
            'translate(' +
            clamp((l.x + l.w / 2) / 1080, 0.03, 0.97) * host.clientWidth +
            'px,' +
            clamp((l.y + l.h / 2) / SIZES[item.scene.size], 0.03, 0.97) * host.clientHeight +
            'px)';
        }
      }
      if (shown < layers.length) frame = requestAnimationFrame(reveal);
    };
    frame = requestAnimationFrame(reveal);
  } else cursor.hidden = true;
  timer = setTimeout(stop, 4600);
  return stop;
}

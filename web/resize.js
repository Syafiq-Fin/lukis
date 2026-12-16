// Tools are available from the same menus on the canvas, desktop and mobile.
function designActions() {
  return [
    [
      'resize',
      'Smart resize',
      'resizePage',
      'Adapt a design to square, portrait or story.',
      () => resizeDialog(),
      'resize artboard change format copy',
    ],
    [
      'brand',
      'Brand Kit',
      'brandKit',
      'Manage colours, type styles, variables and logos.',
      () => brandKitDialog(),
      'brand kit swatch color font',
    ],
    [
      'components',
      'Components',
      'component',
      'Create a component or insert a linked copy.',
      () => componentsDialog(),
      'instance reusable group',
      /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ ⌥ K' : 'Ctrl Alt K',
    ],
    [
      'layout',
      'Auto Layout',
      'autoLayout',
      'Arrange layers in a row or column.',
      () => autoLayoutDialog(),
      'autolayout spacing gap padding stack align',
      'Shift A',
    ],
  ];
}
function contextCommands() {
  const single = selection.size === 1 && layer();
  return [
    ...(single && ['text', 'button'].includes(single.kind)
      ? [
          [
            'Preview fonts',
            'text',
            () => fontDialog(),
            'typography typeface tracking leading weight',
          ],
          ['Edit text', 'pencil', editCurrent, 'inline type', 'Enter'],
        ]
      : []),
    ['Text variables', 'link', () => brandKitDialog('text'), 'brand variable bind copy'],
  ];
}
function contextTools(l, multi) {
  const type = !multi && ['text', 'button'].includes(l.kind);
  return (
    (type ? toolButton('objFont', 'text', 'Preview fonts') : '') +
    (multi || (l.flow && !type)
      ? toolButton('objLayout', 'autoLayout', 'Auto Layout (Shift A)')
      : '') +
    toolButton('objComponent', 'component', 'Components') +
    (!multi ? toolButton('objKit', 'brandKit', 'Brand Kit') : '')
  );
}
function wireContextTools() {
  $('objEdit').ariaLabel = $('objEdit').textContent.trim();
  if ($('objFont')) act('objFont', () => fontDialog());
  if ($('objLayout')) act('objLayout', () => autoLayoutDialog());
  if ($('objKit')) act('objKit', () => brandKitDialog());
  act('objComponent', () => componentsDialog());
}

// Keep a template's format-specific geometry wherever the original frame is
// untouched. A user's custom content, colours, photos and stacking order win.
function resizeReferences(scene, target) {
  const template = findTemplate(scene.template);
  if (!template && scene.template) return;
  const reference = (z) => {
    const base = make(row(), scene.lang, z);
    const s = template ? template.build(base) : base;
    return new Map(s.layers.map((a) => [a.id, a]));
  };
  const originalSize = scene.size,
    old = reference(originalSize),
    next = reference(target);
  let portrait;
  function matches(layer, frame, yScale = 1) {
    return frame && frame.kind === layer.kind &&
      ['x', 'y', 'w', 'h', 'rotation'].every((key) => {
        const factor = key === 'y' || key === 'h' ? yScale : 1;
        return Math.abs((frame[key] || 0) * factor - (layer[key] || 0)) <= 0.001;
      });
  }
  return (l) => {
    const id = l.id.replace(/^fixed-(title|price|cta)$/, '$1');
    const a = old.get(id),
      b = next.get(id);
    if (!a || !b || a.kind !== l.kind || b.kind !== l.kind || l.layerGroup || l.flow || l.component) return;
    if (!matches(l, a)) {
      // Older saved templates stretched portrait frames vertically. Recognise
      // those exact frames on Adapt only, leaving hand-positioned layers alone.
      if (!template || originalSize === 'portrait') return;
      portrait ??= reference('portrait');
      if (!matches(l, portrait.get(id), SIZES[originalSize] / SIZES.portrait)) return;
    }
    return { x: b.x, y: b.y, w: b.w, h: b.h, scale: l.px && a.px ? b.px / a.px : 1 };
  };
}

function resizedScene(scene, target, method) {
  if (!Object.hasOwn(SIZES, target)) throw Error('Choose a valid format.');
  const s = copyScene(scene);
  if (s.size === target) return s;
  const groups = new Map();
  const items = s.layers.map(({ x, y, w, h, kind, rotation, flow, component, layerGroup }) => {
    const id = layerGroup?.id || component?.group || flow?.id;
    if (id && !groups.has(id)) groups.set(id, groups.size + 1);
    return { x, y, w, h, kind, rotation, cluster: groups.get(id) || 0 };
  });
  const plan = call({ op: 'resize', from: s.size, to: target, method, items });
  const reference = method === 'adapt' && resizeReferences(s, target);
  s.size = target;
  s.layers.forEach((l, i) => {
    const { x, y, w, h, scale } = (reference && reference(l)) || plan[i];
    Object.assign(l, { x, y, w, h });
    if (l.px && !l.brandLinks?.type) l.px = clamp(l.px * scale, 1, 1600);
    if (l.flow)
      for (const k of ['gap', 'pad']) l.flow[k] = clamp(Math.round(l.flow[k] * scale), 0, 2000);
  });
  reflowScene(s);
  return s;
}

function resizeDialog() {
  const source = design(),
    current = key(),
    name = row()['name_' + lang];
  const targets = Object.keys(SIZES).filter((z) => z !== source.size);
  const selectedSizes = new Set([targets[0]]);
  const linked = source.brandBackground || source.layers.some((l) => l.brandLinks);
  const note = source.layers.some((l) => l.component)
    ? 'Copies detach components and CSV fields.' + (linked ? ' Brand links stay.' : '')
    : linked
      ? 'Copies keep brand links. The original stays as it is.'
      : 'Create editable copies and keep the original.';
  let method = 'adapt';
  const copies = new Map(),
    urls = new Set();
  const release = () => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  };
  const cards = targets
    .map(
      (z) => `
    <button class="resizeCard" id="resize-${z}" aria-pressed="false" type="button">
      <span class="resizeStage"><img alt="" id="resizeArt-${z}"></span>
      <span class="resizeMeta"><span><b>${cap(z)}</b><small>1080 × ${SIZES[z]} px</small></span>
        <i>${icon('check')}</i></span>
    </button>`,
    )
    .join('');
  dialog(
    'Smart resize',
    `
    <section id="resizeStudio">
      <div class="resizeSource">${icon(size)}<b class="ellipsis">${esc(name)}</b>
        <span>${cap(size)} · 1080 × ${SIZES[size]}</span></div>
      <div id="resizeGrid" role="group" aria-label="Formats to create">${cards}</div>
      <div class="resizeHow">
        <div class="seg" role="group" aria-label="Layout method">
          <button type="button" id="adaptResize">${icon('resizePage')} Adapt</button>
          <button type="button" id="fitResize">${icon('fit')} Fit</button>
        </div>
        <p id="resizeHelp"></p>
      </div>
      <p id="resizeWarning" role="alert" class="danger" hidden></p>
      <div class="resizeBottom">
        <p id="resizeStatus" role="status"></p>
        ${button('resizeCreate', 'Create copy', 'plus', 'primary')}
      </div>
    </section>`,
  );
  $('modal').addEventListener('close', release, { once: true });
  function update() {
    const count = selectedSizes.size,
      create = $('resizeCreate');
    for (const z of targets) {
      $('resize-' + z).setAttribute('aria-pressed', String(selectedSizes.has(z)));
    }
    create.disabled = !count || copies.size !== targets.length;
    create.innerHTML = icon('plus') + (count > 1 ? 'Create both copies' : 'Create copy');
    $('resizeStatus').textContent = count ? note : 'Select a format to continue.';
    const warnings = [...selectedSizes].filter((z) => copies.get(z)?.overflow);
    $('resizeWarning').hidden = !warnings.length;
    $('resizeWarning').textContent = warnings.length
      ? 'Check text fit in ' + warnings.join(' and ') + '. Try the other layout method.'
      : '';
  }
  function preview(next) {
    release();
    copies.clear();
    method = next;
    for (const mode of ['adapt', 'fit']) {
      const b = $(mode + 'Resize');
      b.classList.toggle('active', mode === method);
      b.setAttribute('aria-pressed', String(mode === method));
    }
    $('resizeHelp').textContent =
      method === 'adapt'
        ? 'Adjust spacing and type to use the new format.'
        : 'Centre the whole design and keep its proportions.';
    try {
      for (const z of targets) {
        const scene = resizedScene(source, z, method);
        const svg = render(scene);
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        urls.add(url);
        $('resizeArt-' + z).src = url;
        copies.set(z, { scene, overflow: svg.includes('data-overflow="true"') });
      }
      update();
    } catch (e) {
      release();
      error(e);
    }
  }
  for (const z of targets)
    act('resize-' + z, () => {
      if (selectedSizes.has(z)) selectedSizes.delete(z);
      else selectedSizes.add(z);
      update();
    });
  for (const mode of ['adapt', 'fit']) act(mode + 'Resize', () => preview(mode));
  act('resizeCreate', () => {
    if (!selectedSizes.size) return;
    try {
      if (current !== key() || !sameValues(design(), source))
        throw Error('The design changed. Open Smart resize again to refresh the previews.');
      const pieces = targets
        .filter((z) => selectedSizes.has(z))
        .map((z) => {
          const title = [...name].slice(0, 54).join('') + ' · ' + cap(z);
          return independentCopy(copies.get(z).scene, title);
        });
      closeDialog();
      insertBoardSet(pieces);
      if (row() === pieces[0].product)
        toast(pieces.length === 1 ? 'Created an editable copy' : 'Created two editable copies');
    } catch (e) {
      error(e);
    }
  });
  preview('adapt');
  $('resize-' + targets[0])?.focus({ preventScroll: true });
}

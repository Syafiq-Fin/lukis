// Automated checks deliberately separate hard export errors from suggestions.
// No document is changed during inspection. Reuse the renderer output if available.
function inspectScene(scene, product, renderedSvg) {
  const issues = [];
  const add = (level, code, message, layer, extra = {}) => {
    issues.push({ level, code, message, ...(layer ? { layerId: layer.id } : {}), ...extra });
  };
  const layers = scene.layers.filter((l) => !l.hidden);
  const height = SIZES[scene.size];
  const named = (l) => String(label(l) || l.kind).slice(0, 60);
  const isText = (l) => ['text', 'button'].includes(l.kind);
  const imageKinds = ['image', 'vector', 'motif', 'icon', 'art'];
  let svg = renderedSvg;
  try {
    svg ??= render(scene);
  } catch (err) {
    // Isolate bad assets so the user knows what to replace.
    for (const l of layers) {
      try {
        render({ ...scene, layers: [l] });
      } catch (e) {
        const asset = imageKinds.includes(l.kind);
        add(
          'error',
          asset ? 'asset' : 'render',
          asset
            ? named(l) + ' is missing or invalid. Replace this asset.'
            : named(l) + ' · ' + e.message,
          l,
        );
      }
    }
    if (!issues.length) add('error', 'render', err.message || 'The design could not be rendered.');
    return issues;
  }
  const texts = layers.filter(isText);
  const price = texts.find((l) => l.id === 'price');
  if (
    product &&
    !product.independent &&
    price &&
    (scene.price !== product.price_myr || price.text.trim() !== 'RM ' + product.price_myr)
  ) {
    add(
      'error',
      'price',
      'Price differs from the product list. Expected RM ' + product.price_myr + '.',
      price,
      { fix: 'Restore price' },
    );
  }
  const overflow = svg.includes('data-overflow="true"');
  const overlaps = (a, b) =>
    Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) + 0.5 &&
    Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y) + 0.5;
  const contains = (a, b) =>
    b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
  const onPage = (a) =>
    a.x >= -0.01 && a.y >= -0.01 && a.x + a.w <= 1080.01 && a.y + a.h <= height + 0.01;
  for (const [i, l] of layers.entries()) {
    const box = bounds(l);
    const outside = !onPage(box);
    if (imageKinds.includes(l.kind) && !l.text)
      add('error', 'asset', named(l) + ' needs an asset.', l);
    if (!isText(l)) {
      // Covers and oversized background shapes commonly bleed on purpose.
      if (outside && !l.cover && !contains(box, { x: 0, y: 0, w: 1080, h: height }))
        add(
          'warning',
          'clip',
          named(l) + ' extends past the artboard.',
          l,
          box.w <= 1080 && box.h <= height ? { fix: 'Move inside' } : {},
        );
      continue;
    }
    if (overflow && render({ ...scene, layers: [l] }).includes('data-overflow="true"')) {
      if (!l.text.trim()) add('error', 'empty', named(l) + ' has no text.', l);
      else if (!onPage(l)) {
        add(
          'error',
          'clip',
          named(l) + ' has a text frame outside the artboard.',
          l,
          !l.rotation && l.w <= 1080 && l.h <= height ? { fix: 'Move inside' } : {},
        );
      } else
        add(
          'error',
          'overflow',
          named(l) + ' does not fit. Shorten the text or enlarge its frame.',
          l,
        );
    } else if (outside)
      add(
        'warning',
        'clip',
        named(l) + ' may be clipped after rotation.',
        l,
        box.w <= 1080 && box.h <= height ? { fix: 'Move inside' } : {},
      );

    const behind = layers
      .slice(0, i)
      .reverse()
      .find((a) => overlaps(bounds(a), box) && (a.opacity ?? 100) > 0);
    // Estimate contrast only over a flat paint. A photo or illustration needs human review.
    const solid =
      !behind ||
      (behind.kind === 'rect' &&
        !behind.rotation &&
        (behind.opacity ?? 100) === 100 &&
        contains(behind, box));
    if ((solid || l.kind === 'button') && l.text.trim()) {
      const bg = l.kind === 'button' ? l.fill : behind?.fill || scene.bg;
      const fg = l.kind === 'button' ? '#FFF6DF' : l.fill;
      const ratio = inspectionRatio(fg, bg, l.kind === 'button' ? 100 : (l.opacity ?? 100));
      if (ratio < (l.px < 24 ? 4.5 : 3)) {
        const fill =
          l.kind === 'button' || inspectionRatio('#000000', bg) > inspectionRatio('#FFFFFF', bg)
            ? '#000000'
            : '#FFFFFF';
        add(
          'warning',
          'contrast',
          named(l) + ' has low contrast' + (scene.dither ? ' before Dither' : '') + ' (' + ratio.toFixed(1) + ' to 1).',
          l,
          { fix: 'Improve contrast', fill },
        );
      }
    }
    const blocker = layers
      .slice(i + 1)
      .find(
        (a) => a.kind === 'rect' && !a.rotation && (a.opacity ?? 100) === 100 && contains(a, box),
      );
    if (blocker)
      add('warning', 'covered', named(l) + ' is hidden behind ' + named(blocker) + '.', l, {
        otherId: blocker.id,
      });
  }
  if (overflow && !issues.some((i) => i.level === 'error'))
    add('error', 'overflow', 'Check the text fit on this page.');
  // Broad-phase frames are only candidates. A raised warning requires actual
  // painted overlap, so two sparse text frames can safely occupy the same space.
  let ink;
  for (const [i, a] of texts.entries()) {
    if ((a.opacity ?? 100) === 0 || !a.text.trim()) continue;
    for (const b of texts.slice(i + 1)) {
      if ((b.opacity ?? 100) === 0 || !b.text.trim() || !overlaps(bounds(a), bounds(b))) continue;
      ink ??= inspectionInk(svg, height);
      if (ink(a, b)) {
        const first = b.id === 'price' ? b : a,
          second = first === a ? b : a;
        add('warning', 'overlap', named(first) + ' overlaps ' + named(second) + '.', first, {
          otherId: second.id,
        });
        break;
      }
    }
  }
  // Compare repeated objects in one row or column, never arbitrary margins.
  for (const horizontal of [true, false]) {
    const groups = new Map();
    const axis = horizontal ? 'x' : 'y',
      cross = horizontal ? 'y' : 'x',
      extent = horizontal ? 'w' : 'h';
    for (const l of layers) {
      if (l.rotation || l.cover) continue;
      const id = [l.kind, Math.round(l[cross]), Math.round(l.w), Math.round(l.h)].join('/');
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(l);
    }
    for (const group of groups.values()) {
      if (group.length < 3) continue;
      group.sort((a, b) => a[axis] - b[axis]);
      const gaps = group.slice(1).map((l, i) => l[axis] - group[i][axis] - group[i][extent]);
      const min = Math.min(...gaps),
        max = Math.max(...gaps);
      if (min < 0 || max - min < Math.max(8, 0.25 * max)) continue;
      add(
        'warning',
        'spacing',
        (horizontal ? 'Horizontal' : 'Vertical') +
          ' gaps vary from ' +
          Math.round(min) +
          ' to ' +
          Math.round(max) +
          ' px.',
        group[gaps.indexOf(max) + 1],
        {
          axis,
          group: group.map((a) => a.id),
          ...(!group.some((a) => a.locked) ? { fix: 'Space evenly' } : {}),
        },
      );
    }
  }
  if (!layers.length) add('warning', 'blank', 'This design has no visible layers.');
  return issues.sort((a, b) => Number(b.level === 'error') - Number(a.level === 'error'));
}

function inspectionRatio(fg, bg, opacity = 100) {
  const rgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const luminance = (rgb) =>
    rgb.reduce(
      (sum, v, i) =>
        sum +
        [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
      0,
    );
  const base = rgb(bg),
    a = luminance(base),
    b = luminance(rgb(fg).map((v, i) => base[i] + ((v - base[i]) * opacity) / 100));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function inspectionInk(svg, height) {
  // Use Lukis' own glyph outlines and transforms. No fonts or remote resources
  // are loaded. Readback happens only when two text frames actually intersect.
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const groups = new Map(
    [...xml.querySelectorAll('g[data-layer]')].map((g) => [g.getAttribute('data-layer'), g]),
  );
  const masks = new Map(),
    canvas = document.createElement('canvas');
  const scale = 1 / 3;
  canvas.width = 360;
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  function mask(l) {
    if (masks.has(l.id)) return masks.get(l.id);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(scale, scale);
    function paintNode(node) {
      ctx.save();
      const m = node.transform?.baseVal.consolidate()?.matrix;
      if (m) ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      if (node.localName === 'path') ctx.fill(new Path2D(node.getAttribute('d')));
      else if (node.localName === 'rect') {
        const n = (k) => Number(node.getAttribute(k)) || 0;
        ctx.beginPath();
        ctx.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'));
        ctx.fill();
      } else for (const c of node.children) paintNode(c);
      ctx.restore();
    }
    const group = groups.get(l.id);
    if (group) paintNode(group);
    ctx.restore();
    const raw = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const alpha = new Uint8Array(raw.length / 4);
    for (let i = 0; i < alpha.length; i++) alpha[i] = raw[i * 4 + 3];
    masks.set(l.id, alpha);
    return alpha;
  }
  return (a, b) => {
    if (!ctx || !ctx.roundRect || typeof Path2D === 'undefined') return false;
    const first = mask(a),
      second = mask(b);
    let pixels = 0;
    for (let i = 0; i < first.length; i++)
      if (first[i] > 100 && second[i] > 100 && ++pixels >= 3) return true;
    return false;
  };
}

// Keep scan records small. Only the current artboard and the nearby filmstrip
// need image URLs, even for a project with thousands of designs.
function inspectMenu(scope = 'one') {
  const initialId = key(),
    activeBoard = board();
  const manual = Array.isArray(scope) ? [...new Set(scope.filter((id) => boardMap.has(id)))] : [];
  const entries = {
    one: ['Current design', [initialId]],
    six: [
      'This product',
      [...boardMap.values()]
        .filter((b) => !activeBoard.p.independent && b.p.sku === activeBoard.p.sku)
        .map((b) => b.id),
    ],
    all: ['Entire project', [...boardMap.keys()]],
    changes: ['Last import', [...new Set((doc.csvChanges || []).filter((id) => boardMap.has(id)))]],
    revision: ['Selected changes', manual],
  };
  let comparing = false;
  let current = manual.length ? 'revision' : entries[scope]?.[1].length ? scope : 'one';
  let focus = manual[0] || initialId,
    filter = 'all',
    results = [],
    visible = [],
    run = 0;
  let chosen = '',
    busy = false;
  const options = () =>
    Object.entries(entries)
      .filter(([, v]) => v[1].length)
      .map(
        ([id, [title, ids]]) =>
          '<option value="' + id + '">' + esc(title) + ' · ' + ids.length + '</option>',
      )
      .join('');
  dialog(
    'Inspect designs',
    '<section id="inspectorBatch">' +
      '<div class="ins-toolbar"><select id="inspectScope" aria-label="Designs to inspect">' +
      options() +
      '</select>' +
      '<div id="inspectFilters" role="group" aria-label="Filter designs"></div></div>' +
      '<div id="inspectWorking" hidden><progress id="inspectProgress" aria-label="Designs checked"></progress><span role="status"></span></div>' +
      '<div id="inspectMain"><div id="inspectLeft">' +
      '<div id="inspectNav">' +
      toolButton('inspectPrev', 'prev', 'Previous design') +
      '<select id="inspectPick" aria-label="Choose a design"></select>' +
      '<span id="inspectIndex"></span>' +
      toolButton('inspectNext', 'next', 'Next design') +
      toolButton('inspectGrid', 'grid', 'Compare designs') +
      '</div>' +
      '<div id="inspectStage"></div><div id="inspectStrip" aria-label="Design previews"></div></div>' +
      '<div id="inspectDetails">' +
      '<div id="inspectHealth"></div><div id="inspectIssues"></div>' +
      '<div id="inspectEditor"></div><div id="inspectFeedback" role="status"></div>' +
      '<div id="inspectActions">' +
      button('inspectOpen', 'Edit on canvas', 'pencil') +
      button('inspectApprove', 'Approve', 'check', 'primary') +
      '</div></div></div>' +
      '<div id="inspectEmpty" hidden><h3>No designs in this filter</h3>' +
      button('inspectClear', 'Show all designs', 'grid') +
      '</div>' +
      '<div id="inspectFooter"><p id="inspectTotal" role="status"></p>' +
      button('inspectApproveClean', 'Approve clean designs', 'check') +
      button('inspectExport', 'Export approved', 'download', 'primary') +
      '</div></section>',
  );
  const root = $('inspectorBatch'),
    picker = $('inspectScope'),
    modal = $('modal');
  const alive = () => root.isConnected && modal.open;
  const record = () => results.find((r) => r.id === focus);
  const approved = (r) => !!doc.approved[r.id] && !r.blocked;
  const sceneFor = (b) => design(b.p, b.lang, b.size);
  const boardLabel = (b) =>
    (b.p.independent
      ? b.p.name_en
      : b.p.sku + ' · ' + b.p['name_' + b.lang] + ' · ' + b.lang.toUpperCase()) +
    ' · ' +
    cap(b.size);
  const textLayer = (l) => l.kind === 'text' || l.kind === 'button';
  const goTo = (id, layerId) => {
    closeDialog();
    go(id);
    if (layerId && !design().layers.find((l) => l.id === layerId)?.locked) pick(layerId, true);
    else if (layerId) $('showLayers').click();
  };
  const allFilters = {
    all: ['All', () => true],
    error: ['Errors', (r) => r.blocked],
    warning: ['Warnings', (r) => r.issues.some((i) => i.level === 'warning')],
    clean: ['Clean', (r) => r.issues.length === 0],
    approved: ['Approved', approved],
  };
  function counters() {
    const el = $('inspectFilters');
    el.replaceChildren();
    for (const [id, [title, test]] of Object.entries(allFilters)) {
      const n = results.filter(test).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.filter = id;
      b.setAttribute('aria-pressed', String(id === filter));
      b.innerHTML = title + ' <b>' + n + '</b>';
      b.disabled = busy || (!n && id !== filter && id !== 'all');
      b.onclick = () => {
        filter = id;
        chosen = '';
        show();
        el.querySelector('[data-filter="' + id + '"]')?.focus();
      };
      el.append(b);
    }
    const ok = results.filter(approved).length;
    const clean = results.filter((r) => !r.issues.length && !approved(r)).length;
    $('inspectApproveClean').disabled = busy || !clean;
    $('inspectApproveClean').hidden = results.length < 2;
    $('inspectApproveClean').innerHTML =
      icon('check') + 'Approve clean' + (clean ? ' (' + clean + ')' : '');
    $('inspectExport').disabled = busy || !ok;
    $('inspectExport').innerHTML =
      icon('download') + 'Export approved' + (ok ? ' (' + ok + ')' : '');
    $('inspectTotal').textContent = busy
      ? 'Checking designs'
      : ok + ' of ' + results.length + ' approved in this group';
  }
  // Only the checkpoint group is a live comparison. A linked edit can add
  // several designs, and restoring a value can remove the very last one.
  let comparison = 0;
  async function refreshCheckpoint() {
    const ticket = ++comparison;
    const ids = await versionChangedIds().catch(() => null);
    if (!alive() || ticket !== comparison) return;
    let option = picker.querySelector('option[value="checkpoint"]');
    if (!ids && !option) return;
    if (!option) {
      option = new Option('', 'checkpoint');
      picker.add(option);
    }
    const checked = [...new Set((ids || []).filter((id) => boardMap.has(id)))];
    entries.checkpoint = ['Since checkpoint', checked];
    option.disabled = !ids;
    option.text = ids ? 'Since checkpoint · ' + checked.length : 'Checkpoint unavailable';
  }
  async function scan(message = '') {
    const generation = ++run;
    busy = true;
    results = [];
    $('inspectWorking').hidden = false;
    $('inspectMain').hidden = $('inspectEmpty').hidden = true;
    root.setAttribute('aria-busy', 'true');
    counters();
    const status = $('inspectWorking').lastElementChild;
    if (current === 'checkpoint') {
      busyText(status, 'Comparing with checkpoint');
      $('inspectProgress').removeAttribute('value');
      await refreshCheckpoint();
      if (!alive() || run !== generation) return;
    } else if (generation === 1 || message) {
      refreshCheckpoint();
    }
    const ids = entries[current][1];
    $('inspectProgress').max = Math.max(1, ids.length);
    $('inspectProgress').value = 0;
    busyText(status, 'Checking ' + ids.length + (ids.length === 1 ? ' design' : ' designs'));
    let last = performance.now();
    for (const id of ids) {
      if (!alive() || run !== generation) return;
      const b = boardMap.get(id);
      if (!b) continue;
      let issues;
      try {
        issues = inspectScene(sceneFor(b), b.p);
      } catch (e) {
        issues = [{ level: 'error', code: 'render', message: e.message }];
      }
      results.push({ id, issues, blocked: issues.some((i) => i.level === 'error') });
      if (performance.now() - last > 22 && results.length < ids.length) {
        $('inspectProgress').value = results.length;
        busyText(status, 'Checked ' + results.length + ' of ' + ids.length);
        await new Promise((r) => setTimeout(r, 0));
        last = performance.now();
      }
    }
    busy = false;
    root.setAttribute('aria-busy', 'false');
    $('inspectWorking').hidden = true;
    if (message && !results.some(allFilters[filter][1])) filter = 'all';
    show(message);
  }
  function show(message = '') {
    counters();
    visible = results.filter(allFilters[filter][1]);
    const empty = !visible.length;
    $('inspectEmpty').hidden = !empty;
    $('inspectMain').hidden = empty;
    if (empty) {
      $('inspectPick').replaceChildren();
      $('inspectStrip').replaceChildren();
      $('inspectEmpty').querySelector('h3').textContent = results.length
        ? 'No designs in this filter'
        : picker.selectedOptions[0]?.disabled
          ? 'Checkpoint unavailable'
          : 'No changes since the checkpoint';
      return;
    }
    if (!visible.some((r) => r.id === focus)) {
      focus = visible[0].id;
      chosen = '';
    }
    const menu = $('inspectPick');
    menu.replaceChildren();
    for (const r of visible) {
      const b = boardMap.get(r.id);
      const brief = b.p.independent ? b.p.name_en : b.p.sku + ' · ' + b.lang.toUpperCase();
      menu.add(
        new Option(window.innerWidth < 460 ? brief + ' · ' + cap(b.size) : boardLabel(b), r.id),
      );
    }
    display(message);
  }
  function move(delta) {
    if (busy || visible.length < 2) return;
    const index = visible.findIndex((r) => r.id === focus);
    focus = visible[(index + delta + visible.length) % visible.length].id;
    chosen = '';
    display();
  }
  function display(message = '') {
    const b = boardMap.get(focus),
      scene = sceneFor(b),
      active = record();
    const index = visible.findIndex((r) => r.id === focus);
    $('inspectPick').value = focus;
    $('inspectIndex').textContent = index + 1 + ' / ' + visible.length;
    $('inspectPrev').disabled = $('inspectNext').disabled = visible.length <= 1;
    const film = $('inspectStrip');
    film.replaceChildren();
    film.hidden = visible.length <= 1;
    const grid = comparing && !film.hidden;
    $('inspectGrid').hidden = film.hidden;
    $('inspectGrid').setAttribute('aria-pressed', String(grid));
    $('inspectGrid').title = $('inspectGrid').ariaLabel = grid
      ? 'Show single design'
      : 'Compare designs';
    $('inspectLeft').classList.toggle('comparing', grid);
    const start = grid
      ? Math.floor(index / 6) * 6
      : Math.max(0, Math.min(visible.length - 6, index - 2));
    for (const r of visible.slice(start, start + 6)) {
      const p = boardMap.get(r.id),
        thumb = document.createElement('button');
      thumb.title = boardLabel(p);
      thumb.dataset.board = r.id;
      thumb.setAttribute('aria-current', String(focus === r.id));
      const state = r.blocked
        ? 'Error'
        : r.issues.length
          ? 'Warning'
          : approved(r)
            ? 'Approved'
            : 'Clean';
      thumb.setAttribute('aria-label', thumb.title + ' · ' + state);
      thumb.dataset.state = state;
      const img = new Image();
      img.alt = '';
      try {
        img.src = mini(p);
        thumb.append(img);
      } catch {
        thumb.textContent = '!';
      }
      if (r.issues.length || approved(r)) {
        const flag = document.createElement('span');
        flag.textContent = r.issues.length ? '!' : '✓';
        thumb.append(flag);
      }
      if (grid) {
        const caption = document.createElement('small');
        caption.textContent =
          (p.p.independent ? p.p.name_en : p.p.sku + ' · ' + p.lang.toUpperCase()) +
          ' · ' +
          cap(p.size);
        thumb.append(caption);
      }
      thumb.onclick = () => {
        if (grid && focus === p.id) comparing = false;
        chosen = '';
        focus = p.id;
        display();
      };
      film.append(thumb);
    }
    const list = scene.layers.filter((l) => !l.hidden);
    if (!list.some((l) => l.id === chosen))
      chosen =
        active.issues.find((i) => i.layerId)?.layerId ||
        list.find((l) => l.id === 'title' && textLayer(l))?.id ||
        list.find(textLayer)?.id ||
        list[0]?.id ||
        '';
    drawStage(scene, active);
    $('inspectHealth').className = active.blocked
      ? 'error'
      : active.issues.length
        ? 'warning'
        : 'clean';
    $('inspectHealth').innerHTML =
      icon(active.issues.length ? 'info' : 'check') +
      (active.issues.length
        ? active.issues.length + (active.issues.length === 1 ? ' issue' : ' issues') + ' to review'
        : 'No issues found');
    const issues = $('inspectIssues');
    issues.replaceChildren();
    for (const issue of active.issues) {
      const row = document.createElement('div');
      row.className = 'ins-issue ' + issue.level;
      row.dataset.code = issue.code;
      row.innerHTML =
        '<strong>' +
        (issue.level === 'error' ? 'Error' : issue.level === 'warning' ? 'Warning' : 'Note') +
        '</strong>' +
        '<p>' +
        esc(issue.message) +
        '</p><div>' +
        (issue.layerId ? '<button class="ins-jump" type="button">Edit on canvas</button>' : '') +
        (issue.fix && !list.find((l) => l.id === issue.layerId)?.locked
          ? '<button class="ins-fix border" type="button">' + esc(issue.fix) + '</button>'
          : '') +
        '</div>';
      const jump = row.querySelector('.ins-jump'),
        fix = row.querySelector('.ins-fix');
      if (jump) jump.onclick = () => goTo(focus, issue.layerId);
      if (fix) fix.onclick = () => repair(issue);
      issues.append(row);
    }
    issues.hidden = !active.issues.length;
    $('inspectApprove').disabled = active.blocked && !doc.approved[focus];
    $('inspectApprove').innerHTML = doc.approved[focus]
      ? icon('undo') + 'Unapprove'
      : icon('check') + 'Approve';
    $('inspectApprove').title = active.blocked
      ? 'Resolve errors before approving this design.'
      : '';
    $('inspectDetails').scrollTop = 0;
    $('inspectFeedback').textContent = message;
    drawEditor();
  }
  function drawStage(scene, result) {
    const stage = $('inspectStage');
    stage.replaceChildren();
    let src;
    try {
      src = thumbSvg(render(scene));
    } catch {
      stage.textContent = 'Cannot preview this artwork.';
      return;
    }
    const poster = document.createElement('div');
    poster.id = 'inspectPoster';
    poster.style.setProperty('--ratio', 1080 / SIZES[scene.size]);
    const image = new Image();
    image.src = src;
    image.alt = boardLabel(boardMap.get(focus));
    image.id = 'inspectImage';
    poster.append(image);
    for (const l of scene.layers.filter((l) => !l.hidden)) {
      const issue = result.issues.find((i) => i.layerId === l.id || i.otherId === l.id);
      if (!issue && !textLayer(l)) continue;
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.dataset.layer = l.id;
      if (issue) hit.dataset.level = issue.level;
      hit.className = 'ins-hit';
      hit.title = (l.locked ? 'Locked · ' : 'Edit ') + label(l);
      hit.setAttribute('aria-label', hit.title);
      Object.assign(hit.style, {
        left: l.x / 10.8 + '%',
        top: (l.y / SIZES[scene.size]) * 100 + '%',
        width: l.w / 10.8 + '%',
        height: (l.h / SIZES[scene.size]) * 100 + '%',
        transform: 'rotate(' + (l.rotation || 0) + 'deg)',
      });
      hit.onclick = () => {
        chosen = l.id;
        drawEditor();
        $('inspectText')?.focus();
        $('inspectText')?.select();
      };
      poster.append(hit);
    }
    stage.append(poster);
  }

  function repair(issue) {
    const b = boardMap.get(focus);
    edit(() => {
      const scene = (doc.scenes[focus] ??= sceneFor(b));
      const l = scene.layers.find((a) => a.id === issue.layerId);
      if (!l || l.locked) return;
      if (issue.code === 'price') {
        scene.price = b.p.price_myr;
        l.text = 'RM ' + scene.price;
      } else if (issue.code === 'contrast') {
        l.fill = issue.fill;
        l.opacity = 100;
      } else if (issue.code === 'clip') {
        const r = bounds(l);
        l.x += clamp(r.x, 0, 1080 - r.w) - r.x;
        l.y += clamp(r.y, 0, b.h - r.h) - r.y;
      } else if (issue.code === 'spacing') {
        const axis = issue.axis,
          items = issue.group.map((id) => scene.layers.find((a) => a.id === id));
        const step = (items.at(-1)[axis] - items[0][axis]) / (items.length - 1);
        items.forEach((item, i) => (item[axis] = items[0][axis] + step * i));
      }
      render(scene);
      delete doc.approved[focus];
    });
    if (alive()) scan('Updated this design. Undo is available on the canvas.');
  }
  function drawEditor() {
    const b = boardMap.get(focus),
      scene = sceneFor(b);
    const list = scene.layers.filter((a) => !a.hidden),
      layer = list.find((a) => a.id === chosen);
    const editor = $('inspectEditor');
    if (!layer) {
      editor.replaceChildren();
      return;
    }
    const image = $('inspectImage');
    // A price draft changes six previews, while translated copy only changes
    // the three matching language variants. No edits touch the project here.
    function linkedCopy(plan, product, page) {
      const base = make(product, page.lang, page.size);
      for (const a of plan.layers)
        if (['title', 'price', 'cta'].includes(a.id))
          a.text = base.layers.find((o) => o.id === a.id).text;
      Object.assign(plan, { name: base.name, price: base.price, cta: base.cta });
    }
    function preview(svg, next) {
      if (!image) return;
      image.src = thumbSvg(svg);
      for (const thumb of $('inspectStrip').querySelectorAll('button[data-board]')) {
        const card = boardMap.get(thumb.dataset.board),
          img = thumb.querySelector('img');
        if (!img) continue;
        if (card.id === focus) {
          img.src = image.src;
          continue;
        }
        if (next && card.p.sku === next.sku && (chosen === 'price' || card.lang === b.lang)) {
          const plan = structuredClone(sceneFor(card));
          linkedCopy(plan, next, card);
          img.src = thumbSvg(render(plan));
          img.dataset.draft = 'true';
        } else if (img.dataset.draft) {
          img.src = mini(card);
          delete img.dataset.draft;
        }
      }
    }
    if (image) preview(render(scene));
    $('inspectStage')
      .querySelectorAll('.ins-hit')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.layer === chosen)));
    const linked = !b.p.independent && ['price', 'title', 'cta'].includes(chosen);
    const price = linked && chosen === 'price';
    const text = textLayer(layer);
    const original = price ? b.p.price_myr : layer.text;
    editor.innerHTML =
      opts(
        'inspectLayer',
        'Edit layer',
        list.map((l) => [l.id, label(l)]),
        chosen,
      ) +
      (layer.locked
        ? '<p>Unlock this layer on the canvas to edit it.</p>'
        : '<form id="inspectDraft">' +
          (text
            ? '<label>' +
              (price ? 'Price (RM)' : 'Text') +
              (linked
                ? '<input id="inspectText" maxlength="240"' +
                  (price ? ' inputmode="decimal"' : '') +
                  ' value="' +
                  esc(original) +
                  '">'
                : '<textarea id="inspectText" rows="2" maxlength="240">' +
                  esc(original) +
                  '</textarea>') +
              '</label>'
            : '') +
          '<div class="ins-coords">' +
          numeric('inspectX', 'X', +layer.x.toFixed(2), 0.01) +
          numeric('inspectY', 'Y', +layer.y.toFixed(2), 0.01) +
          '</div>' +
          '<p class="ins-copy">' +
          (linked
            ? (price
                ? 'Price updates all six designs.'
                : 'Text updates all three ' + (b.lang === 'en' ? 'English' : 'Malay') + ' sizes.') +
              ' Position changes here only.'
            : 'Changes apply to this design only.') +
          '</p>' +
          '<p role="alert" id="inspectProblem" hidden></p>' +
          '<div id="inspectCommit" hidden>' +
          button('inspectCancel', 'Discard', 'undo', '') +
          '<button type="submit" id="inspectApply" class="primary">Apply edit</button></div></form>');
    on('inspectLayer', (id) => {
      chosen = id;
      drawEditor();
      $('inspectLayer').focus();
    });
    draftState(false);
    if (layer.locked) return;
    const form = $('inspectDraft'),
      x = $('inspectX'),
      y = $('inspectY'),
      input = $('inspectText'),
      problem = $('inspectProblem');
    const unchanged = () =>
      (!text || input.value === original) &&
      x.value === x.defaultValue &&
      y.value === y.defaultValue;
    function draft() {
      const val = text ? (linked ? input.value.trim() : input.value) : '';
      const changed = text && val !== original;
      let next;
      if (changed && linked) {
        const field = price ? 'price_myr' : (chosen === 'title' ? 'name_' : 'cta_') + b.lang;
        if (price && !/^\d{1,6}(\.\d{1,2})?$/.test(val)) throw Error('Use a price such as 9.90.');
        next = { ...b.p, [field]: price ? Number(val).toFixed(2) : val };
      }
      if (!x.value || !y.value || Math.abs(+x.value) > 8192 || Math.abs(+y.value) > 8192)
        throw Error('Use coordinates between −8192 and 8192.');
      const plan = structuredClone(scene),
        item = plan.layers.find((a) => a.id === chosen);
      if (x.value !== x.defaultValue) item.x = +x.value;
      if (y.value !== y.defaultValue) item.y = +y.value;
      if (next) linkedCopy(plan, next, b);
      else if (changed) item.text = val;
      const svg = render(plan);
      return { next, plan, svg, item };
    }
    function report(e) {
      problem.hidden = false;
      problem.textContent = e.message;
      $('inspectApply').disabled = true;
    }
    form.oninput = () => {
      const active = !unchanged();
      draftState(active);
      $('inspectCommit').hidden = !active;
      problem.hidden = true;
      $('inspectApply').disabled = false;
      try {
        const { svg, item, next } = draft();
        preview(svg, next);
        const box = [...$('inspectStage').querySelectorAll('.ins-hit')].find(
          (el) => el.dataset.layer === chosen,
        );
        if (box) {
          box.style.left = item.x / 10.8 + '%';
          box.style.top = (item.y / b.h) * 100 + '%';
        }
      } catch (e) {
        report(e);
      }
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (unchanged()) return;
      try {
        const { next, plan } = draft();
        const changes = [];
        edit(() => {
          if (next) {
            syncProduct(b.p, next, changes);
            doc.products[doc.products.indexOf(b.p)] = next;
          }
          doc.scenes[focus] = plan;
          delete doc.approved[focus];
        });
        if (!alive()) return;
        draftState(false);
        scan(
          changes.length > 1
            ? changes.length + ' linked designs updated. Review them before approval.'
            : 'Design updated. Review it before approval.',
        );
      } catch (err) {
        report(err);
      }
    };
    act('inspectCancel', () => {
      drawStage(scene, record());
      drawEditor();
    });
  }
  function draftState(changed) {
    root.classList.toggle('draft', changed);
    for (const el of root.querySelectorAll(
      '.ins-toolbar, #inspectLeft, #inspectIssues, #inspectActions, #inspectFooter, #inspectLayer',
    ))
      el.inert = changed;
  }
  function changeApproval(ids, on) {
    edit(() => {
      for (const id of ids) {
        if (on) doc.approved[id] = true;
        else delete doc.approved[id];
      }
    });
    if (!alive()) return;
    const message = on
      ? ids.length === 1
        ? 'Design approved.'
        : ids.length + ' designs approved.'
      : 'Approval removed.';
    if (current === 'checkpoint') scan(message);
    else {
      refreshCheckpoint();
      show(message);
    }
  }
  act('inspectApprove', () => {
    const r = record();
    if (!r || busy || (r.blocked && !doc.approved[focus])) return;
    changeApproval([focus], !doc.approved[focus]);
  });
  act('inspectApproveClean', () => {
    const ids = results.filter((r) => !r.issues.length && !approved(r)).map((r) => r.id);
    if (!busy && ids.length) changeApproval(ids, true);
  });
  act('inspectExport', () => {
    const ids = results.filter(approved).map((r) => r.id);
    if (!busy && ids.length) exportInspected(ids);
  });
  act('inspectOpen', () => goTo(focus, chosen));
  act('inspectClear', () => {
    if (!results.length) {
      picker.value = 'all';
      picker.onchange();
      return;
    }
    filter = 'all';
    show();
  });
  act('inspectGrid', () => {
    comparing = !comparing;
    display();
  });
  act('inspectPrev', () => move(-1));
  act('inspectNext', () => move(1));
  on('inspectPick', (id) => {
    focus = id;
    chosen = '';
    display();
  });
  if (scope === 'checkpoint') {
    picker.add(new Option('Since checkpoint', 'checkpoint'));
    current = 'checkpoint';
  }
  picker.value = current;
  picker.onchange = () => {
    current = picker.value;
    filter = 'all';
    chosen = '';
    scan();
  };
  modal.onkeydown = (e) => {
    if (e.key === 'Escape' && root.classList.contains('draft')) {
      e.preventDefault();
      $('inspectCancel').click();
      $('inspectLayer').focus();
      return;
    }
    if (e.target.matches('input,textarea,select') || root.classList.contains('draft')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      move(e.key === 'ArrowRight' ? 1 : -1);
    }
  };
  scan();
}

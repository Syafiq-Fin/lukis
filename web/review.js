// Files from a client can carry previous project metadata. The name and
// change list are descriptive only, never proof of origin or impact.
async function readProjectFile(file, review = false) {
  const text = await file.text();
  if (!text.trim()) throw Error('This file is empty. Choose a saved Lukis project.');
  let project;
  try {
    project = JSON.parse(text);
  } catch {
    throw Error('This file cannot be read. Choose a complete .lukis project or scene JSON.');
  }
  if (!project || typeof project !== 'object' || Array.isArray(project))
    throw Error('Choose a valid Lukis project or scene.');
  if (review || project.mcpSource || Array.isArray(project.mcpChanges))
    reviewProject(project, file.name);
  else loadProject(project);
}

// Project handoffs are compared against the current canvas. Never use an
// imported list of changes as the source of truth, including an agent's list.
function compareProjects(before, after) {
  // JSON object key order can change when a native tool saves a project.
  function equal(a, b, depth = 0) {
    if (a === b) return true;
    if (
      depth > 48 ||
      !a ||
      !b ||
      typeof a !== 'object' ||
      typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)
    )
      return false;
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k], depth + 1))
    );
  }
  function pages(project) {
    const index = new Map();
    const add = (p, l, z) => {
      const id = key(p, l, z);
      index.set(id, { id, p, lang: l, size: z, scene: project.scenes[id] });
    };
    for (const p of project.products)
      for (const l of langs) for (const z of Object.keys(SIZES)) add(p, l, z);
    for (const p of project.boards || []) add(p, p.lang, p.size);
    return index;
  }
  const current = pages(before),
    incoming = pages(after),
    changed = [];
  const totals = { changed: 0, added: 0, removed: 0, unchanged: 0 };
  const scene = (b) => b.scene ?? make(b.p, b.lang, b.size);
  function compare(id) {
    const a = current.get(id),
      b = incoming.get(id);
    if (!a || !b)
      return {
        id,
        a,
        b,
        status: a ? 'removed' : 'added',
        notes: [a ? 'Only in this project' : 'Only in the incoming file'],
      };
    const notes = [];
    const linked = [
      ['price_myr', 'Price', 'RM '],
      ['name_' + a.lang, 'Name', ''],
      ['cta_' + a.lang, 'Action', ''],
    ];
    for (const [k, title, prefix] of linked) {
      if (a.p[k] !== b.p[k]) notes.push(title + ' ' + prefix + a.p[k] + ' → ' + prefix + b.p[k]);
    }
    if (!equal(before.guides?.[id], after.guides?.[id])) notes.push('Guides changed');
    if (!equal(before.layout?.[id], after.layout?.[id])) notes.push('Artboard moved');
    if (!equal(before.approved[id], after.approved[id]))
      notes.push(after.approved[id] ? 'Approval added' : 'Approval cleared');
    // Compare overrides with the effective template, even when only one
    // file contains an explicit scene. Avoid rendering every poster.
    if (a.scene || b.scene) {
      const prev = scene(a),
        next = scene(b);
      if (!equal(prev, next)) {
        const moved = next.layers.filter((l) => {
          const old = prev.layers.find((o) => o.id === l.id);
          return old && (l.x !== old.x || l.y !== old.y);
        });
        if (moved.length === 1) {
          const item = moved[0],
            old = prev.layers.find((o) => o.id === item.id);
          const dx = item.x - old.x,
            dy = item.y - old.y;
          const movement = [
            dx && Math.abs(dx) + ' px ' + (dx > 0 ? 'right' : 'left'),
            dy && Math.abs(dy) + ' px ' + (dy > 0 ? 'down' : 'up'),
          ]
            .filter(Boolean)
            .join(', ');
          notes.push((item.id === 'title' ? 'Title' : label(item)) + ' moved ' + movement);
        } else if (moved.length > 1) notes.push(moved.length + ' layers moved');
        if (prev.bg !== next.bg || prev.accent !== next.accent) notes.push('Colours changed');
        if (!moved.length && prev.bg === next.bg && prev.accent === next.accent)
          notes.push('Design updated');
      }
    }
    if (!!a.p.independent !== !!b.p.independent) notes.push('Campaign link changed');
    return { id, a, b, status: notes.length ? 'changed' : 'unchanged', notes };
  }
  for (const id of new Set([...incoming.keys(), ...current.keys()])) {
    const entry = compare(id);
    totals[entry.status]++;
    if (entry.status !== 'unchanged') changed.push(entry);
  }
  // A file can be identical visually but have a new project name or ordering.
  const info = [];
  if (before.name !== after.name) info.push('Project renamed to “' + after.name + '”');
  if (!totals.added && !totals.removed && !equal([...current.keys()], [...incoming.keys()]))
    info.push('Page order changed');
  if (!equal(before.csvChanges ?? [], after.csvChanges ?? []))
    info.push('Last import selection changed');
  const fallback = [after.focus, key(), incoming.keys().next().value].find((id) => incoming.has(id));
  return { entries: changed.length ? changed : [compare(fallback)], totals, info, scene, fallback };
}

function reviewProject(project, filename) {
  if (!project || project.layers) throw Error('Choose a complete .lukis project to review.');
  const next = validate(project);
  const { entries, totals, scene, info, fallback } = compareProjects(doc, next);
  const counts = Object.entries(totals)
    .filter(([, n]) => n)
    .map(
      ([status, n]) =>
        '<span class="' +
        (status === 'removed' ? 'danger' : '') +
        '"><b>' +
        n +
        '</b> ' +
        status +
        '</span>',
    )
    .join('');
  const index = entries.findIndex((e) => e.id === next.focus);
  let selectedPage = index < 0 ? 0 : index;
  const navigation = entries.length > 1;
  const compact = matchMedia('(max-width: 405px)').matches;
  const optionLabel = (e) => {
    const b = e.b || e.a;
    return (
      (b.p.independent
        ? b.p.name_en
        : b.p.sku +
          ' · ' +
          (compact ? b.lang.toUpperCase() : b.lang === 'ms' ? 'Bahasa Melayu' : 'English')) +
      ' · ' +
      cap(b.size) +
      (['added', 'removed'].includes(e.status) ? ' · ' + cap(e.status) : '')
    );
  };
  dialog(
    'Review changes',
    '<div id="projectReview">' +
      '<div class="changeSummary"><span class="ellipsis" id="incomingName" title="' +
      esc(filename) +
      '">' +
      esc(filename) +
      '</span>' +
      '<div id="changeCounts">' +
      counts +
      '</div></div>' +
      (info.length ? '<p class="changeInfo">' + esc(info.join(' · ')) + '</p>' : '') +
      '<div class="changeNav">' +
      (navigation
        ? '<select id="reviewPage" aria-label="Design to compare">' +
          entries
            .map((e, i) => '<option value="' + i + '">' + esc(optionLabel(e)) + '</option>')
            .join('') +
          '</select>' +
          '<span id="reviewPosition"></span>' +
          toolButton('reviewPrev', 'prev', 'Previous change') +
          toolButton('reviewNext', 'next', 'Next change')
        : '<strong>' + esc(optionLabel(entries[0])) + '</strong>') +
      '</div>' +
      '<div class="changeProofs">' +
      '<figure><figcaption>Current</figcaption><div id="currentProof"></div></figure>' +
      '<figure><figcaption>Incoming</figcaption><div id="incomingProof"></div></figure>' +
      '</div>' +
      '<p id="changeDetails" role="status"></p>' +
      '<div class="changeFooter">' +
      '<p>Opening replaces the entire project. Undo restores it during this session.</p>' +
      button('saveCurrent', 'Save current', 'save') +
      button('dismissReview', 'Cancel', null, '') +
      button('openIncoming', 'Open project', 'open', 'primary') +
      '</div></div>',
  );
  const modal = $('modal'),
    review = $('projectReview');
  const urls = [];
  const revoke = () => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.length = 0;
  };
  // The shared dialog keeps its last content after closing. Release previews
  // and the imported file even when the user cancels with Escape.
  const cleanup = () => {
    if (modal.open && review.isConnected) return;
    revoke();
    modal.removeEventListener('close', cleanup);
    if (modal.onkeydown === navigate) modal.onkeydown = null;
    review.remove();
  };
  function navigate(e) {
    if (!navigation || e.target.tagName === 'SELECT') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      $(e.key === 'ArrowRight' ? 'reviewNext' : 'reviewPrev').click();
    }
  }
  modal.addEventListener('close', cleanup);
  modal.onkeydown = navigate;
  function show(i) {
    try {
      revoke();
      selectedPage = (i + entries.length) % entries.length;
      const entry = entries[selectedPage];
      if (navigation) {
        $('reviewPage').value = selectedPage;
        $('reviewPosition').textContent = selectedPage + 1 + ' / ' + entries.length;
      }
      for (const [id, b, side] of [
        ['currentProof', entry.a, 'Current'],
        ['incomingProof', entry.b, 'Incoming'],
      ]) {
        const target = $(id);
        if (!b) {
          target.textContent = 'No design';
          continue;
        }
        const img = new Image();
        img.alt = side + ' · ' + optionLabel(entry);
        img.src = URL.createObjectURL(new Blob([render(scene(b))], { type: 'image/svg+xml' }));
        urls.push(img.src);
        target.replaceChildren(img);
      }
      $('changeDetails').textContent = entry.notes.join('  ·  ') || 'No design changes found.';
    } catch (e) {
      review.remove();
      cleanup();
      error(e);
    }
  }
  if (navigation) {
    on('reviewPage', (v) => show(Number(v)));
    act('reviewPrev', () => show(selectedPage - 1));
    act('reviewNext', () => show(selectedPage + 1));
  }
  act('saveCurrent', () => $('save').click());
  act('dismissReview', closeDialog);
  act('openIncoming', () => {
    const entry = entries[selectedPage];
    next.focus = entry.b ? entry.id : fallback;
    closeDialog();
    try {
      loadProject(next);
    } catch (e) {
      error(e);
    }
  });
  show(selectedPage);
}

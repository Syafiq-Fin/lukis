// Design Git is a private, browser-local history. Only an opaque project and
// branch address travels with Undo. Neither is part of a portable .lukis file.
const versionsPointer = 'lukis.versions.pointer.1';
let versionRef,
  versionLastWrite,
  versionDatabase,
  versionStarting = false;
function versionIdentity() {
  return { ...versionRef };
}
function versionRecall(ref) {
  versionRef = ref?.project && ref?.branch ? { ...ref } : { project: uid(), branch: 'main' };
}
// The new branch inherits the current draft. Preserve the continuous local
// edit history, but stop at a previous project or branch switch.
function versionFork(ref) {
  for (const stack of [undo, redo]) {
    for (let i = stack.length - 1; i >= 0; i--) {
      const source = stack[i].historyRef;
      if (source?.project !== versionRef.project || source.branch !== versionRef.branch) {
        stack.splice(0, i + 1);
        break;
      }
      stack[i] = { ...stack[i], historyRef: { ...ref } };
    }
  }
  versionRecall(ref);
}
function versionBoot() {
  versionRecall();
  try {
    // readAutosave captured this *before* awaiting IndexedDB. Never adopt a
    // revision another tab may have written while this tab was loading.
    const ref = JSON.parse(versionLastWrite);
    if (
      ref &&
      /^[a-z0-9]+$/.test(ref.project) &&
      /^[a-z0-9]+$/.test(ref.branch) &&
      draftLoaded && !draftFault
    ) {
      versionRecall({ project: ref.project, branch: ref.branch });
      versionStarting = true;
    }
  } catch {}
}
function versionCheckSave() {
  if (draftFault) throw Error(draftFault);
  if (versionLastWrite !== undefined && versionLastWrite !== localStorage.getItem(versionsPointer))
    throw Error(
      'Newer work was saved in another tab. Save your work to a file and reload before merging.',
    );
}
function versionDB() {
  if (!versionDatabase)
    versionDatabase = new Promise((resolve, reject) => {
      const request = indexedDB.open('lukis.design-git', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' });
        request.result.createObjectStore('files');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(Error('History is unavailable. Allow browser storage or use Save project.'));
    });
  return versionDatabase;
}
async function versionRead(store, id) {
  const db = await versionDB();
  return new Promise((resolve, reject) => {
    const table = db.transaction(store).objectStore(store);
    const req = id === undefined ? table.getAll() : table.get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function versionNew() {
  return {
    id: versionRef.project,
    title: doc.name,
    rev: 0,
    branches: [{ id: 'main', name: 'Main', head: null }],
    commits: [],
  };
}
// Compare and write in one transaction. Parallel tabs can never replace a
// newer branch tip with an out-of-date copy of the commit list.
async function versionWrite(repo, files) {
  const db = await versionDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'files'], 'readwrite');
    const projects = tx.objectStore('projects'),
      table = tx.objectStore('files');
    const read = projects.get(repo.id);
    let failure;
    read.onsuccess = () => {
      try {
        versionCheckSave();
        if ((read.result?.rev || 0) !== repo.rev)
          throw Error('The history changed. Reopen Design Git to see the latest work.');
        projects.put({ ...repo, rev: repo.rev + 1 });
        for (const [id, data] of files) table.add(data, [repo.id, id]);
      } catch (e) {
        failure = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(
        failure ||
          Error(
            'Could not store this version. Check available browser space and save your project to a file.',
          ),
      );
  });
}
function versionGuard(current) {
  versionCheckSave();
  if (serializeProject() !== current)
    throw Error('Your canvas has changed. Reopen this comparison to see the latest draft.');
}
async function versionRecord(repo, name, current, branchName = '') {
  versionGuard(current);
  const next = structuredClone(repo);
  const branch = next.branches.find((b) => b.id === versionRef.branch);
  if (repo.id !== versionRef.project || !branch)
    throw Error('Reopen Design Git to refresh this branch.');
  const item = { id: uid(), name, branch: branch.id, parent: branch.head, time: Date.now() };
  branch.head = item.id;
  next.title = doc.name;
  next.commits.push(item);
  if (branchName) {
    if (next.branches.some((b) => b.name.toLowerCase() === branchName.toLowerCase()))
      throw Error('That branch name is in use. Choose another.');
    next.branches.push({ id: uid(), name: branchName, head: item.id });
  }
  await versionWrite(next, [[item.id, current]]);
  return next;
}
async function versionBackup(current, name) {
  const repo = (await versionRead('projects', versionRef.project)) || versionNew();
  await versionRecord(repo, name, current);
  versionGuard(current);
}
async function versionGet(repo, id) {
  const text = await versionRead('files', [repo.id, id]);
  if (!text)
    throw Error(
      'This snapshot is unavailable. Open a different version or import a history backup.',
    );
  return validate(JSON.parse(text));
}
async function versionChangedIds() {
  const repo = await versionRead('projects', versionRef.project);
  const head = repo?.branches.find((b) => b.id === versionRef.branch)?.head;
  if (!head) return null;
  const previous = await versionGet(repo, head);
  return compareProjects(previous, doc)
    .entries.filter((e) => e.b && e.status !== 'unchanged')
    .map((e) => e.id);
}
function versionWhen(time) {
  return new Date(time).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
async function versionArchive(repo) {
  const files = [];
  let bytes = 0;
  for (const item of repo.commits) {
    const json = await versionRead('files', [repo.id, item.id]);
    if (!json) throw Error('A snapshot is missing. Export a different history.');
    bytes += enc.encode(json).length;
    if (bytes > 60 * 1024 * 1024)
      throw Error('History exceeds 60 MB. Open a version and save it as an individual project.');
    files.push(JSON.parse(json));
  }
  const content = JSON.stringify({
    kind: 'lukis-history',
    version: 1,
    title: repo.title,
    branches: repo.branches,
    commits: repo.commits,
    files,
  });
  if (enc.encode(content).length > 64 * 1024 * 1024)
    throw Error('Export a smaller history or save individual versions.');
  download(
    repo.title.replace(/[^a-z0-9 _-]/gi, '_') + '.lukis-history',
    content,
    'application/json',
  );
}
async function versionImport(file) {
  if (file.size > 64 * 1024 * 1024) throw Error('Choose a history file up to 64 MB.');
  const bad = () => {
    throw Error('Choose a complete .lukis-history file from Design Git.');
  };
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    bad();
  }
  if (
    data?.kind !== 'lukis-history' ||
    data.version !== 1 ||
    !Array.isArray(data.files) ||
    !Array.isArray(data.commits) ||
    !Array.isArray(data.branches) ||
    !data.files.length ||
    data.files.length !== data.commits.length ||
    !data.branches.length
  )
    bad();
  const repo = {
    ...versionNew(),
    id: uid(),
    title: 'Imported · ' + String(data.title).slice(0, 64),
  };
  const ids = new Set(),
    branches = new Set(),
    files = [];
  const valid = (item, set) => {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !/^[a-z0-9]{1,40}$/.test(item.id) ||
      set.has(item.id) ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.length > 160
    )
      bad();
    set.add(item.id);
  };
  repo.branches = data.branches.map((b) => {
    valid(b, branches);
    return { id: b.id, name: b.name, head: b.head };
  });
  repo.commits = data.commits.map((c, i) => {
    if (
      !c ||
      !(c.parent === null || ids.has(c.parent)) ||
      !branches.has(c.branch) ||
      !Number.isSafeInteger(c.time) ||
      c.time < 0 ||
      c.time > 8640000000000000
    )
      bad();
    valid(c, ids);
    const project = validate(data.files[i]);
    if (project.layers) bad();
    files.push([c.id, JSON.stringify(project)]);
    return { id: c.id, branch: c.branch, name: c.name, time: c.time, parent: c.parent };
  });
  if (repo.branches.some((b) => !ids.has(b.head))) bad();
  await versionWrite(repo, files);
  return repo.id;
}

function versionMenu(selectedProject, notice = '') {
  dialog(
    'Design Git',
    '<div id="versionDesk" aria-busy="true"><p role="status"></p></div>',
  );
  const root = $('versionDesk');
  busyText(root.firstElementChild, 'Reading local versions');
  const active = () => root.isConnected && $('modal').open;
  const current = serializeProject();
  const run = async (fn) => {
    if (!active() || root.dataset.busy) return;
    root.dataset.busy = '1';
    root.setAttribute('aria-busy', 'true');
    try {
      await fn();
    } catch (e) {
      if (!active()) return;
      if (!$('versionStatus')) root.innerHTML = '<p id="versionStatus" role="alert"></p>';
      $('versionStatus').textContent = e.message;
      $('versionStatus').className = 'danger';
    } finally {
      delete root.dataset.busy;
      root.removeAttribute('aria-busy');
    }
  };
  run(async () => {
    const all = await versionRead('projects');
    if (!active()) return;
    const own = all.find((r) => r.id === versionRef.project) || versionNew();
    const repo = all.find((r) => r.id === selectedProject) || own;
    const mine = repo.id === own.id;
    const list = [
      own,
      ...all.filter((r) => r !== own).sort((a, b) => b.commits.at(-1).time - a.commits.at(-1).time),
    ];
    const branchName = (id) => repo.branches.find((b) => b.id === id)?.name;
    const branches = repo.branches
      .map((b, i) => {
        const current = mine && b.id === versionRef.branch;
        return (
          '<div class="vBranch ' +
          (current ? 'vCurrent' : '') +
          '"><span>' +
          icon('branch') +
          esc(b.name) +
          '</span>' +
          (current
            ? '<strong>Current</strong>'
            : '<button class="border" data-switch="' +
              i +
              '">' +
              (mine ? 'Switch' : 'Open') +
              '</button>') +
          '</div>'
        );
      })
      .join('');
    const commits = repo.commits
      .map(
        (c, i) =>
          '<li><div><b>' +
          esc(c.name) +
          '</b><small>' +
          esc(branchName(c.branch)) +
          ' · ' +
          esc(versionWhen(c.time)) +
          '</small></div>' +
          '<button class="border" data-compare="' +
          i +
          '">Compare</button></li>',
      )
      .reverse()
      .join('');
    root.innerHTML =
      '<label>Project history<select id="versionProject">' +
      list
        .map(
          (r) =>
            '<option value="' +
            r.id +
            '" ' +
            (repo.id === r.id ? 'selected' : '') +
            '>' +
            esc(r.title) +
            (r.id === own.id ? ' · Current' : ' · ' + esc(versionWhen(r.commits.at(-1).time))) +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      (mine
        ? '<div class="vRecord"><label>Save this draft<input id="versionName" maxlength="70" placeholder="e.g. Approved layout" autocomplete="off"></label>' +
          button('versionSave', 'Save version', 'plus', 'primary') +
          '</div>'
        : '<p>Opening another branch saves your current draft first.</p>') +
      '<div class="vPanels"><section><h3>Branches</h3>' +
      branches +
      (mine
        ? '<div id="branchMaker" hidden><label>Branch name<input id="branchName" maxlength="48" placeholder="e.g. New colours"></label>' +
          button('branchCreate', 'Create and switch', null, 'primary') +
          '</div>' +
          button('branchNew', 'New branch', 'plus')
        : '') +
      '</section><section><h3>Versions <span>' +
      repo.commits.length +
      '</span></h3>' +
      (commits
        ? '<ol id="versionList">' + commits + '</ol>'
        : '<p class="vEmpty">Save your first version to compare edits or restore a layer later.</p>') +
      '</section></div><p id="versionStatus" role="status">' +
      esc(notice) +
      '</p>' +
      '<div class="vTools">' +
      button('versionReview', 'Compare file', 'pages') +
      button('historyExport', 'Export history', 'download') +
      button('historyImport', 'Import history', 'upload') +
      '<input type="file" id="historyFile" hidden accept=".lukis-history"></div>' +
      '<p class="sub">Versions stay in this browser. Export history for a backup of all branches. Regular .lukis files contain only the current project.</p>';
    $('modal').scrollTop = 0;
    $('historyExport').disabled = !repo.commits.length;
    $('versionProject').onchange = (e) => versionMenu(e.target.value);
    act('versionReview', () => {
      closeDialog();
      $('reviewFile').click();
    });
    act('historyExport', () => run(() => versionArchive(repo)));
    act('historyImport', () => $('historyFile').click());
    $('historyFile').onchange = (e) =>
      run(async () => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        const id = await versionImport(f);
        if (active()) versionMenu(id, 'Imported as a separate history. Your draft is unchanged.');
      });
    if (mine) {
      const create = (fork) =>
        run(async () => {
          const input = $(fork ? 'branchName' : 'versionName');
          const name = input.value.trim();
          if (!name) {
            input.focus();
            throw Error(fork ? 'Name your branch first.' : 'Name your version first.');
          }
          const result = await versionRecord(
            repo,
            fork ? 'Before branching to ' + name : name,
            current,
            fork ? name : '',
          );
          if (!active()) return;
          versionGuard(current);
          if (fork) {
            versionFork({ project: repo.id, branch: result.branches.at(-1).id });
            save();
          }
          versionMenu(
            null,
            fork ? 'Editing ' + name + '. Your previous branch is saved.' : 'Saved “' + name + '”.',
          );
        });
      act('versionSave', () => create(false));
      act('branchNew', () => {
        $('branchMaker').hidden = false;
        $('branchNew').hidden = true;
        $('branchName').focus();
      });
      act('branchCreate', () => create(true));
      for (const [id, fork] of [
        ['versionName', false],
        ['branchName', true],
      ])
        $(id).onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            create(fork);
          }
        };
    }
    root.querySelectorAll('[data-compare]').forEach(
      (btn) =>
        (btn.onclick = () =>
          run(async () => {
            const commit = repo.commits[Number(btn.dataset.compare)];
            const next = await versionGet(repo, commit.id);
            if (active()) {
              versionGuard(current);
              reviewProject(next, commit.name, {
                local: { project: repo.id, branch: branchName(commit.branch) },
              });
            }
          })),
    );
    root.querySelectorAll('[data-switch]').forEach(
      (btn) =>
        (btn.onclick = () =>
          run(async () => {
            const b = repo.branches[Number(btn.dataset.switch)];
            const target = await versionGet(repo, b.head);
            if (!active()) return;
            await versionRecord(own, 'Before switching to ' + b.name, current);
            if (!active()) return;
            versionGuard(current);
            if (!mine && (await versionRead('projects', repo.id)).rev !== repo.rev)
              throw Error('That branch changed. Reopen Design Git to switch.');
            if (!active()) return;
            versionGuard(current);
            closeDialog();
            loadProject(target, { project: repo.id, branch: b.id });
            save();
            toast('Editing ' + b.name + ' · Previous work saved');
          })),
    );
  });
}
icons.branch =
  'M6 4v12m0 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM18 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM6 16c0-6 12-2 12-8';
function versionCompare(project, filename = 'Proposed changes') {
  reviewProject(project, filename, { proposal: true });
}

// Individual actions are derived from the validated current and incoming
// projects. A product field has one identity shared by all affected pages.
function versionEqual(a, b, depth = 0) {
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
    keys.every((k) => Object.hasOwn(b, k) && versionEqual(a[k], b[k], depth + 1))
  );
}
function versionOperations(entry, incoming, scene) {
  const { id, a, b } = entry,
    ops = [];
  const op = (kind, code, title, detail, more = {}) =>
    ops.push({ kind, code, title, detail, id, ...more });
  if (!a || !b) {
    const p = (b || a).p;
    const type = p.independent ? 'artboard' : 'product';
    op(
      'page',
      type + ':' + p.sku,
      (a ? 'Remove ' : 'Add ') + type + ' · ' + (p.independent ? p.name_en : p.sku),
      p.independent ? 'One independent page' : 'All six linked designs',
      { p, remove: !!a },
    );
    return ops;
  }
  for (const [field, name] of [
    ['price_myr', 'Price'],
    ['name_' + a.lang, 'Product name'],
    ['cta_' + a.lang, 'Call to action'],
  ]) {
    if (!a.p.independent && a.p[field] !== b.p[field]) {
      const price = field === 'price_myr';
      op(
        'field',
        'product:' + a.p.sku + ':' + field,
        name + ' · ' + (price ? '6 designs' : '3 designs'),
        (price ? 'RM ' : '') + a.p[field] + ' → ' + (price ? 'RM ' : '') + b.p[field],
        { p: b.p, field, layer: price ? 'price' : field.startsWith('name_') ? 'title' : 'cta' },
      );
    }
  }
  if (a.p.independent && !versionEqual(a.p, b.p))
    op('boardMeta', id + ':boardMeta', 'Artboard details', a.p.name_en + ' → ' + b.p.name_en, {
      p: b.p,
    });
  const prev = scene(a),
    next = scene(b);
  for (const [field, name] of [
    ['bg', 'Page colour'],
    ['accent', 'Accent colour'],
    ['template', 'Template'],
  ]) {
    if (prev[field] !== next[field])
      op(
        'style',
        id + ':' + field,
        name,
        (prev[field] || 'None') + ' → ' + (next[field] || 'None'),
        { field, value: next[field], page: b },
      );
  }
  if (!versionEqual(prev.dither, next.dither))
    op('style', id + ':dither', 'Dither', ditherLabel(prev.dither) + ' → ' + ditherLabel(next.dither),
      { field: 'dither', value: next.dither, page: b });
  const before = new Map(prev.layers.map((l) => [l.id, l])),
    after = new Map(next.layers.map((l) => [l.id, l]));
  const layerName = (l) => String(label(l) || cap(l.kind)).slice(0, 120);
  const describe = (k, v, l) => {
    if (
      ['original', 'adjustments'].includes(k) ||
      typeof v === 'object' ||
      (k === 'text' && ['image', 'vector'].includes(l.kind))
    )
      return 'artwork';
    if (v === undefined) return 'default';
    if (typeof v === 'number') return String(Math.round(v * 100) / 100);
    const str = String(v);
    return str.length > 62 ? str.slice(0, 59) + '…' : str;
  };
  for (const layer of new Set([...after.keys(), ...before.keys()])) {
    const old = before.get(layer),
      value = after.get(layer);
    const linked = !a.p.independent && ['title', 'price', 'cta'].includes(layer);
    const fields =
      old && value
        ? [...new Set([...Object.keys(old), ...Object.keys(value)])].filter(
            (k) => !(linked && k === 'text') && !versionEqual(old[k], value[k]),
          )
        : [];
    if (old && value && !fields.length) continue;
    const changes = fields.map((k) => {
      const from = describe(k, old[k], old),
        to = describe(k, value[k], value);
      const title =
        { w: 'Width', h: 'Height', x: 'X', y: 'Y', fill: 'Colour', px: 'Size', text: 'Content' }[
          k
        ] || cap(k);
      return from === to ? title + ' changed' : title + ' ' + from + ' → ' + to;
    });
    const title = (old ? (value ? '' : 'Remove ') : 'Restore ') + layerName(value || old);
    op(
      'layer',
      id + ':layer:' + layer,
      title,
      changes.join(' · ') || (old ? 'Only on this canvas' : 'Only in the other version'),
      { layer, value, page: b, linked, order: [...after.keys()] },
    );
  }
  if (
    !versionEqual(
      [...before.keys()].filter((k) => after.has(k)),
      [...after.keys()].filter((k) => before.has(k)),
    )
  )
    op('order', id + ':order', 'Layer order', 'Reorder matching layers', {
      page: b,
      order: [...after.keys()],
    });
  for (const [field, title] of [
    ['guides', 'Guides'],
    ['layout', 'Artboard position'],
  ]) {
    if (!versionEqual(doc[field]?.[id], incoming[field]?.[id]))
      op(
        'map',
        id + ':' + field,
        title,
        incoming[field]?.[id] ? 'Use the other settings' : 'Reset to default',
        { field, value: incoming[field]?.[id] },
      );
  }
  return ops;
}
function versionMerge(current, incoming, selected) {
  const result = JSON.parse(current),
    ops = Array.from(selected.values());
  const explicit = (id, p, l, z) => (result.scenes[id] ??= make(p, l, z));
  const copy = (target, key, v) => {
    if (v === undefined) delete target[key];
    else target[key] = structuredClone(v);
  };
  // Page additions and removals are atomic for one product, not six
  // independent pieces of the same shared row.
  for (const op of ops.filter((o) => o.kind === 'page')) {
    const p = op.p,
      group = p.independent ? 'boards' : 'products';
    const ids = p.independent
      ? [key(p, p.lang, p.size)]
      : langs.flatMap((l) => Object.keys(SIZES).map((z) => key(p, l, z)));
    result[group] ??= [];
    if (op.remove) {
      result[group] = result[group].filter((row) => row.sku !== p.sku);
      if (
        group === 'products' &&
        !result.products.length &&
        !ops.some((o) => o.kind === 'page' && !o.p.independent && !o.remove)
      )
        throw Error('Keep at least one campaign product or open the entire project.');
      if (result.csvChanges)
        result.csvChanges = result.csvChanges.filter((id) => !ids.includes(id));
    } else result[group].push(structuredClone(p));
    for (const id of ids) {
      for (const map of ['scenes', 'layout', 'guides']) {
        const value = op.remove ? undefined : incoming[map]?.[id];
        if (result[map] || value !== undefined) copy((result[map] ??= {}), id, value);
      }
      delete result.approved[id];
    }
  }
  for (const op of ops.filter((o) => o.kind === 'field')) {
    const p = result.products.find((p) => p.sku === op.p.sku);
    p[op.field] = op.p[op.field];
    for (const l of langs)
      for (const z of Object.keys(SIZES)) {
        if (op.field !== 'price_myr' && !op.field.endsWith('_' + l)) continue;
        const id = key(p, l, z),
          s = result.scenes[id];
        delete result.approved[id];
        if (!s) continue;
        const canonical = make(p, l, z);
        const field = op.layer === 'title' ? 'name' : op.layer;
        s[field] = canonical[field];
        const item = s.layers.find((a) => a.id === op.layer);
        if (item) item.text = canonical.layers.find((a) => a.id === op.layer).text;
      }
  }
  for (const op of ops) {
    const { id, page, value } = op;
    if (op.kind === 'map') {
      copy((result[op.field] ??= {}), id, value);
      continue;
    }
    if (op.kind === 'boardMeta') {
      result.boards = result.boards.map((p) => (p.sku === op.p.sku ? structuredClone(op.p) : p));
      continue;
    }
    if (!page) continue;
    const p = (page.p.independent ? result.boards : result.products).find(
      (p) => p.sku === page.p.sku,
    );
    const s = explicit(id, p, page.lang, page.size);
    delete result.approved[id];
    if (op.kind === 'style') copy(s, op.field, value);
    if (op.kind === 'layer') {
      const index = s.layers.findIndex((l) => l.id === op.layer);
      if (!value) {
        if (index !== -1) s.layers.splice(index, 1);
        continue;
      }
      const layer = structuredClone(value);
      if (op.linked)
        layer.text = make(p, page.lang, page.size).layers.find((l) => l.id === op.layer).text;
      if (index !== -1) s.layers[index] = layer;
      else {
        const next = op.order
          .slice(op.order.indexOf(op.layer) + 1)
          .find((id) => s.layers.some((l) => l.id === id));
        s.layers.splice(
          next ? s.layers.findIndex((l) => l.id === next) : s.layers.length,
          0,
          layer,
        );
      }
    }
    if (op.kind === 'order') {
      const existing = new Map(s.layers.map((l) => [l.id, l]));
      const sorted = op.order.filter((id) => existing.has(id)).map((id) => existing.get(id));
      let i = 0;
      s.layers = s.layers.map((l) => (op.order.includes(l.id) ? sorted[i++] : l));
    }
  }
  const bytes = enc.encode(JSON.stringify(result)).length;
  if (bytes > 60 * 1024 * 1024 - 512)
    throw Error('These changes exceed the project size limit. Select fewer changes.');
  return validate(result);
}

function versionProof(scene, ops, highlight) {
  const raw = render(scene);
  if (!highlight) return raw;
  const outline = getComputedStyle(document.documentElement).getPropertyValue('--action').trim();
  const changed = new Set(ops.map((o) => o.layer));
  const guides = scene.layers
    .filter((l) => changed.has(l.id) && !l.hidden)
    .map((l) => {
      const n = (v) => (Number.isFinite(v) ? v : 0);
      const x = n(l.x),
        y = n(l.y),
        w = n(l.w),
        h = n(l.h);
      return (
        '<g transform="rotate(' +
        n(l.rotation) +
        ' ' +
        (x + w / 2) +
        ' ' +
        (y + h / 2) +
        ')">' +
        ['#FFFFFF', outline]
          .map(
            (color, i) =>
              '<rect x="' +
              (x - 5) +
              '" y="' +
              (y - 5) +
              '" width="' +
              (w + 10) +
              '" height="' +
              (h + 10) +
              '" rx="8" fill="none" stroke="' +
              color +
              '" stroke-width="' +
              (i ? 6 : 12) +
              '"/>',
          )
          .join('') +
        '</g>'
      );
    })
    .join('');
  return raw.slice(0, -6) + guides + '</svg>';
}
function versionReviewPanel(root, picked, ops, highlights, redraw) {
  const list = $('versionEdits');
  const summary = () => {
    $('pickApply').disabled = !picked.size;
    $('openIncoming').disabled = !!picked.size;
    $('openIncoming').title = picked.size
      ? 'Clear your selection before replacing the whole project.'
      : '';
    $('pickApply').textContent = picked.size
      ? 'Apply selected (' + picked.size + ')'
      : 'Apply selected';
    $('pickPage').disabled = !ops.length;
    $('pickClear').disabled = !picked.size;
  };
  list.innerHTML =
    ops
      .map(
        (op, i) =>
          '<label class="vChange"><input type="checkbox" data-pick="' +
          i +
          '" ' +
          (picked.has(op.code) ? 'checked' : '') +
          '><span><b>' +
          esc(op.title) +
          '</b><small>' +
          esc(op.detail) +
          '</small></span></label>',
      )
      .join('') ||
    '<p>Nothing to pick on this page. Full restore includes project settings and approval flags.</p>';
  list.scrollTop = 0;
  list.onchange = (e) => {
    const op = ops[Number(e.target.dataset.pick)];
    if (e.target.checked) picked.set(op.code, op);
    else picked.delete(op.code);
    summary();
  };
  $('highlightChanges').checked = highlights.value;
  $('highlightChanges').onchange = (e) => {
    highlights.value = e.target.checked;
    redraw();
  };
  act('pickPage', () => {
    for (const op of ops) picked.set(op.code, op);
    versionReviewPanel(root, picked, ops, highlights, redraw);
  });
  act('pickClear', () => {
    picked.clear();
    versionReviewPanel(root, picked, ops, highlights, redraw);
  });
  summary();
}

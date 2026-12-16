// Studio tools share the same entry points on desktop, phone and in Quick actions.
function studioActions(includeDesign = true) {
  return [
    ['aiStudio','AI Studio','studioSpark','Create and compare three editable directions.', () => studioDialog(), 'art director design brief remix generate poster agent'],
    ...(includeDesign ? designActions() : []),
    [
      'git',
      'Design Git',
      'historyTree',
      'Save versions, branch, compare and merge edits.',
      () => versionMenu(),
    ],
    [
      'audit',
      'Inspect designs',
      'checkScan',
      'Check layouts, edit the batch and review approvals.',
      () => inspectMenu('one'),
    ],
    [
      'sync',
      'Master layouts',
      'layers',
      'Sync designs and localise English and Malay copy.',
      () => masterMenu(),
    ],
    [
      'client',
      'Client editor',
      'outlet',
      'Send an offline form and review returned edits.',
      () => clientMenu(),
    ],
    [
      'context',
      'Real-world preview',
      'device',
      'Check feeds, print, contrast and compression.',
      () => simulationMenu(),
    ],
    [
      'pack',
      'Asset pack studio',
      'paletteKit',
      'Size and recolour icons. Get sprites and React files.',
      () => packMenu(),
    ],
    [
      'themes',
      'Editor themes',
      'swatch',
      'Switch between Volt, Sorbet and other themes. Toggle the dithered desk.',
      showEditorThemes,
    ],
    [
      'recover',
      'Recover artwork',
      'reset',
      'Reopen a PNG or SVG with embedded editing data.',
      () => {
        closeDialog();
        $('recoverInput').click();
      },
    ],
    [
      'preset',
      'Export presets',
      'download',
      'Reuse file types, resolution and naming rules.',
      () => {
        if (exportMenu()) $('exportExtras').open = true;
      },
    ],
  ];
}
function studioMenu() {
  dialog(
    'Studio tools',
    '<div id="studioList">' +
      studioActions()
        .map(
          ([id, title, glyph, description]) =>
            '<button id="tool-' +
            id +
            '" type="button"><i>' +
            icon(glyph) +
            '</i><span><b>' +
            title +
            '</b><small>' +
            description +
            '</small></span>' +
            icon('next') +
            '</button>',
        )
        .join('') +
      '<button id="tool-search" type="button"><i>' +
      icon('search') +
      '</i><span><b>Quick actions</b><small>Search designs, layers, assets and tools.</small></span>' +
      icon('next') +
      '</button></div>',
  );
  for (const [id, , , , action] of studioActions()) act('tool-' + id, action);
  act('tool-search', commandMenu);
}
function setupProduction() {
  act('studioTools', studioMenu);
  act('versions', () => versionMenu());
  act('inspect', () => inspectMenu('one'));
  fileRead('recoverInput', recoverDesign);
}
function advancedExportFields() {
  return (
    '<details id="exportExtras"><summary>Presets &amp; editable copies</summary>' +
    '<div class="presetBody"><label>Saved preset<select id="presetList"></select></label>' +
    '<div class="presetRow"><input type="text" id="presetName" maxlength="48" aria-label="Preset name" placeholder="Preset name">' +
    button('presetSave', 'Save', 'save') +
    toolButton('presetRemove', 'trash', 'Remove selected preset') +
    '</div>' +
    '<p id="presetNote" role="status"></p>' +
    '<label id="recoveryToggle"><input type="checkbox" id="withRecovery">Keep PNG and SVG editable</label>' +
    '<p class="ex-hint" id="recoveryHelp">Embeds visible layers, text and photo data in each file. Keep these files private. Image processing may remove the data.</p></div></details>'
  );
}
function wireExportExtras(form, choices, update) {
  const storage = 'lukis.exportPresets.v1',
    list = $('presetList'),
    name = $('presetName'),
    msg = $('presetNote');
  let presets = [];
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || '[]');
    if (Array.isArray(saved))
      presets = saved
        .filter(
          (p) =>
            p &&
            typeof p.name === 'string' &&
            typeof p.pattern === 'string' &&
            [1, 2, 4].includes(p.scale) &&
            Array.isArray(p.types) &&
            p.types.length &&
            p.types.every((t) => Object.hasOwn(outputTypes, t)),
        )
        .slice(0, 40);
  } catch {}
  function options(selected = '') {
    list.replaceChildren(new Option(presets.length ? 'Choose a preset' : 'No presets saved', ''));
    for (const [index, preset] of presets.entries()) list.add(new Option(preset.name, String(index)));
    list.value = selected;
    $('presetRemove').disabled = list.value === '';
  }
  options();
  function write(next, selected, message) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      presets = next;
      options(selected);
      msg.textContent = message;
    } catch {
      msg.textContent = 'No storage available. Your export can still be downloaded.';
    }
  }
  list.onchange = () => {
    $('presetRemove').disabled = list.value === '';
    if (list.value === '') {
      name.value = '';
      msg.textContent = '';
      return;
    }
    const p = presets[Number(list.value)];
    name.value = p.name;
    for (const input of form.querySelectorAll('[name="format"]'))
      input.checked = p.types.includes(input.value);
    form.elements.density.value = p.scale;
    $('outName').value = p.pattern;
    $('transparent').checked = p.alpha;
    // The user's current selection is authoritative. Do not silently widen the
    // export or include editable data when restoring a formatting preset.
    $('withRecovery').checked = false;
    msg.textContent = 'Applied to the current selection. Editing data stays off.';
    update();
  };
  name.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('presetSave').click();
    }
  };
  name.oninput = () => (msg.textContent = '');
  act('presetSave', () => {
    const title = name.value.trim();
    const types = Array.from(form.querySelectorAll('[name="format"]:checked'), (i) => i.value);
    if (!title || !types.length) {
      msg.textContent = 'Name the preset and select at least one file type.';
      return;
    }
    const next = presets.filter((p) => p.name.toLowerCase() !== title.toLowerCase());
    if (next.length >= 40) {
      msg.textContent = 'Remove a preset first. Up to 40 can be saved.';
      return;
    }
    next.unshift({
      name: title,
      types,
      pattern: $('outName').value,
      scale: Number(form.elements.density.value),
      alpha: $('transparent').checked,
    });
    write(next, '0', 'Saved on this device. File types, size, background and names only.');
  });
  act('presetRemove', () => {
    if (list.value === '') return;
    const next = presets.filter((_, i) => i !== Number(list.value));
    write(next, '', 'Preset removed.');
    name.value = '';
  });
  let lastList,
    generation = 0;
  const scan = $('exportCheck');
  async function preflight(items) {
    const run = ++generation;
    const flagged = [],
      ids = items.map((x) => x.b.id);
    let errors = 0;
    scan.hidden = true;
    if (!items.length || items[0].layer) return;
    delete scan.dataset.state;
    busyText(scan, 'Inspecting ' + ids.length + (ids.length === 1 ? ' design' : ' designs'));
    scan.disabled = true;
    scan.hidden = false;
    // Yield on large batches. A stale check can never replace a new scope.
    for (const [i, { b }] of items.entries()) {
      if (i % 6 === 0) await new Promise((r) => setTimeout(r, 0));
      if (!scan.isConnected || run !== generation || !$('modal').open) return;
      try {
        const issues = inspectScene(design(b.p, b.lang, b.size), b.p);
        if (issues.some((x) => x.level === 'error')) errors++;
        if (issues.some((x) => x.level !== 'info')) flagged.push(b.id);
      } catch {
        errors++;
        flagged.push(b.id);
      }
    }
    if (!scan.isConnected || run !== generation) return;
    scan.disabled = false;
    scan.dataset.state = errors ? 'errors' : flagged.length ? 'warnings' : 'clear';
    const label = flagged.length
      ? flagged.length + ' of ' + items.length + ' to review'
      : 'No warnings in ' + items.length + (items.length === 1 ? ' design' : ' designs');
    scan.innerHTML =
      icon('checkScan') + '<span>' + esc(label) + '</span><b>Inspect</b>' + icon('next');
    scan.onclick = () => inspectMenu(flagged.length ? flagged : ids);
  }
  return {
    refresh(items, formats) {
      const enabled = formats.includes('png') || formats.includes('svg');
      $('withRecovery').disabled = !enabled;
      if (!enabled) $('withRecovery').checked = false;
      $('recoveryToggle').classList.toggle('inactive', !enabled);
      $('recoveryHelp').textContent = enabled
        ? 'Includes visible layers, text and photo data. Keep the original file private. Compression can strip this data.'
        : 'Choose PNG or SVG to include editing data.';
      if (lastList !== items) {
        lastList = items;
        preflight(items);
      }
    },
  };
}

// One offline search for operations, assets and every artboard in this file.
function commandMenu() {
  dialog(
    'Quick actions',
    '<div class="search">' +
      icon('search') +
      '<input id="findAction" role="searchbox" aria-controls="choices" autocomplete="off" placeholder="Search tools, assets or designs" aria-label="Search tools, assets or designs"></div><div id="choices" role="group" aria-label="Matching actions"></div><p class="keyHint"><kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Choose <kbd>Esc</kbd> Close</p>',
  );
  const query = $('findAction'),
    list = $('choices');
  function commandRow([id, title, glyph, description, action, terms, shortcut]) {
    return [title, glyph, action, description + ' ' + (id === 'themes' ? 'appearance color mode dark light orange pink neon ' + editorThemeNames.join(' ') : terms || ''), shortcut];
  }
  const grouping = layerGroupAction();
  const ops = [
    ...(grouping ? [[['Group', 'Ungroup'].includes(grouping) ? grouping + ' layers' : grouping,
      'layerFolder', grouping === 'Ungroup' ? ungroupLayers : groupLayers,
      'folder layers', grouping === 'Ungroup' ? 'Ctrl Shift G' : 'Ctrl G']] : []),
    ...(undo.length ? [['Undo', 'undo', () => $('undo').click(), 'back', 'Ctrl Z']] : []),
    ...(redo.length ? [['Redo', 'redo', () => $('redo').click(), 'forward', 'Ctrl Shift Z']] : []),
    ['Connect AI', 'link', () => connectAI(), 'claude codex mcp assistant pair disconnect'],
    ['New design', 'plus', () => newBoardDialog(), 'blank create artboard'],
    ['Add text', 'text', () => insert('text'), 'type heading label', 'T'],
    ...contextCommands(),
    ...designActions().map(commandRow),
    ['Upload images and SVGs', 'upload', () => $('image').click(), 'photo import png jpg webp vector bulk'],
    ['Dither', 'dither', showDither, 'dithering pixel print texture artboard mono duotone effect'],
    ['Artwork palettes', 'paletteKit', showArtworkPalettes, 'theme colour color scheme recolour design'],
    ['Preview design', 'play', () => previewDesign(), 'present', 'P'],
    ...(!standalone()
      ? [
          [
            'Compare 6 versions',
            'grid',
            () => previewDesign(true),
            'review check languages sizes campaign',
          ],
        ]
      : []),
    ['Fit current design', 'fit', centerBoard, 'zoom page', '0'],
    ['Show all designs', 'grid', overview, 'zoom overview', 'Shift 1'],
    ['Alignment guides', 'guides', manageGuides, 'snap lines'],
    ['Open project', 'open', () => $('open').click(), 'lukis file json'],
    ['Review changes', 'pages', () => $('reviewFile').click(), 'agent mcp incoming compare lukis file'],
    ['Import CSV', 'box', () => $('csv').click(), 'campaign products'],
    ['Save project', 'save', () => $('save').click(), 'file download'],
    ['Export', 'download', exportMenu, 'png svg zip json jpg webp pdf layers transparent'],
    [
      'Layers',
      'layers',
      () => {
        if (main.classList.contains('focusOnly')) toggleFocus();
        $('showLayers').click();
      },
      'lock reorder hide',
    ],
    ...studioActions(false).map(commandRow),
    ['Keyboard shortcuts', 'help', help, 'help', '?'],
    ...rail.map(([id, title, ic]) => [title, ic, () => openSection(id), 'library browse']),
    ...(!narrow() ? [['Toggle panels', 'expand', toggleFocus, 'focus mode', 'Shift F']] : []),
    ...(selected && selection.size === 1
      ? [
          ['Edit ' + label(layer()), 'pencil', editCurrent, 'crop edit'],
          ...(layer()?.kind === 'image' ? [['Remove background', 'crop', () => openPhotoTools(true), 'select subject cutout erase mask transparent']] : []),
          [
            'Duplicate layer',
            'copy',
            () => {
              copyLayers();
              pasteLayers();
            },
            'copy',
          ],
          ['Lock layer', 'lock', lockCurrent, 'protect'],
          ['Centre horizontally', 'middle', () => alignSelection(1), 'center align'],
          ['Centre vertically', 'centerline', () => alignSelection(4), 'center align'],
        ]
      : []),
  ];
  let cursor = 0;
  const mark = () => {
    Array.from(list.children).forEach((b, i) => {
      b.classList.toggle('cursor', i === cursor);
      b.setAttribute('aria-current', String(i === cursor));
      b.tabIndex = i === cursor ? 0 : -1;
    });
    const b = list.children[cursor];
    if (b) {
      b.scrollIntoView({ block: 'nearest' });
      query.setAttribute('aria-activedescendant', b.id);
    }
  };
  function populate() {
    query.removeAttribute('aria-activedescendant');
    const words = searchText(query.value).trim().split(/\s+/);
    const match = (s) => {
      const text = searchText(s);
      return words.every((w) => text.includes(w));
    };
    const rows = [];
    function collect(name, desc, markup, fn, terms = '', matched = false) {
      if (rows.length >= 44 || (!matched && !match(name + ' ' + terms))) return;
      const b = document.createElement('button');
      b.id = 'result' + rows.length;
      b.innerHTML =
        '<i>' +
        markup +
        '</i><span class="ellipsis">' +
        esc(name) +
        '</span><small>' +
        esc(desc) +
        '</small>';
      b.onclick = () => {
        closeDialog();
        fn();
      };
      b.onpointermove = () => {
        const i = rows.indexOf(b);
        if (cursor !== i) {
          cursor = i;
          mark();
        }
      };
      rows.push(b);
      return b;
    }
    // Prefer exact tool names over descriptions. Preserve the original order for ties.
    const rank = ([name]) => name.toLowerCase() === words.join(' ') ? 0 : match(name) ? 1 : 2;
    const ordered = words[0] ? ops.slice().sort((a,b) => rank(a) - rank(b)) : ops;
    for (const [name, ic, fn, terms, key] of ordered) collect(name, key || 'Action', icon(ic), fn, terms);
    if (words[0]) {
      for (const t of TEMPLATES)
        collect(t.name, 'Template', icon('library'), () => applyTemplate(t), 'template ' + t.category);
      for (const [k, name] of typefaces) {
        const apply = selection.size === 1 && ['text', 'button'].includes(layer()?.kind);
        collect(name, apply ? 'Apply font' : 'Font', icon('text'), () => {
          if (apply) changeLayer((l) => setTypeface(l, k));
          else insert('text', '', 1, k);
        }, 'font type');
      }
      ensureCatalogue();
      for (const item of assetSearch(query.value, collectionState.all, 16)) {
        const row = collect(item.name, item.photo ? 'Photo' : item.category === 'Icons' ? 'Icon' : 'Element',
          '<img class="elementPreview" alt="">', () => insertAsset(item), '', true);
        if (!row) break;
        loadAssetImage(row.querySelector('img'), item);
      }
      for (const b of boardMap.values()) {
        if (rows.length >= 44) break;
        collect(
          boardTitle(b) + ' · ' + cap(b.size),
          'Page',
          icon(b.size),
          () => go(b.id),
          b.id + ' ' + (b.lang === 'ms' ? 'Malay Bahasa Melayu' : 'English'),
        );
      }
    }
    list.replaceChildren(...rows);
    cursor = 0;
    if (!rows.length) {
      const p = document.createElement('p');
      p.setAttribute('role', 'status');
      p.textContent = 'No matches. Try “text”, “guide” or a product code.';
      list.append(p);
      return;
    }
    list.scrollTop = 0;
    mark();
  }
  query.oninput = populate;
  query.onkeydown = (e) => {
    const n = list.querySelectorAll('button').length;
    if (!n) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      list.children[cursor]?.click();
    }
    if ((e.key === 'Home' || e.key === 'End') && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      cursor = e.key === 'Home' ? 0 : n - 1;
      mark();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = (cursor + n + (e.key === 'ArrowDown' ? 1 : -1)) % n;
      mark();
    }
  };
  populate();
  query.focus();
}
function previewDesign(compare = false) {
  const pages = standalone()
    ? doc.boards.map((p) => boardMap.get(key(p, p.lang, p.size)))
    : langs.flatMap((l) => Object.keys(SIZES).map((z) => boardMap.get(key(row(), l, z))));
  let current = pages.findIndex((b) => b.id === key());
  dialog('Preview', '<div id="reviewStage"></div><div class="reviewControls"></div>');
  const controls = $('dialogBody').querySelector('.reviewControls'),
    stage = $('reviewStage');
  function paintPreview() {
    const focus = pages[current],
      group = compare ? pages : [focus];
    $('dialogTitle').textContent = compare
      ? 'Compare versions · ' + row().sku
      : 'Preview · ' + boardTitle(focus);
    stage.classList.toggle('compare', compare);
    stage.replaceChildren();
    for (const b of group) {
      const button = document.createElement('button');
      button.className = 'reviewCard' + (compare && b.id === key() ? ' active' : '');
      const problem = overflow(design(b.p, b.lang, b.size));
      const title =
        cap(b.size) + (b.p.independent ? '' : ' · ' + (b.lang === 'ms' ? 'Bahasa Melayu' : 'English'));
      button.title = 'Edit ' + title;
      button.innerHTML =
        '<img alt=""><span>' +
        esc(title) +
        (problem ? ' <strong class="danger">Check fit</strong>' : doc.approved[b.id] ? ' ✓' : '') +
        '</span>';
      button.firstChild.src = mini(b);
      button.onclick = () => {
        closeDialog();
        go(b.id);
      };
      stage.append(button);
    }
    controls.innerHTML =
      (standalone()
        ? ''
        : button(
            'compareToggle',
            compare ? 'Single preview' : 'Compare 6',
            compare ? 'portrait' : 'grid',
            'border',
          )) +
      (compare
        ? '<small>Choose a design to edit it.</small>'
        : '<div class="reviewNav">' +
          toolButton('previousPreview', 'prev', 'Previous design') +
          '<span>' +
          (current + 1) +
          ' / ' +
          pages.length +
          '</span>' +
          toolButton('nextPreview', 'next', 'Next design') +
          '</div>') +
      button('editPreview', compare ? 'Back to canvas' : 'Edit design', 'pencil', 'primary');
    if (!standalone())
      act('compareToggle', () => {
        compare = !compare;
        paintPreview();
        $('compareToggle').focus();
      });
    if (!compare) {
      for (const [id, d] of [
        ['previousPreview', -1],
        ['nextPreview', 1],
      ]) {
        $(id).disabled = pages.length < 2;
        act(id, () => {
          current = (current + d + pages.length) % pages.length;
          paintPreview();
          $(id).focus();
        });
      }
    }
    act('editPreview', () => {
      closeDialog();
      if (!compare) go(focus.id);
    });
  }
  $('modal').onkeydown = (e) => {
    if (!compare && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      $(e.key === 'ArrowRight' ? 'nextPreview' : 'previousPreview').click();
    }
  };
  paintPreview();
}

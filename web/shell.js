// Keep project-wide edits visually separate from artboard and selection edits.
let foldCampaign = false;
const palette = ['#FFD35C', '#FFBABA', '#9DE1CA', '#FFC08A', '#C8B7FF', '#A8D8F6'];
function artboardOptions(s, p) {
  return (
    '<section class="group pageControls"><div class="row"><h3>Format</h3><span class="sub">1080 × ' +
    SIZES[size] +
    ' px</span></div>' +
    '<div id="pageFormats"></div><p class="alert" id="warning" hidden>Some text extends beyond its frame. Adjust its size or position before export.</p></section>' +
    '<section class="group pageColour"><div class="row"><h3>Colours</h3>' +
    button('resetPaint', 'Reset', 'reset', 'quiet') +
    '</div>' +
    '<div class="grid">' +
    color('bg', 'Background', s.bg) +
    color('accent', 'Accent', s.accent) +
    '</div>' +
    '<div class="swatches">' +
    palette
      .map(
        (c, i) =>
          '<button class="swatch ' +
          (s.bg.toUpperCase() === c ? 'active' : '') +
          '" style="--paint:' +
          c +
          '" aria-label="Background ' +
          ['yellow', 'pink', 'mint', 'peach', 'lavender', 'sky'][i] +
          '"></button>',
      )
      .join('') +
    '</div></section>' +
    '<section class="group guideGroup"><button id="guidesBtn" class="sectionTitle">' +
    icon('guides') +
    '<b>Alignment guides</b><small>' +
    ['x', 'y'].reduce((n, k) => n + (doc.guides?.[key()]?.[k]?.length || 0), 0) +
    '</small>' +
    icon('plus') +
    '</button></section>'
  );
}
function wireBoard(s) {
  const theme = (k, value) => changeLayer((_, scene) => (scene[k] = value));
  document
    .querySelectorAll('#panel .swatch')
    .forEach((b, i) => (b.onclick = () => theme('bg', palette[i])));
  for (const k of ['bg', 'accent']) on(k, (v) => theme(k, v));
  act('resetPaint', () => {
    const base = make(row()),
      t = TEMPLATES.find((t) => t.id === s.template),
      source = t ? t.build(base) : base;
    changeLayer((_, scene) => {
      scene.bg = scene.template === 'blank' ? '#FFFFFF' : source.bg;
      scene.accent = source.accent;
    });
  });
  act('guidesBtn', manageGuides);
}
function placeFormats() {
  const dest = narrow() ? $('mobileForms') : $('pageFormats') || $('desk');
  if ($('formats').parentElement !== dest) dest.append($('formats'));
}
function decorateInspector() {
  const panel = $('panel');
  const id = tab === 'layers' ? 'layers' : key() + '/' + selected + '/' + selection.size;
  if (panel.dataset.view !== id) panel.scrollTop = 0;
  panel.dataset.view = id;
  for (const el of panel.querySelectorAll('input[type=color]')) {
    const hex = $(el.id + 'Hex');
    if (!hex) continue;
    hex.onfocus = () => hex.select();
    hex.onchange = () => {
      const v = hex.value.trim().replace(/^#/, '');
      if (!/^([a-f\d]{3}|[a-f\d]{6})$/i.test(v)) {
        hex.value = el.value.toUpperCase();
        toast('Enter a 3 or 6 digit hex colour.');
        return;
      }
      el.value = '#' + (v.length === 3 ? [...v].map((c) => c + c).join('') : v);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // Preview on the artwork, then commit the final colour to history only once.
    el.oninput = () => {
      hex.value = el.value.toUpperCase();
      const scene = structuredClone(design());
      if (el.id === 'fill') {
        const l = scene.layers.find((a) => a.id === selected);
        if (l) l.fill = el.value;
      } else scene[el.id] = el.value;
      draw(scene);
    };
  }
  panel.querySelectorAll('input:not([type=color])').forEach((input) => {
    if (input.closest('#layerPanel')) return;
    input.onfocus = () => {
      input.defaultValue = input.value;
      input.select();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        input.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        input.value = input.defaultValue;
        input.blur();
      }
    };
  });
  for (const b of document.querySelectorAll(
    '.tabs button[id^=tab],#formats button[data-format],#panel .lang button',
  )) {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
  }
}
function markTemplate() {
  if (section !== 'templates' || !$('tiles')) return;
  const s = design(),
    current = s.template ?? (!standalone() && s.layers.some((a) => a.id === 'title') ? 'kopi' : '');
  document.querySelectorAll('[data-template]').forEach((b) => {
    const active = b.dataset.template === current;
    b.classList.toggle('currentTpl', active);
    if (active) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
}
function foldLibrary() {
  if (narrow()) side();
  else main.classList.add('foldLeft');
}
function toggleFocus() {
  if (narrow()) return;
  const on = main.classList.toggle('focusOnly');
  $('focusMode').innerHTML = icon(on ? 'collapse' : 'expand');
  $('focusMode').setAttribute('aria-pressed', String(on));
  $('focusMode').title = on ? 'Show panels (Shift F)' : 'Hide panels (Shift F)';
}
function lockCurrent() {
  if (!selection.size) return;
  changeLayer((_, s) => {
    s.layers.filter((a) => selection.has(a.id)).forEach((a) => (a.locked = true));
    selection.clear();
    selected = '';
  });
  toast('Locked. Unlock from Layers.');
}
function editCurrent() {
  const l = layer();
  if (!l) return;
  if (['text', 'button'].includes(l.kind)) beginInline(l.id);
  else if (l.kind === 'image') openPhotoTools();
  else {
    if (main.classList.contains('focusOnly')) toggleFocus();
    side('right');
    tab = 'design';
    panel();
  }
}
// Pin object actions outside the selection and move below it when space is tight.
function showObjectActions() {
  const bar = $('onObject'),
    l = layer();
  if (!l || l.hidden || l.locked || tab === 'layers') {
    bar.hidden = true;
    bar.replaceChildren();
    return;
  }
  const multi = selection.size > 1;
  bar.innerHTML =
    (multi
      ? button('objEdit', selection.size + ' layers', 'options', '')
      : button(
          'objEdit',
          l.kind === 'image'
            ? 'Edit image'
            : l.kind === 'text' || l.kind === 'button'
              ? 'Edit text'
              : 'Properties',
          l.kind === 'image' ? 'crop' : 'pencil',
          '',
        )) +
    '<i class="line"></i>' +
    toolButton('objCopy', 'copy', 'Duplicate') +
    toolButton('objLock', 'lock', 'Lock') +
    toolButton('objDelete', 'trash', 'Delete') +
    toolButton('objDone', 'close', 'Deselect');
  act('objEdit', () => {
    if (multi) {
      if (main.classList.contains('focusOnly')) toggleFocus();
      tab = 'design';
      side('right');
      panel();
    } else editCurrent();
  });
  act('objCopy', () => {
    copyLayers();
    pasteLayers();
  });
  act('objLock', lockCurrent);
  act('objDelete', removeLayer);
  act('objDone', () => pick());
  positionActions();
}
function positionActions() {
  const bar = $('onObject');
  if (
    !bar.firstChild ||
    !selected ||
    tab === 'layers' ||
    cam.mode !== 'select' ||
    cam.space ||
    cam.z < 0.14 ||
    hitDrag ||
    $('inlineText')
  ) {
    bar.hidden = true;
    return;
  }
  const r = view.getBoundingClientRect(),
    nodes = Array.from(view.querySelectorAll('.target.selected'), (el) => el.getBoundingClientRect());
  if (!nodes.length) {
    bar.hidden = true;
    return;
  }
  const left = Math.min(...nodes.map((n) => n.left)) - r.left,
    right = Math.max(...nodes.map((n) => n.right)) - r.left;
  const top = Math.min(...nodes.map((n) => n.top)) - r.top,
    bottom = Math.max(...nodes.map((n) => n.bottom)) - r.top;
  if (right < 0 || left > r.width || bottom < 0 || top > r.height) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  let y = top - bar.offsetHeight - 49;
  if (y < 12) y = bottom + 14;
  if (y + bar.offsetHeight > r.height - 82) y = 9;
  bar.style.left = clamp((left + right - bar.offsetWidth) / 2, 6, r.width - bar.offsetWidth - 6) + 'px';
  bar.style.top = y + 'px';
}
function openSection(id) {
  if (main.classList.contains('focusOnly')) toggleFocus();
  showLibrary(id);
  side('left');
}
function showViews() {
  const menu = $('viewMenu');
  if (!menu.hidden) {
    menu.hidden = true;
    return;
  }
  menu.innerHTML =
    button('vFit', 'Fit current design', 'fit', '') +
    button('vAll', 'Fit all (' + boardMap.size + ')', 'grid', '') +
    button('vActual', 'Zoom to 100%', 'search', '') +
    button('vSnap', cam.snap ? 'Turn snapping off' : 'Turn snapping on', 'magnet', '') +
    button('vGuide', 'Alignment guides', 'guides', '') +
    button(
      'vDots',
      view.classList.contains('plain') ? 'Show grid dots' : 'Hide grid dots',
      'frame',
      '',
    );
  menu.hidden = false;
  for (const [id, fn] of Object.entries({
    vFit: centerBoard,
    vAll: overview,
    vActual: () => zoomAt(1 / cam.z),
    vSnap: () => $('snap').click(),
    vGuide: manageGuides,
    vDots: () => view.classList.toggle('plain'),
  })) {
    act(id, () => {
      menu.hidden = true;
      fn();
    });
  }
}
function decorateNewBoard() {
  const select = $('boardSize');
  const cards = document.createElement('div');
  cards.className = 'newCards';
  cards.innerHTML = Object.entries(SIZES)
    .map(
      ([z, h]) =>
        '<button type="button" id="make-' +
        z +
        '">' +
        icon(z) +
        '<b>' +
        cap(z) +
        '</b><small>1080 × ' +
        h +
        '</small></button>',
    )
    .join('');
  select.parentNode.before(cards);
  select.parentNode.classList.add('srOnly');
  select.tabIndex = -1;
  const show = () =>
    Object.keys(SIZES).forEach((z) => {
      const b = $('make-' + z);
      b.classList.toggle('active', select.value === z);
      b.setAttribute('aria-pressed', String(select.value === z));
    });
  for (const z of Object.keys(SIZES))
    act('make-' + z, () => {
      select.value = z;
      show();
    });
  select.onchange = show;
  show();
  $('boardName').maxLength = 70;
  $('boardName').onkeydown = (e) => {
    if (e.key === 'Enter') $('createBoard').click();
  };
  $('boardName').focus();
  $('boardName').select();
}
function exportSummary() {
  const row = document.createElement('div');
  row.className = 'exportSummary';
  $('dialogBody').prepend(row);
  function update() {
    const scope = $('scope').value,
      fmt = $('format').value;
    const n = {
      one: 1,
      six: 6,
      boards: doc.boards?.length,
      changes: doc.csvChanges?.length,
      all: doc.products.length * 6,
    }[scope];
    row.innerHTML =
      '<img alt=""><div><b>' +
      esc(scope === 'one' ? boardTitle(board()) : $('scope').selectedOptions[0].text) +
      '</b><small>' +
      (scope === 'one' ? '1080 × ' + SIZES[size] + ' px' : n + ' files') +
      ' · ' +
      fmt.toUpperCase() +
      (n > 1 ? ' · ZIP' : '') +
      '</small></div>';
    const p =
      scope === 'boards'
        ? boardMap.get(key(doc.boards[0], doc.boards[0].lang, doc.boards[0].size))
        : scope === 'changes'
          ? boardMap.get(doc.csvChanges[0])
          : scope === 'all'
            ? boardMap.get(key(doc.products[0], 'en', 'square'))
            : board();
    row.firstChild.src = mini(p || board());
    $('go').innerHTML = icon('download') + 'Download ' + (n > 1 ? 'ZIP' : fmt.toUpperCase());
  }
  $('scope').onchange = $('format').onchange = update;
  update();
}
let draggedAsset = null;
function finishDrop() {
  draggedAsset = null;
  holder.classList.remove('dropping');
}
function dropLocation(w, h, point) {
  return point
    ? {
        x: clamp(Math.round(point.x - w / 2), 0, Math.max(0, 1080 - w)),
        y: clamp(Math.round(point.y - h / 2), 0, Math.max(0, SIZES[size] - h)),
      }
    : { x: (1080 - w) / 2, y: (SIZES[size] - h) / 2 };
}
function blankPage() {
  $('startBlank')?.remove();
  if (design().layers.length || selected) return;
  const blank = document.createElement('div');
  blank.id = 'startBlank';
  blank.innerHTML =
    '<h3>Start with</h3><div>' +
    button('blankText', 'Text', 'text') +
    button('blankImage', 'Image', 'photo') +
    button('blankTemplates', 'Template', 'library') +
    '</div>';
  holder.append(blank);
  act('blankText', () => insert('text'));
  act('blankImage', () => $('image').click());
  act('blankTemplates', () => openSection('templates'));
}
function setupShell() {
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) $('cmdHint').textContent = 'Ctrl K';
  act('toggleRight', () => {
    main.classList.add('foldRight');
    $('focusMode').title = 'Show inspector';
    $('focusMode').innerHTML = icon('panel');
  });
  act('focusMode', () => {
    if (main.classList.contains('foldRight') && !main.classList.contains('focusOnly')) {
      main.classList.remove('foldRight');
      $('focusMode').title = 'Hide panels (Shift F)';
      $('focusMode').innerHTML = icon('expand');
      return;
    }
    toggleFocus();
  });
  act('commands', commandMenu);
  act('preview', () => previewDesign());
  act('mobileShape', () => openSection('elements'));
  act('createDesign', () => newBoardDialog());
  act('zoomMenu', showViews);
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#viewMenu,#zoomMenu')) $('viewMenu').hidden = true;
    $('tip').hidden = true;
  });
  matchMedia('(max-width:980px)').addEventListener('change', () => {
    main.classList.remove('foldLeft', 'foldRight', 'focusOnly');
    side();
    placeFormats();
    $('viewMenu').hidden = true;
  });
  window.addEventListener('resize', () => {
    placeFormats();
    $('viewMenu').hidden = true;
  });
  document.addEventListener('pointerover', hint);
  document.addEventListener('pointerout', clearHint);
  document.addEventListener('keydown', clearHint);
  $('modal').addEventListener('close', () => {
    if ($('modal').open) return;
    $('dialogBody').replaceChildren();
    $('modal').onkeydown = null;
  });
}
let tipTimer;
function clearHint() {
  clearTimeout(tipTimer);
  $('tip').hidden = true;
}
function hint(e) {
  const b = e.target.closest('button[title]');
  if (!b || narrow() || $('modal').open || b.closest('#tiles,#holder,#neighbors')) return;
  clearHint();
  tipTimer = setTimeout(() => {
    if (!b.isConnected || !b.matches(':hover') || $('modal').open) return;
    const tip = $('tip'),
      r = b.getBoundingClientRect();
    tip.textContent = b.title;
    tip.hidden = false;
    tip.style.left =
      clamp(r.left + r.width / 2 - tip.offsetWidth / 2, 8, innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top = (r.top < 48 ? r.bottom + 6 : r.top - tip.offsetHeight - 7) + 'px';
  }, 480);
}

// Keep a lower selection above the touch inspector without changing the saved camera.
function keepInView() {
  const sheet = main.classList.contains('right') && narrow();
  const b = board(),
    l = selected && layer();
  let shift = 0;
  if (sheet && b && l && tab === 'design') {
    const room = $('right').getBoundingClientRect().top - view.getBoundingClientRect().top;
    const centre = (b.y + l.y + l.h / 2 - cam.y) * cam.z + view.clientHeight / 2;
    const bottom = centre + (bounds(l).h * cam.z) / 2;
    if (bottom > room - 15) shift = Math.min(0, room * 0.5 - centre);
  }
  view.style.setProperty('--rise', Math.round(shift) + 'px');
}

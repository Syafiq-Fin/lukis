// Keep project-wide edits visually separate from artboard and selection edits.
let foldCampaign = false;
const palette = ['#FFD35C', '#FFBABA', '#9DE1CA', '#FFC08A', '#C8B7FF', '#A8D8F6'];
function artboardOptions(s, p) {
  return (
    '<section class="group pageControls"><div class="row"><h3>Format</h3><span class="sub">1080 × ' +
    SIZES[size] +
    ' px</span></div>' +
    '<div id="pageFormats"></div>' +
    button('smartResize', 'Smart resize', 'resizePage', 'border') +
    '<p class="alert" id="warning" hidden>Some text extends beyond its frame. Adjust its size or position before export.</p></section>' +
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
    '</div>' +
    '<div class="kitActions">' + button('artworkPalettes', 'Palettes', 'paletteKit') +
    button('openKit', 'Brand Kit', 'brandKit') + '</div>' +
    ditherButton(s.dither) +
    '</section>' +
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
  act('smartResize', resizeDialog);
  act('artworkPalettes', showArtworkPalettes);
  $('artworkPalettes').ariaLabel = 'Artwork palettes';
  act('openKit', () => brandKitDialog());
  act('artworkDither', showDither);
  $('resetPaint').ariaLabel = $('resetPaint').title = 'Reset background and accent';
  act('resetPaint', () => {
    const base = make(row()),
      t = findTemplate(s.template),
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
  for (const el of panel.querySelectorAll('.colourChip')) {
    const hex = $(el.id + 'Hex');
    if (!hex) continue;
    hex.onchange = () => {
      const value = parsePaint(hex.value);
      hex.value = (value || el.value).toUpperCase();
      if (!value) return toast('Enter a 3 or 6 digit hex colour.');
      if (value === el.value) return;
      el.value = value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // Preview on the artwork, then commit the final colour to history only once.
    el.oninput = () => {
      hex.value = el.value.toUpperCase();
      const scene = structuredClone(design());
      if (el.dataset.vectorColor) {
        const l = scene.layers.find((a) => a.id === selected);
        if (l?.kind === 'vector') recolorVector(l, el.dataset.vectorColor, el.value);
      } else if (el.id === 'fill') {
        const l = scene.layers.find((a) => a.id === selected);
        if (l) l.fill = el.value;
      } else scene[el.id] = el.value;
      draw(scene);
    };
  }
  panel.querySelectorAll('input').forEach((input) => {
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
function syncPanelControls() {
  const focus = main.classList.contains('focusOnly'),
    folded = main.classList.contains('foldRight'),
    button = $('focusMode');
  $('libraryBody').inert = main.classList.contains('foldLeft');
  $('left').inert = focus;
  $('right').inert = focus || folded;
  button.innerHTML = icon(focus ? 'collapse' : folded ? 'panel' : 'expand');
  button.setAttribute('aria-pressed', String(focus));
  button.title = focus ? 'Show panels (Shift F)' : folded ? 'Show inspector' : 'Hide panels (Shift F)';
}

// Commit the new grid in one layout pass. Animate back from the previous
// screen positions so resizing the desk never runs the camera on every frame.
const reducePanelMotion = matchMedia('(prefers-reduced-motion: reduce)');
let deskAnimations = [];
function stopPanelMotion() {
  for (const a of deskAnimations) a.cancel();
  deskAnimations = [];
  main.classList.remove('shifting');
}
function setFold(name, folded) {
  if (main.classList.contains(name) === folded) return;
  const animate = !narrow() && !reducePanelMotion.matches && !!view.animate;
  const controls = animate
    ? [...main.querySelectorAll('.tools, #canvasBar > :not(.mobile), #onObject')]
    : [];
  // Capture before cancelling so another click can reverse a slide in flight.
  const first = animate && [holder, ...controls].map((el) => el.getBoundingClientRect());
  stopPanelMotion();
  main.classList.add('panelMotion');
  main.classList.toggle(name, folded);
  syncPanelControls();
  if (!animate) return;

  fit();
  const style = getComputedStyle(main);
  const timing = {
    duration: parseFloat(style.getPropertyValue(folded ? '--panel-out' : '--panel-in')),
    easing: style.getPropertyValue('--panel-ease'),
  };
  const last = [holder, ...controls].map((el) => el.getBoundingClientRect());
  const origin = view.getBoundingClientRect();
  main.classList.add('shifting');
  for (const [i, el] of [view, ...controls].entries()) {
    const a = first[i], b = last[i];
    if (!a.width || !b.width) continue;
    // A narrow desk moves the zoom bar between the top and bottom edges.
    // Don't fly it across the artwork when crossing that breakpoint.
    if (i && Math.abs(a.y - b.y) > origin.height / 2) {
      deskAnimations.push(el.animate({ opacity: [0, 1] }, timing));
      continue;
    }
    const scale = i ? 1 : a.width / b.width;
    const x = a.x - b.x + (1 - scale) * (b.x - origin.x);
    const y = a.y - b.y + (1 - scale) * (b.y - origin.y);
    if (x || y || scale !== 1)
      deskAnimations.push(el.animate([
        { translate: x + 'px ' + y + 'px', scale: String(scale) },
        { translate: '0px 0px', scale: '1' },
      ], timing));
  }
  const running = deskAnimations;
  Promise.allSettled(running.map((a) => a.finished)).then(() => {
    if (running !== deskAnimations) return;
    stopPanelMotion();
    positionActions();
  });
}
function foldLibrary() {
  if (narrow()) side();
  else setFold('foldLeft', true);
}
function toggleFocus() {
  if (narrow()) return;
  setFold('focusOnly', !main.classList.contains('focusOnly'));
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
    contextTools(l, multi) +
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
  wireContextTools();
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
  const toolbar = $('canvasBar');
  const firstRow = toolbar.offsetTop < r.height / 2 ? toolbar.offsetTop + toolbar.offsetHeight + 8 : 12;
  let y = top - bar.offsetHeight - 49;
  if (y < firstRow) y = bottom + 16;
  if (y + bar.offsetHeight > r.height - 82) y = firstRow;
  bar.style.left = clamp((left + right - bar.offsetWidth) / 2, 6, r.width - bar.offsetWidth - 6) + 'px';
  bar.style.top = y + 'px';
}
function openSection(id) {
  if (main.classList.contains('focusOnly')) toggleFocus();
  showLibrary(id);
  side('left');
}
function hideViews(restoreFocus = false) {
  if ($('viewMenu').hidden) return;
  $('viewMenu').hidden = true;
  $('zoomMenu').setAttribute('aria-expanded', 'false');
  if (restoreFocus) $('zoomMenu').focus({ preventScroll: true });
}
function showViews() {
  const menu = $('viewMenu');
  if (!menu.hidden) return hideViews();
  $('zoomMenu').setAttribute('aria-expanded', 'true');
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
  menu.scrollTop = 0;
  if ($('zoomMenu').matches(':focus-visible')) menu.firstElementChild.focus({ preventScroll: true });
  for (const [id, fn] of Object.entries({
    vFit: centerBoard,
    vAll: overview,
    vActual: () => zoomAt(1 / cam.z),
    vSnap: () => $('snap').click(),
    vGuide: manageGuides,
    vDots: () => view.classList.toggle('plain'),
  })) {
    act(id, () => {
      hideViews(true);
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
  function toggleInspector(event) {
    const collapse = event.currentTarget === $('toggleRight');
    const keyboard = event.currentTarget.matches(':focus-visible');
    setFold('foldRight', collapse);
    if (keyboard) $(collapse ? 'restoreRight' : 'toggleRight').focus({ preventScroll: true });
  }
  act('toggleRight', toggleInspector);
  act('restoreRight', toggleInspector);
  act('focusMode', () => {
    if (main.classList.contains('foldRight') && !main.classList.contains('focusOnly')) {
      setFold('foldRight', false);
      return;
    }
    toggleFocus();
  });
  act('commands', commandMenu);
  act('preview', () => previewDesign());
  act('mobileShape', () => openSection('elements'));
  act('createDesign', () => newBoardDialog());
  act('zoomMenu', showViews);
  $('viewMenu').onkeydown = (event) => {
    const buttons = Array.from($('viewMenu').children);
    const index = buttons.indexOf(event.target);
    const next = {
      ArrowUp: (index + buttons.length - 1) % buttons.length,
      ArrowDown: (index + 1) % buttons.length,
      Home: 0, End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    buttons[next].focus();
  };
  document.addEventListener('pointerdown', (e) => {
    if (deskAnimations.length && e.target.closest('#viewport')) stopPanelMotion();
    if (!e.target.closest('#viewMenu,#zoomMenu')) hideViews();
    clearHint();
  });
  reducePanelMotion.addEventListener('change', stopPanelMotion);
  matchMedia('(max-width:980px)').addEventListener('change', () => {
    stopPanelMotion();
    main.classList.remove('foldLeft', 'foldRight', 'focusOnly', 'panelMotion');
    syncPanelControls();
    side();
    placeFormats();
    hideViews();
  });
  window.addEventListener('resize', () => {
    stopPanelMotion();
    placeFormats();
    hideViews();
  });
  document.addEventListener('focusin', (e) => {
    if (!$('viewMenu').hidden && !e.target.closest('#viewMenu,#zoomMenu')) hideViews();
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
  const b = e.target.closest('button[title],button[data-format]');
  if (!b || e.pointerType === 'touch' || (narrow() && !b.dataset.format) || $('modal').open || b.closest('#tiles,#holder,#neighbors')) return;
  clearHint();
  tipTimer = setTimeout(() => {
    if (!b.isConnected || !b.matches(':hover') || $('modal').open) return;
    const tip = $('tip'),
      r = b.getBoundingClientRect();
    tip.textContent = b.dataset.format
      ? b.getAttribute('aria-label') + ' · ' + b.getAttribute('aria-description')
      : b.title;
    tip.hidden = false;
    tip.style.left =
      clamp(r.left + r.width / 2 - tip.offsetWidth / 2, 8, innerWidth - tip.offsetWidth - 8) + 'px';
    const above = r.top - tip.offsetHeight - 8;
    const showBelow = above < 8 || (b.closest('#canvasBar') && r.top < innerHeight / 2);
    tip.style.top = clamp(showBelow ? r.bottom + 8 : above, 8, innerHeight - tip.offsetHeight - 8) + 'px';
  }, 480);
}

// Keep a lower selection above the touch inspector without changing the saved camera.
function keepInView() {
  const sheet = main.classList.contains('right') && narrow();
  const b = board(),
    l = selected && layer();
  let shift = 0;
  if (sheet && b && l && tab === 'design') {
    // Measure the docked sheet, even while it is sliding up.
    const room = view.clientHeight - $('right').offsetHeight;
    const centre = (b.y + l.y + l.h / 2 - cam.y) * cam.z + view.clientHeight / 2;
    const bottom = centre + (bounds(l).h * cam.z) / 2;
    if (bottom > room - 15) shift = Math.min(0, room * 0.5 - centre);
  }
  view.style.setProperty('--rise', Math.round(shift) + 'px');
}

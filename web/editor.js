'use strict';
const $ = (id) => document.getElementById(id),
  main = document.querySelector('main');
const icons = {
  historyTree:'M6 9v9m0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12-12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 0q0 5-6 5t-6 2',
  checkScan:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5m5-3 3 3 5-6',
  toolbox:'M3 5h10v9H3ZM3 18h10M17 3v9m-4-5h8m-4 8v5',
  device:'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm3 17h4',
  outlet:'M5 9v11h14V9M2 9l2-6h16l2 6q-3 5-7 0-3 5-6 0-4 5-7 0Zm7 11v-6h6v6',
  dither: 'M3 3h2v2H3zM11 3h2v2h-2zM19 3h2v2h-2zM7 8h2v2H7zM15 8h2v2h-2zM3 13h2v2H3zM11 13h2v2h-2zM19 13h2v2h-2zM7 18h2v2H7zM15 18h2v2h-2z',
  paletteKit:'M3 4h7v7H3Zm11 0h7v7h-7zM3 15h7v6H3zm10 6 4-6 5 6Z',
  sidebar: 'M3 5h18v14H3ZM10 5v14m7-10-3 3 3 3',
  panel: 'M3 5h18v14H3ZM14 5v14M7 9l3 3-3 3',
  play: 'M6 4v16L20 12Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  collapse: 'M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  frame: 'M7 2v20M17 2v20M2 7h20M2 17h20',
  link: 'M10 14l4-4M7 12l-2 2a4 4 0 0 0 5 6l4-4M17 12l2-2a4 4 0 0 0-5-6l-4 4',
  prev: 'M14 5l-7 7 7 7',
  next: 'M10 5l7 7-7 7',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  heart: 'M12 20 4 12C-2 5 7 1 12 7 17 1 26 5 20 12Z',
  guides: 'M2 8h20M2 16h20M8 2v20M16 2v20',
  open: 'M3 18V5h7l2 3h9v3M3 19h16l3-7H6Z',
  swatch: 'M3 3h7v14a3.5 3.5 0 0 1-7 0ZM10 9l5-5 5 5-10 10m5-5h6v7H7m-.5-4h.1',
  info: 'M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0ZM12 11v5m0-9v.1',
  star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  hand: 'M6 12V6a1.6 1.6 0 1 1 3.2 0V3.8a1.6 1.6 0 1 1 3.2 0V6a1.6 1.6 0 1 1 3.2 0v2a1.6 1.6 0 0 1 3.2 0v7a7 7 0 0 1-12.1 4.7L2.8 14q-.8-3 2-2L7 14V9m2.2-3v4m3.2-4v4m3.2-2v3',
  magnet: 'M4 3h5v10a3 3 0 0 0 6 0V3h5v10a8 8 0 0 1-16 0ZM4 8h5m6 0h5',
  fit: 'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5M9 9h6v6H9Z',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 0 1 6 0c0 3-3 2-3 5m0 3v.1',
  library: 'M3 4h7v9H3ZM14 4h7v5h-7ZM3 17h7v3H3ZM14 13h7v7h-7Z',
  shapes: 'm7 3 5 9H2Zm7 2h7v7h-6M3 15h7v6H3Zm18 3a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  box: 'M3 7 12 2l9 5-9 5ZM3 7v10l9 5 9-5V7m-9 5v10M7.5 4.5l9 5',
  pages: 'M8 7h12v15H8ZM4 17H3V2h12v1',
  leftedge: 'M4 3v18M8 6h12v4H8ZM8 14h8v4H8Z',
  middle: 'M12 2v20M3 6h18v4H3ZM6 14h12v4H6Z',
  rightedge: 'M20 3v18M4 6h12v4H4ZM8 14h8v4H8Z',
  topedge: 'M2 4h20M6 8h4v12H6ZM14 8h4v8h-4Z',
  centerline: 'M2 12h20M6 3h4v18H6ZM14 6h4v12h-4Z',
  botedge: 'M2 20h20M6 4h4v12H6ZM14 8h4v8h-4Z',
  left: 'M3 5h18M3 10h12M3 15h18M3 20h11',
  center: 'M3 5h18M7 10h10M3 15h18M7 20h10',
  right: 'M3 5h18M9 10h12M3 15h18M10 20h11',
  crop: 'M5 2v17h17M2 5h17v17',
  pencil: 'M3 21l1-5L17 3q2-2 5 2L8 20Zm11-15 4 4',
  rot: 'M5 8V2m0 6h6m-6 0a9 9 0 1 1-1 9',
  dots: 'M5 12h.1M12 12h.1M19 12h.1',

  down: 'm6 9 6 6 6-6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  pipette: 'm14 6 4-4a2.83 2.83 0 0 1 4 4l-4 4m-6-6 8 8M13 5l-1.5 1.5 6 6L19 11M12.5 7.5 3 17v2l-1 3 3-1h2l9.5-9.5',
  close: 'm6 6 12 12M6 18 18 6',
  save: 'M5 3h11l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5q0-2 2-2ZM8 3v6h8V3M7 21v-8h10v8',
  undo: 'M4 11h10a6 6 0 0 1 0 12H8M9 6l-5 5 5 5',
  redo: 'M20 11H10a6 6 0 0 0 0 12h6M15 6l5 5-5 5',
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  pointer: 'M4 3l16 9-7 1.5L9 21Z',
  text: 'M4 7V4h16v3m-8-3v16m-4 0h8',
  rect: 'M5 4h14q1 0 1 1v14q0 1-1 1H5q-1 0-1-1V5q0-1 1-1Z',
  ellipse: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
  photo:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l6-6 6 6 3-3 3 3M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  layers: 'M2 7 12 2l10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  list: 'M9 5h12M9 12h12M9 19h12M3 5h.5M3 12h.5M3 19h.5',
  options:
    'M3 7h10m4 0h4M3 17h4m4 0h10M17 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  resizePage: 'M14 3h7v7m0-7-8 8M10 5H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6M3 12h9v9',
  component: 'M12 2l4 4-4 4-4-4Zm6 6 4 4-4 4-4-4ZM6 8l4 4-4 4-4-4Zm6 6 4 4-4 4-4-4Z',
  autoLayout: 'M3 4h18v16H3ZM7 8h3v8H7Zm7 0h3v8h-3Z',
  brandKit: 'M5 4h14v16l-7-4-7 4ZM9 9h6m-6 3h3',
  square: 'M4 4h16v16H4Z',
  portrait: 'M5 3h14v18H5Z',
  story: 'M6 2h12v20H6Z',
  check: 'M4 12l5 5L20 6',
  copy: 'M8 8h13v13H8ZM3 16V3h13',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  up: 'M12 20V4m-6 6 6-6 6 6',
  file: 'M3 6h7l2 3h9v11H3ZM3 15l3-4h16l-3 9',
  reset: 'M4 4v6h6m-6 0a8.5 8.5 0 1 1 1 7',
  eye: 'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
};
const icon = (k) =>
  '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[k] +
  '"/></svg>';
document.querySelectorAll('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)));
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const enc = new TextEncoder(),
  dec = new TextDecoder();
let wasm,
  wasmModule,
  doc,
  sku,
  lang = 'en',
  size = 'portrait',
  selected = '',
  tab = 'design',
  undo = [],
  redo = [],
  toastTimer;
const SIZES = { square: 1080, portrait: 1350, story: 1920 },
  langs = ['en', 'ms'];
const row = () => doc.products.find((p) => p.sku === sku) ?? doc.boards?.find((p) => p.sku === sku),
  key = (p = row(), l = lang, s = size) => [p.sku, l, s].join('-');
const make = (product, l = lang, s = size) => call({ op: 'make', product, lang: l, size: s });
const render = (scene) =>
  call({
    op: 'render',
    scene: {
      ...scene,
      layers: scene.layers.map((l) => {
        if (!l.original) return l;
        const { original, adjustments, ...visible } = l;
        return visible;
      }),
    },
  });
const design = (p = row(), l = lang, s = size) => doc.scenes[key(p, l, s)] ?? make(p, l, s);
const changeScene = () => (doc.scenes[key()] ??= make(row()));
const layer = () => design().layers.find((x) => x.id === selected);
const narrow = () => matchMedia('(max-width:980px)').matches;
function call(req) {
  const bytes = enc.encode(JSON.stringify(req));
  const ptr = wasm.allocate(bytes.length);
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  const at = wasm.request(),
    len = wasm.output_len();
  const raw = dec.decode(new Uint8Array(wasm.memory.buffer, at, len));
  const response = JSON.parse(raw);
  if ('Err' in response) throw Error(response.Err);
  return response.Ok;
}
// Reuse the same dots as #boot. Update only the text node as counts advance,
// so the wave continues and a normal textContent assignment ends it.
const waitDots = document.querySelector('#boot .waitDots').cloneNode(true);
function busyText(el, text) {
  if (el.lastElementChild?.classList.contains('waitDots')) el.firstChild.data = text;
  else el.replaceChildren(text, waitDots.cloneNode(true));
}
function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').classList.add('on');
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3000);
}
function side(which = '') {
  if (narrow()) {
    if (which) main.classList.add('panelMotion');
    $('left').inert = which !== 'left';
    $('right').inert = which !== 'right';
  }
  main.classList.toggle('left', which === 'left' && narrow());
  main.classList.toggle('right', which === 'right' && narrow());
  if (which === 'left') setFold('foldLeft', false);
  if (which === 'right') setFold('foldRight', false);
  keepInView();
}
function dialog(title, body) {
  $('modal').onkeydown = null;
  $('dialogTitle').textContent = title;
  $('dialogBody').innerHTML = body;
  if (!$('modal').open) $('modal').showModal();
}
function error(e) {
  dialog(
    'Check your changes',
    '<p class="danger">' +
      esc(e.message || e) +
      '</p><button id="okay" class="border">Go back</button>',
  );
  $('okay').onclick = closeDialog;
}
function closeDialog() {
  $('modal').close();
}
function download(name, bytes, type) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([bytes], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function fresh(products) {
  return { version: 1, name: 'Kopi Club', products, scenes: {}, approved: {} };
}
// Never overwrite an unreadable autosave with the demo on startup.
const rescueKey = 'lukis.unreadable.1';
let rescueDraft = null, pauseAutosave = false;
function snapshot() {
  return { json: JSON.stringify(doc), sku, lang, size, historyRef: versionIdentity() };
}
function restore(x) {
  doc = JSON.parse(x.json);
  setProjectChars(x.json.length);
  versionRecall(x.historyRef);
  sku = x.sku;
  lang = x.lang;
  size = x.size;
  selected = '';
  tab = 'design';
  invalidate();
  $('search').value = '';
  paint();
}
function edit(fn, what = 'all') {
  const before = snapshot();
  try {
    fn();
    cleanOrphanComponents();
    render(design());
    const next = JSON.stringify(doc);
    if (next.length > 30000000 && enc.encode(next).length > 60 * 1024 * 1024 - 512)
      throw Error('This project would exceed 60 MB. Use a smaller image or start a second project.');
    if (next === before.json && before.historyRef.project === versionRef.project &&
        before.historyRef.branch === versionRef.branch && before.sku === sku &&
        before.lang === lang && before.size === size) {
      draw();
      return;
    }
    pushHistory(undo, before);
    setProjectChars(next.length);
    redo = [];
    invalidate();
    save();
    paint(what);
  } catch (e) {
    restore(before);
    error(e);
  }
}
function historyStep(src, dst) {
  if (src.at(-1)?.pages) return pageHistory(src, dst);
  if (src.length) {
    pushHistory(dst, snapshot());
    restore(src.pop());
    save();
  }
}
const thumbCache = new Map();
function thumbnail(p) {
  const id = key(p, lang, 'portrait'),
    src = doc.scenes[id] || p;
  if (thumbCache.get(id)?.src !== src) {
    const svg = render(design(p, lang, 'portrait'));
    thumbCache.set(id, { src, url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) });
  }
  return thumbCache.get(id).url;
}
function productList() {
  $('count').textContent = doc.products.length;
  const q = $('search').value.toLowerCase().trim(),
    list = $('products');
  list.replaceChildren();
  const shown = doc.products.filter((p) =>
    [p.name_en, p.name_ms, p.sku].join(' ').toLowerCase().includes(q),
  );
  if (!shown.length) {
    list.innerHTML =
      '<div class="group"><p>No matching products.</p><button id="clear" class="border">Clear search</button></div>';
    $('clear').onclick = () => {
      $('search').value = '';
      productList();
    };
    return;
  }
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting && e.target.isConnected) {
          const img = e.target;
          img.src = thumbnail(doc.products.find((p) => p.sku === img.dataset.id));
          io.unobserve(img);
        }
      }),
    { root: list, rootMargin: '180px' },
  );
  for (const p of shown) {
    const b = document.createElement('button');
    b.className = 'product' + (p.sku === sku ? ' current' : '');
    b.dataset.sku = p.sku;
    b.innerHTML =
      '<img alt="" loading="lazy"><b><span class="ellipsis">' +
      esc(p['name_' + lang]) +
      '</span><small>' +
      esc(p.sku) +
      ' &nbsp;·&nbsp; RM ' +
      esc(p.price_myr) +
      '</small></b>';
    b.onclick = () => {
      sku = p.sku;
      selected = '';
      tab = 'design';
      side();
      cam.auto = true;
      paint();
    };
    list.append(b);
    const img = b.querySelector('img');
    img.dataset.id = p.sku;
    io.observe(img);
  }
  list.io?.disconnect();
  list.io = io;
}
const names = {
  art: 'Illustration',
  title: 'Product name',
  price: 'Price',
  cta: 'Call to action',
  brand: 'Brand',
  origin: 'Location',
  trim: 'Checkerboard',
  rule: 'Rule',
};
function label(l) {
  if (typeof l.label === 'string' && l.label.trim()) return l.label;
  return (
    names[l.id] ||
    (l.kind === 'text'
      ? l.text
      : ['icon', 'motif'].includes(l.kind)
        ? cap(l.text.replaceAll('-', ' '))
        : cap(l.kind))
  );
}
function paint(what = 'all') {
  $('projectName').textContent = doc.name;
  $('project').setAttribute('aria-description', doc.name);
  document.title = 'Lukis · ' + doc.name;
  indexBoards();
  cleanSelection();
  try {
    localStorage.setItem('lukis.v3.focus', key());
  } catch {}
  if (standalone()) {
    $('formats').innerHTML =
      button('singleFormat', cap(size), size, 'active') + button('addAnother', '', 'plus', '');
    $('addAnother').ariaLabel = 'Add artboard';
    act('singleFormat', centerBoard);
    act('addAnother', () => newBoardDialog());
  } else {
    $('formats').innerHTML = Object.keys(SIZES)
      .map(
        (k) =>
          '<button aria-description="1080 × ' +
          SIZES[k] +
          '" aria-label="' +
          cap(k) +
          '" class="' +
          (size === k ? 'active' : '') +
          '" data-format="' +
          k +
          '">' +
          icon(k) +
          '<span>' +
          cap(k) +
          '</span></button>',
      )
      .join('');
    $('formats')
      .querySelectorAll('button')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const focused = b.matches(':focus-visible');
            size = b.dataset.format;
            cam.auto = true;
            selected = '';
            paint('view');
            if (focused) $('formats').querySelector('.active')?.focus({ preventScroll: true });
          }),
      );
  }
  tool(cam.mode);
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  if (what === 'all' || what === 'linked') productList();
  if (what !== 'field' && what !== 'linked') panel();
  else if (what === 'linked') updateLinkedFields();
  draw();
  hit();
  fit();
  markTemplate();
  if (section === 'pages') {
    const y = $('tiles').scrollTop;
    tiles();
    $('tiles').scrollTop = y;
  }
}
function updateLinkedFields() {
    const count = $('reviewCount');
    if (count)
      count.textContent =
        Object.keys(doc.approved).length + ' / ' + doc.products.length * 6 + ' approved';
    if ($('approve')) {
      const approved = !!doc.approved[key()];
      $('approve').innerHTML = icon('check') + (approved ? 'Approved · undo' : 'Approve design');
      $('approve').classList.toggle('approved', approved);
    }
    if ($('price')) $('price').value = row().price_myr;
    if ($('prodName')) $('prodName').value = row()['name_' + lang];
    if ($('cta')) $('cta').value = row()['cta_' + lang];
}
const field = (id, title, v, kind = 'text') =>
  '<label>' + title + '<input id="' + id + '" type="' + kind + '" value="' + esc(v) + '"></label>';
const button = (id, txt, iconName, cls = 'border') =>
  '<button type="button" id="' +
  id +
  '" class="' +
  cls +
  '">' +
  (iconName ? icon(iconName) : '') +
  txt +
  '</button>';
const color = (id, title, val) =>
  '<div class="paintField"><label id="' + id + 'Label" for="' +
  id +
  '">' +
  title +
  '</label><div class="colour">' +
  paintButton(id, val) +
  '<input type="text" id="' +
  id +
  'Hex" aria-label="' +
  title +
  ' hex code" autocomplete="off" maxlength="7" spellcheck="false" value="' +
  esc(val.toUpperCase()) +
  '"></div></div>';
const opts = (id, title, arr, value) =>
  '<label>' +
  title +
  '<select id="' +
  id +
  '">' +
  arr
    .map(
      ([k, n]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (value === k ? 'selected' : '') +
        '>' +
        esc(n) +
        '</option>',
    )
    .join('') +
  '</select></label>';
const act = (id, fn) => ($(id).onclick = fn);
const on = (id, fn) => ($(id).onchange = (e) => fn(e.target.value));
function panel() {
  const formats = $('formats');
  if (!narrow() && formats.parentElement !== $('desk')) $('desk').append(formats);
  panelContent();
  placeFormats();
  decorateInspector();
  positionActions();
  keepInView();
}
function panelContent() {
  $('tabDesign').classList.toggle('active', tab === 'design');
  $('tabLayers').classList.toggle('active', tab === 'layers');
  const p = row(),
    s = design(),
    l = layer(),
    el = $('panel');
  if (tab === 'layers') return drawLayers();
  if (selection.size > 1) return multiPanel();
  if (l) {
    layerPanel(l, s);
    return;
  }
  if (standalone()) return studioPanel();
  const linked = s.layers.some((a) => ['title', 'price', 'cta'].includes(a.id));
  el.innerHTML =
    artboardOptions(s, p) +
    '<section class="group linkedGroup"><button id="campaignToggle" class="sectionTitle" aria-expanded="' +
    !foldCampaign +
    '">' +
    icon('link') +
    '<b>Campaign</b><small>' +
    esc(p.sku) +
    '</small>' +
    icon('down') +
    '</button>' +
    '<div id="campaignBody" ' +
    (foldCampaign ? 'hidden' : '') +
    '><div class="seg lang">' +
    button('en', 'English', '', lang === 'en' ? 'active' : '') +
    button('ms', 'Bahasa Melayu', '', lang === 'ms' ? 'active' : '') +
    '</div>' +
    '<div id="campaignFields" class="propRows">' +
    field('prodName', 'Product', p['name_' + lang]) +
    field('price', 'Price (RM)', p.price_myr) +
    field('cta', 'Action', p['cta_' + lang]) +
    '</div>' +
    '<p class="sub">' +
    (linked
      ? 'Price updates all 6 versions. Text updates the 3 sizes in this language.'
      : 'This layout has its own text. Edit it on the canvas.') +
    '</p>' +
    '<div class="grid">' +
    button('variants', 'Compare 6', 'grid') +
    button('apply', 'Reuse layout', 'layers') +
    '</div></div></section>' +
    '<section class="group review"><div class="row"><h3>Review</h3><span class="sub" id="reviewCount">' +
    Object.keys(doc.approved).length +
    ' / ' +
    doc.products.length * 6 +
    ' approved</span></div>' +
    button(
      'approve',
      doc.approved[key()] ? 'Approved · undo' : 'Approve design',
      'check',
      doc.approved[key()] ? 'approved' : 'border',
    ) +
    button('reset', 'Reset design', 'reset', 'quiet') +
    '</section>';
  $('campaignFields').hidden = !linked;
  act('campaignToggle', () => {
    foldCampaign = !foldCampaign;
    $('campaignBody').hidden = foldCampaign;
    $('campaignToggle').setAttribute('aria-expanded', !foldCampaign);
  });
  act('variants', () => previewDesign(true));
  wireBoard(s);
  langs.forEach((k) =>
    act(k, () => {
      lang = k;
      paint();
    }),
  );
  const update = (k, v) => {
    let val = v.trim();
    if (k === 'price_myr' && /^\d{1,6}(\.\d{1,2})?$/.test(val)) val = Number(val).toFixed(2);
    changeProduct({ ...row(), [k]: val }, 'linked');
  };
  on('prodName', (v) => update('name_' + lang, v));
  on('price', (v) => update('price_myr', v));
  on('cta', (v) => update('cta_' + lang, v));
  act('approve', () =>
    edit(() => {
      if (doc.approved[key()]) delete doc.approved[key()];
      else {
        if (overflow(design())) throw Error('Fix text outside the frame before approving.');
        doc.approved[key()] = true;
      }
    }),
  );
  act('apply', () => reuse(design()));
  $('apply').disabled = doc.products.length === 1;
  act('reset', () =>
    edit(() => {
      delete doc.scenes[key()];
      delete doc.approved[key()];
    }),
  );
}
function reuse(source) {
  const hasAsset = source.layers.some((l) => ['image', 'vector'].includes(l.kind));
  if (hasAsset && doc.products.length * JSON.stringify(source).length > 40000000)
    return error(
      'This layout contains large artwork. Remove it or use a smaller file before applying across products.',
    );
  const linked = source.layers.some((l) => ['title', 'price', 'cta'].includes(l.id));
  dialog(
    'Reuse this layout?',
    '<p>Apply this ' +
      size +
      ' layout to every other product in ' +
      (lang === 'ms' ? 'Bahasa Melayu' : 'English') +
      '? ' +
      (linked
        ? 'Each keeps its linked product fields.'
        : 'This template uses the same text on every product.') +
      ' Existing layout edits in the affected designs will be replaced.</p>' +
      button('yes', 'Apply to ' + (doc.products.length - 1) + ' designs', 'layers', 'primary') +
      button('no', 'Cancel'),
  );
  act('no', closeDialog);
  act('yes', () => {
    closeDialog();
    edit(() => {
      for (const p of doc.products) {
        if (p.sku === sku) continue;
        const original = design(p),
          next = make(p),
          id = key(p);
        const copy = structuredClone(source);
        separateComponents(copy);
        copy.layers.forEach((a) => {
          if (['title', 'price', 'cta'].includes(a.id))
            a.text = next.layers.find((b) => b.id === a.id).text;
          if (a.id === 'art')
            a.text = (
              original.layers.find((b) => b.id === 'art') || next.layers.find((b) => b.id === 'art')
            ).text;
        });
        next.template = source.template;
        next.layers = copy.layers;
        next.bg = source.bg;
        next.accent = source.accent;
        if (copy.dither) next.dither = copy.dither;
        if (overflow(next))
          throw Error('Adjust text fit before applying this layout to ' + p.sku + '.');
        if (render(next) !== render(original)) {
          doc.scenes[id] = next;
          delete doc.approved[id];
        }
      }
    });
  });
}
function overflow(s) {
  return render(s).includes('data-overflow="true"');
}
function syncProduct(old, p, changes = []) {
  let affected = 0;
  for (const l of langs)
    for (const z of Object.keys(SIZES)) {
      if (!variantChanged(old,p,l)) continue;
      const id = key(p, l, z), next = make(p,l,z);
      affected++;
      changes.push(id);
      delete doc.approved[id];
      if (doc.scenes[id]) {
        const s = copyScene(doc.scenes[id]);
        doc.scenes[id] = s;
        for (const a of s.layers) {
          if (['title', 'price', 'cta'].includes(a.id))
            a.text = next.layers.find((b) => b.id === a.id).text;
        }
        Object.assign(s, { price: next.price, cta: next.cta, name: next.name });
        render(s);
      } else render(next);
    }
  return affected;
}
// Only the original lettering belongs to the set. Copied boards and new text
// layers stay independent. Respect manual artboard titles and layer locks.
function renameRestaurant(value) {
  const kit = row().restaurantKit;
  if (!kit) return;
  edit(() => {
    const name = value.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 20) throw Error('Enter a name of up to 20 characters.');
    for (const p of doc.boards) {
      if (p.restaurantKit !== kit) continue;
      const id = key(p, p.lang, p.size);
      const scene = doc.scenes[id];
      const text = scene.layers.find((l) => l.kind === 'text' && l.id === 'restaurant-name');
      if (!text || text.text === name) continue;
      if (text.locked)
        throw Error('Unlock the name on ' + p.name_en + ' before renaming this set.');
      const prefix = text.text + ' · ';
      if (p.name_en.startsWith(prefix))
        p.name_en = p.name_ms = name + p.name_en.slice(text.text.length);
      text.text = name;
      scene.name = name;
      render(scene);
      delete doc.approved[id];
    }
  });
}
function layerPanel(l, s) {
  const kitName = l.id === 'restaurant-name' && row().restaurantKit;
  const type = ['text', 'button'].includes(l.kind),
    linked = ['title', 'price', 'cta'].includes(l.id);
  const idx = s.layers.indexOf(l);
  let fields =
    '<div class="group layerProps"><div class="row"><h3 class="ellipsis">' +
    esc(label(l)) +
    '</h3>' +
    button('done', 'Done', '', '') +
    '</div>';
  if (type) {
    fields +=
      '<label>' +
      (kitName ? RestaurantKit.nameLabel(s.template) : linked ? 'Linked product field' : 'Text') +
      '<textarea id="copyText" rows="2" maxlength="240">' +
      esc(l.id === 'price' ? s.price : l.text) +
      '</textarea></label>';
    if (kitName)
      fields +=
        '<p class="sub linkedHint">' +
        icon('link') +
        'Updates the name across this set.</p>';
    fields += typeUI(l);
    if (linked)
      fields +=
        '<p class="sub linkedHint">' +
        icon('link') +
        (l.id === 'price'
          ? 'Price changes all 6 versions.'
          : 'Text changes all 3 sizes in ' + (lang === 'en' ? 'English.' : 'Bahasa Melayu.')) +
        '</p>';
  }
  if (l.kind === 'art')
    fields += opts(
      'artKind',
      'Illustration',
      [
        ['cup', 'Hot coffee'],
        ['cold', 'Iced drink'],
        ['fruit', 'Fruit drink'],
        ['bake', 'Toast'],
        ['cake', 'Cake'],
        ['cookie', 'Cookie'],
        ['pie', 'Pastry pie'],
        ['pastry', 'Croissant'],
        ['bao', 'Bao mascot'],
        ['kopi', 'Kopi mascot'],
        ['toast', 'Toast mascot'],
        ['breakfast', 'Kopi and kaya toast'],
        ['carton', 'Takeaway box'],
      ],
      l.text,
    );
  if (!['image', 'vector'].includes(l.kind))
    fields += color('fill', l.kind === 'button' ? 'Button colour' : 'Colour', l.fill);
  fields += extraUI(l);
  fields +=
    '</div><div class="group"><h3>Position & size</h3><div class="grid">' +
    ['x', 'y', 'w', 'h']
      .map((k, i) => field('dim' + k, ['X', 'Y', 'Width', 'Height'][i], Math.round(l[k]), 'number'))
      .join('') +
    '</div><p class="alert" id="warning" hidden>Check text fit and frame bounds.</p></div>';
  fields +=
    '<div class="group"><div class="grid">' +
    button('forward', 'Forward', 'up') +
    button('back', 'Back', 'down') +
    button('duplicate', 'Duplicate', 'copy') +
    button('hide', l.hidden ? 'Show' : 'Hide', 'eye') +
    '</div>' +
    '<div class="grid">' +
    button('protect', 'Lock', 'lock') +
    button('delete', 'Delete', 'trash', 'border danger') +
    '</div>' +
    '</div>';
  const previous = $('panel').dataset.selected === l.id && $('done') ? $('panel').scrollTop : 0;
  $('panel').innerHTML = fields;
  wireExtra(l);
  $('panel').dataset.selected = l.id;
  $('panel').scrollTop = previous;
  act('done', () => {
    pick();
    draw();
  });
  if (type) {
    const copyInput = $('copyText');
    if (kitName) copyInput.maxLength = 20;
    // Render a draft while typing. Blur or Cmd/Ctrl+Enter commits one undo step.
    copyInput.oninput = () => {
      const draft = design();
      const text = l.id === 'price' ? 'RM ' + copyInput.value : copyInput.value;
      try {
        draw({ ...draft, layers: draft.layers.map((a) => (a.id === l.id ? { ...a, text } : a)) });
      } catch {
        draw();
      }
    };
    copyInput.onkeydown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        copyInput.blur();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        copyInput.value = l.id === 'price' ? design().price : layer().text;
        copyInput.blur();
        draw();
      }
    };
    on('copyText', (v) => {
      if (kitName) return renameRestaurant(v);
      if (!linked) {
        changeLayer((a) => (a.text = v), 'field');
        if ($('copyText')) $('panel').querySelector('h3').textContent = label(layer());
        return;
      }
      const p = row(),
        k = l.id === 'price' ? 'price_myr' : (l.id === 'title' ? 'name_' : 'cta_') + lang;
      if (k === 'price_myr' && /^\d{1,6}(\.\d{1,2})?$/.test(v)) v = Number(v).toFixed(2);
      changeProduct({ ...p, [k]: v }, 'all');
    });
    wireType(l);
  }
  if ($('artKind')) on('artKind', (v) => changeLayer((a) => (a.text = v)));
  if ($('fill')) on('fill', (v) => changeLayer((a) => (a.fill = v)));
  for (const k of ['x', 'y', 'w', 'h'])
    on('dim' + k, (v) =>
      changeLayer((a) => {
        a[k] = ['w', 'h'].includes(k) ? Math.max(1, +v) : +v;
        delete a.cover;
      }, 'field'),
    );
  $('forward').disabled = idx === s.layers.length - 1;
  $('back').disabled = idx === 0;
  for (const [id, delta] of [
    ['forward', 1],
    ['back', -1],
  ])
    act(id, () =>
      changeLayer((a, x) => {
        x.layers.splice(idx, 1);
        x.layers.splice(idx + delta, 0, a);
      }),
    );
  act('hide', () => changeLayer((a) => (a.hidden = !a.hidden)));
  act('duplicate', () =>
    changeLayer((a, x) => {
      selected = uid();
      x.layers.push({ ...a, id: selected, x: a.x + 16, y: a.y + 16 });
    }),
  );
  act('protect', lockCurrent);
  act('delete', removeLayer);
}
function removeLayer() {
  if (selected)
    changeLayer((_, x) => {
      x.layers = x.layers.filter((l) => !selection.has(l.id));
      selected = '';
      selection.clear();
    });
}
function uid() {
  return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function insert(kind, src = '', aspect = 1, font = 'poster', photoId = '', point) {
  tool('select');
  let w = kind === 'text' ? 700 : kind === 'image' ? 660 : 340,
    h = kind === 'text' ? 155 : kind === 'image' ? Math.min(750, w / aspect) : 300;
  if (kind === 'image') w = h * aspect;
  changeLayer((_, s) => {
    selected = uid();
    tab = 'design';
    s.layers.push({
      kind,
      id: selected,
      ...dropLocation(w, h, point),
      w,
      h,
      text: kind === 'text' ? 'Your text' : src,
      px: 102,
      font: font || 'poster',
      photoId: photoId || undefined,
      align: 'center',
      fill: kind === 'text' ? '#271913' : s.accent,
      hidden: false,
    });
  });
  if (kind === 'text' && layer()?.kind === 'text') {
    side();
    beginInline(selected);
  }
}
function validate(d) {
  if (
    !d ||
    !d.scenes ||
    !d.approved ||
    [d.approved, d.layout, d.guides].some(
      (v) => v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v)),
    ) ||
    d.version !== 1 ||
    typeof d.name !== 'string' ||
    !Array.isArray(d.products) ||
    !d.products.length ||
    d.products.length > 1000 ||
    typeof d.scenes !== 'object' ||
    Array.isArray(d.scenes) ||
    typeof d.approved !== 'object'
  )
    throw Error('Invalid project.');
  const ids = new Set(),
    valid = new Set();
  for (const p of d.products) {
    if (p.independent) throw Error('Invalid product.');
    make(p, 'en', 'square');
    const id = p.sku.toLowerCase();
    if (ids.has(id)) throw Error('Duplicate code.');
    ids.add(id);
    for (const l of langs) for (const z of Object.keys(SIZES)) valid.add(key(p, l, z));
  }
  if (d.boards !== undefined && (!Array.isArray(d.boards) || d.boards.length > 1000))
    throw Error('Invalid artboards.');
  for (const p of d.boards || []) {
    const id = key(p, p.lang, p.size);
    if (
      p.independent !== true ||
      !langs.includes(p.lang) ||
      !Object.hasOwn(SIZES, p.size) ||
      !d.scenes[id] ||
      ids.has(p.sku.toLowerCase())
    )
      throw Error('Invalid artboard.');
    make(p, p.lang, p.size);
    ids.add(p.sku.toLowerCase());
    valid.add(id);
  }
  for (const [id, pos] of Object.entries(d.layout || {})) {
    if (!valid.has(id) || ![pos.x, pos.y].every((v) => Number.isFinite(v) && Math.abs(v) < 1e10))
      throw Error('Invalid artboard position.');
  }
  for (const [id, lines] of Object.entries(d.guides || {})) {
    if (
      !valid.has(id) ||
      ![lines.x, lines.y].every((a) => Array.isArray(a) && a.length <= 1000 && a.every(Number.isFinite))
    )
      throw Error('Invalid guides.');
  }
  for (const [id, s] of Object.entries(d.scenes)) {
    if (!valid.has(id) || id !== key(s, s.lang, s.size)) throw Error('Invalid design key.');
    for (const l of s.layers)
      if (
        l.original != null &&
        (typeof l.original !== 'string' || !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(l.original))
      )
        throw Error('Invalid original image.');
    render(s);
  }
  if (
    d.csvChanges !== undefined &&
    (!Array.isArray(d.csvChanges) || d.csvChanges.some((k) => !valid.has(k)))
  )
    throw Error('Invalid changes.');
  if (Object.keys(d.approved).some((k) => !valid.has(k))) throw Error('Invalid approvals.');
  validateBrandKit(d);
  validateComponents(d);
  return d;
}
function loadProject(d, historyRef = null, recoveredName = '') {
  let initial;
  if (d.layers) {
    render(d);
    const p = {
      sku: d.sku,
      price_myr: d.price,
      name_en: d.name,
      name_ms: d.name,
      cta_en: d.cta,
      cta_ms: d.cta,
    };
    initial = key(p, d.lang, d.size);
    const wrapper = fresh([p]);
    if (recoveredName) wrapper.name = recoveredName.slice(0, 64);
    wrapper.scenes[initial] = d;
    wrapper.focus = initial;
    d = wrapper;
  }
  const next = validate(d);
  edit(() => {
    doc = next;
    versionRecall(historyRef);
    restoreFocus();
    tab = 'design';
    selected = '';
    $('search').value = '';
    side();
  });
  if (!$('modal').open) paint();
}
function restoreFocus(id = doc.focus) {
  sku = doc.products[0].sku;
  cam.auto = true;
  indexBoards();
  const b = boardMap.get(id);
  if (b) {
    sku = b.p.sku;
    lang = b.lang;
    size = b.size;
  }
}
function serializeProject() {
  return JSON.stringify({ ...doc, focus: key() });
}
function importProducts(products) {
  // Row inserts, deletes and reordering need a structural edit and full validation.
  if (products.length === doc.products.length && products.every((p,i) => p.sku === doc.products[i].sku)) {
    const count = updateCampaign(products, 'csv');
    if (count !== undefined && !$('modal').open)
      toast(count + ' designs updated · ' + (products.length * 6 - count) + ' unchanged');
    return;
  }
  let changed = 0;
  const changes = [];
  edit(() => {
    const ids = new Set(products.map((p) => p.sku)),
      existing = new Map(doc.products.map((p) => [p.sku, p]));
    for (const p of products) {
      if (existing.has(p.sku)) changed += syncProduct(existing.get(p.sku), p, changes);
      else {
        for (const l of langs)
          for (const z of Object.keys(SIZES)) {
            render(make(p, l, z));
            changes.push(key(p, l, z));
          }
        changed += 6;
      }
    }
    for (const p of doc.boards || []) {
      if (products.some((item) => item.sku.toLowerCase() === p.sku.toLowerCase()))
        throw Error('Change the product code that matches an artboard.');
      ids.add(p.sku);
    }
    for (const map of [doc.scenes, doc.approved, doc.layout || {}, doc.guides || {}])
      for (const k of Object.keys(map))
        if (!ids.has(k.split('-').slice(0, -2).join('-'))) delete map[k];
    doc.products = products;
    doc.csvChanges = changes;
    if (!ids.has(sku)) sku = products[0].sku;
    $('search').value = '';
    selected = '';
    tab = 'design';
  });
  if (!$('modal').open)
    toast(changed + ' designs updated · ' + (products.length * 6 - changed) + ' unchanged');
}
function fileRead(id, handler) {
  $(id).onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 60 * 1024 * 1024)
        throw Error('This file is over 60 MB. Reduce its size and try again.');
      await handler(file);
    } catch (e) {
      error(e);
    }
  };
}
function projectMenu() {
  dialog(
    'Project',
    field('name', 'Project name', doc.name) +
      button('rename', 'Rename project', 'check') +
      button('new', 'New blank project', 'plus') +
      button('read', 'Open .lukis or scene JSON', 'file') +
      button('reviewChanges', 'Review changes', 'pages') +
      button('projectVersions', 'Design Git', 'historyTree') +
      button('projectRecovery', 'Recover PNG or SVG', 'reset') +
      button('saveAs', 'Save project', 'save') +
      (rescueDraft === null ? '' : button('rescueFile', 'Download unreadable draft', 'download')) +
      button('source', 'Download product CSV', 'download') +
      button('sample', 'Restore café example', 'reset'),
  );
  if (rescueDraft !== null) act('rescueFile', () => {
    download('Lukis-unreadable.lukis', rescueDraft, 'application/json');
    if (!pauseAutosave) return;
    dialog(
      'Autosave paused',
      '<p>Check your downloaded draft before replacing the unreadable copy in this browser. You can also keep saving separate project files.</p>' +
      button('resumeSave', 'Replace with current project', 'save') +
      button('stayPaused', 'Keep paused', 'close'),
    );
    act('stayPaused', closeDialog);
    act('resumeSave', async () => {
      pauseAutosave = false;
      if (!(await save())) pauseAutosave = true;
      closeDialog();
    });
  });
  act('projectVersions', () => versionMenu());
  act('projectRecovery', () => {closeDialog(); $('recoverInput').click();});
  act('rename', () => {
    const v = $('name').value.trim();
    if (v) edit(() => (doc.name = v.slice(0, 64)));
    closeDialog();
  });
  act('new', () => {
    closeDialog();
    const d = fresh([
      {
        sku: 'P01',
        name_en: 'Untitled',
        name_ms: 'Tanpa tajuk',
        price_myr: '0.00',
        cta_en: 'Order now',
        cta_ms: 'Pesan sekarang',
      },
    ]);
    d.name = 'Untitled';
    for (const l of langs)
      for (const z of Object.keys(SIZES)) {
        const p = d.products[0],
          s = make(p, l, z);
        s.layers = [];
        s.bg = '#FFFFFF';
        d.scenes[key(p, l, z)] = s;
      }
    loadProject(d);
  });
  act('reviewChanges', () => {
    closeDialog();
    $('reviewFile').click();
  });
  act('read', () => {
    closeDialog();
    $('open').click();
  });
  act('saveAs', () => {
    closeDialog();
    $('save').click();
  });
  act('source', () => {
    const cols = ['sku', 'name_en', 'name_ms', 'price_myr', 'cta_en', 'cta_ms'];
    const quote = (x) => '"' + x.replaceAll('"', '""') + '"';
    download(
      'products.csv',
      [cols.join(','), ...doc.products.map((p) => cols.map((k) => quote(p[k])).join(','))].join('\r\n'),
      'text/csv',
    );
    closeDialog();
  });
  act('sample', () => {
    closeDialog();
    loadProject(fresh(call({ op: 'csv', input: sample })));
  });
}
function addProduct() {
  dialog(
    'Add product',
    field('newCode', 'Product code', 'P' + String(doc.products.length + 1).padStart(2, '0')) +
      field('newEn', 'English name', '') +
      field('newMs', 'Malay name', '') +
      field('newPrice', 'Price (RM)', '0.00') +
      button('create', 'Create six designs', 'plus', 'primary'),
  );
  act('create', () => {
    const p = {
      sku: $('newCode').value.trim(),
      name_en: $('newEn').value.trim(),
      name_ms: $('newMs').value.trim(),
      price_myr: $('newPrice').value.trim(),
      cta_en: 'Order now',
      cta_ms: 'Pesan sekarang',
    };
    closeDialog();
    edit(() => {
      const d = validate({ ...doc, products: [...doc.products, p] });
      doc = d;
      sku = p.sku;
      selected = '';
      tab = 'design';
      $('search').value = '';
      side();
    });
    $('products').querySelector('.current')?.scrollIntoView({ block: 'nearest' });
  });
}
// Stored ZIP with UTF-8 filenames. Names are limited to unique, sanitised file stems with a known extension.
const table = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n >>> 0;
});
function zip(files) {
  let offset = 0;
  const chunks = [],
    central = [];
  const u16 = (n) => [n & 255, (n >>> 8) & 255],
    u32 = (n) => [...u16(n), ...u16(n >>> 16)];
  for (const [name, bytes] of files) {
    const path = enc.encode(name);
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    const common = [
      ...u16(20),
      ...u16(0x800),
      0,
      0,
      0,
      0,
      33,
      0,
      ...u32(~crc),
      ...u32(bytes.length),
      ...u32(bytes.length),
      ...u16(path.length),
      0,
      0,
    ];
    const head = new Uint8Array([80, 75, 3, 4, ...common, ...path]);
    chunks.push(head, bytes);
    central.push(
      new Uint8Array([
        80,
        75,
        1,
        2,
        20,
        0,
        ...common,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        ...u32(offset),
        ...path,
      ]),
    );
    offset += head.length + bytes.length;
  }
  const len = central.reduce((n, b) => n + b.length, 0);
  return new Blob(
    [
      ...chunks,
      ...central,
      new Uint8Array([
        80,
        75,
        5,
        6,
        0,
        0,
        0,
        0,
        ...u16(files.length),
        ...u16(files.length),
        ...u32(len),
        ...u32(offset),
        0,
        0,
      ]),
    ],
    { type: 'application/zip' },
  );
}
// Keep startup responsive without a callback for every byte of the embedded engine.
async function decodeWasm(data) {
  let bytes;
  if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(data);
  else {
    const raw = atob(data);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  }
  if (bytes[0] !== 31 || bytes[1] !== 139) return bytes;
  if (typeof DecompressionStream === 'undefined')
    throw Error('Update your browser or use the uncompressed Lukis build.');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
async function start() {
  const binary = await decodeWasm(wasm64);
  const compiled = await WebAssembly.instantiate(binary, {});
  wasm = compiled.instance.exports;
  wasmModule = compiled.module;
  doc = fresh(call({ op: 'csv', input: sample }));
  try {
    rescueDraft = localStorage.getItem(rescueKey);
  } catch {}
  let raw = null, unreadable = false;
  try {
    raw = await readAutosave();
    if (raw !== null) {
      doc = validate(JSON.parse(raw));
      setProjectChars(raw.length);
    }
  } catch {
    if (raw !== null) {
      unreadable = true;
      // Do not displace an earlier backup. If space runs out, the existing
      // autosave stays in place until a separate copy has been made.
      pauseAutosave = true;
      try {
        if (rescueDraft === null || rescueDraft === raw) {
          localStorage.setItem(rescueKey, raw);
          pauseAutosave = false;
        }
      } catch {}
      rescueDraft = raw;
      toast('Could not read your autosave. Download its original data from Project.');
    }
  }
  let last;
  try {
    last = localStorage.getItem('lukis.v3.focus');
  } catch {}
  versionBoot();
  if (unreadable) {
    versionRecall();
    versionStarting = false;
    last = null;
  }
  restoreFocus(last || doc.focus);
  setupProduction();
  act('undo', () => historyStep(undo, redo));
  act('redo', () => historyStep(redo, undo));
  act('close', closeDialog);
  act('save', () =>
    download(
      doc.name.replace(/[^a-z0-9 _-]/gi, '_') + '.lukis',
      serializeProject(),
      'application/json',
    ),
  );
  act('project', projectMenu);
  act('export', exportMenu);
  act('newProduct', addProduct);
  act('import', () => {
    side();
    $('csv').click();
  });
  $('search').oninput = productList;
  act('tabDesign', () => {
    if (tab === 'layers') {
      tab = 'design';
      panel();
    } else pick();
  });
  const layers = () => {
    tab = 'layers';
    panel();
    side('right');
  };
  act('tabLayers', layers);
  act('showLayers', layers);
  act('openLeft', () => side('left'));
  act('closeProducts', foldLibrary);
  act('openRight', () => side('right'));
  act('closeRight', () => side());
  act('shade', () => side());
  act('select', () => {
    tool('select');
    pick();
  });
  for (const k of ['text', 'rect', 'ellipse']) act(k, () => insert(k));
  act('photo', () => $('image').click());
  $('image').onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    importArtwork(files);
  };
  fileRead('reviewFile', (f) => readProjectFile(f, true));
  fileRead('open', (f) => readProjectFile(f));
  fileRead('csv', async (f) => {
    const p = call({ op: 'csv', input: await f.text() });
    const removed = doc.products.filter((x) => !p.some((y) => y.sku === x.sku)).length;
    if (!removed) return importProducts(p);
    dialog(
      'Replace product list?',
      '<p>' +
        removed +
        ' products and their edits are absent from this CSV. Importing will remove them from the current project. Save a copy first to keep them.</p>' +
        button('confirm', 'Import ' + p.length + ' products', 'upload', 'primary') +
        button('cancel', 'Cancel'),
    );
    act('confirm', () => {
      closeDialog();
      importProducts(p);
    });
    act('cancel', closeDialog);
  });
  initCamera();
  act('touchHelp', help);
  setupDropdowns();
  document.addEventListener('keydown', shortcuts);
  view.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (draggedAsset) e.dataTransfer.dropEffect = 'copy';
  });
  view.addEventListener('drop', async (e) => {
    e.preventDefault();
    if (draggedAsset) {
      const add = draggedAsset,
        r = holder.getBoundingClientRect();
      finishDrop();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        return toast('Drop onto the active design.');
      add({ x: (e.clientX - r.left) / cam.z, y: (e.clientY - r.top) / cam.z });
      return;
    }
    const files = Array.from(e.dataTransfer.files);
    if (files.some(f => /\.lukis-changes$/i.test(f.name))) {
      if (files.length !== 1) return error('Drop one client proposal at a time.');
      try { await readClientProposal(files[0]); } catch(e) { error(e); }
      return;
    }
    if (files.some((f) => /\.(lukis|json)$/i.test(f.name))) {
      if (files.length !== 1) return error('Drop one project or scene file by itself.');
      const [f] = files;
      try {
        if (f.size > 60 * 1024 * 1024) throw Error('Choose a file under 60 MB.');
        await readProjectFile(f, /\.lukis$/i.test(f.name));
      } catch (err) {
        error(err);
      }
      return;
    }
    const r = holder.getBoundingClientRect();
    const point = e.clientX >= r.left && e.clientX <= r.right &&
      e.clientY >= r.top && e.clientY <= r.bottom
      ? { x: (e.clientX - r.left) / cam.z, y: (e.clientY - r.top) / cam.z }
      : undefined;
    await importArtwork(files, point);
  });
  new ResizeObserver(() => {
    // setFold has already fitted the desk to its final size for this slide.
    if (!main.classList.contains('shifting')) fit();
  }).observe($('viewport'));
  setupShell();
  paint();
  appRail();
  save();
  if (!unreadable && typeof launch === 'function') await launch();
  $('boot').remove();
}

// The manifest contains search metadata only. Decompress each collection on first use.
const collectionStyles = ['Minimal', 'Hand-drawn', 'Flat', 'Outline', 'Retro', '3D'];
const collectionTypes = ['Malaysia', 'Graphics', 'Stickers', 'Icons', 'Events', 'Backgrounds', 'Photos'];
const collectionState = {
  page: 'Browse', style: 'All', detail: false, pack: null, similar: null,
  sets: null, byId: new Map(), all: [], observer: null,
};
const keywordGroups = [
  'birthday hari-jadi hari-lahir kek-birthday', 'wedding kenduri nikah perkahwinan kahwin pengantin',
  'delivery penghantaran hantar courier kurier', 'commerce perniagaan business niaga',
  'discount diskaun sale promosi promotion promo jualan murah', 'shopping beli belanja',
  'food makanan makan', 'drink drinks minuman minum', 'rice nasi', 'soup sup', 'tea teh',
  'coffee kopi latte espresso', 'cafe kafe kopitiam', 'menu hidangan restaurant restoran',
  'cat kucing kitty kitten', 'dog anjing puppy', 'rabbit arnab', 'fish ikan',
  'bird burung', 'chicken ayam', 'beef daging', 'duck itik', 'horse kuda', 'tiger harimau',
  'cow lembu', 'animal haiwan binatang', 'butterfly rama-rama kupu-kupu', 'bee lebah',
  'milk susu', 'bread roti', 'cake kek', 'egg telur', 'fruit buah', 'sugar gula',
  'flower bunga floral', 'leaf daun', 'plant tumbuhan', 'tree pokok', 'nature alam',
  'mountain gunung bukit', 'beach pantai', 'water air', 'sea laut', 'fire api',
  'sun matahari', 'moon bulan', 'earth bumi', 'cloud awan', 'rain hujan', 'weather cuaca',
  'family keluarga', 'child anak kanak-kanak', 'boy budak', 'school sekolah pendidikan education',
  'man lelaki', 'woman perempuan wanita', 'person people orang manusia', 'teacher cikgu guru',
  'house rumah home', 'shop kedai store', 'market pasar', 'money wang duit cash',
  'car kereta', 'bicycle basikal bike', 'motorcycle motor motosikal', 'train keretapi',
  'airplane plane flight kapal-terbang', 'map peta', 'place tempat location lokasi',
  'travel pelancongan', 'city bandar', 'office pejabat', 'work kerja job', 'price harga',
  'computer komputer laptop', 'phone telefon mobile smartphone', 'camera kamera photo gambar foto',
  'clock time masa jam waktu', 'book buku', 'pencil pensel', 'paper kertas',
  'music muzik lagu', 'headphones fon-kepala', 'microphone mikrofon', 'event acara majlis',
  'gift hadiah present', 'heart hati love cinta', 'light lamp lampu', 'festival perayaan festive',
  'eid raya aidilfitri', 'ramadan ramadhan puasa', 'mosque masjid', 'lantern tanglung pelita',
  'independence merdeka kemerdekaan', 'christmas krismas', 'diwali deepavali',
  'arrow arrows panah anak-panah', 'frame frames bingkai', 'label labels pelekat', 'star stars bintang',
  'line lines garis garisan', 'shape shapes bentuk', 'circle bulat bulatan', 'square petak kotak',
  'pattern corak patterns', 'background latar backgrounds', 'icons icon ikon', 'sticker stickers emoji',
  'smile senyum happy gembira', 'sport sports sukan', 'health kesihatan medical hospital',
  'green hijau', 'red merah', 'yellow kuning', 'blue biru', 'pink merah-jambu',
];
const assetAliases = new Map();
for (const group of keywordGroups) {
  const keys = group.split(' ').map((key) => key.replaceAll('-', ' '));
  for (const key of keys) assetAliases.set(key, keys);
}
const assetWords = (value) => searchText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function readAssetList(key) {
  try {
    const ids = JSON.parse(localStorage.getItem('lukis.elements.' + key) || '[]');
    if (Array.isArray(ids)) return ids.filter((id) => typeof id === 'string');
  } catch { /* Local storage can be disabled for files. */ }
  return [];
}
const favourites = readAssetList('saved');
const recentAssets = readAssetList('recent');
function rememberAsset(key, list, id, remove = false) {
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1);
  if (!remove) list.unshift(id);
  if (key === 'recent') list.splice(40);
  try { localStorage.setItem('lukis.elements.' + key, JSON.stringify(list)); }
  catch { toast('This list is only available in this window.'); }
}

function registerCollection(pack) {
  collectionState.sets.push(pack);
  pack.subject = assetWords(pack.name);
  for (const item of pack.items) {
    item.pack = pack;
    item.category = pack.category;
    item.style ||= pack.style;
    item.subject = assetWords(item.name);
    item.terms = ' ' + assetWords(item.tags || '') + ' ';
    if (item.id === 'checkerboard') item.terms += 'chess ';
    if (item.id === 'chevrons' || item.id.includes('arrow')) item.terms += 'anak panah ';
    item.context = ' ' + assetWords([pack.name, pack.tags, pack.category, item.style].join(' ')) + ' ';
    collectionState.byId.set(item.id, item);
    collectionState.all.push(item);
  }
}

function ensureCatalogue() {
  if (collectionState.sets) return;
  collectionState.sets = [];
  const groups = {
    shapes: ['Graphics', 'Minimal'], flavours: ['Malaysia', 'Retro'],
    garden: ['Stickers', 'Flat'], labels: ['Graphics', 'Minimal'],
    marks: ['Graphics', 'Hand-drawn'], studio: ['Stickers', 'Retro'],
    patterns: ['Backgrounds', 'Minimal'], cafe: ['Stickers', 'Retro'],
  };
  for (const group of elementGroups) {
    group.items ??= ELEMENTS[group.id];
    const [category, style] = groups[group.id];
    registerCollection({ ...group, category, style, name: group.title, native: true,
      author: 'Lukis', license: 'AGPL-3.0-only' });
  }
  registerCollection({
    id: 'core-icons', native: true, name: 'Phosphor essentials', category: 'Icons',
    style: 'Outline', author: 'Phosphor Icons', license: 'MIT',
    items: Object.entries(ICON_NAMES).map(([name, tag]) => ({
      id: 'core-' + name, name: cap(name.replaceAll('-', ' ')), symbol: name, tags: tag,
    })),
  });
  registerCollection({
    id: 'core-photos', native: true, name: 'Photography', category: 'Photos',
    author: 'Various photographers', license: 'CC0-1.0', style: 'Photo',
    items: PHOTOS.map((photo) => ({
      id: 'photo-' + photo.id, photo, name: photo.name, tags: photo.tags + ' ' + photo.author,
    })),
  });
  for (const pack of JSON.parse($('pack-index')?.textContent || '[]')) registerCollection(pack);
  restoreCommunityPacks();
}

async function openCollection(pack) {
  if (pack.native || pack.community || pack.items[0].body) return;
  if (!pack.loading) {
    pack.loading = (async () => {
      const block = $('pack-' + pack.id);
      const bytes = await decodeWasm(block.textContent);
      const paths = JSON.parse(dec.decode(bytes));
      if (paths.length !== pack.items.length) throw Error('Incomplete collection. Reopen the editor.');
      pack.items.forEach((item, i) => { item.body = paths[i]; });
      block.remove();
    })().finally(() => { pack.loading = null; });
  }
  await pack.loading;
}

function assetPreview(item) {
  if (item.photo) return item.photo.preview;
  if (item.symbol) {
    return thumbSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="#322D42">' +
      SYMBOLS[item.symbol + '-regular'] + '</svg>');
  }
  if (item.svg) return thumbSvg(item.svg);
  return elementPreview(item);
}

async function loadAssetImage(img, item) {
  try {
    if (!item.pack.native && !item.body && !item.svg) await openCollection(item.pack);
    img.src = assetPreview(item);
  } catch (e) {
    img.alt = 'Preview unavailable';
    img.title = e.message;
  }
}

async function insertAsset(item, point) {
  const target = key(), project = doc;
  try {
    if (!item.pack.native && !item.body && !item.svg) await openCollection(item.pack);
    if (doc !== project || key() !== target) return;
    const before = design().layers.length;
    if (item.photo) await placePhoto(item.photo, point);
    else if (item.symbol) element('icon', item.symbol + '-regular', point);
    else placeElement(item, point);
    if (doc === project && key() === target && design().layers.length > before)
      rememberAsset('recent', recentAssets, item.id);
  } catch (e) { error(e); }
}

function assetSearch(value, candidates = collectionState.all, limit) {
  const query = assetWords(value);
  if (!query) return candidates;
  const words = [...new Set(query.split(' '))];
  const phrases = assetAliases.get(query);
  const lookups = (phrases ? [query] : words).map((word) =>
    (assetAliases.get(word) || [word]).map((term) => ' ' + term + ' '));
  const scores = [];
  for (const item of candidates) {
    const name = ' ' + item.subject + ' ';
    let score = item.subject === query ? 300 : name.includes(' ' + query + ' ') ? 120 : 0;
    if (item.pack.subject === query) score += 100;
    else if (item.pack.subject.startsWith(query + ' ')) score += 65;
    for (const terms of lookups) {
      let best = 0;
      for (const term of terms) {
        const direct = term === ' ' + query + ' ';
        const weight = name.includes(term) ? (direct ? 100 : 75)
          : item.terms.includes(term) ? (direct ? 55 : 38)
          : item.context.includes(term) ? 15
          : term.length >= 6 && (name.includes(term.trimEnd()) || item.terms.includes(term.trimEnd())) ? 8 : 0;
        best = Math.max(best, weight);
      }
      if (!best) { score = 0; break; }
      score += best;
    }
    if (score) scores.push({ item, score });
  }
  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, limit).map((s) => s.item);
}

function relatedAssets(seed) {
  const words = new Set((seed.subject + ' ' + seed.terms).split(' ').filter((w) => w.length > 2));
  return collectionState.all.filter((item) => item !== seed && (item.pack === seed.pack ||
    item.category === seed.category || item.style === seed.style)).map((item) => {
    let score = (item.pack === seed.pack ? 30 : 0) + (item.style === seed.style ? 8 : 0);
    for (const word of item.subject.split(' ')) if (words.has(word)) score += 15;
    for (const word of item.terms.split(' ')) if (words.has(word)) score += 2;
    return { item, score };
  }).filter((s) => s.score > 8).sort((a, b) => b.score - a.score).slice(0, 72).map((s) => s.item);
}

function changeCollectionPage(page, pack = null, similar = null, category = 'All') {
  Object.assign(collectionState, { page, pack, similar, detail: false, style: 'All' });
  q = $('query').value = '';
  filterBy = category;
  elementOptions($('options'));
  tiles();
}

function elementOptions(options) {
  ensureCatalogue();
  const state = collectionState;
  const pages = ['Browse', 'Saved', 'Recent', 'Packs'];
  const head = $('catalog').querySelector('.sideHead h2');
  head.textContent = 'Elements';
  const count = document.createElement('span');
  count.className = 'assetTotal';
  count.textContent = state.all.length.toLocaleString('en');
  head.append(count);
  $('query').placeholder = 'Search all elements';
  const categories = collectionTypes.filter((c) => state.all.some((item) => item.category === c));
  const select = (id, label, all, entries, active) =>
    '<select id="' + id + '" aria-label="' + label + '">' +
    [['All', all], ...entries].map(([value, text]) =>
      '<option value="' + esc(value) + '"' + (active === value ? ' selected' : '') +
      '>' + esc(text) + '</option>').join('') + '</select>';
  const focused = state.pack || state.similar;
  options.innerHTML =
    '<div class="assetNav" role="group" aria-label="Library view">' +
    pages.map((page) => '<button data-view="' + page + '" aria-pressed="' +
      (state.page === page && !focused) + '">' + page + '</button>').join('') + '</div>' +
    '<div class="assetFilters">' +
    (focused ? '<button id="clearScope">' + icon('prev') + '<span class="ellipsis">' +
      (state.pack ? esc(state.pack.name) : 'Like ' + esc(state.similar.name)) + '</span></button>' :
      select('elementfilter', 'Collection', 'All types', [
        ...categories.map((c) => [c, c]),
        ...(state.page === 'Packs' ? [] : elementGroups.map((g) => [g.id, g.title])),
      ], filterBy) +
      select('assetStyle', 'Visual style', 'All styles', collectionStyles.map((s) => [s, s]), state.style)) +
    (state.page === 'Packs' ? '' : '<button id="detailMode" title="Inspect and save elements" aria-label="Inspect and save elements" aria-pressed="' +
      state.detail + '">' + icon('info') + '</button>') + '</div>';
  for (const b of options.querySelectorAll('[data-view]')) {
    b.onclick = () => {
      changeCollectionPage(b.dataset.view);
      options.querySelector('[data-view="' + b.dataset.view + '"]').focus({ preventScroll: true });
    };
  }
  if (focused) {
    act('clearScope', () => changeCollectionPage(state.pack ? 'Packs' : 'Browse'));
    $('query').placeholder = 'Search this selection';
  } else {
    on('elementfilter', (v) => { filterBy = v; tiles(); });
    on('assetStyle', (v) => { state.style = v; tiles(); });
  }
  if ($('detailMode')) act('detailMode', () => {
    state.detail = !state.detail;
    $('detailMode').setAttribute('aria-pressed', String(state.detail));
    const offset = $('tiles').scrollTop;
    tiles();
    $('tiles').scrollTop = offset;
  });
}

function catalogueSection(parent, text, action, run) {
  const h = document.createElement('h3');
  h.textContent = text;
  if (run) {
    const b = document.createElement('button');
    b.textContent = action;
    b.setAttribute('aria-label', action + ' · ' + text);
    b.onclick = () => run(b);
    h.append(b);
  }
  parent.append(h);
  return h;
}

function assetDetails(item) {
  const pack = item.pack;
  const saved = favourites.includes(item.id);
  dialog(item.name,
    '<div class="assetDetail"><img id="assetDetailArt" alt=""><div><strong>' +
    esc(pack.name) + '</strong><p>' + esc([item.style, item.photo?.author || pack.author, pack.license].join(' · ')) +
    '</p>' + (pack.source ? '<p class="assetSource">' + esc(pack.source) + '</p>' : '') +
    '</div><div class="assetButtons">' + button('useAsset', 'Add to design', 'plus', 'primary') +
    button('saveAsset', saved ? 'Remove from saved' : 'Save', 'heart', 'border') +
    button('assetSimilar', 'More like this', 'shapes', 'border') +
    button('seePack', 'View collection', 'grid', 'border') + '</div></div>');
  loadAssetImage($('assetDetailArt'), item);
  act('useAsset', () => { closeDialog(); insertAsset(item); });
  act('saveAsset', () => {
    rememberAsset('saved', favourites, item.id, saved);
    closeDialog();
    if (collectionState.page === 'Saved') tiles();
    else for (const cell of $('tiles').querySelectorAll('[data-element]')) {
      if (cell.dataset.element === item.id) cell.parentElement.classList.toggle('isSaved', !saved);
    }
    toast(saved ? 'Removed from saved' : 'Saved to Elements');
  });
  act('seePack', () => { closeDialog(); changeCollectionPage('Browse', pack); });
  act('assetSimilar', () => { closeDialog(); changeCollectionPage('Browse', null, item); });
}

function observeAssetThumb(img, item) {
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.dataset.asset = item.id;
  collectionState.observer.observe(img);
}

function assetCell(list, card, item) {
  const art = !['Icons', 'Graphics', 'Backgrounds'].includes(item.category);
  const b = card(item.name, '<img alt="">',
    (point) => collectionState.detail && !point ? assetDetails(item) : insertAsset(item, point),
    art ? 'element drawing' : 'element');
  const cell = document.createElement('div');
  cell.className = 'assetCell' + (art ? ' art' : '');
  cell.classList.toggle('isSaved', favourites.includes(item.id));
  b.dataset.element = item.id;
  if (item.category === 'Icons') b.setAttribute('aria-label', item.name + ' icon');
  if (!item.kind) b.classList.add('vectorThumb');
  if (item.photo) b.classList.add('assetPhoto');
  b.oncontextmenu = (event) => { event.preventDefault(); assetDetails(item); };
  cell.append(b);
  const info = document.createElement('button');
  info.className = 'assetInfo';
  info.innerHTML = icon('dots');
  info.setAttribute('aria-label', 'Details for ' + item.name);
  info.onclick = () => assetDetails(item);
  cell.append(info);
  list.append(cell);
  observeAssetThumb(b.firstChild, item);
}

function assetMatchesFilter(item) {
  return (filterBy === 'All' || filterBy === item.category || filterBy === item.pack.id) &&
    (collectionState.style === 'All' || item.style === collectionState.style);
}

function packList(list) {
  const bar = document.createElement('div');
  bar.className = 'packTools';
  bar.innerHTML = button('makePack', 'Create pack', 'plus', 'border') +
    button('importPack', 'Import', 'upload', 'border');
  list.append(bar);
  act('makePack', createCommunityPack);
  act('importPack', importCommunityPack);
  const matches = new Set(assetSearch(q, collectionState.all.filter(assetMatchesFilter)).map((i) => i.pack));
  const packs = [...matches].filter((p) => !p.native);
  packs.sort((a, b) => +!!b.community - +!!a.community ||
    collectionTypes.indexOf(a.category) - collectionTypes.indexOf(b.category));
  if (!packs.length) return noAssets(list, 'No matching packs');
  catalogueSection(list, packs.length + ' collections');
  for (const pack of packs) {
    const row = document.createElement('button');
    row.className = 'packRow';
    row.innerHTML = '<div class="packSamples"></div><span class="ellipsis">' + esc(pack.name) +
      '<small>' + pack.items.length + ' · ' + esc(pack.style) + '</small></span>' + icon('next');
    for (const item of pack.items.slice(0, 3)) {
      const img = document.createElement('img');
      row.firstChild.append(img);
      observeAssetThumb(img, item);
    }
    row.onclick = () => changeCollectionPage('Browse', pack);
    list.append(row);
  }
}

function noAssets(list, title, description = 'Try a different word, type or style.') {
  const empty = document.createElement('div');
  empty.className = 'noResults';
  empty.innerHTML = '<h3>' + esc(title) + '</h3><p>' + esc(description) +
    '</p><button id="clearFilters" class="border">' + (q || filterBy !== 'All' ||
      collectionState.style !== 'All' ? 'Clear filters' : 'Browse elements') + '</button>';
  list.append(empty);
  act('clearFilters', () => changeCollectionPage('Browse'));
}

function renderAssetResults(list, card, items, title) {
  if (!items.length) return noAssets(list, 'No results');
  catalogueSection(list, title + ' · ' + items.length);
  const result = document.createElement('div');
  result.className = 'assetGrid results';
  list.append(result);
  let offset = 0;
  const more = document.createElement('button');
  more.className = 'moreAssets border';
  function append() {
    const next = items.slice(offset, offset + 48);
    for (const item of next) assetCell(result, card, item);
    offset += next.length;
    more.textContent = 'Show more · ' + (items.length - offset) + ' left';
    more.hidden = offset === items.length;
  }
  more.onclick = append;
  append();
  list.append(more);
}

function previewGroup(list, card, title, items, limit, open) {
  if (!items.length) return;
  const grid = document.createElement('div');
  grid.className = 'assetGrid';
  const toggle = (btn) => {
    if (open) return open();
    const expanded = btn.getAttribute('aria-expanded') !== 'true';
    btn.textContent = expanded ? 'Show less' : 'See all ' + items.length.toLocaleString('en');
    btn.setAttribute('aria-label', btn.textContent + ' · ' + title);
    btn.setAttribute('aria-expanded', String(expanded));
    if (expanded) for (const item of items.slice(limit)) assetCell(grid, card, item);
    else for (const cell of Array.from(grid.children).slice(limit)) cell.remove();
  };
  const head = catalogueSection(list, title, 'See all ' + items.length.toLocaleString('en'),
    items.length > limit ? toggle : null);
  if (!open && head.lastChild?.tagName === 'BUTTON') head.lastChild.setAttribute('aria-expanded', 'false');
  for (const item of items.slice(0, limit)) assetCell(grid, card, item);
  list.append(grid);
}

function elementTiles(list, card) {
  const state = collectionState;
  // One observer per listing. Removed search results must never receive stale artwork.
  state.observer?.disconnect();
  state.observer = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) if (entry.isIntersecting && entry.target.isConnected) {
      const img = entry.target;
      observer.unobserve(img);
      loadAssetImage(img, state.byId.get(img.dataset.asset));
    }
  }, { root: list, rootMargin: '140px' });
  if (state.detail) {
    const hint = document.createElement('p');
    hint.className = 'assetHint';
    hint.textContent = 'Choose an element to inspect or save it.';
    list.append(hint);
  }
  if (state.page === 'Packs') return packList(list);
  if (state.pack || state.similar || state.page !== 'Browse' || filterBy !== 'All' || state.style !== 'All' || q) {
    let items = state.all;
    let title = 'Results';
    if (state.pack) {
      items = state.pack.items;
      title = state.pack.category;
      if (!state.pack.native) showPackTools(list, state.pack);
    } else if (state.similar) {
      items = relatedAssets(state.similar);
      title = 'Related';
    } else if (state.page !== 'Browse') {
      title = state.page;
      items = (title === 'Recent' ? recentAssets : favourites).map((id) => state.byId.get(id)).filter(Boolean);
      if (!items.length && !q) return noAssets(list,
        title === 'Saved' ? 'No saved elements yet' : 'No recent elements',
        title === 'Saved' ? 'Use the info button to choose an element, then select Save.' :
          'Elements you add to a design will appear here.');
    }
    return renderAssetResults(list, card, assetSearch(q, items.filter(assetMatchesFilter)), title);
  }
  const native = (id) => state.sets.find((p) => p.id === id);
  previewGroup(list, card, 'Shapes', featuredAssets('Shapes', native('shapes').items), 8);
  for (const category of ['Malaysia', 'Stickers', 'Graphics', 'Events', 'Icons', 'Backgrounds', 'Photos']) {
    const items = state.all.filter((item) => item.category === category && item.pack.id !== 'shapes');
    const samples = featuredAssets(category, items);
    const title = { Malaysia: 'Made in Malaysia', Graphics: 'Labels & marks', Events: 'Celebrations' }[category];
    previewGroup(list, card, title || category, samples, ['Graphics','Icons','Backgrounds'].includes(category) ? 8 : 6,
      () => changeCollectionPage('Browse', null, null, category));
  }
}

function featuredAssets(category, items) {
  const highlights = {
    Shapes: ['rect','ellipse','burst','flower','star','heart','arch','diamond'],
    Malaysia: ['my-sate-ayam-food-truck', 'my-kopi-o-cup', 'my-rumah-kampung-hills',
      'my-bunga-raya-sprig', 'nasi-lemak', 'my-beca-transport'],
    Events: ['event-raya-pelita','event-birthday-birthday-cake','event-lunar-tanglung-merah',
      'event-wedding-engagement-ring','event-deepavali-diya','event-ramadan-masjid'],
    Stickers: ['fluent-tiger', 'fluent-ice-cream', 'cassette', 'hibiscus', 'fluent-rocket', 'cup'],
    Graphics: ['price-tag','ribbon','speech-bubble','seal','loop-arrow','scribble','twinkles','flourish'],
    Icons: ['core-heart','core-star','core-coffee','core-cat','core-camera','core-sun','core-flower','core-bicycle'],
  };
  const picks = (highlights[category] || []).map((id) => collectionState.byId.get(id))
    .filter((item) => item && items.includes(item));
  if (!picks.length) {
    for (const pack of new Set(items.map((item) => item.pack))) picks.push(pack.items[0]);
  }
  return [...new Set([...picks, ...items])];
}

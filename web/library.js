const rail = [
  ['templates', 'Templates', 'library'],
  ['elements', 'Elements', 'shapes'],
  ['icons', 'Icons', 'star'],
  ['photos', 'Photos', 'photo'],
  ['type', 'Text', 'text'],
  ['products', 'Products', 'box'],
  ['pages', 'Pages', 'pages'],
];
let section = 'templates',
  filterBy = 'All',
  styleName = 'regular',
  q = '';
const typefaces = [
  ['sans', 'DM Sans'],
  ['serif', 'Playfair Display'],
  ['poster', 'Lilita One'],
  ['condensed', 'Anton'],
  ['mono', 'JetBrains Mono'],
];
const tint = (bg) => {
  const rgb = bg.match(/[a-f0-9]{2}/gi).map((a) => parseInt(a, 16));
  return rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 > 145 ? '#231F29' : '#FFFFFF';
};
function appRail() {
  $('rail').innerHTML =
    rail
      .map(
        ([id, name, ic]) =>
          '<button id="rail-' +
          id +
          '" title="' +
          name +
          '" aria-label="' +
          name +
          '">' +
          icon(ic) +
          '<span>' +
          name +
          '</span></button>',
      )
      .join('') +
    '<button id="launchStudio" aria-haspopup="dialog" title="AI Studio">' +
    icon('studioSpark') + '<span>AI Studio</span></button>' +
    '<div class="spacer"></div>' +
    '<button id="editorThemes" aria-label="Editor themes" aria-haspopup="dialog" title="Editor themes">' +
    icon('swatch') + '<span>Themes</span></button>' +
    button('legal', 'Credits', 'info', '') +
    button('help', 'Help', 'help', '');
  rail.forEach(([id]) => act('rail-' + id, () => {
    // Reopening the same section keeps its scroll, filters and rendered thumbnails.
    if (id === section && main.classList.contains('foldLeft')) setFold('foldLeft', false);
    else showLibrary(id);
  }));
  act('launchStudio', () => studioDialog());
  act('editorThemes', showEditorThemes);
  act('legal', credits);
  act('help', help);
  for (const id of ['legal', 'help']) {
    $(id).ariaLabel = $(id).title = id === 'legal' ? 'Asset credits' : 'Keyboard shortcuts';
  }
  showLibrary('templates');
}
// Use the same artwork in the filters as in the grid.
function libraryGlyph(name, style = 'regular') {
  return '<svg aria-hidden="true" viewBox="0 0 256 256">' + SYMBOLS[name + '-' + style] + '</svg>';
}

function iconFilters(options) {
  const styles = ['regular', 'fill', 'duotone'];
  options.innerHTML =
    '<div class="seg lang" id="iconstyles" role="group" aria-label="Icon style">' +
    styles
      .map((s) =>
        button('i-' + s, libraryGlyph('star', s) + (s === 'regular' ? 'Line' : cap(s)), '', ''),
      )
      .join('') +
    '</div>';
  function syncStyle() {
    for (const s of styles) {
      const b = $('i-' + s);
      b.classList.toggle('active', styleName === s);
      b.setAttribute('aria-pressed', String(styleName === s));
    }
  }
  syncStyle();
  for (const s of styles)
    act('i-' + s, () => {
      if (styleName === s) return;
      styleName = s;
      syncStyle();
      tiles();
    });

  iconCategoryFilter(options);
}

function iconCategoryFilter(options) {
  const categories = ['All', ...new Set(Object.values(ICON_NAMES))];
  options.insertAdjacentHTML('beforeend', `
    <div class="categoryField">
      <div class="row">
        <label for="iconfilter">Category</label>
        <span id="iconCount" role="status"></span>
      </div>
      <select id="iconfilter" role="combobox" aria-expanded="false">
        ${categories.map(k => '<option value="' + esc(k) + '">' +
          (k === 'All' ? 'All categories' : esc(k)) + '</option>').join('')}
      </select>
      <span class="choicePreview" id="iconCategoryValue" aria-hidden="true"></span>
    </div>`);
  const select = $('iconfilter');
  function mark() {
    if (HTMLElement.prototype.showPopover)
      $('iconCategoryValue').innerHTML = optionPreview(select, select.selectedOptions[0]);
  }
  mark();
  on('iconfilter', (value) => {
    filterBy = value;
    mark();
    tiles();
  });
}


function showLibrary(id) {
  setFold('foldLeft', false);
  $('tiles')?.io?.disconnect();
  collectionState.observer?.disconnect();
  Object.assign(collectionState, { page: 'Browse', style: 'All', pack: null, similar: null, detail: false });
  section = id;
  filterBy = 'All';
  q = '';
  for (const [k] of rail) $('rail-' + k).classList.toggle('active', id === k);
  $('productPanel').hidden = id !== 'products';
  $('catalog').hidden = id === 'products';
  if (id === 'products') {
    productList();
    return;
  }
  const title = rail.find((item) => item[0] === id)[1];
  $('catalog').innerHTML =
    '<div class="sideHead"><h2>' +
    title +
    '</h2><button id="closeLib" title="Collapse library" aria-label="Collapse library">' +
    icon('sidebar') +
    '</button></div>' +
    (['templates', 'elements', 'icons', 'photos', 'pages'].includes(id)
      ? '<div class="search">' +
        icon('search') +
        '<input id="query" type="search" placeholder="Search ' +
        id +
        '" aria-label="Search ' +
        id +
        '"></div>'
      : '') +
    '<div id="options"></div><div id="tiles"></div>';
  act('closeLib', foldLibrary);
  if ($('query'))
    $('query').oninput = (e) => {
      q = e.target.value.toLowerCase().trim();
      tiles();
    };
  const options = $('options');
  if (id === 'elements') elementOptions(options);
  if (id === 'icons') iconFilters(options);
  if (id === 'templates') {
    options.innerHTML =
      '<div id="cats">' +
      ['All', ...new Set(TEMPLATES.map((t) => t.category))]
        .map((k) => button('c-' + k, k, '', k === filterBy ? 'active' : ''))
        .join('') +
      '</div>';
    options.querySelectorAll('button').forEach(
      (b) =>
        (b.onclick = () => {
          filterBy = b.textContent;
          options.querySelectorAll('button').forEach((a) => a.classList.toggle('active', a === b));
          tiles();
        }),
    );
  }
  if (id === 'photos') {
    options.innerHTML =
      button('upload', 'Upload images', 'upload', 'border full') +
      '<p class="sub uploadHint">Select or drop multiple SVG, PNG, JPG or WebP files.</p>';
    act('upload', () => $('image').click());
  }
  if (id === 'pages') {
    options.innerHTML = button('createPage', 'Add artboard', 'plus', 'border full');
    act('createPage', () => newBoardDialog());
  }
  tiles();
}
const thumbSvg = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
function tiles() {
  const list = $('tiles');
  if (!list) return;
  list.replaceChildren();
  list.className = section;
  list.scrollTop = 0;
  const match = (text, tag) =>
    text.toLowerCase().includes(q) && (filterBy === 'All' || filterBy === tag);
  function card(title, markup, fn, cls = '') {
    const b = document.createElement('button');
    b.className = cls;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = markup;
    b.onclick = () => fn();
    if (['symbol', 'photoCard', 'face', 'element', 'element drawing'].includes(cls)) {
      b.draggable = true;
      b.ondragstart = (e) => {
        draggedAsset = fn;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', title);
        holder.classList.add('dropping');
      };
      b.ondragend = finishDrop;
    }
    for (const img of b.querySelectorAll('img')) img.draggable = false;
    list.append(b);
    return b;
  }
  function sub(t) {
    const h = document.createElement('h3');
    h.textContent = t;
    list.append(h);
  }
  if (section === 'templates') {
    const ref = make(doc.products[0], 'en', 'portrait');
    for (const t of TEMPLATES) {
      if (!match(t.name + ' ' + t.category, t.category)) continue;
      const scene = t.build(structuredClone(ref));
      const b = card(
        t.name,
        '<img alt="" decoding="async"><span class="ellipsis">' + esc(t.name) + '</span>',
        () => applyTemplate(t),
        'template',
      );
      b.dataset.template = t.id;
      b.firstChild.src = thumbSvg(render(scene));
    }
  } else if (section === 'icons') {
    for (const [k, tag] of Object.entries(ICON_NAMES)) {
      if (!match(k + ' ' + k.replaceAll('-', ' ') + ' ' + tag, tag)) continue;
      const id = k + '-' + styleName;
      card(
        cap(k.replaceAll('-', ' ')),
        libraryGlyph(k, styleName),
        (point) => {
          element('icon', id, point);
          rememberAsset('recent', recentAssets, 'core-' + k);
        },
        'symbol',
      ).dataset.symbol = id;
    }
  } else if (section === 'elements') {
    elementTiles(list, card);
  } else if (section === 'type') {
    sub('Text styles');
    for (const [k, name] of typefaces) {
      const b = card(
        name,
        '<img alt=""><span>' + name + '</span>',
        (point) => {
          insert('text', '', 1, k, '', point);
          side();
        },
        'face',
      );
      const s = make(doc.products[0], 'en', 'square');
      s.bg = '#F6F6F8';
      s.layers = [{ ...shape('text', 'Aa', '#211F27', 60, 60, 960, 960), font: k, px: 740 }];
      b.firstChild.src = thumbSvg(render(s));
    }
  } else if (section === 'photos') {
    for (const photo of PHOTOS) {
      if (!match(photo.name + ' ' + photo.tags + ' ' + photo.author)) continue;
      const b = card(
        photo.name + ' · ' + photo.author,
        '<img alt="" decoding="async" width="224" height="224"><span class="ellipsis">' +
          esc(photo.name) + '</span>',
        async (point) => {
          const before = design().layers.length;
          await placePhoto(photo, point);
          if (design().layers.length > before) rememberAsset('recent', recentAssets, 'photo-' + photo.id);
        },
        'photoCard',
      );
      b.firstChild.dataset.preview = photo.id;
      b.dataset.photo = photo.id;
    }
  } else if (section === 'pages') {
    const arr = [...boardMap.values()].sort(
      (a, b) => Number(!!b.p.independent) - Number(!!a.p.independent),
    );
    for (const b of arr) {
      if (!match(boardTitle(b) + ' ' + b.size)) continue;
      const node = card(
        boardTitle(b),
        '<em></em><span class="ellipsis">' +
          esc(boardTitle(b)) +
          '<small>' +
          cap(b.size) +
          '</small></span>',
        () => go(b.id),
        'pageItem' + (b.id === key() ? ' active' : ''),
      );
      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.dataset.key = b.id;
      node.firstChild.append(thumb);
      node.firstChild.style.background = doc.scenes[b.id]?.bg || make(b.p, b.lang, b.size).bg;
    }
  }
  list.io?.disconnect();
  if (section === 'pages' || section === 'photos') {
    list.io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting && e.target.isConnected) {
            const { preview, key } = e.target.dataset;
            if (preview) e.target.src = PHOTOS.find((p) => p.id === preview).preview;
            else if (boardMap.has(key)) e.target.src = mini(boardMap.get(key));
            list.io.unobserve(e.target);
          }
      },
      { root: list, rootMargin: '140px' },
    );
    list.querySelectorAll('img').forEach((el) => list.io.observe(el));
  }
  if (section === 'icons' && $('iconCount')) {
    const count = list.childElementCount;
    $('iconCount').textContent = count + (count === 1 ? ' icon' : ' icons');
  }
  if (!list.children.length) {
    list.innerHTML =
      '<div class="noResults"><h3>No results</h3><p>Try a different name or category.</p><button id="clearFilters" class="border">Clear filters</button></div>';
    act('clearFilters', () => showLibrary(section));
  }
  markTemplate();
}
function shape(kind, text, fill, x, y, w, h) {
  return {
    id: uid(),
    kind,
    text,
    fill,
    x,
    y,
    w,
    h,
    px: 90,
    font: 'sans',
    align: 'center',
    hidden: false,
  };
}
function element(kind, text, point) {
  const s = design(),
    col = kind === 'art' ? '#271913' : tint(s.bg),
    w = kind === 'art' ? 720 : kind === 'icon' ? 280 : 360,
    h = kind === 'art' ? 504 : w;
  const pos = dropLocation(w, h, point);
  const l = shape(kind, text, col, pos.x, pos.y, w, h);
  tool('select');
  changeLayer((_, s) => {
    selected = l.id;
    tab = 'design';
    s.layers.push(l);
  });
  side();
}
function applyTemplate(t) {
  dialog(
    t.name,
    '<div class="templatePreview"><img alt="Template preview"></div><p>' +
      (t.linked
        ? 'Product names, prices and calls to action stay linked on campaign pages.'
        : 'Every element is editable. This template uses its own text.') +
      '</p>' +
      button('newFromTemplate', 'Add as new artboard', 'plus', 'primary') +
      button('useTemplate', 'Replace current layout', 'library'),
  );
  const empty = !design().layers.length;
  function fitTemplate() {
    const current = nextSize === size;
    $('useTemplate').hidden = !current;
    if (empty) {
      $('useTemplate').innerHTML = icon('check') + 'Use on this page';
      $('useTemplate').className = 'primary';
      $('newFromTemplate').className = current ? 'border' : 'primary';
      $('newFromTemplate').before($('useTemplate'));
    }
  }
  const img = $('dialogBody').querySelector('img');
  let nextSize = t.preferredSize || size;
  img.src = thumbSvg(render(t.build(make(row(), lang, nextSize))));
  const choices = document.createElement('div');
  choices.className = 'templateSizes seg lang';
  choices.innerHTML = Object.keys(SIZES)
    .map((z) => button('try-' + z, cap(z), z, z === nextSize ? 'active' : ''))
    .join('');
  img.parentElement.after(choices);
  fitTemplate();
  for (const z of Object.keys(SIZES))
    act('try-' + z, () => {
      nextSize = z;
      img.src = thumbSvg(render(t.build(make(row(), lang, z))));
      for (const name of Object.keys(SIZES)) $('try-' + name).classList.toggle('active', name === z);
      fitTemplate();
    });
  act('newFromTemplate', () => {
    closeDialog();
    addBoard(t.id, t.name, nextSize);
  });
  act('useTemplate', () => {
    closeDialog();
    const next = t.build(make(row()));
    next.template = t.id;
    if (standalone())
      for (const a of next.layers) if (['title', 'price', 'cta'].includes(a.id)) a.id = 'fixed-' + a.id;
    edit(() => {
      selected = '';
      selection.clear();
      tab = 'design';
      doc.scenes[key()] = next;
      delete doc.approved[key()];
    });
    side();
    centerBoard();
    toast('Layout applied · Undo to revert');
  });
}
async function placePhoto(item, point) {
  try {
    const target = key(),
      img = new Image();
    img.src = item.src;
    await img.decode();
    const url = flatten(img, img.naturalWidth, img.naturalHeight);
    if (key() !== target) return;
    insert('image', url, img.naturalWidth / img.naturalHeight, null, item.id, point);
    side();
  } catch (e) {
    error(e);
  }
}
function flatten(image, w, h) {
  const c = document.createElement('canvas');
  for (let limit = 1500; limit >= 600; limit -= 180) {
    const scale = Math.min(1, limit / Math.max(w, h));
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/png');
    if (data.length < 3950000 && data.startsWith('data:image/png;base64,')) return data;
  }
  throw Error('Could not prepare this image. Try a smaller PNG or JPEG.');
}
function photoCredit(p) {
  return (
    '<div class="credit"><strong>' +
    esc(p.name) +
    '</strong><p>' +
    esc(p.author) +
    ' · ' +
    esc(p.license) +
    '</p><a href="' +
    esc(p.source) +
    '" target="_blank" rel="noopener noreferrer">Source</a> &nbsp; <a href="' +
    esc(p.licenseUrl) +
    '" target="_blank" rel="noopener noreferrer">Licence</a></div>'
  );
}
function credits() {
  dialog(
    'Credits & licences',
    '<p>Lukis Studio 0.4 · AGPL-3.0-only. The source archive includes build instructions and licence texts.</p><p>Tabler icons by Paweł Kuna, Fluent Emoji by Microsoft and icons from <a href="https://github.com/phosphor-icons/core" target="_blank" rel="noopener noreferrer">Phosphor</a> use the MIT licence. Pack details list individual credits. The typefaces use the SIL Open Font License.</p>' +
      '<details><summary>Read licence texts</summary><pre>' +
      esc(NOTICES) +
      '</pre></details><h3>Photographs</h3><p>Optimised copies. Retain any required credits when distributing your work.</p>' +
      PHOTOS.map(photoCredit).join(''),
  );
}
function studioPanel() {
  const p = row(),
    s = design();
  const wordmark =
    p.restaurantKit && s.layers.find((l) => l.id === 'restaurant-name' && l.kind === 'text');
  $('panel').innerHTML =
    (wordmark
      ? '<section class="group">' +
        field('kitName', RestaurantKit.nameLabel(s.template), wordmark.text) +
        '<p class="sub linkedHint">' +
        icon('link') +
        'Updates the name across this set.</p></section>'
      : '') +
    artboardOptions(s, p) +
    '<section class="group"><h3>Artboard</h3>' +
    field('pageRename', 'Name', p.name_en) +
    button('pageDup', 'Duplicate artboard', 'copy') +
    button('zoomFocus', 'Fit on screen', 'fit') +
    button('dropBoard', 'Delete artboard', 'trash', 'danger border') +
    '</section>';
  wireBoard(s);
  if (wordmark) {
    $('kitName').maxLength = 20;
    on('kitName', renameRestaurant);
  }
  on('pageRename', (v) =>
    edit(() => {
      if (v.trim()) {
        p.name_en = p.name_ms = v.trim().slice(0, 70);
        make(p);
      }
    }),
  );
  act('zoomFocus', centerBoard);
  act('pageDup', () => addBoard('copy', p.name_en + ' copy', size));
  act('dropBoard', dropBoard);
}

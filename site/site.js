const $ = (id) => document.getElementById(id);
const editor = '__EDITOR__';
function menu(active) {
  $('nav').classList.toggle('open', active);
  $('menu').setAttribute('aria-expanded', active);
}
$('menu').onclick = () => menu(!$('nav').classList.contains('open'));
document.addEventListener('click', (e) => {
  if (!e.target.closest('#menu')) menu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('nav').classList.contains('open')) {
    menu(false);
    $('menu').focus();
  }
});
function group(box, onChange) {
  const buttons = [...box.querySelectorAll('button')];
  buttons.forEach((b) => {
    b.onclick = () => {
      buttons.forEach((el) => el.setAttribute('aria-pressed', el === b));
      onChange(b);
    };
  });
  onChange(buttons.find((b) => b.getAttribute('aria-pressed') === 'true'));
}
function setupBrandDemo() {
  const section = $('campaign'),
    field = $('restaurant'),
    preview = $('proof');
  const measure = document.createElement('canvas').getContext('2d');
  const ns = 'http://www.w3.org/2000/svg';
  const keys = Object.keys(RestaurantKit.examples);
  const drafts = new Map(keys.map((id) => [id, RestaurantKit.initial(id)]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const roots = {};
  let current, example, state, boards, faces, titles, previous;
  let inView = false,
    playing = !reduced.matches,
    timer;

  function schedule() {
    clearTimeout(timer);
    if (!inView || !playing || document.hidden || preview.open) return;
    timer = setTimeout(() => {
      select(keys[(keys.indexOf(current) + 1) % keys.length]);
      schedule();
    }, 5000);
  }
  function play(value) {
    playing = value;
    const label = playing ? 'Pause rotation' : 'Play rotation';
    $('kitPlay').setAttribute('aria-label', label);
    $('kitPlay').title = label;
    $('kitPlay').dataset.playing = String(playing);
    schedule();
  }
  function choose(id) {
    play(false);
    if (id !== current) select(id);
    announce();
  }
  for (const key of keys) {
    const item = RestaurantKit.examples[key];
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.kit = key;
    button.textContent = item.tab;
    button.title = item.title;
    button.onclick = () => choose(key);
    $('kitTabs').append(button);
  }
  $('kitPlay').onclick = () => play(!playing);
  reduced.addEventListener('change', () => {
    if (reduced.matches) play(false);
  });
  document.addEventListener('visibilitychange', schedule);
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver((entries) => {
      // Opening #campaign can queue both the initial layout and the anchor jump.
      inView = entries.at(-1).isIntersecting;
      schedule();
    });
    observer.observe($('kitStage'));
  } else inView = true;
  for (const area of [section.querySelector('.kit-tools'), $('kitStage')]) {
    area.addEventListener('focusin', () => play(false));
    area.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.target.closest('button, a, input')) play(false);
    });
    area.addEventListener('click', () => play(false), true);
  }
  $('dismissProof').onclick = () => preview.close();
  preview.addEventListener('click', (e) => {
    const r = preview.getBoundingClientRect();
    if (
      e.target === preview &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      preview.close();
  });

  function mount(kind, board) {
    const button = $(kind + 'Art');
    button.title = 'Preview and save ' + titles[kind].toLowerCase();
    button.setAttribute('aria-label', 'Enlarge ' + titles[kind].toLowerCase());
    button.innerHTML = board.svg;
    const svg = button.firstElementChild;
    svg.setAttribute('aria-hidden', 'true');
    for (const key of ['name', 'price', 'cta', 'sku', 'lang']) delete svg.dataset[key];
    const holder = svg.querySelector('[data-layer="mascot"]');
    const rect = holder.firstElementChild;
    const shape = document.createElementNS(ns, 'g');
    shape.setAttribute(
      'transform',
      'scale(' + rect.getAttribute('width') / 600 + ' ' + rect.getAttribute('height') / 420 + ')',
    );
    holder.replaceChildren(shape);
    const name = document.createElementNS(ns, 'text');
    name.dataset.layer = 'restaurant-name';
    name.setAttribute('font-size', board.px);
    svg.querySelector('g[data-layer="restaurant-name"]').replaceChildren(name);
    roots[kind] = { svg, name, shape };
    button.onclick = () => {
      play(false);
      $('proofTitle').textContent = titles[kind];
      $('proofArt').replaceChildren(svg.cloneNode(true));
      $('proofError').hidden = true;
      $('saveProof').onclick = () => savePiece(kind);
      preview.showModal();
    };
  }

  function choice(container, key, id, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.dataset[key] = id;
    button.onclick = () => {
      state[key] = id;
      update();
      announce();
    };
    $(container).append(button);
    return button;
  }

  function select(id) {
    const animate = current && !reduced.matches;
    current = id;
    section.dataset.kit = id;
    example = RestaurantKit.examples[id];
    state = drafts.get(id);
    previous = null;
    titles = example.pieces;
    ({ boards, faces } = DATA.brandSets[id]);
    const title = example.title.toLowerCase();
    $('kitTitle').textContent = title + '.';
    $('restaurantLabel').textContent = example.title + ' name';
    $('markLabel').textContent = id === 'restaurant' ? 'Mascot' : 'Symbol';
    field.placeholder = 'Your ' + title;
    field.value = state.restaurant;
    for (const button of $('kitTabs').children)
      button.setAttribute('aria-pressed', String(button.dataset.kit === id));
    for (const [kind, board] of Object.entries(boards)) mount(kind, board);
    $('mascots').replaceChildren();
    for (const [key, label] of Object.entries(example.marks)) {
      const b = choice('mascots', 'mascot', key, label);
      b.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 600 420" preserveAspectRatio="none">' +
        faces[key] +
        '</svg>';
      b.append(label);
    }
    $('paint').replaceChildren();
    for (const [key, colors] of Object.entries(example.palettes)) {
      const b = choice('paint', 'palette', key, key[0].toUpperCase() + key.slice(1));
      b.style.setProperty('--a', colors[3]);
      b.style.setProperty('--b', colors[2]);
    }
    update();
    if (animate && $('kitTitle').animate) {
      $('kitTitle').animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, easing: 'ease-out' },
      );
      Object.values(roots).forEach(({ svg }, i) =>
        svg.animate(
          [
            { opacity: 0, transform: 'translateY(9px) scale(.97)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, delay: i * 45, easing: 'ease-out', fill: 'backwards' },
        ),
      );
    }
  }

  function different(options, value) {
    const list = options.filter((item) => item !== value);
    return list[Math.floor(Math.random() * list.length)];
  }
  $('roll').onclick = () => {
    field.value = different(example.names, state.restaurant);
    update();
    announce();
  };
  $('mix').onclick = () => {
    state.mascot = different(Object.keys(example.marks), state.mascot);
    state.palette = different(Object.keys(example.palettes), state.palette);
    update();
    announce();
  };
  function announce() {
    $('kitStatus').textContent =
      example.title +
      '. ' +
      Object.values(titles).join(', ') +
      ' for ' +
      (state.restaurant || field.placeholder) +
      '. ' +
      example.marks[state.mascot] +
      ', ' +
      state.palette +
      '.';
  }

  function fitNames() {
    const display =
      field.getAttribute('aria-invalid') === 'true'
        ? field.placeholder
        : state.restaurant.normalize('NFC').trim().replace(/ +/g, ' ');
    for (const [kind, { name }] of Object.entries(roots)) {
      const { px, w, h } = boards[kind];
      measure.font = px + 'px Lilita';
      measure.fontKerning = 'none';
      name.textContent = display;
      const metrics = measure.measureText(display);
      const width = metrics.actualBoundingBoxRight + metrics.actualBoundingBoxLeft;
      const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
      const scale = Math.min(1, (w * 0.995) / width, (h * 0.995) / height);
      const x = metrics.actualBoundingBoxLeft - width / 2;
      const y = metrics.actualBoundingBoxAscent - height / 2;
      name.setAttribute(
        'transform',
        `translate(${w / 2} ${h / 2}) scale(${scale}) translate(${x} ${y})`,
      );
    }
  }
  function update() {
    state.restaurant = field.value;
    const config = RestaurantKit.parse(new URLSearchParams(state));
    const link = $('createKit');
    field.setAttribute('aria-invalid', String(!config));
    $('nameHint').hidden = !!config;
    $('nameHint').textContent = config
      ? ''
      : field.value.trim()
        ? 'Use Latin letters, numbers or simple punctuation.'
        : 'Enter a name to open your designs in Lukis.';
    if (config) {
      link.href = editor + '#' + new URLSearchParams(config);
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
    if (state.mascot !== previous) {
      for (const { shape } of Object.values(roots)) shape.innerHTML = faces[state.mascot];
      previous = state.mascot;
    }
    example.palettes[state.palette].forEach((c, i) =>
      $('campaign').style.setProperty('--paint' + i, c),
    );
    for (const [container, key] of [
      ['mascots', 'mascot'],
      ['paint', 'palette'],
    ])
      for (const b of $(container).children)
        b.setAttribute('aria-pressed', String(b.dataset[key] === state[key]));
    fitNames();
  }
  field.addEventListener('input', () => {
    play(false);
    update();
  });
  field.addEventListener('focus', () => field.select());
  window.addEventListener('pageshow', update);
  select(keys[0]);
  play(playing);
  document.fonts.load('90px Lilita').then(fitNames);
  async function savePiece(kind) {
    $('saveProof').disabled = true;
    try {
      await document.fonts.load('90px Lilita');
      const svg = roots[kind].svg.cloneNode(true);
      const face = [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .find((r) => r.type === CSSRule.FONT_FACE_RULE && r.style.fontFamily.includes('Lilita'));
      const style = document.createElementNS(ns, 'style');
      style.textContent = face.cssText + ' text{font-family:Lilita;font-kerning:none}';
      svg.prepend(style);
      example.palettes[state.palette].forEach((c, i) => svg.style.setProperty('--paint' + i, c));
      const img = new Image();
      img.src =
        'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = kind === 'menu' ? 1350 : 1080;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const a = document.createElement('a');
      a.download = state.restaurant.replaceAll('/', '-') + ' - ' + titles[kind] + '.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    } catch {
      $('proofError').textContent =
        'Couldn’t save the PNG here. You can also export it from the editor.';
      $('proofError').hidden = false;
    } finally {
      $('saveProof').disabled = false;
    }
  }
}
setupBrandDemo();
function price(button) {
  const cents = button.dataset.price;
  const amount = (Number(cents) / 100).toFixed(2);
  const href = editor + '#offer=' + amount;
  const cards = [];
  for (const lang of ['en', 'ms'])
    for (const format of ['square', 'portrait', 'story']) {
      const caption = (lang === 'en' ? 'EN' : 'MS') + ' / ' + format;
      const card = document.createElement('figure');
      const img = new Image();
      img.src = DATA.images[[cents, lang, format].join('-')];
      img.alt = (lang === 'en' ? 'English' : 'Malay') + ' ' + format + ' at RM ' + amount;
      const label = document.createElement('figcaption');
      label.textContent = caption;
      card.append(img, label);
      cards.push(card);
    }
  $('gallery').replaceChildren(...cards);
  $('review').href = href;
  $('change').textContent =
    cents === '1290' ? 'Original price · 180 unchanged' : '6 changed · 174 unchanged';
}
group($('prices'), price);
const order = [
  'kopi',
  'tidal',
  'paper',
  'nusa',
  'stereo',
  'flower-market',
  'stride',
  'roast',
  'orbit',
  'form',
  'counter',
  'vows',
];
let category = 'All',
  expanded = false;
function shelf() {
  const templates = DATA.templates
    .filter((t) => category === 'All' || category === t.category)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  $('more').hidden = templates.length <= 4;
  $('more').setAttribute('aria-expanded', expanded);
  $('more').innerHTML =
    (expanded ? 'Show fewer' : 'Show all ' + templates.length + ' templates') +
    ' <svg aria-hidden="true"><use href="#down"/></svg>';
  const links = templates.slice(0, expanded ? templates.length : 4).map((t) => {
    const card = document.createElement('a');
    card.href = editor + '#template=' + t.id;
    card.setAttribute('aria-label', 'Use ' + t.name + ' template');
    card.className = 'tile';
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.src = DATA.images[t.id];
    const label = document.createElement('span');
    label.textContent = t.name;
    const arrow = document.createElement('span');
    arrow.innerHTML = '<svg aria-hidden="true"><use href="#link"/></svg>';
    card.append(img, label, arrow);
    return card;
  });
  $('shelf').replaceChildren(...links);
}
for (const name of ['All', 'Events', 'Social', 'Food', 'Brand']) {
  const b = document.createElement('button');
  b.textContent = name;
  b.setAttribute('aria-pressed', name === 'All');
  $('filters').appendChild(b);
}
group($('filters'), (b) => {
  category = b.textContent;
  expanded = false;
  shelf();
});
$('more').onclick = () => {
  expanded = !expanded;
  shelf();
  if (!expanded) $('templates').scrollIntoView({ block: 'start' });
  else $('shelf').children[4].focus({ preventScroll: true });
};
// An offline page offers the file-based server first. Connecting a live
// canvas requires the hosted editor, even with a local AI client.
const offline = location.protocol === 'file:';
const hosted = editor === '/editor' && !offline && window.isSecureContext;
const endpoint = hosted ? location.origin + '/mcp' : $('mcpUrl').defaultValue;

// Copying the public endpoint never starts a session. Only the online
// editor can approve pairing with an assistant.
function setupMcpBar() {
  const field = $('mcpUrl'), button = $('copyMcp');
  field.defaultValue = endpoint;
  if (hosted) $('pairEditor').href = '/editor#connect';
  field.onclick = () => field.select();
  let reset;
  button.onclick = async () => {
    clearTimeout(reset);
    button.removeAttribute('data-copied');
    try {
      await navigator.clipboard.writeText(endpoint);
      button.setAttribute('data-copied', '');
      notifyCopy('MCP URL copied');
      reset = setTimeout(() => button.removeAttribute('data-copied'), 2200);
    } catch {
      field.focus();
      field.select();
      notifyCopy('Copy the selected URL manually.');
    }
  };
}
// The invitation ID only identifies a waiting room. The editor still needs
// the owner's approval. Keep the handoff in this tab and out of URL history.
function setupInvite() {
  const button = $('copyInvite');
  const key = 'lukis.pendingInvite';
  const destination = '/editor#invite';
  let agent;
  group($('inviteAgents'), (b) => {
    agent = b.dataset.agent;
    $('inviteHint').textContent = 'Paste into a new ' + b.textContent + ' chat, then approve in Lukis.';
  });
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    const invite = { agent, id: crypto.randomUUID(), copied: false };
    try {
      sessionStorage.setItem(key, JSON.stringify(invite));
      await navigator.clipboard.writeText(lukisInvitePrompt(invite.agent, invite.id));
      invite.copied = true;
      sessionStorage.setItem(key, JSON.stringify(invite));
    } catch {
      // Storage blocked: start in the editor. Clipboard blocked: copy there.
    }
    location.assign(destination);
  };
  // Back may restore the old document from the browser's page cache.
  window.addEventListener('pageshow', () => { button.disabled = false; });
}
setupMcpBar();
if (hosted && crypto.randomUUID) {
  $('promptOnline').hidden = true;
  $('inviteHome').hidden = false;
  setupInvite();
}
const [firstClient, codexClient, codeClient] = $('clients').querySelectorAll('button');
let savedFiles = offline;
function showSetup(button) {
  const codex = button === codexClient;
  const web = !savedFiles && button === firstClient;
  const hint = $('setupHint');
  $('copy').setAttribute('aria-label', web ? 'Copy connector URL' : 'Copy setup commands');
  if (savedFiles) {
    hint.textContent = 'With Rust installed, run these commands in the source folder on macOS or Linux.';
    const launch = codex ? 'codex mcp add lukis' : 'claude mcp add --transport stdio lukis';
    $('cli').textContent =
      'cargo build --release --locked\nmkdir -p designs\n' +
      launch +
      ' -- "$PWD/target/release/lukis" mcp --workspace "$PWD/designs"';
    $('authorizeHint').textContent = 'Start a new chat. The local server can read saved files in the designs folder. It cannot see an open tab.';
    return;
  }
  if (web) {
    hint.innerHTML = 'Add this URL as a custom connector in <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener">Claude Connectors ↗</a>. Choose OAuth and Automatic registration (DCR).';
    $('cli').textContent = endpoint;
  } else {
    const login = codex ? 'codex' : 'claude';
    hint.innerHTML = 'Run this in your terminal. If already configured, run <code>' + login + ' mcp login lukis-web</code> to reconnect.';
    $('cli').textContent = codex
      ? 'codex mcp add lukis-web --url ' + endpoint
      : 'claude mcp add --transport http lukis-web ' + endpoint + '\nclaude mcp login lukis-web';
  }
  $('authorizeHint').innerHTML = 'Choose what to share in <b>Connect AI</b>. Keep the editor open. Enter the 12-character code only on the Lukis authorization page within five minutes.';
}
function setupMode() {
  $('hostedIntro').hidden = savedFiles;
  $('localIntro').hidden = !savedFiles;
  $('onlineSetup').hidden = !offline;
  $('changeSetup').hidden = offline;
  $('changeSetup').textContent = savedFiles ? 'Use the live editor instead' : 'Use saved files instead';
  firstClient.textContent = savedFiles ? 'Claude Code' : 'Claude';
  codeClient.hidden = savedFiles;
  $('task').textContent = savedFiles
    ? 'Use Lukis to preview K17 at RM 10.90 in the sample. Show the Malay story and list affected designs. Wait for my approval before saving a copy.'
    : 'Use Lukis Web to read the shared design. Preview a soft yellow background and send me the proposal to review in Lukis.';
  $('agentPrivacy').textContent = (savedFiles ? '' : 'No Lukis account or API key needed. ') +
    'Your AI provider may receive design text and previews.';
}
setupMode();
group($('clients'), showSetup);
$('changeSetup').onclick = () => {
  const keepCodex = codexClient.getAttribute('aria-pressed') === 'true';
  savedFiles = !savedFiles;
  setupMode();
  (keepCodex ? codexClient : firstClient).click();
};
let timeout;
function notifyCopy(message) {
  $('toast').textContent = message;
  clearTimeout(timeout);
  timeout = setTimeout(() => {
    $('toast').textContent = '';
  }, 2200);
}
async function copy(content) {
  try {
    await navigator.clipboard.writeText(content);
    notifyCopy('Copied to clipboard');
  } catch {
    $('fallback').value = content;
    $('manual').showModal();
    $('fallback').select();
  }
}
$('dismiss').onclick = () => $('manual').close();
$('copy').onclick = () => copy($('cli').textContent);
$('prompt').onclick = () => copy($('task').textContent);

// The published page asks our own Worker only. Offline builds use the plain GitHub link.
async function loadStarCount() {
  const star = $('github-star');
  if (star.hidden || !star.hasAttribute('data-live') || location.protocol === 'file:') return;
  try {
    const response = await fetch('/api/github-stars?v=3', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok || response.status === 204) return;
    const { url, stars } = await response.json();
    if (url !== star.href || !Number.isSafeInteger(stars) || stars < 0) return;
    const count = $('star-count');
    count.textContent = new Intl.NumberFormat('en', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(stars);
    const total = stars.toLocaleString('en') + (stars === 1 ? ' star' : ' stars');
    count.title = total;
    count.hidden = false;
    star.setAttribute('aria-label', 'Star Lukis on GitHub, ' + total);
  } catch {
    // The link works even if a cached count isn't available.
  }
}
loadStarCount();

// Only an explicit choice here should replace a personal editor theme.
(() => {
  const root = document.documentElement;
  const group = $('homeColours');
  let handoff = null;
  function sync(id) {
    root.dataset.colour = id;
    group.querySelector('input[value="' + id + '"]').checked = true;
  }
  function choose(event) {
    if (event.target.name !== 'colour') return;
    handoff = event.target.value;
    sync(handoff);
    try { localStorage.setItem('lukis.theme', handoff); } catch {}
  }
  group.addEventListener('click', choose);
  function restore() {
    try {
      const saved = localStorage.getItem('lukis.theme');
      handoff = saved === 'volt' || saved === 'sorbet' ? saved : null;
      sync(handoff || 'volt');
    } catch {
      sync(handoff || 'volt');
    }
  }
  restore();
  addEventListener('pageshow', restore);
  addEventListener('storage', (event) => {
    if (event.key === 'lukis.theme' || event.key === null) restore();
  });

  // Each file URL can have its own storage. Pass the chosen mode on editor
  // links, leaving downloads, unrelated URLs and template fragments intact.
  if (location.protocol === 'file:') {
    const target = new URL(editor, document.baseURI);
    function passChoice(e) {
      const a = e.target.closest('a[href]');
      if (!a || a.hasAttribute('download')) return;
      const url = new URL(a.href);
      if (url.protocol !== 'file:' || url.pathname !== target.pathname) return;
      if (handoff) url.searchParams.set('theme', handoff);
      else url.searchParams.delete('theme');
      a.href = url;
    }
    document.addEventListener('click', passChoice, true);
    document.addEventListener('auxclick', passChoice, true);
  }
})();

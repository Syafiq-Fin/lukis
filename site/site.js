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
  $('change').textContent =
    cents === '1290' ? 'Original price · 180 unchanged' : '6 changed · 174 unchanged';
  $('review').href = $('reviewLower').href = href;
  $('reviewLower').textContent = cents === '1290' ? 'Review original →' : 'Check the changes →';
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
group($('clients'), (b) => {
  const launch =
    b.textContent === 'Codex' ? 'codex mcp add lukis' : 'claude mcp add --transport stdio lukis';
  $('cli').textContent =
    'cargo build --release --locked\nmkdir -p designs\n' +
    launch +
    ' -- "$PWD/target/release/lukis" mcp --workspace "$PWD/designs"';
});
let timeout;
async function copy(content) {
  try {
    await navigator.clipboard.writeText(content);
    $('toast').textContent = 'Copied to clipboard';
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      $('toast').textContent = '';
    }, 2200);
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
    const response = await fetch('/api/github-stars?v=2', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok || response.status === 204) return;
    const { url, stars } = await response.json();
    if (url !== star.href || !Number.isSafeInteger(stars) || stars < 1) return;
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

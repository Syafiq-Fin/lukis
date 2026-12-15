// All interactions are local to the tour. Never open a visitor's project or change its storage.
(() => {
  const tabs = [...document.querySelectorAll('.tour-tabs [role=tab]')];
  const panel = (tab) => $(tab.getAttribute('aria-controls'));
  function activate(tab, focus) {
    for (const b of tabs) {
      const current = b === tab;
      b.setAttribute('aria-selected', current);
      b.tabIndex = current ? 0 : -1;
      panel(b).hidden = !current;
    }
    if (focus) tab.focus({ preventScroll: true });
  }
  const hashTab = () => tabs.find((b) => panel(b).id === location.hash.slice(1));
  function openLink() {
    const tab = hashTab();
    if (tab) {
      activate(tab, false);
      $('studio').scrollIntoView({ block: 'start' });
    }
  }
  for (const [index, tab] of tabs.entries()) {
    function select(b) {
      activate(b, true);
      const box = $('studio').getBoundingClientRect();
      if (box.top > innerHeight * 0.34 || box.top < -12)
        $('studio').scrollIntoView({ block: 'start' });
      try {
        history.replaceState(null, '', '#' + panel(b).id);
      } catch {}
    }
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const n = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[
        e.key
      ];
      if (!Number.isInteger(n)) return;
      e.preventDefault();
      select(tabs[(n + tabs.length) % tabs.length]);
    });
  }
  window.addEventListener('hashchange', openLink);
  for (const el of document.querySelectorAll('[data-preview]'))
    el.src = DATA.images[el.dataset.preview];
  const state = () => {
    const title = $('fix-title').checked,
      price = $('fix-price').checked;
    const amount = price ? '12.90' : '10.90';
    const page = $('branch-page');
    page.classList.toggle('is-clipped', !title);
    page.classList.toggle('old-price', price);
    const poster = $('branch-poster');
    poster.src =
      DATA.images[
        title ? (price ? '1290' : '1090') + '-ms-story' : price ? 'clipped-main' : 'clipped'
      ];
    poster.alt =
      'Malay story at RM ' + amount + (title ? ' with title restored' : ' with a clipped title');
    $('branch-state').textContent =
      (title ? 'Title restored' : 'Title clipped') +
      ' · RM ' +
      amount +
      (price ? ' restored' : ' kept');
  };
  $('fix-title').onchange = $('fix-price').onchange = state;
  state();
  $('scan-fix').onclick = () => {
    const broken = $('inspect-page').classList.toggle('is-clipped');
    $('scan-poster').src = DATA.images[broken ? 'clipped' : '1090-ms-story'];
    $('scan-poster').alt = broken
      ? 'Story with a clipped Malay headline'
      : 'The full Malay title now fits';
    $('issue-title').textContent = broken ? '1 issue to review' : 'Headline fixed';
    $('issue-body').textContent = broken
      ? 'The product name extends beyond the left edge.'
      : 'The title fits. All six designs keep the new price.';
    $('scan-fix').textContent = broken ? 'Move inside' : 'Undo fix';
  };
  $('sample-price').onchange = () => {
    const cents = $('sample-price').value;
    for (const lang of ['en', 'ms']) {
      const el = $('client-' + lang);
      el.src = DATA.images[cents + '-' + lang + '-portrait'];
      el.alt =
        (lang === 'en' ? 'English' : 'Malay') +
        ' latte poster at RM ' +
        (Number(cents) / 100).toFixed(2);
    }
  };
  $('sample-price').onchange();
  group($('demo-background'), (b) =>
    $('icon-samples').classList.toggle('dark', b.textContent === 'Dark'),
  );
  for (const item of DATA.icons) {
    const img = new Image();
    img.alt = item.name;
    img.src = item.src;
    $('icon-samples').append(img);
  }
  group($('demo-mode'), (b) => {
    const mode = b.textContent;
    $('scene-preview').dataset.mode = mode;
    $('preview-note').textContent = {
      Feed: 'Feed · 4∶5 portrait',
      Story: 'Story · 9∶16 centre crop',
      Dim: 'Low light · simulated',
    }[mode];
  });
  openLink();
})();

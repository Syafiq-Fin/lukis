// The same comparison desk handles a local brief and a proposed MCP transaction.
// Rendering, inspecting, replaying and checking items never write to the project.
function studioDialog() {
  return reviewStudio(null);
}
function reviewStudio(
  incoming,
  onApply = () => {},
  onDiscard = () => {},
  stillAllowed = () => true,
) {
  const local = !incoming,
    modal = $('modal'),
    compact = matchMedia('(max-width: 820px)');
  const medium = matchMedia('(prefers-reduced-motion: reduce)');
  const label = local ? 'On this device' : incoming.agent || 'Connected assistant';
  const action = (id, text, glyph, cls = '') => button(id, text, glyph, cls);
  const hasKit = doc.brandKit?.some((t) => ['colour', 'type'].includes(t.kind));
  const defaultBrief = {
    title: 'Kopi Pagi',
    eyebrow: 'KUALA LUMPUR',
    subtitle: 'Freshly brewed, every morning.',
    price: 'RM 6.90',
    cta: 'Order now',
    style: 'Playful, retro Malaysian coffee shop',
  };
  function fieldFor(id, label, max = 160) {
    return (
      '<label>' +
      label +
      '<input name="' +
      id +
      '" maxlength="' +
      max +
      '" value="' +
      esc(defaultBrief[id]) +
      '" ' +
      (id === 'title' ? 'required' : '') +
      '></label>'
    );
  }
  function briefForm() {
    return `<form id="galleryBrief" autocomplete="off" aria-label="Creative brief">
      <div class="glBriefHead"><h3>Creative brief</h3>${action('galleryUsePage', 'Use page', 'frame')}</div>
      ${fieldFor('title', 'Headline', 120)}
      ${fieldFor('eyebrow', 'Top label')}
      ${fieldFor('subtitle', 'Subtitle')}
      <div class="glPair">${fieldFor('price', 'Price')}${fieldFor('cta', 'Call to action')}</div>
      ${fieldFor('style', 'Art direction', 240)}
      <label>Artwork<select name="asset_id">
        <option value="">Automatic</option>
        <optgroup label="Editorial photos">${PHOTOS.map((p) => '<option value="photo:' + esc(p.id) + '">' + esc(p.name) + '</option>').join('')}</optgroup>
        <optgroup label="Illustration icons">${[
          'coffee',
          'flower',
          'sun',
          'leaf',
          'lightning',
          'star',
          'bicycle',
        ]
          .filter((k) => Object.hasOwn(ICON_NAMES, k))
          .map((k) => '<option value="icon:' + k + '">' + cap(k) + '</option>')
          .join('')}</optgroup>
      </select></label>
      <label class="glBrand"><input type="checkbox" id="galleryUseBrand" ${hasKit ? '' : 'disabled'}>
        <span>Use Brand Kit${hasKit ? '' : '<small>Save a colour or type style first.</small>'}</span>
      </label>
      <button type="submit" class="border" id="galleryGenerate">${icon('studioSpark')}Update designs</button>
    </form>`;
  }
  dialog(
    local ? 'AI Studio' : incoming.title || 'Review designs',
    `
    <div id="studioGallery" class="${local ? 'glLocal' : 'glRemote'}">
      ${local ? briefForm() : ''}
      <div class="glWorkspace">
        <div class="glByline">
          <span class="glSource">${icon('studioSpark')}<span class="ellipsis">${esc(label)}</span></span>
          <span id="glFormat"></span>
          ${local ? action('galleryEditBrief', 'Edit brief', 'pencil', 'border') : ''}
          <div class="spacer"></div>
          ${action('galleryReplay', 'Replay', 'play')}
        </div>
        <p id="gallerySummary" hidden></p>
        <div id="galleryContent" aria-busy="true"></div>
        <div id="galleryWarning" role="alert" hidden></div>
        <div class="glActions">
          <div class="glSelection">
            ${action('gallerySelectAll', 'Select all', '', 'border')}
            <span id="galleryNote" role="status"></span>
          </div>
          ${action('galleryDiscard', local ? 'Cancel' : 'Discard')}
          ${action('galleryApply', 'Add to canvas', 'plus', 'primary')}
        </div>
      </div>
    </div>`,
  );
  const root = $('studioGallery'),
    content = $('galleryContent'),
    form = $('galleryBrief');
  const apply = $('galleryApply'),
    all = $('gallerySelectAll'),
    replay = $('galleryReplay');
  const warning = $('galleryWarning'),
    note = $('galleryNote');
  let plan,
    chosen = new Set(),
    selected = 0,
    detail = false,
    dirty = false,
    busy = false;
  let finished = false,
    stopDrawing = () => {},
    zoomed = false,
    before = false;
  const active = () => !finished && root.isConnected && modal.open;
  const canSelect = () => plan?.mode === 'create';
  const current = () => stillAllowed() && plan.current();
  const indices = () => (detail && canSelect() ? [selected] : [...chosen].sort((a, b) => a - b));
  function release() {
    if (finished) return;
    finished = true;
    stopDrawing();
    medium.removeEventListener('change', stopMotion);
    modal.removeEventListener('close', dismissed);
    modal.removeEventListener('cancel', backFromDetail);
    root.remove();
  }
  function dismissed() {
    if (!active()) release();
  }
  function close() {
    if (active()) closeDialog();
    release();
  }
  function stopMotion() {
    if (medium.matches) stopDrawing();
    syncActions();
  }
  function alertUser(message = '') {
    warning.textContent = message;
    warning.hidden = !message;
  }
  modal.addEventListener('close', dismissed);
  medium.addEventListener('change', stopMotion);
  modal.addEventListener('cancel', backFromDetail);
  function backFromDetail(e) {
    if (!active()) return;
    if (detail && !busy) {
      e.preventDefault();
      showGrid(true);
    } else if (root.classList.contains('glEdit') && compact.matches) {
      e.preventDefault();
      toggleBrief(false);
    }
  }
  function toggleBrief(open) {
    root.classList.toggle('glEdit', open);
    $('galleryEditBrief').setAttribute('aria-expanded', String(open));
    $('galleryEditBrief').innerHTML =
      icon(open ? 'prev' : 'pencil') + (open ? 'Back' : 'Edit brief');
    if (compact.matches) (open ? form.elements.title : $('galleryEditBrief')).focus();
  }
  act('galleryDiscard', () => {
    if (!active() || (busy && !local)) return;
    close();
    if (!local) onDiscard();
  });
  act('galleryApply', () => {
    if (!active() || !plan || apply.disabled || busy || dirty) return;
    if (!current()) {
      alertUser('The canvas or connection changed. Request a new preview.');
      apply.disabled = true;
      return;
    }
    busy = true;
    apply.disabled = true;
    close();
    try {
      plan.apply(indices());
      onApply();
      if (!$('modal').open)
        toast(
          plan.mode === 'edit'
            ? 'Changes applied · Undo available'
            : 'Added to canvas · Undo available',
        );
    } catch (e) {
      if (!$('modal').open) error(e);
    }
  });
  function syncActions() {
    const n = indices().length,
      total = plan?.items.length || 0;
    const edit = plan?.mode === 'edit',
      campaign = plan?.mode === 'campaign';
    const count = campaign ? plan.changed.length || total : n;
    all.hidden = !canSelect() || total < 2 || detail;
    all.textContent = n === total ? 'Clear all' : 'Select all';
    all.disabled = busy || dirty;
    replay.hidden = !plan || busy || dirty || medium.matches;
    for (const b of root.querySelectorAll('[data-gallery-select]')) {
      const checked = chosen.has(+b.dataset.gallerySelect);
      b.setAttribute('aria-pressed', String(checked));
      b.closest('.glCard')?.classList.toggle('glChosen', checked);
      b.disabled = busy || dirty;
    }
    const blocked =
      plan && indices().some((i) => plan.items[i].issues?.some((x) => x.severity === 'error'));
    apply.disabled = !n || busy || dirty || !!blocked || before || (detail && selected === -1);
    if ($('galleryCampaign')) $('galleryCampaign').disabled = apply.disabled;
    apply.innerHTML =
      icon(edit ? 'check' : 'plus') +
      (edit
        ? 'Apply changes'
        : count > 1
          ? 'Add ' + count + ' designs'
          : detail
            ? 'Add this design'
            : 'Add to canvas');
    note.textContent = busy
      ? 'Preparing designs…'
      : dirty
        ? 'Update designs to use this brief.'
        : !plan
          ? ''
          : blocked
            ? 'Resolve flagged errors before adding.'
            : before
              ? 'Switch to Refined to continue.'
              : detail && selected === -1
                ? 'Check the proposed edit to continue.'
                : detail || edit || campaign
                  ? 'One undo restores the project.'
                  : n
                    ? n + ' of ' + total + ' selected'
                    : 'Choose a design.';
  }
  act('gallerySelectAll', () => {
    if (chosen.size === plan.items.length) chosen.clear();
    else chosen = new Set(plan.items.map((_, i) => i));
    syncActions();
  });
  function toggle(i) {
    if (chosen.has(i)) chosen.delete(i);
    else {
      chosen.add(i);
      selected = i;
    }
    syncActions();
  }
  function checkControl(i) {
    return (
      '<button type="button" aria-label="Choose ' +
      esc(plan.items[i].name) +
      '" data-gallery-select="' +
      i +
      '" class="glCheck">' +
      icon('check') +
      '</button>'
    );
  }
  // Use the editor renderer for previews. Shadow roots isolate repeated SVG
  // filter ids and keep the preview's layer selectors off the active canvas.
  function draw(container, scene) {
    const el = document.createElement('span');
    const h = SIZES[scene.size];
    el.className = 'glArt';
    el.style.setProperty('--glRatio', String(1080 / h));
    const artwork = el.attachShadow({ mode: 'open' });
    artwork.innerHTML = render(scene);
    const svg = artwork.firstElementChild;
    artwork.append(document.createElement('slot'));
    svg.style.cssText = 'width:100%;height:100%;display:block';
    container.prepend(el);
    return el;
  }
  function status(item) {
    const problems = item.issues?.length || 0,
      fixes = item.fixes?.length || 0;
    return problems
      ? problems + (problems === 1 ? ' note' : ' notes')
      : fixes
        ? fixes + (fixes === 1 ? ' fix' : ' fixes')
        : 'Checked';
  }
  function card(item, i) {
    const original = i < 0;
    const layers = item.scene.layers.filter((l) => !l.hidden).length;
    return `<div class="glCard">
      <button type="button" class="glStage" data-gallery-view="${i}" aria-label="Inspect ${esc(item.name)}">
        <span class="glExpand">${icon('expand')}</span>
      </button>
      <div class="glCaption">
        ${!original && canSelect() ? checkControl(i) : ''}
        <div class="glName">
          <b class="ellipsis" title="${esc(item.name)}">${esc(item.name)}</b>
          <small>${cap(item.scene.size)} · ${layers} layer${layers === 1 ? '' : 's'}</small>
        </div>
      </div>
      ${
        original
          ? ''
          : `<button type="button" class="glInspect" data-gallery-view="${i}">
        ${icon(item.issues?.length ? 'info' : 'checkScan')}${status(item)}<span class="spacer"></span>Inspect${icon('next')}
      </button>`
      }
    </div>`;
  }
  function showGrid(focus = false) {
    stopDrawing();
    detail = false;
    before = false;
    zoomed = false;
    root.classList.remove('glDetail');
    const entries = plan.items.map((item, i) => ({ item, i }));
    if (plan.mode === 'edit' && plan.original)
      entries.unshift({ item: { scene: plan.original, name: 'Current' }, i: -1 });
    content.innerHTML =
      '<div id="galleryGrid" class="glGrid" role="group" aria-label="Compare designs">' +
      entries.map(({ item, i }) => card(item, i)).join('') +
      '</div>';
    const grid = $('galleryGrid');
    grid.style.setProperty('--glCols', entries.length === 4 ? 2 : Math.min(3, entries.length));
    grid.classList.toggle('glMany', entries.length > 3);
    grid.classList.toggle('glOne', entries.length === 1);
    [...grid.children].forEach((node, n) => {
      const { item, i } = entries[n];
      draw(node.querySelector('.glStage'), item.scene);
      for (const b of node.querySelectorAll('[data-gallery-view]')) b.onclick = () => showDetail(i);
      const select = node.querySelector('.glCheck');
      if (select) select.onclick = () => toggle(i);
    });
    syncActions();
    if (focus) {
      const b =
        grid.querySelector('[data-gallery-view="' + selected + '"]') ||
        grid.querySelector('button');
      b.focus({ preventScroll: true });
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function showDetail(i, retain = false) {
    stopDrawing();
    if (!retain) {
      before = false;
      zoomed = false;
    }
    selected = i;
    detail = true;
    root.classList.add('glDetail');
    const original = i === -1;
    const item = original ? { name: 'Current design', scene: plan.original } : plan.items[i];
    const scene = before ? item.original : item.scene;
    const campaignReady =
      local &&
      canSelect() &&
      ['title', 'cta', 'price'].every((role) =>
        scene.layers.some((l) => l.role === role && !l.hidden),
      );
    const issues = before ? item.beforeIssues : item.issues;
    const fixes = item.fixes || [],
      hasOriginal = item.original && fixes.length;
    const entries = plan.mode === 'edit' && plan.original ? [-1] : [];
    entries.push(...plan.items.map((_, k) => k));
    const at = entries.indexOf(i);
    content.innerHTML = `<div class="glDetailView">
      <div class="glDetailBar">
        ${action('galleryBack', 'Compare', 'prev')}
        <span class="spacer"></span>
        ${entries.length > 1 ? action('galleryPrev', '', 'prev') + '<span>' + (at + 1) + ' / ' + entries.length + '</span>' + action('galleryNext', '', 'next') : ''}
        ${action('galleryZoom', zoomed ? 'Fit' : '100%', zoomed ? 'fit' : 'expand')}
      </div>
      <div class="glMainArt"></div>
      <div class="glReadout">
        <div class="glItemName"><h3>${esc(item.name)}</h3></div>
        <p>${esc(item.description || '')}</p>
        <small>1080 × ${SIZES[scene.size]} px · ${scene.layers.filter((l) => !l.hidden).length} visible layers</small>
        ${campaignReady ? action('galleryCampaign', 'Use for campaign', 'grid', 'border') : ''}
        ${
          hasOriginal
            ? `<div class="glSwitch" role="group" aria-label="Compare automatic fixes">
          <button type="button" id="galleryRaw" aria-pressed="${before}">Draft</button>
          <button type="button" id="galleryRefined" aria-pressed="${!before}">Refined</button>
        </div>`
            : ''
        }
        ${
          original
            ? ''
            : `<h4>${icon('checkScan')} Design checks</h4>
        ${!before && fixes.length ? '<ul class="glFixes">' + fixes.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>' : ''}
        ${issues?.length ? '<ul>' + issues.map((x) => '<li>' + esc(x.message) + '</li>').join('') + '</ul>' : '<p>No issues flagged.</p>'}`
        }
      </div>
    </div>`;
    const stage = content.querySelector('.glMainArt');
    draw(stage, scene);
    function zoom(value) {
      zoomed = value;
      stage.classList.toggle('glZoom', value);
      $('galleryZoom').innerHTML = icon(zoomed ? 'fit' : 'expand') + (zoomed ? 'Fit' : '100%');
      $('galleryZoom').setAttribute('aria-pressed', String(value));
    }
    zoom(zoomed);
    act('galleryZoom', () => zoom(!zoomed));
    act('galleryBack', () => showGrid(true));
    if (entries.length > 1) {
      for (const [id, step] of [
        ['galleryPrev', -1],
        ['galleryNext', 1],
      ]) {
        $(id).ariaLabel = step === -1 ? 'Previous design' : 'Next design';
        act(id, () => {
          showDetail(entries[(at + step + entries.length) % entries.length]);
          $(id).focus();
        });
      }
    }
    if (hasOriginal)
      for (const [id, raw] of [
        ['galleryRaw', true],
        ['galleryRefined', false],
      ]) {
        act(id, () => {
          before = raw;
          showDetail(i, true);
          $(id).focus();
        });
      }
    if (campaignReady)
      act('galleryCampaign', async () => {
        if (!active() || busy || dirty || before) return;
        const button = $('galleryCampaign');
        busy = true;
        stopDrawing();
        syncActions();
        alertUser();
        button.textContent = 'Preparing campaign…';
        root.inert = true;
        try {
          const batch = await studioLocalCampaign(item);
          if (!active()) return;
          if (!batch.current()) throw Error('The canvas changed. Refresh your designs.');
          release();
          reviewStudio(batch);
        } catch (e) {
          if (active()) alertUser(e.message || 'Could not prepare the campaign.');
          else if (!modal.open) error(e);
        } finally {
          if (active()) {
            root.inert = false;
            button.innerHTML = icon('grid') + 'Use for campaign';
            busy = false;
            syncActions();
          }
        }
      });
    syncActions();
    if (!retain) $('galleryBack').focus({ preventScroll: true });
    return scene;
  }

  // Reveal the actual rendered groups in their original stacking order. This
  // is a replay of the proposed document, not a simulated connection status.
  function animate(automatic = false) {
    stopDrawing();
    if (!active() || medium.matches || !plan || dirty || busy) return;
    const index = detail ? selected : chosen.has(selected) ? selected : ([...chosen][0] ?? 0);
    const item = index === -1 ? { scene: plan.original } : plan.items[index];
    const scene = before ? item.original : item.scene;
    const target = detail
      ? content.querySelector('.glMainArt')
      : content.querySelector('.glStage[data-gallery-view="' + index + '"]');
    const artwork = target.querySelector('.glArt');
    const shapes = [...artwork.shadowRoot.querySelectorAll('[data-layer]')];
    const layers = shapes.map((shape) => scene.layers.find((l) => l.id === shape.dataset.layer));
    if (!layers.length || layers.some((l) => !l)) return;
    if (!automatic) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const cursor = document.createElement('span');
    cursor.className = 'glCursor';
    cursor.setAttribute('aria-hidden', 'true');
    cursor.innerHTML = icon('pointer') + '<b>' + esc(local ? 'Lukis' : label) + '</b>';
    artwork.append(cursor);
    const width = artwork.clientWidth,
      height = artwork.clientHeight;
    const position = (layer) => {
      const x = clamp((layer.x + layer.w / 2) / 1080, 0.04, 0.84);
      const y = clamp((layer.y + layer.h / 2) / SIZES[scene.size], 0.03, 0.87);
      return 'translate(' + Math.round(width * x) + 'px,' + Math.round(height * y) + 'px)';
    };
    const step = clamp((automatic ? 1450 : 3900) / shapes.length, 40, 320);
    const frames = layers.map((layer) => ({ transform: position(layer) }));
    cursor.style.transform = position(layers.at(-1));
    const motion = cursor.animate([...frames, frames.at(-1)], {
      duration: step * layers.length,
      easing: 'linear',
    });
    replay.innerHTML = icon('close') + 'Skip';
    const start = performance.now();
    let drawn = 0,
      frame;
    shapes.forEach((el) => (el.style.visibility = 'hidden'));
    function finish() {
      cancelAnimationFrame(frame);
      motion.cancel();
      cursor.remove();
      shapes.forEach((el) => el.style.removeProperty('visibility'));
      replay.innerHTML = icon('play') + 'Replay';
      replay.onclick = () => animate();
      stopDrawing = () => {};
    }
    stopDrawing = finish;
    replay.onclick = finish;
    function update(now) {
      if (!active() || !artwork.isConnected || medium.matches) return finish();
      const elapsed = now - start;
      while (drawn < shapes.length && elapsed >= drawn * step) {
        shapes[drawn++].style.removeProperty('visibility');
      }
      if (elapsed >= step * shapes.length + 220) finish();
      else frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
  }
  replay.onclick = () => animate();
  function present(next) {
    if (!active()) return;
    if (!next.items?.length) throw Error('There are no designs to review.');
    plan = next;
    busy = false;
    dirty = false;
    selected = 0;
    chosen = new Set(canSelect() ? [0] : plan.items.map((_, i) => i));
    const summary = $('gallerySummary');
    const changed = plan.cleared?.length || 0;
    summary.textContent = [
      plan.summary,
      changed ? changed + ' approval' + (changed === 1 ? '' : 's') + ' will clear.' : '',
    ]
      .filter(Boolean)
      .join(' ');
    summary.hidden = !summary.textContent;
    $('glFormat').textContent = local
      ? cap(plan.items[0].scene.size) + ' · 3 directions'
      : plan.mode === 'edit'
        ? 'Before and after'
        : plan.mode === 'campaign'
          ? plan.items.length + ' samples'
          : 'Design proposal';
    content.setAttribute('aria-busy', 'false');
    alertUser();
    showGrid();
    if (local) toggleBrief(false);
    // Keep the comparison static until a deliberate Replay after an edit.
    if (plan.mode !== 'edit') animate(true);
  }
  function fail(e) {
    if (!active()) return;
    busy = false;
    dirty = true;
    content.setAttribute('aria-busy', 'false');
    if (!plan) content.innerHTML = '<p class="glEmpty">Check the brief and try again.</p>';
    syncActions();
    alertUser(e.message || 'Could not display this preview.');
  }
  if (local) {
    $('galleryEditBrief').setAttribute('aria-controls', 'galleryBrief');
    act('galleryEditBrief', () => toggleBrief(!root.classList.contains('glEdit')));
    async function generate() {
      if (!active() || busy) return;
      stopDrawing();
      const brief = Object.fromEntries(new FormData(form));
      for (const key of Object.keys(brief)) brief[key] = brief[key].trim();
      if (!brief.title) {
        alertUser('Enter a headline.');
        form.elements.title.focus();
        return;
      }
      busy = true;
      alertUser();
      syncActions();
      content.setAttribute('aria-busy', 'true');
      if (!plan)
        content.innerHTML = '<p class="glEmpty" role="status">Preparing three directions…</p>';
      const useBrand = $('galleryUseBrand').checked;
      form.inert = true;
      try {
        const result = await localStudioPlan(brief, { useBrand, refine: true });
        present(result);
      } catch (e) {
        fail(e);
      } finally {
        form.inert = false;
      }
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      generate();
    };
    function change() {
      dirty = true;
      stopDrawing();
      alertUser();
      syncActions();
    }
    form.oninput = change;
    act('galleryUsePage', () => {
      const s = design(),
        visible = s.layers.filter((l) => !l.hidden);
      const title =
        visible.find((l) => l.id === 'title' || l.role === 'title') ||
        visible.filter((l) => l.kind === 'text').sort((a, b) => b.px - a.px)[0];
      const read = (id) => visible.find((l) => l.id === id || l.role === id)?.text || '';
      const values = {
        title: title?.text || row()['name_' + lang],
        eyebrow: read('brand'),
        price: read('price'),
        cta: read('cta') || visible.find((l) => l.kind === 'button')?.text || '',
        subtitle: read('origin'),
        style: '',
        asset_id: '',
      };
      for (const [name, text] of Object.entries(values))
        form.elements[name].value = String(text).slice(0, name === 'title' ? 120 : 160);
      change();
      form.elements.title.focus();
    });
    generate();
  } else {
    if (!stillAllowed() || !incoming.current()) {
      close();
      throw Error('The shared version changed. Request a new preview.');
    }
    try {
      present(incoming);
    } catch (e) {
      close();
      throw e;
    }
  }
  return close;
}

// Values are materialised in regular layers so Rust, MCP and older exporters
// always see usable art. A deliberate local edit breaks only its own binding.
const kitSections = { colour: 'Colours', text: 'Text', type: 'Type', logo: 'Logos' };
const kitNames = { colour: 'colour', text: 'text variable', type: 'type style', logo: 'logo' };
const kitHex = (value) => typeof value === 'string' && /^#[a-fA-F0-9]{6}$/.test(value);
const kitId = (id) => typeof id === 'string' && /^u[a-z0-9]{1,31}$/.test(id);
const kitInstance = (l) => l.component && l.component.group !== l.component.id;
const kitType = (l) => ({
  font: l.font,
  px: l.px,
  weight: l.weight || 0,
  tracking: l.tracking || 0,
  leading: l.leading || 0,
  italic: !!l.italic,
  underline: !!l.underline,
});
const kitBackground = (obj) => Array.isArray(obj.layers) && !Object.hasOwn(obj, 'id');
function kitAccepts(l, kind) {
  if (kind === 'colour')
    return (
      kitBackground(l) ||
      ['rect', 'ellipse', 'art', 'button', 'checks', 'text', 'icon'].includes(l.kind)
    );
  if (!['text', 'button'].includes(l.kind)) return false;
  // Never detach catalogue or restaurant copy from its source.
  return (
    kind === 'type' ||
    (kind === 'text' && !['title', 'price', 'cta', 'restaurant-name'].includes(l.id))
  );
}
function kitRead(l, kind) {
  if (kind === 'colour') return (kitBackground(l) ? l.bg : l.fill).toUpperCase();
  return kind === 'type' ? kitType(l) : l.text;
}
function kitBinding(l, kind) {
  return kitBackground(l) ? kind === 'colour' && l.brandBackground : l.brandLinks?.[kind];
}
function kitLinked(l, item) {
  return (
    item &&
    kitBinding(l, item.kind) === item.id &&
    kitAccepts(l, item.kind) &&
    sameValues(
      kitRead(l, item.kind),
      item.kind === 'colour' ? item.value.toUpperCase() : item.value,
    )
  );
}
function kitUnlink(l, kind) {
  if (kitBackground(l)) delete l.brandBackground;
  else if (l.brandLinks) {
    delete l.brandLinks[kind];
    if (!Object.keys(l.brandLinks).length) delete l.brandLinks;
  }
}
function kitApply(l, item) {
  const { id, kind, value } = item;
  const changed = !sameValues(kitRead(l, kind), value);
  if (kitBackground(l)) {
    l.brandBackground = id;
    if (changed) l.bg = value;
  } else {
    (l.brandLinks ??= {})[kind] = id;
    if (changed) {
      if (kind === 'type') Object.assign(l, kitType(value));
      else l[kind === 'colour' ? 'fill' : 'text'] = value;
    }
  }
  return changed;
}
function detachBrandOverrides(scene) {
  const find = (id) => doc.brandKit?.find((entry) => entry.id === id);
  if (scene.brandBackground && !kitLinked(scene, find(scene.brandBackground)))
    delete scene.brandBackground;
  for (const l of scene.layers) {
    if (!l.brandLinks || l.locked) continue;
    for (const [kind, id] of Object.entries(l.brandLinks)) {
      if (!kitLinked(l, find(id))) kitUnlink(l, kind);
    }
  }
}

function kitLogoLayer(item) {
  const { kind, text, fill, width, height } = item.value;
  const scale = Math.min(280 / width, 210 / height);
  const w = Math.max(1, width * scale),
    h = Math.max(1, height * scale);
  return {
    id: uid(),
    kind,
    text,
    fill,
    w,
    h,
    x: (1080 - w) / 2,
    y: 54,
    label: item.name,
    font: 'sans',
    px: 48,
    align: 'center',
    hidden: false,
    opacity: 100,
    rotation: 0,
  };
}
function validateKitItem(item, base) {
  if (
    !item ||
    !kitId(item.id) ||
    typeof item.kind !== 'string' ||
    !Object.hasOwn(kitSections, item.kind) ||
    typeof item.name !== 'string' ||
    !item.name.trim() ||
    item.name.length > 48 ||
    /[\x00-\x1f\x7f]/.test(item.name)
  )
    throw Error('Enter a name of up to 48 characters.');
  const v = item.value;
  if (item.kind === 'colour' && !kitHex(v)) throw Error('Use a hex colour such as #5637E5.');
  if (
    item.kind === 'text' &&
    (typeof v !== 'string' || !v.trim() || v.length > 240 || enc.encode(v).length > 512)
  )
    throw Error('Enter up to 240 characters. Shorten words with special symbols if necessary.');
  if (
    item.kind === 'type' &&
    (!v ||
      !typefaces.some(([id]) => id === v.font) ||
      !Number.isFinite(v.px) ||
      v.px < 1 ||
      v.px > 1600 ||
      !Number.isInteger(v.weight) ||
      v.weight < 0 ||
      v.weight > 1000 ||
      !Number.isFinite(v.tracking) ||
      v.tracking < -200 ||
      v.tracking > 500 ||
      !Number.isFinite(v.leading) ||
      (v.leading !== 0 && (v.leading < 0.4 || v.leading > 5)) ||
      !sameValues(v, kitType(v)))
  )
    throw Error('Check the typeface, size, weight and spacing.');
  if (item.kind === 'logo') {
    if (
      !v ||
      !['image', 'vector'].includes(v.kind) ||
      !kitHex(v.fill) ||
      ![v.width, v.height].every((n) => Number.isFinite(n) && n > 0) ||
      typeof v.text !== 'string'
    )
      throw Error('Choose an SVG, PNG, JPEG or WebP logo.');
    // Run the same native validation used for inserted artwork before preview.
    render({ ...base, layers: [kitLogoLayer(item)] });
  }
}
function validateBrandKit(d) {
  if (d.brandKit !== undefined) {
    if (!Array.isArray(d.brandKit) || d.brandKit.length > 128)
      throw Error('Keep up to 128 items in the Brand Kit.');
    const ids = new Set(),
      names = new Set();
    const base = make(d.products[0], 'en', 'square');
    for (const item of d.brandKit) {
      validateKitItem(item, base);
      const name = item.kind + '/' + item.name.trim().toLowerCase();
      if (ids.has(item.id) || names.has(name)) throw Error('Duplicate Brand Kit item.');
      ids.add(item.id);
      names.add(name);
    }
  }
  // Standalone scenes may carry orphaned links. Their ordinary layer values
  // stay editable even without a project library.
  for (const s of Object.values(d.scenes)) {
    if (s.brandBackground !== undefined && !kitId(s.brandBackground))
      throw Error('Invalid background link.');
    for (const l of s.layers) {
      const refs = l.brandLinks;
      if (
        refs !== undefined &&
        (!refs ||
          typeof refs !== 'object' ||
          Array.isArray(refs) ||
          Object.entries(refs).some(
            ([kind, id]) => !['colour', 'text', 'type'].includes(kind) || !kitId(id),
          ))
      )
        throw Error('Invalid brand link.');
    }
  }
}

// A kit change owns one full checkpoint. Copy touched scenes first because
// page-level history entries hold references to earlier layer arrays.
function updateBrandKit(previous, entry, mode, targets) {
  const removing = mode === 'remove',
    unlink = mode === 'unlink';
  const valueChange = previous && !unlink && !sameValues(previous.value, entry.value);
  const id = key(),
    kind = entry.kind;
  const pages = new Set();
  if (kind !== 'logo' && (removing || valueChange)) {
    for (const [page, s] of Object.entries(doc.scenes)) {
      if (kitLinked(s, previous) || s.layers.some((l) => kitLinked(l, previous))) pages.add(page);
    }
  }
  if (mode === 'link' || unlink || mode === 'insert') pages.add(id);
  let sync = false;
  for (const page of pages) {
    const s = copyScene(doc.scenes[page] || design());
    let repaint = false;
    if (mode === 'insert' && page === id) {
      if (s.layers.length >= 100) throw Error('Remove a layer before adding a logo.');
      const logo = kitLogoLayer(entry);
      s.layers.push(logo);
      selectArtwork([logo]);
      repaint = true;
    }
    for (const l of [s, ...s.layers]) {
      if (l.locked || kitInstance(l)) continue;
      const target = page === id && targets.has(kitBackground(l) ? '' : l.id);
      const bound = kitLinked(l, previous);
      if (bound && (removing || (target && unlink))) kitUnlink(l, kind);
      else if ((target && mode === 'link') || (bound && valueChange))
        repaint = kitApply(l, entry) || repaint;
      else continue;
      if (l.component) sync = true;
    }
    if (repaint) {
      render(s);
      delete doc.approved[page];
    }
    doc.scenes[page] = s;
  }
  if (!unlink) {
    if (removing) doc.brandKit = doc.brandKit.filter((x) => x.id !== entry.id);
    else if (previous) doc.brandKit = doc.brandKit.map((x) => (x.id === entry.id ? entry : x));
    else doc.brandKit = [...(doc.brandKit || []), entry];
  }
  if (sync) refreshAllComponents();
}

function brandKitDialog(section = 'colour') {
  const project = doc,
    original = design(),
    page = key(),
    projectKit = doc.brandKit,
    items = projectKit || [];
  const chosen = original.layers.filter((l) => selection.has(l.id) || l.id === selected);
  const drafts = new Map();
  const colourChoices = pagePaints().slice(0, 8);
  dialog(
    'Brand Kit',
    `
    <div id="bkTabs" role="group" aria-label="Brand Kit sections">
      ${Object.entries(kitSections)
        .map(([kind, title]) => `<button type="button" data-kit="${kind}">${title}</button>`)
        .join('')}
    </div>
    <div id="bkPanel"><div id="bkLibrary"></div><div id="bkDetail"></div></div>`,
  );
  const tabs = $('bkTabs');
  tabs.onclick = (e) => {
    if (e.target.dataset.kit) open(e.target.dataset.kit);
  };
  function open(kind, focusId) {
    for (const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.kit === kind);
    const pool = items.filter((x) => x.kind === kind);
    const noun = kitNames[kind];
    const available = chosen.length
      ? chosen.filter((l) => !l.locked && !kitInstance(l) && kitAccepts(l, kind))
      : kind === 'colour'
        ? [original]
        : [];
    const targets = new Set(available.map((l) => (kitBackground(l) ? '' : l.id)));
    const active = pool.find((x) => available.some((l) => kitLinked(l, x)));
    const existing = focusId === undefined ? active || pool[0] : pool.find((x) => x.id === focusId);
    const creating = !existing;
    const count = available.length;
    const linked = existing && available.filter((l) => kitLinked(l, existing)).length;
    const canLink = count > 0 && linked !== count;
    const defaultName = {
      colour: chosen.length ? 'Accent' : 'Background',
      text: 'Tagline',
      type: 'Headline',
      logo: 'Primary logo',
    }[kind];
    const initialName = pool.length ? '' : defaultName;
    const cacheKey = existing?.id || kind;
    const selectedLogo =
      chosen.length === 1 &&
      ['image', 'vector'].includes(chosen[0].kind) &&
      !chosen[0].locked &&
      !kitInstance(chosen[0]) &&
      chosen[0];
    let value = existing?.value;
    if (creating) {
      if (kind === 'logo' && selectedLogo) {
        const { kind, text, fill, w, h } = selectedLogo;
        value = { kind, text, fill, width: w, height: h };
      } else if (available.length) value = kitRead(available[0], kind);
      else if (kind === 'type')
        value = kitType(original.layers.find((l) => l.kind === 'text') || { font: 'sans', px: 72 });
      else if (kind === 'text') value = '';
      else if (kind === 'colour') value = original.accent;
    }
    const draft = drafts.get(cacheKey) || {
      id: existing?.id || uid(),
      kind,
      name: existing?.name || initialName,
      value,
    };
    drafts.set(cacheKey, draft);
    value = draft.value;
    const usage = { pages: 0, links: 0, locked: 0 };
    if (existing && kind !== 'logo') {
      for (const scene of Object.values(doc.scenes)) {
        const refs = [scene, ...scene.layers].filter((l) => kitLinked(l, existing));
        usage.links += refs.length;
        if (refs.length) usage.pages++;
        usage.locked += refs.filter((l) => l.locked).length;
      }
    }
    const library = $('bkLibrary');
    library.innerHTML =
      '<div id="bkPreview"><img alt="Preview"><span></span></div>' +
      (pool.length ? button('bkNew', 'New ' + noun, 'plus', 'border') : '') +
      '<div id="bkList">' +
      pool
        .map((x) => {
          const subtitle =
            kind === 'type'
              ? typefaces.find(([id]) => id === x.value.font)[1] + ' · ' + x.value.px + ' px'
              : kind === 'logo'
                ? x.value.kind === 'vector'
                  ? 'SVG'
                  : 'PNG'
                : x.value;
          const mark =
            kind === 'colour'
              ? `<i style="background:${x.value}"></i>`
              : icon(kind === 'logo' ? 'photo' : kind === 'text' ? 'left' : 'text');
          return `<button type="button" data-variable="${x.id}" aria-pressed="${existing === x}">${mark}
        <span><b>${esc(x.name)}</b><small>${esc(subtitle)}</small></span>${x === active ? icon('link') : ''}</button>`;
        })
        .join('') +
      '</div>' +
      (pool.length
        ? ''
        : `<p>${kind === 'logo' ? 'Save a logo here to reuse it on any page.' : 'Save a ' + noun + ' in this project. Linked layers update together.'}</p>`);
    library.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      open(kind, b.dataset.variable || '');
    };
    if ($('bkNew')) $('bkNew').setAttribute('aria-pressed', String(creating));
    function fields() {
      if (kind === 'colour')
        return (
          color('bkPaint', 'Colour', value) +
          '<div class="bkSamples" role="group" aria-label="Colours in this design">' +
          colourChoices
            .map(
              (c) =>
                `<button type="button" value="${c}" style="--sample:${c}" aria-label="Use ${c}" title="${c}"></button>`,
            )
            .join('') +
          '</div>'
        );
      if (kind === 'text')
        return (
          '<label>Text<textarea id="bkText" maxlength="240" rows="3" placeholder="Write your tagline">' +
          esc(value) +
          '</textarea></label>'
        );
      if (kind === 'type')
        return (
          opts('bkFont', 'Typeface', typefaces, value.font) +
          '<div class="bkPair">' +
          numeric('bkPx', 'Max size (px)', value.px, 0.1) +
          numeric('bkWeight', 'Weight · 0 auto', value.weight) +
          '</div>' +
          '<div class="bkPair">' +
          numeric('bkTracking', 'Tracking (px)', value.tracking, 0.5) +
          numeric('bkLeading', 'Line height · 0 auto', value.leading, 0.05) +
          '</div>' +
          '<div class="bkChecks">' +
          ['italic', 'underline']
            .map(
              (k) =>
                `<label><input type="checkbox" id="bk${k}" ${value[k] ? 'checked' : ''}>${cap(k)}</label>`,
            )
            .join('') +
          '</div>'
        );
      return `<input hidden type="file" id="bkUpload" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg">
        ${button('bkChoose', value ? 'Replace logo' : 'Choose logo', 'upload')}
        <p>SVG, PNG, JPG or WebP. Inserted logos are independent copies.</p>`;
    }
    const scope =
      !chosen.length && kind === 'colour'
        ? 'Page background'
        : count && chosen.length === 1
          ? label(available[0]) + (linked ? ' · Linked' : ' · Selected')
          : count
            ? count + ' of ' + chosen.length + ' layers can link'
            : chosen.some((l) => kitInstance(l))
              ? 'Select the main component to link a variable.'
              : kind === 'text' &&
                  chosen.some((l) => ['title', 'price', 'cta', 'restaurant-name'].includes(l.id))
                ? 'Product and restaurant text stays linked to its source.'
                : kind === 'colour'
                  ? 'Select an editable fill or clear the selection for the background.'
                  : 'Select an unlocked text layer to link it.';
    const usageText = usage.links
      ? usage.links +
        (usage.links === 1 ? ' link' : ' links') +
        ' on ' +
        usage.pages +
        (usage.pages === 1 ? ' page' : ' pages') +
        (usage.locked ? ' · ' + usage.locked + ' locked, unchanged' : '')
      : 'No links yet';
    $('bkDetail').innerHTML = `<form id="bkForm" novalidate>
      <label>Name<input id="bkName" maxlength="48" autocomplete="off" value="${esc(draft.name)}" placeholder="Name this ${noun}"></label>
      ${fields()}
      ${kind === 'logo' ? '' : `<div class="bkSummary">${icon(linked ? 'link' : 'pointer')}<div><b>${esc(scope)}</b>${existing ? '<p>' + usageText + '</p>' : ''}</div>${linked ? button('bkUnlink', 'Unlink', '', '') : ''}</div>`}
      <p role="alert" id="bkError" hidden></p>
      <div id="bkActions">
        ${existing ? toolButton('bkRemove', 'trash', 'Remove ' + noun) : ''}
        ${button('bkSave', creating ? 'Save' : usage.links ? 'Update links' : 'Save', '', canLink || kind === 'logo' ? 'border' : 'primary')}
        ${kind === 'logo' ? button('bkInsert', 'Insert logo', 'plus', 'primary') : canLink ? button('bkLink', creating ? 'Save & link' : 'Link', 'link', 'primary') : ''}
      </div>
      <div id="bkConfirm" hidden><p>Remove this ${noun} from the kit? Artwork keeps its current appearance.</p>
        ${button('bkKeep', 'Cancel', '', 'border')}${button('bkDelete', 'Remove', '', 'border danger')}</div>
    </form>`;
    const form = $('bkForm'),
      image = library.querySelector('img'),
      issue = $('bkError');
    function warn(message) {
      issue.hidden = !message;
      issue.textContent = message;
    }
    function read() {
      draft.name = $('bkName').value.trim();
      if (kind === 'colour')
        draft.value = parsePaint($('bkPaintHex').value)?.toUpperCase() || $('bkPaintHex').value;
      if (kind === 'text') draft.value = $('bkText').value;
      if (kind === 'type')
        draft.value = {
          font: $('bkFont').value,
          px: Number($('bkPx').value),
          weight: Number($('bkWeight').value),
          italic: $('bkitalic').checked,
          underline: $('bkunderline').checked,
          tracking: Number($('bkTracking').value),
          leading: Number($('bkLeading').value),
        };
    }
    let frame;
    function preview() {
      if (!form.isConnected) return;
      const info = $('bkPreview').querySelector('span');
      const scene = copyScene(original);
      try {
        if (kind === 'logo') {
          if (!draft.value) {
            image.hidden = true;
            info.textContent = 'Upload a logo or select artwork on the canvas.';
            return;
          }
          validateKitItem({ ...draft, name: 'Preview' }, original);
          scene.layers.push(kitLogoLayer(draft));
        } else {
          if (kind === 'colour' && !kitHex(draft.value)) return;
          for (const l of [scene, ...scene.layers]) {
            if (l.locked || kitInstance(l)) continue;
            if (targets.has(kitBackground(l) ? '' : l.id) || kitLinked(l, existing))
              kitApply(l, draft);
          }
        }
        // Show a type specimen if this board has no eligible text to preview.
        if (
          ['type', 'text'].includes(kind) &&
          !count &&
          !scene.layers.some((l) => kitLinked(l, draft))
        ) {
          scene.size = 'square';
          scene.bg = '#FAF7EF';
          delete scene.dither;
          scene.layers = [
            {
              id: 'specimen',
              kind: 'text',
              text: kind === 'text' ? draft.value || 'Aa' : 'Aa Bb',
              font: 'sans',
              px: 240,
              align: 'center',
              fill: '#261B29',
              hidden: false,
              x: 40,
              y: 40,
              w: 1000,
              h: 1000,
              ...(kind === 'type' ? kitType(draft.value) : {}),
            },
          ];
        }
        image.src = thumbSvg(render(scene));
        image.hidden = false;
        info.textContent = '';
      } catch {
        image.hidden = true;
        info.textContent = 'Check the values to preview this design.';
      }
    }
    form.oninput = (e) => {
      warn('');
      if (kind === 'colour') {
        const chip = $('bkPaint'),
          hex = $('bkPaintHex');
        if (e.target === chip) hex.value = chip.value.toUpperCase();
        const code = parsePaint(hex.value);
        if (code) {
          chip.style.setProperty('--paint', code);
          chip.value = code;
        }
      }
      read();
      if (existing && usage.links && $('bkLink')) {
        const label = sameValues(existing.value, draft.value) ? 'Link' : 'Update & link';
        $('bkLink').innerHTML = icon('link') + label;
      }
      if (e.target !== $('bkName')) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(preview);
      }
    };
    if (kind === 'colour')
      form.querySelector('.bkSamples').onclick = (e) => {
        if (e.target.value) {
          $('bkPaintHex').value = e.target.value.toUpperCase();
          $('bkPaintHex').dispatchEvent(new Event('input', { bubbles: true }));
        }
      };
    if (kind === 'logo') {
      act('bkChoose', () => $('bkUpload').click());
      $('bkUpload').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';
        const buttons = form.querySelectorAll('button');
        for (const b of buttons) b.disabled = true;
        form.setAttribute('aria-busy', 'true');
        $('bkChoose').textContent = 'Reading logo…';
        try {
          const asset = await readArtwork(file);
          if (!form.isConnected || !$('modal').open) return;
          validateKitItem({ ...draft, name: 'Preview', value: asset }, original);
          draft.value = asset;
          if (!draft.name || (creating && draft.name === initialName))
            $('bkName').value = draft.name = artworkName(file).slice(0, 48);
          warn('');
          preview();
        } catch (e) {
          warn(e.message);
        } finally {
          for (const b of buttons) b.disabled = false;
          form.removeAttribute('aria-busy');
          form.querySelector('#bkChoose').innerHTML =
            icon('upload') + (draft.value ? 'Replace logo' : 'Choose logo');
        }
      };
    }
    function commit(mode) {
      if (form.hasAttribute('aria-busy')) return;
      const item = ['remove', 'unlink'].includes(mode) ? existing : draft;
      try {
        read();
        validateKitItem(item, original);
        if (creating && items.length >= 128)
          throw Error('Remove an item to keep the kit under 128 entries.');
        if (pool.some((x) => x !== existing && x.name.toLowerCase() === item.name.toLowerCase()))
          throw Error('This name is already in use. Choose a different name.');
        if (
          doc !== project ||
          key() !== page ||
          !sameValues(original, design()) ||
          doc.brandKit !== projectKit
        )
          throw Error('The project changed. Reopen Brand Kit to try again.');
      } catch (e) {
        warn(e.message);
        return;
      }
      closeDialog();
      edit(() => updateBrandKit(existing, structuredClone(item), mode, targets));
      if (!$('modal').open) {
        const done = {
          insert: 'Logo inserted',
          link: 'Linked',
          unlink: 'Unlinked',
          remove: 'Removed',
          save: creating ? 'Saved' : 'Updated',
        };
        toast(done[mode] + ' · ' + item.name);
      }
    }
    $('bkSave').type = 'submit';
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!$('bkActions').hidden) commit('save');
    };
    if ($('bkLink')) act('bkLink', () => commit('link'));
    if ($('bkInsert')) act('bkInsert', () => commit('insert'));
    if (existing) {
      if ($('bkUnlink')) act('bkUnlink', () => commit('unlink'));
      const confirmation = (show) => {
        $('bkActions').hidden = show;
        $('bkConfirm').hidden = !show;
        $(show ? 'bkKeep' : 'bkRemove').focus();
      };
      act('bkRemove', () => confirmation(true));
      act('bkKeep', () => confirmation(false));
      act('bkDelete', () => commit('remove'));
    }
    preview();
    if (focusId !== undefined) {
      if (existing) library.querySelector('[data-variable][aria-pressed="true"]').focus();
      else $('bkName').select();
    }
  }
  open(Object.hasOwn(kitSections, section) ? section : 'colour');
  tabs.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
}

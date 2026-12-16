// Designer-issued forms carry just one campaign. Returned files contain data
// only. The designer's saved project is the sole authority for editable fields.
const briefFields = {
  price_myr: 'Price (RM)',
  name_en: 'English name',
  name_ms: 'Malay name',
  cta_en: 'English action',
  cta_ms: 'Malay action',
  photo: 'Product photo',
  branch: 'Branch location',
  date: 'Promotion date',
};
function sixScenes(p) {
  return langs.flatMap((l) => Object.keys(SIZES).map((z) => design(p, l, z)));
}
function briefSlot(s) {
  return (
    s.layers.find(
      (a) => !a.hidden && a.opacity !== 0 && a.id === 'art' && ['art', 'image'].includes(a.kind),
    ) || s.layers.find((a) => !a.hidden && a.opacity !== 0 && a.kind === 'image')
  );
}
function briefBinding(a, l, map = {}) {
  if (a.hidden || a.opacity === 0 || !['text', 'button'].includes(a.kind)) return '';
  if (a.kind === 'text' && a.id === map.date) return 'date';
  if (a.kind === 'text' && a.id === map.branch) return 'branch';
  return a.id === 'price'
    ? 'price_myr'
    : a.id === 'title'
      ? 'name_' + l
      : a.id === 'cta'
        ? 'cta_' + l
        : '';
}
function briefUpdate(scene, changes, map) {
  const s = { ...scene };
  const slot = briefSlot(s);
  s.layers = s.layers.map((a) => {
    if (a === slot && changes.photo) {
      const { original, adjustments, photoId, ...frame } = a;
      return { ...frame, kind: 'image', text: changes.photo };
    }
    const id = briefBinding(a, s.lang, map);
    return id && Object.hasOwn(changes, id)
      ? { ...a, text: (id === 'price_myr' ? 'RM ' : '') + changes[id] }
      : a;
  });
  if (changes.price_myr) s.price = changes.price_myr;
  if (changes['name_' + s.lang]) s.name = changes['name_' + s.lang];
  if (changes['cta_' + s.lang]) s.cta = changes['cta_' + s.lang];
  return s;
}
function briefCheck(k, value) {
  if (typeof value !== 'string' || !Object.hasOwn(briefFields, k)) throw Error('Unexpected field.');
  if (k === 'photo') {
    if (value.length > 4000000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value))
      throw Error('Choose a smaller photo.');
    return value;
  }
  value = value.trim();
  if (k === 'price_myr') {
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) throw Error('Enter a price like 12.90.');
    return Number(value).toFixed(2);
  }
  if (!value || enc.encode(value).length > 240 || /[\u0000-\u001f\u007f]/.test(value))
    throw Error('Check ' + briefFields[k] + '. Use 1–240 bytes on a single line.');
  return value;
}
async function briefDigest(p) {
  if (!crypto.subtle)
    throw Error('Open Lukis over HTTPS or from a local file to use client forms.');
  const source = JSON.stringify([p, sixScenes(p)]);
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(source));
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
}
async function readClientProposal(file) {
  if (!file || file.size > 4100000) throw Error('Choose a Lukis changes file under 4.1 MB.');
  let proposal;
  try {
    proposal = JSON.parse(await file.text());
  } catch {
    throw Error('This is not a Lukis changes file.');
  }
  if (
    !proposal ||
    proposal.type !== 'lukis.changes.1' ||
    Object.keys(proposal).sort().join() !== 'changes,id,sku,type'
  )
    throw Error('Choose the original .lukis-changes file.');
  const { id, sku: code, changes } = proposal;
  const p = doc.products.find((p) => p.sku === code);
  const policy = doc.clientForms?.[code];
  if (!p || !policy || typeof id !== 'string' || policy.id !== id || !Array.isArray(policy.fields))
    throw Error(
      'Open the project saved after issuing this client form. A newer form replaces the previous one.',
    );
  if (
    !changes ||
    typeof changes !== 'object' ||
    Array.isArray(changes) ||
    !Object.keys(changes).length
  )
    throw Error('The client sent no changes.');
  if (
    (await briefDigest(p)) !== policy.hash ||
    p !== doc.products.find((q) => q.sku === code) ||
    policy !== doc.clientForms?.[code]
  )
    throw Error('This product has changed since the form was issued. Send a fresh form.');
  const next = { ...p },
    delta = {};
  for (const k of Object.keys(changes)) {
    if (
      !Object.hasOwn(briefFields, k) ||
      !policy.fields.includes(k) ||
      (['branch', 'date'].includes(k) && !policy.map?.[k])
    )
      throw Error('This form tried to edit a locked field.');
    const v = briefCheck(k, changes[k]);
    if (['price_myr', 'name_en', 'name_ms', 'cta_en', 'cta_ms'].includes(k)) next[k] = v;
    if (p[k] !== v) delta[k] = v;
  }
  if (!Object.keys(delta).length) throw Error('No values changed.');
  const original = JSON.stringify(doc),
    incoming = JSON.parse(original);
  incoming.products[doc.products.indexOf(p)] = next;
  const changed = [];
  for (const s of sixScenes(p)) {
    const patched = briefUpdate(s, delta, policy.map);
    const page = key(p, s.lang, s.size);
    if (render(s) === render(patched)) continue;
    if (overflow(patched)) throw Error('Check text fit on ' + page + '.');
    if (incoming.scenes[page] || delta.branch || delta.date || (delta.photo && briefSlot(s)))
      incoming.scenes[page] = patched;
    delete incoming.approved[page];
    changed.push(page);
  }
  if (!changed.length) throw Error('No visible pages changed.');
  if (enc.encode(JSON.stringify(incoming)).length > 60 * 1024 * 1024 - 512)
    throw Error('Use a smaller photo. The project would exceed 60 MB.');
  if (delta.photo) {
    const img = new Image();
    img.src = delta.photo;
    await img.decode();
    if (JSON.stringify(doc) !== original)
      throw Error('Reopen the changes after finishing your edits.');
  }
  incoming.focus = changed[0];
  return versionCompare(validate(incoming), 'Client edits · ' + code);
}

// These functions run in a separate offline file. Never close over document state.
async function briefApp(data, wasm64) {
  const { fields, pages, values, sku, id } = data;
  const form = $('fields'),
    msg = $('message'),
    send = $('send'),
    save = $('print');
  const imgs = pages.map((s) => {
    const figure = document.createElement('figure'),
      img = new Image(),
      caption = document.createElement('figcaption');
    img.alt = caption.textContent =
      (s.lang === 'en' ? 'English' : 'Bahasa Melayu') + ' · ' + s.size;
    figure.append(img, caption);
    $('preview').append(figure);
    return img;
  });
  let photo = '',
    changed = {},
    frames = [],
    timer,
    busy = false;
  const picture = async (input) => {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    busy = true;
    input.disabled = true;
    send.disabled = save.disabled = true;
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20000000)
        throw Error('Choose a PNG, JPG or WebP up to 20 MB.');
      busyText(msg, 'Loading photo');
      const bitmap = await createImageBitmap(file);
      try {
        photo = flatten(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close();
      }
      $('clear').hidden = false;
      busy = false;
      refresh();
    } catch (e) {
      busy = false;
      refresh();
      msg.textContent = e.message;
    } finally {
      input.disabled = false;
    }
  };
  for (const k of fields) {
    const label = document.createElement('label'),
      input = document.createElement('input');
    input.id = k;
    label.textContent = briefFields[k];
    label.append(input);
    form.append(label);
    if (k === 'photo') {
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = () => picture(input);
      const clear = document.createElement('button');
      clear.textContent = 'Restore artwork';
      clear.id = 'clear';
      clear.hidden = true;
      clear.onclick = () => {
        photo = '';
        clear.hidden = true;
        refresh();
      };
      form.append(clear);
    } else {
      input.value = values[k];
      input.maxLength = 240;
      if (k === 'price_myr') input.inputMode = 'decimal';
      input.oninput = () => {
        clearTimeout(timer);
        send.disabled = save.disabled = true;
        timer = setTimeout(refresh, 160);
      };
    }
  }
  function refresh() {
    try {
      changed = {};
      for (const k of fields) {
        if (k === 'photo') {
          if (photo) changed.photo = photo;
          continue;
        }
        const value = briefCheck(k, $(k).value);
        if (value !== values[k]) changed[k] = value;
      }
      frames = pages.map((scene) => {
        const s = briefUpdate(scene, changed, data.map);
        const svg = call({ op: 'render', scene: s });
        if (svg.includes('data-overflow="true"'))
          throw Error('Shorten the text for ' + s.lang + ' ' + s.size + '.');
        return { svg, width: 1080, height: SIZES[s.size] };
      });
      frames.forEach(
        (frame, i) =>
          (imgs[i].src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(frame.svg)),
      );
      send.disabled = busy || !Object.keys(changed).length;
      save.disabled = busy;
      msg.textContent = Object.keys(changed).length
        ? 'Send the changes file to your designer for review.'
        : 'Edit a field to prepare your changes.';
    } catch (e) {
      msg.textContent = e.message;
      send.disabled = save.disabled = true;
    }
  }
  send.onclick = () =>
    download(
      sku + '.lukis-changes',
      JSON.stringify({ type: 'lukis.changes.1', sku, id, changes: changed }),
      'application/json',
    );
  save.onclick = async () => {
    const files = [],
      batch = frames;
    busy = true;
    save.disabled = send.disabled = true;
    form.disabled = true;
    try {
      for (const [i, f] of batch.entries()) {
        busyText(msg, 'Preparing file ' + (i + 1) + ' of 6');
        files.push([
          sku + '-' + pages[i].lang + '-' + pages[i].size + '.png',
          await encodeFrame(f, 'png'),
        ]);
      }
      download(sku + '-6-png.zip', zip(files), 'application/zip');
      busy = false;
      refresh();
    } catch (e) {
      busy = false;
      refresh();
      msg.textContent = e.message;
    } finally {
      form.disabled = false;
    }
  };
  const binary = await decodeWasm(wasm64);
  wasm = (await WebAssembly.instantiate(binary, {})).instance.exports;
  refresh();
}

function briefHtml(data) {
  const config = JSON.stringify(data).replaceAll('<', '\\u003c');
  const code = [
    briefApp,
    busyText,
    decodeWasm,
    briefCheck,
    briefUpdate,
    briefBinding,
    briefSlot,
    call,
    download,
    zip,
    flatten,
    encodeFrame,
  ].join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">
 <title>Lukis · ${esc(data.sku)}</title>
 ${document.querySelector('link[rel="icon"][type="image/svg+xml"]').outerHTML}
 <style>
 ${ $('lukisTheme').textContent }
 *{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,sans-serif;color:var(--ink);background:var(--cream)}
 header{background:var(--surface);padding:16px 4%;border-bottom:1px solid var(--edge);display:flex;align-items:center;gap:16px}header b{display:flex;align-items:center;gap:7px;font-size:22px;letter-spacing:-1px}
 .wordmark{width:88px;height:auto;color:var(--brand-loop)}
 main{max-width:1400px;margin:auto;padding:32px 4%;display:grid;grid-template-columns:minmax(230px,300px) 1fr;gap:4%}
 aside{padding:22px;background:var(--surface);border:1px solid var(--line);border-radius:14px;align-self:start}
 h1{font-size:23px;margin:0 0 6px;letter-spacing:-.6px}p,figcaption{font-size:13px;color:var(--muted);margin:0 0 18px}
 fieldset{border:0;margin:0;padding:0;min-width:0}label{display:block;font-weight:600;font-size:13px;margin-bottom:12px}
 input,button{font:inherit;font-size:15px;border:1px solid var(--edge);width:100%;border-radius:8px;padding:10px;margin-top:5px;color:inherit;background:var(--surface)}
 input{font-weight:400}button{font-weight:600;cursor:pointer;margin:0 0 10px}button:disabled{opacity:.5;cursor:default}
 #send{background:var(--action);color:white;border-color:var(--action)}#message{margin:5px 0;color:var(--hover)}
 section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-content:start}
 figure{margin:0;display:flex;flex-direction:column;justify-content:center}img{width:100%;height:min(34vh,28vw);object-fit:contain}
 figcaption{text-align:center;margin:9px 0}footer{padding:12px 4%;font-size:12px;color:var(--muted)}pre{white-space:pre-wrap;overflow-wrap:anywhere}
 @media(max-width:760px){main{display:block;padding-top:16px}aside{margin-bottom:24px;padding:16px}section{gap:6px}figcaption{font-size:11px}input{font-size:16px}img{height:42vw}}
 ${$('waitStyles').textContent}
 </style><header><b>${document.querySelector('header .wordmark').outerHTML}</b> ${esc(data.sku)} · Client copy</header><main>
 <aside><h1>Update your designs</h1><p>Three sizes in English and Malay. The layout stays fixed. Your edits stay on this device.</p>
 <fieldset id="fields"></fieldset><button id="send" disabled>Download changes</button>
 <button id="print" disabled>Download 6 PNGs</button><p role="status" id="message">Opening artwork${waitDots.outerHTML}</p></aside>
 <section id="preview" aria-label="Artwork previews"></section></main>
 <footer>Offline editor · Changes are not saved when you close this file. <details><summary>Credits and licences</summary>
 <p>Lukis · AGPL-3.0-only · See the accompanying Lukis source ZIP for the code and licence.</p><pre>${esc(NOTICES)}</pre></details></footer>
 <script>'use strict';let wasm;const $=id=>document.getElementById(id),enc=new TextEncoder(),dec=new TextDecoder(),SIZES=${JSON.stringify(SIZES)},briefFields=${JSON.stringify(briefFields)},table=${JSON.stringify(table)};
 const waitDots=document.querySelector('.waitDots').cloneNode(true);
 ${code}
 briefApp(${config},'${wasm64}').catch(e=>$('message').textContent=e.message);
 <\/script></html>`;
}
function briefPages(p) {
  // Project metadata, crop originals, hidden layers, undo history and other
  // products must never be copied into the client HTML.
  const pick = (o, keys) =>
    Object.fromEntries(
      keys
        .split(' ')
        .filter((k) => Object.hasOwn(o, k))
        .map((k) => [k, o[k]]),
    );
  return sixScenes(p).map((s) => ({
    ...pick(s, 'version sku lang size name price cta bg accent'),
    ...(s.dither ? { dither: pick(s.dither, 'mode cell amount ink paper') } : {}),
    layers: s.layers
      .filter((a) => !a.hidden && a.opacity !== 0)
      .map((a) =>
        pick(
          a,
          'id kind text x y w h fill font align px hidden weight italic underline tracking leading rotation opacity',
        ),
      ),
  }));
}
function studioCheck(id, title, info, checked = false) {
  return (
    '<label class="st-check"><input type="checkbox" id="' +
    id +
    '" ' +
    (checked ? 'checked' : '') +
    '><span><b>' +
    esc(title) +
    '</b><small>' +
    esc(info) +
    '</small></span></label>'
  );
}
function studioPages(id, pages) {
  const tray = $(id);
  tray.replaceChildren();
  for (const s of pages) {
    const f = document.createElement('figure'),
      img = new Image(),
      cap = document.createElement('figcaption');
    img.src = thumbSvg(render(s));
    img.alt = cap.textContent = s.sku + ' · ' + s.lang.toUpperCase() + ' ' + s.size;
    f.append(img, cap);
    tray.append(f);
  }
}
function clientMenu() {
  const p = standalone() ? null : row();
  const pages = p ? briefPages(p) : [];
  const options = pages.flatMap((s) =>
    s.layers.filter((a) => a.kind === 'text' && !briefBinding(a, s.lang)),
  );
  const ids = new Map(options.map((a) => [a.id, a.text]));
  const fields = Object.keys(briefFields).filter((k) =>
    pages.some((s) =>
      k === 'photo' ? briefSlot(s) : s.layers.some((a) => briefBinding(a, s.lang) === k),
    ),
  );
  const maps = ['branch', 'date'];
  const fieldUI = fields
    .map((k) =>
      studioCheck(
        'permit-' + k,
        briefFields[k],
        k === 'photo' ? 'Replaces the illustration or first photo' : p[k],
        k !== 'photo',
      ),
    )
    .join('');
  const mapUI = !ids.size
    ? ''
    : maps
        .map(
          (k) =>
            '<label>' +
            briefFields[k] +
            '<select id="bind-' +
            k +
            '"><option value="">Locked</option>' +
            [...ids]
              .map(
                ([id, v]) =>
                  '<option value="' +
                  esc(id) +
                  '">' +
                  esc(v.slice(0, 32)) +
                  ' · ' +
                  esc(id) +
                  '</option>',
              )
              .join('') +
            '</select></label>',
        )
        .join('');
  dialog(
    'Client editor',
    '<div class="st-tools" id="clientMaker">' +
      (p
        ? '<p>Choose what the client can edit for <b>' +
          esc(p.sku) +
          '</b>. The HTML includes all six designs and their assets. Share it only with people you trust. Include the Lukis source ZIP with the form.</p>' +
          '<div class="st-strip" id="clientPages"></div><div class="st-grid">' +
          fieldUI +
          mapUI +
          '</div>' +
          '<p>Map a location or date to an existing text layer. Each change updates matching layers across sizes and languages. The layout stays fixed in this editor.</p>' +
          '<button id="issueClient" class="primary">Download client editor</button>' +
          '<p id="clientHelp">Save your project after downloading. A new form replaces this product’s previous form.</p>'
        : '<p>Open a campaign product to create a client editor. You can review a returned file here.</p>') +
      '<button id="readClient" class="border">Review client changes</button><input type="file" id="clientReturn" accept=".lukis-changes" hidden>' +
      '<div id="clientMessage" class="danger" role="alert"></div></div>',
  );
  const message = $('clientMessage');
  act('readClient', () => $('clientReturn').click());
  $('clientReturn').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f)
      try {
        await readClientProposal(f);
      } catch (err) {
        message.textContent = err.message;
      }
  };
  if (!p) return;
  studioPages('clientPages', pages);
  const issue = $('issueClient');
  issue.onclick = async () => {
    issue.disabled = true;
    message.textContent = '';
    try {
      const keys = fields.filter((k) => $('permit-' + k).checked),
        map = {},
        values = {};
      for (const k of keys) if (k !== 'photo') values[k] = p[k];
      for (const k of maps) {
        const id = $('bind-' + k)?.value;
        if (!id) continue;
        if (Object.values(map).includes(id))
          throw Error('Choose different text layers for the date and location.');
        keys.push(k);
        map[k] = id;
        values[k] = ids.get(id);
      }
      if (!keys.length) throw Error('Choose at least one editable field.');
      if (pages.some(overflow))
        throw Error('Fix the text on this product’s six designs before sharing.');
      const hash = await briefDigest(p);
      if (!issue.isConnected || !$('modal').open || row() !== p) return;
      const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (v) =>
        v.toString(16).padStart(8, '0'),
      ).join('');
      const html = briefHtml({ sku: p.sku, pages, fields: keys, map, id, values });
      const policy = { id, hash, map, fields: keys };
      edit(() => {
        doc.clientForms = { ...doc.clientForms, [p.sku]: policy };
      });
      if (doc.clientForms?.[p.sku] !== policy) return;
      download(p.sku + '-client.html', html, 'text/html');
      $('clientHelp').textContent =
        'Form issued. Save the project with this permission record before closing Lukis.';
      if (!$('storeBrief')) {
        const save = document.createElement('button');
        save.id = 'storeBrief';
        save.className = 'border';
        save.textContent = 'Save designer project';
        save.onclick = () => $('save').click();
        $('clientHelp').after(save);
      }
    } catch (e) {
      message.textContent = e.message;
    } finally {
      issue.disabled = false;
    }
  };
}

// Each target remembers the last proposed value for each inherited property.
// A difference on the target is a local edit. Never infer overrides from an
// approval flag or overwrite an edited property without an explicit choice.
function studioBaseline(p, l, z, scene) {
  const base = make(p, l, z);
  const t = findTemplate(scene.template);
  return t ? t.build(base) : base;
}
function studioSync(options) {
  const master = design(),
    source = key(),
    base = studioBaseline(row(), lang, size, master);
  const pages = [],
    links = { ...doc.masterLinks };
  let skipped = 0,
    protectedCount = 0;
  const proposed = [];
  for (const p of options.scope === 'product' ? [row()] : doc.products)
    for (const l of langs)
      for (const z of Object.keys(SIZES)) {
        const id = key(p, l, z);
        if (id === source || (options.scope === 'size' && z !== size)) continue;
        const scene = design(p, l, z);
        if ((scene.template || '') !== (master.template || '')) {
          skipped++;
          continue;
        }
        const baseline = studioBaseline(p, l, z, scene);
        const last = links[id],
          same = last?.source === source;
        const old = same ? last.values || {} : {},
          values = { ...old };
        const next = { ...scene, layers: scene.layers.map((a) => ({ ...a })) };
        const conflicts = last && !same ? ['Linked to another master'] : [];
        let changed = false;
        function put(dest, attr, value, original, label) {
          if (value === undefined || value === null) return;
          const k = (dest.id || 'page') + ':' + attr;
          const expected = Object.hasOwn(old, k) ? old[k] : original;
          values[k] = value;
          if (dest[attr] === value) return;
          if (dest.locked || dest[attr] !== expected || (last && !same)) {
            conflicts.push(label + ' ' + attr);
            if (!options.replace || dest.locked) return;
          }
          dest[attr] = value;
          changed = true;
        }
        if (options.colour) {
          for (const prop of ['bg', 'accent'])
            put(next, prop, master[prop], baseline[prop], 'Page');
        }
        for (const a of next.layers) {
          const matching = (s) => s.layers.find((b) => a.id === b.id && a.kind === b.kind);
          const from = matching(master),
            origin = matching(base),
            def = matching(baseline);
          if (!from) continue;
          const assign = (k, v = from[k]) => put(a, k, v, def?.[k], a.id);
          if (options.colour && !['image', 'vector'].includes(a.kind)) assign('fill');
          if (options.type && ['text', 'button'].includes(a.kind)) {
            for (const attr of [
              'font',
              'weight',
              'italic',
              'underline',
              'tracking',
              'leading',
              'align',
            ])
              assign(attr);
            if (z === size) assign('px');
            else if (origin?.px && def?.px) assign('px', (def.px * from.px) / origin.px);
          }
          if (options.brand && ['brand', 'origin'].includes(a.id) && a.kind === 'text')
            assign('text');
          if (options.position) {
            assign('rotation');
            for (const k of ['x', 'y', 'w', 'h']) {
              if (z === size) assign(k);
              else if (origin && def) {
                const ratio = ['y', 'h'].includes(k) ? SIZES[z] / SIZES[size] : 1;
                assign(k, def[k] + (from[k] - origin[k]) * ratio);
              }
            }
          }
        }
        if (!Object.keys(values).length) {
          skipped++;
          continue;
        }
        // Keeping local edits must also preserve an existing link to another master.
        if (!last || same || options.replace) links[id] = { source, values };
        if (conflicts.length) protectedCount++;
        if (changed) proposed.push(id);
        pages.push({ id, scene, next, conflicts, changed });
      }
  return { pages, links, skipped, protectedCount, proposed };
}
function masterMenu() {
  if (standalone())
    return dialog(
      'Shared design',
      '<p>Open a campaign product to sync styles or edit its English and Malay versions. Independent artboards keep their own layout.</p>',
    );
  const master = key();
  dialog(
    'Shared design',
    '<div id="studioMaster" class="st-tools"><div class="seg"><button id="layoutTab" class="active">Master sync</button><button id="copyTab">English &amp; Malay</button></div>' +
      '<div id="syncPane" class="st-tools"><p>Use <b>' +
      esc(master) +
      '</b> as the master. Reopen this panel after editing it to sync matching layers.</p>' +
      '<label>Apply to<select id="syncScope"><option value="product">Other versions of this product</option><option value="size">All products in this size</option><option value="all">All sizes and products</option></select></label>' +
      '<div class="st-grid">' +
      studioCheck('st-colour', 'Colours', 'Page, accent and fills', true) +
      studioCheck('st-type', 'Typography', 'Typeface, size and spacing') +
      studioCheck('st-position', 'Layout', 'Relative moves, size and rotation') +
      studioCheck('st-brand', 'Brand copy', 'Brand and origin layers') +
      '</div>' +
      '<p id="syncReport" role="status"></p><div id="syncInspect" class="st-tools"><select id="syncPage" aria-label="Preview a design"></select><div id="syncPreview" class="st-pair"></div><p id="syncFlags"></p></div>' +
      studioCheck(
        'st-replace',
        'Replace local overrides',
        'Also replace conflicting properties. Locked layers stay fixed.',
      ) +
      '<button id="syncApply" class="primary">Sync</button><small>Only matching layer IDs on the same template are included. Sync leaves product fields and extra layers alone. Undo reverts one batch.</small></div>' +
      '<div id="copyPane" class="st-tools" hidden></div><p id="syncError" class="danger" role="alert"></p></div>',
  );
  const sync = $('syncPane'),
    copy = $('copyPane'),
    apply = $('syncApply'),
    choose = $('syncPage'),
    msg = $('syncError');
  let plan;
  function preview() {
    const pair = plan.pages.find((e) => e.id === choose.value);
    if (!pair) return;
    studioPages('syncPreview', [pair.scene, pair.next]);
    const labels = $('syncPreview').querySelectorAll('figcaption');
    labels[0].textContent = 'Current';
    labels[1].textContent = 'After sync';
    $('syncFlags').textContent = pair.conflicts.length
      ? 'Local differences · ' + pair.conflicts.join(', ')
      : 'No conflicting changes.';
  }
  function refresh() {
    msg.textContent = '';
    apply.disabled = true;
    try {
      const settings = Object.fromEntries(
        ['colour', 'type', 'position', 'brand', 'replace'].map((k) => [k, $('st-' + k).checked]),
      );
      settings.scope = $('syncScope').value;
      plan = studioSync(settings);
      $('syncReport').textContent =
        plan.proposed.length +
        ' changes across ' +
        plan.pages.length +
        ' matching designs · ' +
        plan.protectedCount +
        ' with local differences · ' +
        plan.skipped +
        ' skipped';
      $('syncInspect').hidden = !plan.pages.length;
      $('st-replace').closest('label').hidden = !plan.protectedCount;
      const previous = choose.value;
      choose.replaceChildren();
      for (const e of plan.pages.slice().sort((a, b) => Number(b.changed) - Number(a.changed)))
        choose.add(
          new Option(
            e.id + (e.changed ? ' · changed' : '') + (e.conflicts.length ? ' · local edits' : ''),
            e.id,
          ),
        );
      if (plan.pages.some((e) => e.id === previous && (e.changed || !plan.proposed.length)))
        choose.value = previous;
      preview();
      apply.textContent = plan.proposed.length
        ? 'Update ' + plan.proposed.length + ' designs'
        : 'Link matching designs';
      apply.disabled =
        !plan.pages.length ||
        (!plan.proposed.length &&
          JSON.stringify(plan.links) === JSON.stringify(doc.masterLinks || {}));
    } catch (e) {
      msg.textContent = e.message;
    }
  }
  sync.onchange = (e) => {
    if (e.target === choose) {
      try {
        preview();
      } catch (e) {
        msg.textContent = e.message;
        apply.disabled = true;
      }
      return;
    }
    if (e.target !== $('st-replace')) $('st-replace').checked = false;
    refresh();
  };
  apply.onclick = () => {
    try {
      for (const p of plan.pages)
        if (p.changed && overflow(p.next))
          throw Error('Check text fit on ' + p.id + '. No changes applied.');
      closeDialog();
      edit(() => {
        for (const p of plan.pages)
          if (p.changed) {
            doc.scenes[p.id] = p.next;
            delete doc.approved[p.id];
          }
        doc.masterLinks = plan.links;
      });
      if (!$('modal').open)
        toast(plan.proposed.length + ' updated · ' + plan.pages.length + ' linked');
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  const show = (translate) => {
    sync.hidden = translate;
    copy.hidden = !translate;
    msg.textContent = '';
    $('layoutTab').classList.toggle('active', !translate);
    $('copyTab').classList.toggle('active', translate);
  };
  act('copyTab', () => {
    show(true);
    if (!copy.childElementCount) studioCopy(copy);
  });
  act('layoutTab', () => {
    show(false);
    refresh();
  });
  refresh();
}
function studioCopy(host) {
  const p = row(),
    fields = ['name_en', 'name_ms', 'cta_en', 'cta_ms'];
  const phrases = [
    ['Buy now', 'Beli sekarang'],
    ['Order now', 'Pesan sekarang'],
    ['Visit us', 'Kunjungi kami'],
    ['Book now', 'Tempah sekarang'],
    ['Shop now', 'Beli sekarang'],
    ['Learn more', 'Ketahui lebih lanjut'],
    ['Register now', 'Daftar sekarang'],
    ['Try it today', 'Cuba hari ini'],
    ['While stocks last', 'Selagi stok masih ada'],
    ['Free delivery', 'Penghantaran percuma'],
    ['Today only', 'Hari ini sahaja'],
    ['New arrival', 'Produk baharu'],
    ['Iced coffee', 'Kopi ais'],
    ['Hot coffee', 'Kopi panas'],
    ['Milk tea', 'Teh susu'],
    ['Iced tea', 'Teh ais'],
    ['Coffee', 'Kopi'],
    ['Tea', 'Teh'],
    ['Chocolate cake', 'Kek coklat'],
    ['Orange juice', 'Jus oren'],
  ];
  const glossary = call({ op: 'csv', input: sample }).flatMap((p) => [
    [p.name_en, p.name_ms],
    [p.cta_en, p.cta_ms],
  ]);
  host.innerHTML =
    '<p>One product, three sizes in each language. Type your own translations or try exact phrases from the offline glossary. Check every suggestion.</p>' +
    '<div class="st-grid">' +
    fields
      .map(
        (k) =>
          '<label>' +
          briefFields[k] +
          '<input id="local-' +
          k +
          '" maxlength="240" value="' +
          esc(p[k]) +
          '"></label>',
      )
      .join('') +
    '</div><div class="st-grid"><button class="border" id="toMalay">Suggest Malay</button><button class="border" id="toEnglish">Suggest English</button></div>' +
    '<p id="glossaryNote" role="status"></p><div id="localPages" class="st-strip"></div><p id="localFit" role="status"></p><button id="localApply" class="primary">Apply copy</button>';
  const input = (k) => $('local-' + k);
  let draft;
  function refresh() {
    const button = $('localApply');
    button.disabled = true;
    try {
      draft = { ...p };
      for (const k of fields) draft[k] = briefCheck(k, input(k).value);
      const updated = fields.filter((k) => draft[k] !== p[k]);
      const changes = Object.fromEntries(updated.map((k) => [k, draft[k]]));
      const pages = sixScenes(p).map((s) => briefUpdate(s, changes));
      studioPages('localPages', pages);
      const bad = pages.filter(overflow);
      if (bad.length)
        throw Error('Check text fit on ' + bad.map((s) => key(s, s.lang, s.size)).join(', ') + '.');
      const count = new Set(updated.map((k) => k.slice(-2))).size * 3;
      const linked = pages.filter((s) => s.layers.some((a) => briefBinding(a, s.lang))).length;
      $('localFit').textContent =
        linked +
        ' of 6 layouts use linked copy. Type fits its existing frame. Positions stay fixed.';
      button.disabled = !count;
      button.textContent = count ? 'Apply to ' + count + ' designs' : 'Apply copy';
    } catch (e) {
      $('localFit').textContent = e.message;
    }
  }
  function suggest(direction) {
    const other = direction ? 'en' : 'ms';
    const to = direction ? 'ms' : 'en';
    const missing = [];
    for (const k of ['name', 'cta']) {
      const term = input(k + '_' + other)
        .value.trim()
        .toLowerCase();
      const known = [...phrases, ...glossary].find(
        (pair) => pair[direction ? 0 : 1].toLowerCase() === term,
      );
      if (known) input(k + '_' + to).value = known[direction ? 1 : 0];
      else missing.push(k === 'name' ? 'product name' : 'action');
    }
    $('glossaryNote').textContent = missing.length
      ? 'No exact match for ' + missing.join(' or ') + '. Existing copy kept. Translate manually.'
      : 'Exact glossary matches. Review before applying.';
    refresh();
  }
  act('toMalay', () => suggest(true));
  act('toEnglish', () => suggest(false));
  host.oninput = () => {
    $('glossaryNote').textContent = '';
    refresh();
  };
  act('localApply', () => {
    closeDialog();
    edit(() => {
      syncProduct(p, draft);
      doc.products[doc.products.indexOf(p)] = draft;
    });
  });
  refresh();
}

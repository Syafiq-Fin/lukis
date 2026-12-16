// Author and review submissions locally. Nothing is sent or installed automatically.
// Only reviewed, static artwork is retained. Never mount an imported SVG as HTML.
const contributionLicences = ['CC0-1.0', 'CC-BY-4.0', 'MIT', 'AGPL-3.0-only'];
const contributionLimit = 6 * 1024 * 1024;

function packDatabase(mode, operation) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('lukis.collections', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('packs', { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('packs', mode);
      const result = operation(tx.objectStore('packs'));
      tx.oncomplete = () => { db.close(); resolve(result.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

async function restoreCommunityPacks() {
  try {
    const packs = await packDatabase('readonly', (s) => s.getAll());
    for (const pack of packs) registerCollection(pack);
    if (packs.length && section === 'elements') {
      elementOptions($('options'));
      tiles();
    }
  } catch { /* The built-in library is independent of browser storage. */ }
}

function checkSubmission(raw) {
  const text = (s, limit) => typeof s === 'string' && s.trim().length && s.length <= limit;
  if (raw?.format !== 'lukis-pack-v1' || !text(raw.name, 64) || !text(raw.author, 80) ||
      !text(raw.source, 240) || !collectionStyles.includes(raw.style) ||
      !contributionLicences.includes(raw.license) || !collectionTypes.slice(0,-1).includes(raw.category) ||
      !text(raw.notice, 50000) || !Array.isArray(raw.items) || !raw.items.length || raw.items.length > 100)
    throw Error('Choose a Lukis pack with author, source, licence and 1–100 SVGs.');
  const id = 'local-' + crypto.randomUUID();
  const pack = {
    id, community: true, format: raw.format, name: raw.name.trim(), author: raw.author.trim(),
    source: raw.source.trim(), category: raw.category, style: raw.style, license: raw.license,
    notice: raw.notice, tags: '', items: [],
  };
  const names = new Set();
  for (const item of raw.items) {
    if (!text(item?.name, 96) || names.has(item.name.trim().toLowerCase()) ||
        !text(item.svg, 512000) || typeof item.tags !== 'string' || item.tags.length > 800)
      throw Error('Use unique names and one static SVG under 500 KB for each element.');
    names.add(item.name.trim().toLowerCase());
    // Validate both the exportable XML envelope and the editor's normalized drawing.
    let svg = item.svg.trim().replace(/^<\?xml\s+[^?]*\?>\s*/i, '');
    if (!/^<svg[\s>]/.test(svg) || /<\?|<!DOCTYPE|<!ENTITY|<style\b|\b(?:href|src)\s*=|url\s*\(\s*[^#\s]/i.test(svg))
      throw Error('Remove linked files, stylesheets and embedded content from ' + item.name + '.');
    if (!/<svg\b[^>]*\sxmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const { width, height } = parseVector(svg);
    pack.items.push({ id: id + '-' + pack.items.length, name: item.name.trim(),
      tags: item.tags, style: collectionStyles.includes(item.style) ? item.style : raw.style,
      svg, w: width, h: height });
  }
  return pack;
}

function packSubmission(pack) {
  return JSON.stringify({
    format: 'lukis-pack-v1', name: pack.name, category: pack.category, style: pack.style,
    author: pack.author, license: pack.license, notice: packNotice(pack), source: pack.source || 'Lukis',
    items: pack.items.map((item) => ({ name: item.name, tags: item.tags, style: item.style,
      svg: item.svg || elementSvg(item) })),
  });
}

function packNotice(pack) {
  if (pack.notice) return pack.notice;
  if (pack.license === 'AGPL-3.0-only') return ART_NOTICES.lukis;
  return ART_NOTICES[pack.id.split('-')[0]];
}

async function downloadCollection(pack) {
  try {
    await openCollection(pack);
    const files = pack.items.map((item) => [
      'svg/' + item.id + '.svg', enc.encode(item.svg || elementSvg(item)),
    ]);
    files.push(['LICENSE.txt', enc.encode(packNotice(pack))]);
    files.push(['CREDITS.txt', enc.encode([pack.name, pack.author, pack.license, pack.source || 'Lukis'].join('\n'))]);
    files.push([pack.id + '.lukis-pack.json', enc.encode(packSubmission(pack))]);
    download(pack.id + '.zip', zip(files), 'application/zip');
  } catch (e) { error(e); }
}

function showPackTools(list, pack) {
  const note = document.createElement('p');
  note.className = 'packCaption';
  note.textContent = [pack.author, pack.license, pack.items.length + ' elements'].join(' · ');
  list.append(note);
  const actions = document.createElement('div');
  actions.className = 'packTools';
  actions.innerHTML = button('downloadCollection', 'Get SVGs', 'download', 'border') +
    button('shareCollection', 'Pack file', 'box', 'border') +
    (pack.community ? button('removeCollection', '', 'trash', 'border') : '');
  list.append(actions);
  act('downloadCollection', () => downloadCollection(pack));
  $('shareCollection').title = 'Download for import into another Lukis editor';
  act('shareCollection', async () => {
    try {
      await openCollection(pack);
      download(pack.id + '.lukis-pack.json', packSubmission(pack), 'application/json');
    } catch (e) { error(e); }
  });
  if (!pack.community) return;
  $('removeCollection').setAttribute('aria-label', 'Remove pack from this browser');
  act('removeCollection', () => {
    dialog('Remove pack?', '<p>Remove ' + esc(pack.name) +
      ' from this browser? Existing designs keep their artwork.</p>' +
      button('confirmPackRemoval', 'Remove pack', '', 'danger border'));
    act('confirmPackRemoval', async () => {
      try {
        await packDatabase('readwrite', (s) => s.delete(pack.id));
        const state = collectionState;
        state.sets = state.sets.filter((p) => p !== pack);
        state.all = state.all.filter((item) => item.pack !== pack);
        for (const item of pack.items) state.byId.delete(item.id);
        closeDialog();
        changeCollectionPage('Packs');
      } catch (e) { error(e); }
    });
  });
}

function createCommunityPack() {
  const choices = (id, label, values) => opts(id, label, values.map((v) => [v, v]), values[0]);
  dialog('Create an element pack',
    '<form id="newPack" class="packForm">' +
    '<p class="communityNote">Bundle your own SVGs for review or sharing. Files stay on this device.</p>' +
    '<label>Collection name<input id="packName" maxlength="64" required></label>' +
    '<label>Creator credit<input id="packAuthor" maxlength="80" required></label>' +
    '<label>Source or portfolio<input id="packSource" maxlength="240" required placeholder="Original artwork or a source URL"></label>' +
    '<div class="assetButtons">' + choices('packType', 'Type', collectionTypes.slice(0,-1)) +
    choices('packStyle', 'Style', collectionStyles) + '</div>' +
    '<label>Licence<select id="packLicense" required><option value="">Choose a licence</option>' +
    contributionLicences.map((s) => '<option>' + s + '</option>').join('') + '</select></label>' +
    '<label>Copyright and licence notice<textarea id="packNotice" maxlength="50000" required></textarea></label>' +
    '<label>Search keywords<input id="packTags" maxlength="500" placeholder="kuih, dessert, manisan"></label>' +
    '<label>1–100 SVGs, up to 6 MB combined<input id="packFiles" type="file" accept=".svg" multiple required></label>' +
    '<p class="danger" id="packIssue" role="alert"></p>' +
    '<button type="submit" class="primary">Review collection</button></form>');
  $('newPack').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const files = Array.from($('packFiles').files);
    try {
      if (files.length > 100 || files.reduce((n, f) => n + f.size, 0) > contributionLimit)
        throw Error('Choose up to 100 SVG files totalling 6 MB or less.');
      const tags = $('packTags').value;
      const raw = {
        format: 'lukis-pack-v1', name: $('packName').value, author: $('packAuthor').value,
        source: $('packSource').value, category: $('packType').value, style: $('packStyle').value,
        license: $('packLicense').value, notice: $('packNotice').value,
        items: await Promise.all(files.map(async (f) => ({
          name: f.name.replace(/\.svg$/i, '').replaceAll(/[-_]/g, ' '), tags, svg: await f.text(),
        }))),
      };
      if (form.isConnected && $('modal').open) reviewSubmission(checkSubmission(raw), true);
    } catch (e) { if ($('packIssue')) $('packIssue').textContent = e.message; }
  };
}

function importCommunityPack() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    if (!input.files.length) return;
    try {
      const file = input.files[0];
      if (file.size > 8 * 1024 * 1024) throw Error('Choose a pack under 8 MB.');
      reviewSubmission(checkSubmission(JSON.parse(await file.text())), false);
    } catch (e) { error(e instanceof SyntaxError ? 'Choose a .lukis-pack.json file.' : e); }
  };
  input.click();
}

function reviewSubmission(pack, created) {
  dialog('Review collection',
    '<div class="packForm"><strong>' + esc(pack.name) + ' · ' + pack.items.length + ' elements</strong>' +
    '<div class="packReview"></div><p class="communityNote">' +
    esc([pack.author, pack.category, pack.style, pack.license, pack.source].join(' · ')) +
    '</p><details><summary>Copyright and licence notice</summary><pre>' + esc(pack.notice) + '</pre></details>' +
    '<label class="confirmPack"><input type="checkbox" id="confirmRights">' +
    (created ? 'I own these designs or have permission to distribute them under this licence.' :
      'I have checked the creator credit, source and licence. I have permission to use this artwork.') +
    '</label><div class="assetButtons">' + button('installPack', 'Add to library', 'plus', 'primary') +
    button('submitPack', 'Save submission', 'download', 'border') +
    '</div><p class="communityNote">This checks file structure and declared credits. You review the rights. Nothing is uploaded.</p></div>');
  for (const item of pack.items) {
    const img = document.createElement('img');
    img.alt = img.title = item.name;
    img.src = thumbSvg(item.svg);
    $('dialogBody').querySelector('.packReview').append(img);
  }
  const enable = () => { $('installPack').disabled = $('submitPack').disabled = !$('confirmRights').checked; };
  enable();
  on('confirmRights', enable);
  act('submitPack', () => download(pack.id + '.lukis-pack.json', packSubmission(pack), 'application/json'));
  act('installPack', async () => {
    try {
      if (collectionState.sets.some((p) => p.name === pack.name && p.author === pack.author))
        throw Error('This collection is already installed. Remove its previous copy before importing again.');
      $('installPack').disabled = true;
      await packDatabase('readwrite', (s) => s.add(pack));
      registerCollection(pack);
      closeDialog();
      changeCollectionPage('Browse', pack);
      toast('Collection installed in this browser');
    } catch (e) { error(e); }
  });
}

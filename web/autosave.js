// The revision pointer is published only after a complete draft is durable.
// Keep the v3 checkpoint for small projects and browsers without IndexedDB.
// Photo-heavy edits never stringify or synchronously rewrite the image data.
const draftKey = 'lukis.v3';
const draftInlineLimit = 96 * 1024;
let draftLoaded = false,
  draftFault = '',
  draftConnection;
let draftPhotos = new Map(),
  draftStored = null,
  draftPending,
  draftWriting;
let draftTick,
  draftSequence = 0;

function draftDB() {
  if (!draftConnection)
    draftConnection = new Promise((resolve, reject) => {
      const req = indexedDB.open('lukis.autosave', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('drafts');
        req.result.createObjectStore('photos');
      };
      req.onblocked = () => reject(Error('Browser database blocked'));
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          draftPhotos.clear();
          draftConnection = undefined;
        };
        resolve(db);
      };
    });
  return draftConnection;
}

// Track the exact revision as well as the project and branch. A second
// open tab can never silently adopt a new revision under an older canvas.
async function readAutosave() {
  let checkpoint = null;
  try {
    versionLastWrite = localStorage.getItem(versionsPointer);
    checkpoint = localStorage.getItem(draftKey);
  } catch {
    draftFault = 'Browser storage is unavailable. Save your project to a file.';
    return null;
  }
  let ref;
  try {
    ref = JSON.parse(versionLastWrite);
  } catch {}
  draftStored = ref?.token;
  if (!ref?.indexed && (checkpoint !== null || !draftStored)) {
    draftLoaded = checkpoint !== null;
    return checkpoint;
  }
  try {
    const db = await draftDB();
    const record = await new Promise((resolve, reject) => {
      // Read metadata and its image references in the same snapshot.
      const tx = db.transaction(['drafts', 'photos']);
      const get = tx.objectStore('drafts').get(draftStored);
      let entry;
      get.onsuccess = () => {
        entry = get.result;
        const photos = tx.objectStore('photos');
        if (
          !entry ||
          !Array.isArray(entry.images) ||
          typeof entry.body !== 'string' ||
          !entry.images.every((item) => Array.isArray(item) && typeof item[3] === 'string')
        ) {
          tx.abort();
          return;
        }
        for (const id of new Set(entry.images.map((item) => item[3]))) {
          const file = photos.get(id);
          file.onsuccess = () => {
            if (typeof file.result !== 'string') tx.abort();
            else draftPhotos.set(file.result, id);
          };
        }
      };
      tx.oncomplete = () => resolve(entry);
      tx.onabort = () => reject(tx.error);
    });
    if (!record) throw Error('Missing autosave');
    let raw = record.body;
    if (record.images.length) {
      const draft = JSON.parse(raw);
      const images = new Map([...draftPhotos].map(([data, id]) => [id, data]));
      for (const [page, index, key, id] of record.images) {
        if (
          !Object.hasOwn(draft.scenes, page) ||
          !['text', 'original'].includes(key) ||
          !Number.isInteger(index) ||
          !images.has(id)
        )
          throw Error('Missing photo');
        draft.scenes[page].layers[index][key] = images.get(id);
      }
      raw = JSON.stringify(draft);
    }
    draftLoaded = true;
    return raw;
  } catch {
    // Never write a sample or fallback over a temporarily inaccessible draft.
    draftFault =
      checkpoint === null
        ? 'Cannot read your autosave. Saving is paused. Reopen with browser storage enabled.'
        : 'Showing an earlier checkpoint. Autosave is paused until storage is available. Reload to retry.';
    return checkpoint;
  }
}

// A photo can appear on many artboards. Persist each immutable string once,
// then write only lightweight references when the layer moves.
function draftSnapshot(inline) {
  const photos = new Map(),
    images = [];
  if (inline !== null) return { photos, record: { body: inline, images } };
  const scenes = Object.create(null);
  for (const [page, scene] of Object.entries(doc.scenes)) {
    const layers = scene.layers.map((layer, index) => {
      if (layer.kind !== 'image') return layer;
      const copy = { ...layer };
      for (const field of ['text', 'original']) {
        const data = layer[field];
        if (!data) continue;
        const id = photos.get(data) || draftPhotos.get(data) || uid();
        photos.set(data, id);
        images.push([page, index, field, id]);
        copy[field] = ''; // Reserve the key so round trips preserve layer field order.
      }
      return copy;
    });
    scenes[page] = { ...scene, layers };
  }
  const body = JSON.stringify({ ...doc, scenes, focus: key() });
  return { photos, record: { body, images } };
}

function draftPublish(marker, inline) {
  versionCheckSave();
  const previous = inline !== null ? localStorage.getItem(draftKey) : null;
  if (inline !== null) localStorage.setItem(draftKey, inline);
  try {
    localStorage.setItem(versionsPointer, marker);
  } catch (e) {
    if (inline !== null) {
      if (previous === null) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, previous);
    }
    throw e;
  }
  versionLastWrite = marker;
  if (typeof syncGuestFrames === 'function') syncGuestFrames();
}

function draftStatus(message = '', pending = false) {
  const status = $('status');
  if (message && status.title !== message) toast(message);
  status.classList.toggle('unsaved', !!message);
  status.innerHTML = message
    ? 'Save to file'
    : pending
      ? 'Saving…'
      : icon('check') + '<span>Saved locally</span>';
  status.title =
    message ||
    (pending
      ? 'Saving to this browser…'
      : 'Saved in this browser. Save a project file to keep a portable copy.');
}

function draftWarning(err) {
  return (
    draftFault ||
    (pauseAutosave
      ? 'Autosave paused. Open Project to download the unreadable draft.'
      : err?.message?.startsWith('Newer work')
        ? err.message
        : 'Could not save locally. Use Save project to keep your work.')
  );
}

// Delete only the superseded revision. Never clear the database, as other
// tabs can be writing an independent revision at the same time.
function draftRetire(db, token, keep) {
  if (!token) return;
  try {
    const tx = db.transaction(['drafts', 'photos'], 'readwrite');
    const drafts = tx.objectStore('drafts');
    const get = drafts.get(token);
    get.onsuccess = () => {
      if (!Array.isArray(get.result?.images)) return;
      drafts.delete(token);
      for (const [, , , id] of get.result.images)
        if (!keep.has(id)) tx.objectStore('photos').delete(id);
    };
  } catch {} // Obsolete records do not affect the committed draft.
}

async function draftWrite(job) {
  const { token, sequence, inline, ref } = job;
  const stale = () => sequence !== draftSequence;
  let db,
    staged = false;
  try {
    db = await draftDB();
    if (stale()) return false;
    versionCheckSave();
    const { photos, record } = draftSnapshot(inline);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['drafts', 'photos'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      try {
        for (const [data, id] of photos)
          if (!draftPhotos.has(data)) tx.objectStore('photos').put(data, id);
        tx.objectStore('drafts').put(record, token);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
    staged = true;
    if (stale()) {
      draftRetire(db, token, new Set(draftPhotos.values()));
      return false;
    }
    versionCheckSave();
    if (inline === null) draftPublish(JSON.stringify({ ...ref, token, indexed: true }), null);
    draftRetire(db, draftStored, new Set(photos.values()));
    draftStored = token;
    draftPhotos = photos;
    if (inline === null) draftStatus();
    return true;
  } catch (err) {
    if (staged) draftRetire(db, token, new Set(draftPhotos.values()));
    if (stale()) return false;
    if (inline !== null) return true; // Already saved in the local checkpoint.
    try {
      versionCheckSave();
      draftPublish(JSON.stringify({ ...ref, token }), serializeProject());
      draftStatus();
      return true;
    } catch (error) {
      draftStatus(draftWarning(error));
      return false;
    }
  }
}

async function flushAutosave() {
  clearTimeout(draftTick);
  if (draftWriting) return;
  while (draftPending) {
    const job = (draftWriting = draftPending);
    draftPending = null;
    job.resolve(await draftWrite(job));
    draftWriting = null;
  }
}

function save() {
  // Invalidate work on the previous revision immediately, even when the
  // updated draft is large enough to save asynchronously or cannot be saved.
  if (typeof clearGuestFrames === 'function') clearGuestFrames();
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  const sequence = ++draftSequence;
  draftPending?.resolve(false);
  draftPending = null;
  try {
    if (pauseAutosave) throw Error('Paused');
    versionCheckSave();
    if (versionStarting) {
      versionStarting = false;
      draftStatus();
      return true;
    }
    const ref = versionIdentity(),
      token = uid();
    let inline = null;
    if (projectChars() <= draftInlineLimit) {
      try {
        const raw = serializeProject();
        draftPublish(JSON.stringify({ ...ref, token }), raw);
        inline = raw;
      } catch (e) {
        if (e.name !== 'QuotaExceededError') throw e;
      }
    }
    draftStatus('', inline === null);
    // Fold bursts of changes into one background write, away from the
    // pointer/keyboard callback. One outstanding transaction at most.
    const done = new Promise((resolve) => {
      draftPending = { sequence, ref, token, inline, resolve };
    });
    clearTimeout(draftTick);
    draftTick = setTimeout(flushAutosave, 0);
    return inline === null ? done : true;
  } catch (e) {
    draftStatus(draftWarning(e));
    return false;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushAutosave();
});
window.addEventListener('beforeunload', (event) => {
  if (
    (draftPending || draftWriting)?.inline !== null &&
    (draftPending || draftWriting)?.sequence === draftSequence
  ) {
    flushAutosave();
    event.preventDefault();
    event.returnValue = true;
  }
});

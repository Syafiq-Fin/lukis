// Cutout masks use the stored photo's coordinates, before crop, rotation or colour edits.
function cutCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
}
function cutPhoto(photo, mask) {
  const g = cutCanvas(photo.width, photo.height);
  g.drawImage(photo, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  return g.canvas;
}

async function loadPhotoMask(data, image) {
  if (
    typeof data !== 'string' ||
    data.length > 4000000 ||
    !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data)
  )
    throw Error('Invalid mask');
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const d = new DataView(bytes.buffer);
  if (
    d.getUint32(0) !== 0x89504e47 ||
    d.getUint32(16) !== image.width ||
    d.getUint32(20) !== image.height
  )
    throw Error('Wrong mask size');
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const m = cutCanvas(image.width, image.height);
  m.drawImage(bitmap, 0, 0);
  bitmap.close();
  return m.canvas;
}

// Smooth only at boundaries, weighting nearby samples by colour distance in the source.
function cutRefine(photo, g) {
  const { width: w, height: h } = photo;
  const rgb = cutCanvas(w, h);
  rgb.drawImage(photo, 0, 0);
  const pixels = rgb.getImageData(0, 0, w, h).data;
  const out = g.getImageData(0, 0, w, h),
    a = out.data.slice();
  const weights = Float32Array.from({ length: 766 }, (_, d) => 1 / (1 + (d / 55) ** 2));
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) * 4;
      const center = a[p + 3];
      if (
        (center === 0 || center === 255) &&
        a[p - 1] === center &&
        a[p + 7] === center &&
        a[p + 3 - 4 * w] === center &&
        a[p + 3 + 4 * w] === center
      )
        continue;
      let total = 0,
        alpha = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const q = p + 4 * (j * w + i);
          const diff =
            Math.abs(pixels[p] - pixels[q]) +
            Math.abs(pixels[p + 1] - pixels[q + 1]) +
            Math.abs(pixels[p + 2] - pixels[q + 2]);
          const wt = weights[diff] / (1 + i * i + j * j);
          total += wt;
          alpha += a[q + 3] * wt;
        }
      out.data[p + 3] = (alpha / total - 128) * 1.12 + 128;
    }
  g.putImageData(out, 0, 0);
}
function editCutout({ photo, savedMask, root, onFinish, direct }) {
  const w = photo.width,
    h = photo.height,
    host = root.closest('dialog');
  const online = location.protocol === 'https:' || location.protocol === 'http:';
  const canSelect =
    online &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    !!globalThis.crypto?.subtle;
  const panel = document.createElement('div');
  panel.id = 'cutTools';
  panel.innerHTML = `<div class="cutStage">
    <div id="cutArea"><canvas id="cutCanvas" tabindex="0" aria-label="Photo. Tap a subject or use the arrow keys and Enter."></canvas></div>
    <div id="cutHint" role="status" aria-live="polite"></div></div>
    <div class="cutOpts">
    <div class="cutHead">Select subject</div>
    <button id="cutAuto" class="primary">Remove background</button>
    <div class="cutRow"><button id="cutKeep">+ Keep</button><button id="cutDrop">− Remove</button></div>
    <p id="cutInfo"></p>
    <div class="cutHead">Touch up</div>
    <div class="cutRow"><button id="cutErase">Erase</button><button id="cutRestore">Restore</button></div>
    <label for="cutSize">Brush size <output id="cutPx"></output></label>
    <input id="cutSize" type="range" min="1" max="120" value="28">
    <button id="cutRefine">Refine edges</button>
    <div class="cutHead">Preview</div>
    <div class="cutRow"><button id="cutGrid" aria-pressed="true">Grid</button><button id="cutDark">Dark</button><button id="cutWhite">White</button></div>
    <label><input id="cutBefore" type="checkbox"> Show original</label>
    <p>The selection uses the whole photo. Your crop and colour edits apply afterwards.</p>
    </div>
    <div class="cutFoot"><button id="cutUndo" disabled>Undo</button><button id="cutReset">Reset</button>
    <button id="cutCancel">Cancel</button><button id="cutApply" class="primary">${direct ? 'Apply' : 'Done'}</button></div>`;
  root.hidden = true;
  root.after(panel);
  $('dialogTitle').textContent = 'Cut out image';
  const el = (id) => panel.querySelector('#cut' + id);
  const preview = el('Canvas'),
    hint = el('Hint'),
    area = el('Area');
  const m = cutCanvas(w, h),
    view = preview.getContext('2d'),
    history = [];
  preview.width = w;
  preview.height = h;
  preview.style.setProperty('--ratio', w / h);
  if (savedMask) m.drawImage(savedMask, 0, 0);
  else m.fillRect(0, 0, w, h);
  let mode = canSelect && !savedMask ? 'Keep' : 'Erase',
    points = [],
    active = !!savedMask,
    busy = false,
    stroke = null,
    worker = null,
    timer,
    frame;
  let target = { x: 0.5, y: 0.5 },
    keyboard = false,
    manual = !!savedMask,
    changed = false;
  const instruction = () =>
    mode === 'Keep'
      ? 'Tap the subject to keep it.'
      : mode === 'Drop'
        ? 'Tap an unwanted area to remove it.'
        : 'Paint over the area to ' + mode.toLowerCase() + '.';
  el('Info').textContent = canSelect
    ? 'Tap the photo to select. The main button starts at the centre. MagicTouch downloads on first use and runs on this device.'
    : 'Smart selection needs the online editor and a compatible browser. The brushes work offline.';
  function draw() {
    view.globalCompositeOperation = 'source-over';
    view.clearRect(0, 0, w, h);
    view.drawImage(photo, 0, 0);
    if (!el('Before').checked && active) {
      view.globalCompositeOperation = 'destination-in';
      view.drawImage(m.canvas, 0, 0);
      view.globalCompositeOperation = 'source-over';
    }
    if (keyboard) {
      const scale = w / Math.max(1, preview.clientWidth);
      view.beginPath();
      view.arc(
        target.x * w,
        target.y * h,
        (mode === 'Keep' || mode === 'Drop' ? 7 : +el('Size').value / 2) * scale,
        0,
        2 * Math.PI,
      );
      view.strokeStyle = '#fff';
      view.lineWidth = 3 * scale;
      view.stroke();
      view.strokeStyle = '#17262c';
      view.lineWidth = scale;
      view.stroke();
    }
  }
  function refresh(message) {
    for (const id of ['Keep', 'Drop', 'Erase', 'Restore'])
      el(id).setAttribute('aria-pressed', mode === id);
    for (const id of ['Auto', 'Keep', 'Drop'])
      el(id).disabled = !canSelect || busy || (id === 'Drop' && !points.length);
    for (const id of ['Erase', 'Restore', 'Reset', 'Apply', 'Refine', 'Size'])
      el(id).disabled = busy || (id === 'Refine' && !active);
    el('Undo').disabled = !history.length || busy;
    el('Px').textContent = el('Size').value + ' px';
    panel.setAttribute('aria-busy', String(busy));
    hint.textContent = message || instruction();
    preview.style.cursor = busy ? 'progress' : 'crosshair';
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }
  function save() {
    if (history.length >= Math.min(12, Math.max(1, Math.floor(28000000 / (w * h * 4)))))
      history.shift();
    history.push({ image: m.getImageData(0, 0, w, h), active, manual, points, changed });
    changed = true;
  }
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    cancelAnimationFrame(frame);
  }
  function exit(apply) {
    const result = active ? m.canvas : null;
    if (apply && changed && active && result.toDataURL('image/png').length > 4000000) {
      refresh('The mask is too large. Use a smaller image.');
      return;
    }
    stop();
    host.removeEventListener('close', stop);
    panel.remove();
    root.hidden = false;
    $('dialogTitle').textContent = 'Edit image';
    if (apply) onFinish(changed ? result : savedMask);
    else if (direct) closeDialog();
    if (!direct) $('photoCut').focus();
  }
  host.addEventListener('close', stop, { once: true });
  function failure() {
    stop();
    busy = false;
    mode = 'Erase';
    refresh('Selection unavailable. Retry online or use the brushes.');
  }
  async function select(next) {
    if (!canSelect || busy) return;
    busy = true;
    keyboard = false;
    el('Before').checked = false;
    refresh(worker ? 'Updating selection…' : 'Loading MagicTouch and preparing the photo…');
    timer = setTimeout(failure, 120000);
    try {
      let bitmap;
      if (!worker) {
        bitmap = await createImageBitmap(photo);
        if (!panel.isConnected || !busy) {
          bitmap.close();
          return;
        }
        worker = new Worker('/cutout-v1/worker.js');
      }
      worker.onerror = failure;
      worker.onmessage = ({ data }) => {
        if (!panel.isConnected) return;
        if (data.status) {
          hint.textContent = data.status;
          return;
        }
        if (data.error || data.width !== w || data.height !== h || data.alpha?.length !== w * h)
          return failure();
        clearTimeout(timer);
        busy = false;
        if (!data.alpha.some((v) => v > 90)) {
          mode = 'Keep';
          refresh('No subject found. Try a point inside the subject.');
          return;
        }
        const out = m.createImageData(w, h);
        for (let i = 0; i < data.alpha.length; i++) out.data[4 * i + 3] = data.alpha[i];
        save();
        m.putImageData(out, 0, 0);
        active = true;
        manual = false;
        points = next;
        refresh(
          'Check the edges. Tap to ' + (mode === 'Drop' ? 'remove' : 'keep') + ' another area.',
        );
      };
      worker.postMessage({ bitmap, points: next }, bitmap ? [bitmap] : []);
    } catch {
      failure();
    }
  }
  function point(e) {
    const b = preview.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(0.99999, (e.clientX - b.left) / b.width)),
      y: Math.max(0, Math.min(0.99999, (e.clientY - b.top) / b.height)),
    };
  }
  function paint(pos, last) {
    const radius = (+el('Size').value * w) / Math.max(1, preview.clientWidth) / 2;
    m.globalCompositeOperation = mode === 'Erase' ? 'destination-out' : 'source-over';
    m.lineCap = 'round';
    m.lineWidth = 2 * radius;
    m.beginPath();
    if (last) {
      m.moveTo(last.x * w, last.y * h);
      m.lineTo(pos.x * w, pos.y * h);
      m.stroke();
    } else {
      m.arc(pos.x * w, pos.y * h, radius, 0, 2 * Math.PI);
      m.fill();
    }
    m.globalCompositeOperation = 'source-over';
    active = true;
    manual = true;
    points = [];
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }
  function start(pos, e) {
    if (busy || stroke) return;
    el('Before').checked = false;
    if (mode === 'Keep' || mode === 'Drop')
      return select([...points, { ...pos, keep: mode === 'Keep' }]);
    save();
    if (e) {
      preview.setPointerCapture(e.pointerId);
      stroke = { id: e.pointerId, pos };
    }
    paint(pos);
    refresh();
  }
  preview.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    keyboard = false;
    target = point(e);
    start(target, e);
  };
  preview.onpointermove = (e) => {
    if (!stroke || stroke.id !== e.pointerId) return;
    const pos = point(e);
    paint(pos, stroke.pos);
    stroke.pos = pos;
  };
  preview.onlostpointercapture = () => {
    stroke = null;
  };
  preview.onkeydown = (e) => {
    if (busy) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      start(target);
      return;
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (!d) return;
    e.preventDefault();
    keyboard = true;
    const step = e.shiftKey ? 0.05 : 0.005;
    target = {
      x: Math.min(0.999, Math.max(0, target.x + d[0] * step)),
      y: Math.min(0.999, Math.max(0, target.y + d[1] * step)),
    };
    draw();
  };
  preview.onblur = () => {
    keyboard = false;
    draw();
  };
  el('Auto').onclick = () => {
    mode = 'Keep';
    select([{ x: 0.5, y: 0.5, keep: true }]);
  };
  for (const id of ['Keep', 'Drop', 'Erase', 'Restore'])
    el(id).onclick = () => {
      mode = id;
      el('Before').checked = false;
      refresh(
        manual && mode === 'Keep'
          ? 'Tap to replace this mask with a new selection. Undo restores it.'
          : '',
      );
    };
  el('Before').onchange = draw;
  el('Size').oninput = () => {
    el('Px').textContent = el('Size').value + ' px';
    draw();
  };
  for (const id of ['Grid', 'Dark', 'White'])
    el(id).onclick = () => {
      area.dataset.bg = id;
      for (const k of ['Grid', 'Dark', 'White']) el(k).setAttribute('aria-pressed', k === id);
    };
  el('Undo').onclick = () => {
    const old = history.pop();
    if (!old) return;
    m.putImageData(old.image, 0, 0);
    ({ active, manual, points, changed } = old);
    if (mode === 'Drop' && !points.length) mode = 'Keep';
    el('Before').checked = false;
    refresh('Last edit undone.');
  };
  el('Reset').onclick = () => {
    save();
    m.fillRect(0, 0, w, h);
    points = [];
    active = false;
    manual = false;
    mode = canSelect ? 'Keep' : 'Erase';
    el('Before').checked = false;
    refresh();
  };
  el('Refine').onclick = () => {
    save();
    cutRefine(photo, m);
    points = [];
    manual = true;
    mode = 'Erase';
    el('Before').checked = false;
    refresh('Smoothed the edge. Undo to compare.');
  };
  el('Cancel').onclick = () => exit(false);
  el('Apply').onclick = () => exit(true);
  refresh();
  preview.focus();
  if (direct && canSelect && !savedMask) el('Auto').click();
}

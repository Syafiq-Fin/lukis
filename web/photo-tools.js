// The source PNG and normalised crop live with the layer in the .lukis project.
// Both the CLI and browser renderer receive the same portable, edited PNG.
async function openPhotoTools(direct = false) {
  const selectedImage = layer();
  if (!selectedImage || selectedImage.kind !== 'image') return;
  const source = selectedImage.original ?? selectedImage.text;
  const cropRatios = ['original', '1:1', '4:5', '3:2', '16:9', '9:16'];
  const neutral = {
    crop: 'original',
    rotation: 0,
    flip: false,
    flipY: false,
    zoom: 100,
    x: 0.5,
    y: 0.5,
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const state = { ...neutral };
  const saved = selectedImage.adjustments;
  let mask = null,
    masked = null;
  for (const key of Object.keys(neutral)) {
    const v = saved?.[key];
    if (key === 'crop' && cropRatios.includes(v)) state.crop = v;
    if (key === 'rotation' && [0, 90, 180, 270].includes(v)) state.rotation = v;
    if (key === 'flip' || key === 'flipY') state[key] = v === true;
    if (!Number.isFinite(v)) continue;
    if (key === 'zoom') state.zoom = clamp(v, 100, 400);
    if (key === 'x' || key === 'y') state[key] = clamp(v, 0, 1);
    if (['brightness', 'contrast', 'saturation', 'warmth'].includes(key))
      state[key] = clamp(v, -100, 100);
  }
  const effects = ['brightness', 'contrast', 'saturation', 'warmth'];
  const looks = {
    Natural: [0, 0, 0, 0],
    Vivid: [3, 15, 30, 4],
    Film: [7, -8, -12, 32],
    Mono: [3, 18, -100, 0],
  };
  const ui = (key) => document.getElementById('photo' + key[0].toUpperCase() + key.slice(1));
  function range(key, label, low = -100, high = 100) {
    const id = 'photo' + key[0].toUpperCase() + key.slice(1);
    return (
      '<div class="ptRange"><label for="' +
      id +
      '">' +
      label +
      '</label><output id="' +
      id +
      'Value" for="' +
      id +
      '"></output>' +
      '<input id="' +
      id +
      '" type="range" min="' +
      low +
      '" max="' +
      high +
      '" step="1"></div>'
    );
  }
  dialog(
    'Edit image',
    `<div id="photoTools">
    <div class="ptStage">
      <div class="ptViewport">
        <canvas id="photoPreview" width="1" height="1" tabindex="0" aria-label="Image preview. Drag or use arrow keys to position the crop" aria-describedby="photoHint"></canvas>
      </div>
      <p id="photoHint">Drag or use arrow keys to reposition the crop.</p>
    </div>
    <div class="ptOptions">
      <button type="button" id="photoCut" disabled>Cut out subject</button>
      <div class="ptTop"><h3>Crop</h3><span id="photoPixels"></span></div>
      <select aria-label="Crop aspect ratio" id="photoCrop">${cropRatios
        .map(
          (c) =>
            '<option value="' + c + '">' + (c === 'original' ? 'Original ratio' : c) + '</option>',
        )
        .join('')}</select>
      <div class="ptRow">
        <button type="button" id="photoRotate" title="Rotate 90 degrees clockwise">Rotate 90°</button>
        <button type="button" id="photoFlip" aria-label="Flip horizontally" title="Flip horizontally">Flip H</button>
        <button type="button" id="photoFlipY" aria-label="Flip vertically" title="Flip vertically">Flip V</button>
      </div>
      ${range('zoom', 'Zoom', 100, 400)}
      <div class="ptTop"><h3>Adjust</h3><button type="button" id="photoCenter">Centre crop</button></div>
      <div class="ptRow ptLooks">${Object.keys(looks)
        .map((k) => '<button type="button" data-look="' + k + '">' + k + '</button>')
        .join('')}</div>
      ${effects.map((key) => range(key, key[0].toUpperCase() + key.slice(1))).join('')}
    </div>
    <div class="ptFoot">
      <button type="button" id="photoReset">Reset</button>
      <button type="button" id="photoCancel" class="border">Cancel</button>
      <button type="button" id="photoApply" class="primary" disabled>Apply</button>
    </div>
  </div>`,
  );
  const root = ui('tools'),
    preview = ui('preview'),
    host = root.closest('dialog');
  const current = () => root.isConnected && host.open;
  const stop = () => {
    cancelAnimationFrame(frame);
    image?.close();
    image = null;
  };
  let image = null,
    frame = 0,
    drag = null;
  host.addEventListener('close', stop, { once: true });
  ui('cancel').onclick = closeDialog;
  // A malformed scene must never cause a request to a third-party URL.
  try {
    const prefix = 'data:image/png;base64,';
    if (typeof source !== 'string' || !source.startsWith(prefix) || source.length > 4000000)
      throw Error();
    const raw = atob(source.slice(prefix.length));
    if (raw.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || raw.slice(12, 16) !== 'IHDR') throw Error();
    const pixels = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const header = new DataView(pixels.buffer);
    const width = header.getUint32(16),
      height = header.getUint32(20);
    if (!width || !height || width > 4096 || height > 4096) throw Error();
    image = await createImageBitmap(new Blob([pixels], { type: 'image/png' }), {
      imageOrientation: 'none',
    });
    if (saved?.cutout) {
      mask = await loadPhotoMask(saved.cutout, image);
      masked = cutPhoto(image, mask);
    }
    if (!current()) {
      stop();
      return;
    }
  } catch {
    if (current()) error('Cannot read this image. Reinsert a valid PNG, JPG or WebP file.');
    return;
  }

  function bounds() {
    const sideways = state.rotation % 180 !== 0;
    const w = sideways ? image.height : image.width;
    const h = sideways ? image.width : image.height;
    const [rw, rh] = state.crop.split(':').map(Number);
    const ratio = state.crop === 'original' ? w / h : rw / rh;
    const cw = (Math.min(w, h * ratio) * 100) / state.zoom;
    const ch = cw / ratio;
    return { w, h, cw, ch, dx: Math.max(0, w - cw), dy: Math.max(0, h - ch) };
  }
  function paintPhoto(canvas, limit) {
    const { w, h, cw, ch, dx, dy } = bounds();
    const scale = Math.min(1, limit / Math.max(cw, ch));
    canvas.width = Math.max(1, Math.round(cw * scale));
    canvas.height = Math.max(1, Math.round(ch * scale));
    if (canvas === preview) canvas.style.setProperty('--pt-aspect', canvas.width / canvas.height);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.scale(canvas.width / cw, canvas.height / ch);
    g.translate(w / 2 - dx * state.x, h / 2 - dy * state.y);
    g.scale(state.flip ? -1 : 1, state.flipY ? -1 : 1);
    g.rotate((state.rotation * Math.PI) / 180);
    g.drawImage(masked || image, -image.width / 2, -image.height / 2);
    g.resetTransform();
    if (!effects.some((k) => state[k])) return;
    const bitmap = g.getImageData(0, 0, canvas.width, canvas.height);
    const data = bitmap.data;
    const light = state.brightness * 1.26;
    const factor = 1 + state.contrast / 100;
    const shift = light + 128 * (1 - factor);
    const sat = 1 + state.saturation / 100;
    const heat = state.warmth * 0.57;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const value = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      data[i] = (value + (r - value) * sat) * factor + shift + heat;
      data[i + 1] = (value + (g - value) * sat) * factor + shift;
      data[i + 2] = (value + (b - value) * sat) * factor + shift - heat;
    }
    g.putImageData(bitmap, 0, 0);
  }
  function refresh() {
    for (const k of ['zoom', ...effects]) {
      ui(k).value = state[k];
      ui(k + 'Value').textContent = Math.round(state[k]) + (k === 'zoom' ? '%' : '');
    }
    ui('crop').value = state.crop;
    for (const k of ['flip', 'flipY']) ui(k).setAttribute('aria-pressed', String(state[k]));
    for (const b of root.querySelectorAll('[data-look]')) {
      b.setAttribute(
        'aria-pressed',
        String(effects.every((k, i) => state[k] === looks[b.dataset.look][i])),
      );
    }
    const { cw, ch, dx, dy } = bounds();
    const scale = Math.min(1, 1100 / Math.max(cw, ch));
    ui('pixels').textContent =
      Math.max(1, Math.round(cw * scale)) + ' × ' + Math.max(1, Math.round(ch * scale)) + ' px';
    ui('hint').textContent =
      dx > 0.001 || dy > 0.001
        ? 'Drag or use arrow keys to reposition the crop.'
        : 'Zoom in or choose a crop to reposition the image.';
    preview.classList.toggle('ptMovable', dx > 0.001 || dy > 0.001);
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (current() && image) paintPhoto(preview, 780);
    });
  }
  for (const k of ['zoom', ...effects])
    ui(k).oninput = (e) => {
      state[k] = +e.target.value;
      refresh();
    };
  ui('crop').onchange = (e) => {
    state.crop = e.target.value;
    refresh();
  };
  ui('rotate').onclick = () => {
    state.rotation = (state.rotation + 90) % 360;
    [state.flip, state.flipY] = [state.flipY, state.flip];
    [state.x, state.y] = [1 - state.y, state.x];
    refresh();
  };
  ui('center').onclick = () => {
    state.x = state.y = 0.5;
    refresh();
  };
  for (const k of ['flip', 'flipY'])
    ui(k).onclick = () => {
      state[k] = !state[k];
      const axis = k === 'flip' ? 'x' : 'y';
      state[axis] = 1 - state[axis];
      refresh();
    };
  for (const b of root.querySelectorAll('[data-look]'))
    b.onclick = () => {
      effects.forEach((k, i) => {
        state[k] = looks[b.dataset.look][i];
      });
      refresh();
    };
  ui('reset').onclick = () => {
    mask = masked = null;
    Object.assign(state, neutral);
    refresh();
  };
  preview.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const box = preview.getBoundingClientRect();
    drag = {
      left: e.clientX,
      top: e.clientY,
      x: state.x,
      y: state.y,
      width: box.width,
      height: box.height,
    };
    preview.setPointerCapture(e.pointerId);
  };
  preview.onpointermove = (e) => {
    if (!drag || !preview.hasPointerCapture(e.pointerId)) return;
    const { cw, ch, dx, dy } = bounds();
    if (dx > 0.001)
      state.x = clamp(drag.x - ((e.clientX - drag.left) * cw) / (drag.width * dx), 0, 1);
    if (dy > 0.001)
      state.y = clamp(drag.y - ((e.clientY - drag.top) * ch) / (drag.height * dy), 0, 1);
    refresh();
  };
  preview.onlostpointercapture = () => {
    drag = null;
  };
  preview.onkeydown = (e) => {
    const delta = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
      e.key
    ];
    if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.15 : 0.025;
    const { dx, dy } = bounds();
    if (dx > 0.001) state.x = clamp(state.x + delta[0] * step, 0, 1);
    if (dy > 0.001) state.y = clamp(state.y + delta[1] * step, 0, 1);
    refresh();
  };
  ui('apply').onclick = () => {
    if (!image || layer()?.id !== selectedImage.id) return;
    const plain =
      !mask &&
      state.crop === 'original' &&
      !state.rotation &&
      !state.flip &&
      !state.flipY &&
      state.zoom === 100 &&
      !effects.some((k) => state[k]);
    const baked = document.createElement('canvas');
    let data = source,
      ratio = image.width / image.height;
    if (!plain) {
      for (const limit of mask ? [1500, 1320, 1100, 960, 820] : [1100, 960, 820]) {
        paintPhoto(baked, limit);
        data = baked.toDataURL('image/png');
        if (data.length <= 4000000) break;
      }
      ratio = baked.width / baked.height;
    }
    if (!data.startsWith('data:image/png;base64,') || data.length > 4000000) {
      ui('hint').textContent = 'The image is too large. Try a tighter crop.';
      return;
    }
    closeDialog();
    changeLayer((a) => {
      const page = SIZES[design().size];
      const centreX = a.x + a.w / 2,
        centreY = a.y + a.h / 2;
      if (plain) {
        delete a.original;
        delete a.adjustments;
      } else {
        a.original = source;
        a.adjustments = { ...state };
        if (mask) a.adjustments.cutout = mask.toDataURL('image/png');
      }
      a.text = data;
      if (a.cover) {
        a.w = Math.max(1080, page * ratio);
        a.h = a.w / ratio;
        a.x = (1080 - a.w) / 2;
        a.y = (page - a.h) / 2;
        return;
      }
      a.w = Math.max(1, Math.min(a.w, page * ratio, 1080));
      a.h = Math.max(1, Math.min(page, a.w / ratio));
      a.x = clamp(centreX - a.w / 2, 0, 1080 - a.w);
      a.y = clamp(centreY - a.h / 2, 0, page - a.h);
    });
  };
  refresh();
  ui('apply').disabled = false;
  const launchCutout = (quick) => {
    if (!image || !current()) return;
    editCutout({
      photo: image,
      savedMask: mask,
      root,
      direct: quick,
      onFinish: (next) => {
        mask = next;
        masked = mask ? cutPhoto(image, mask) : null;
        refresh();
        if (quick) ui('apply').click();
      },
    });
  };
  ui('cut').disabled = false;
  ui('cut').onclick = () => launchCutout(false);
  if (direct === true) launchCutout(true);
}

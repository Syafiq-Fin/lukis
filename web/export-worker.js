// The DOM decodes SVG. The worker handles Rust layout, SVG, supported
// PNG encodes, editable metadata, CRCs and ZIP assembly. Single files and
// browsers that block blob workers can use the same loop on the main thread.
async function renderBatch(job, raster, progress, parallel = 1, signal) {
  const { items, formats, density, alpha, editableImage } = job;
  const files = new Array(items.length * formats.length);
  let next = 0,
    completed = 0,
    bytes = 0;
  async function consume() {
    while (next < items.length) {
      const i = next++;
      const { name, product, lang, size, layer, scene } = items[i];
      try {
        const page = scene ?? make(product, lang, size);
        let frame;
        for (const [j, type] of formats.entries()) {
          if (signal?.aborted) return;
          let data;
          if (type === 'json') {
            const editable = layer ? { ...page, dither: undefined, layers: [layer] } : page;
            data = enc.encode(JSON.stringify(editable, null, 2));
          } else {
            frame ??= exportFrame(page, layer, alpha);
            data = type === 'svg' ? enc.encode(frame.svg) : await raster(frame, type, density);
            if (editableImage && (type === 'svg' || type === 'png'))
              data = embedDesign(data, type, page, layer);
          }
          if (signal?.aborted) return;
          bytes += data.length;
          if (bytes > 300000000)
            throw Error('This ZIP exceeds 300 MB. Choose fewer files or a lower resolution.');
          // Raster encodes can finish out of order. Preserve the preview order.
          files[i * formats.length + j] = [name + '.' + type, data];
          progress(++completed);
          if (signal && completed % 5 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        }
      } catch (err) {
        throw Error(name + ' · ' + err.message);
      }
    }
  }
  await Promise.all(Array.from({ length: parallel }, consume));
  if (!signal?.aborted) return files.length === 1 ? files[0][1] : zip(files);
}

function exportWorkerMain() {
  const pending = new Map();
  let jobHasLayers = false;
  let next = 0;
  let canEncode =
    typeof OffscreenCanvas === 'function' &&
    typeof OffscreenCanvas.prototype.convertToBlob === 'function';
  function raster(frame, format, density) {
    const id = next++;
    return new Promise((resolve, reject) => {
      // Avoid extra image buffers on large or custom layers.
      const bitmap =
        canEncode &&
        format === 'png' &&
        density === 1 &&
        frame.width === 1080 &&
        frame.height <= 1920 &&
        !jobHasLayers;
      const request = { id, frame, format, density };
      pending.set(id, { resolve, reject, request });
      postMessage({ ...request, bitmap });
    });
  }
  onmessage = async ({ data }) => {
    if (data.id !== undefined) {
      const task = pending.get(data.id);
      if (data.bitmap) {
        const image = data.bitmap;
        try {
          const canvas = new OffscreenCanvas(image.width, image.height);
          const ctx = canvas.getContext('bitmaprenderer');
          if (ctx) ctx.transferFromImageBitmap(image);
          else canvas.getContext('2d').drawImage(image, 0, 0);
          const blob = await canvas.convertToBlob({ type: 'image/png' });
          task.resolve(new Uint8Array(await blob.arrayBuffer()));
        } catch {
          // Partial OffscreenCanvas support. Request the original DOM path once.
          canEncode = false;
          postMessage(task.request);
          return;
        } finally {
          image.close();
        }
      } else if (data.error) task.reject(Error(data.error));
      else task.resolve(data.bytes);
      pending.delete(data.id);
      return;
    }
    try {
      wasm = new WebAssembly.Instance(data.module, {}).exports;
    } catch {
      postMessage({ unavailable: true });
      return;
    }
    postMessage({ ready: true });
    try {
      // At 1× a page is at most 1080 × 1920. Limit layers and scaled
      // exports to one canvas, as a single one can need 128 MiB.
      const job = data.job;
      jobHasLayers = !!job.items[0].layer;
      const parallel =
        job.density === 1 && !jobHasLayers
          ? Math.min(3, navigator.hardwareConcurrency || 2, job.items.length)
          : 1;
      const progress = (count) => postMessage({ count });
      const result = await renderBatch(job, raster, progress, parallel);
      postMessage({ result });
    } catch (err) {
      postMessage({ error: err.message });
    }
  };
}

function exportWorkerSource() {
  // Include only trusted code from the offline bundle. All document data
  // travels separately via structured clone, never as executable source.
  return [
    '"use strict"; let wasm; const enc = new TextEncoder(), dec = new TextDecoder();',
    'const table = ' + JSON.stringify(table) + ', SIZES = ' + JSON.stringify(SIZES) + ';',
    'const key = ' + key + ', make = ' + make + ', render = ' + render + ';',
    call,
    bounds,
    exportFrame,
    recoveryCRC,
    embedDesign,
    zip,
    renderBatch,
    '(' + exportWorkerMain + ')();',
  ].join('\n');
}

// Some browsers can decode SVG only in an HTMLImageElement. Transfer its
// pixels instead of blocking the editor during PNG compression.
async function transferPage(worker, id, frame, signal) {
  if (typeof createImageBitmap !== 'function') return false;
  const image = new Image();
  const src = URL.createObjectURL(new Blob([frame.svg], { type: 'image/svg+xml' }));
  let bitmap;
  try {
    image.src = src;
    await image.decode();
    bitmap = await createImageBitmap(image);
    if (bitmap.width !== frame.width || bitmap.height !== frame.height) return false;
    if (!signal.aborted) worker.postMessage({ id, bitmap }, [bitmap]);
    return true;
  } catch {
    return false;
  } finally {
    bitmap?.close();
    image.removeAttribute('src');
    URL.revokeObjectURL(src);
  }
}

async function exportInWorker(job, progress, signal) {
  let worker,
    url,
    abort,
    timer,
    ready = false;
  try {
    url = URL.createObjectURL(new Blob([exportWorkerSource()], { type: 'text/javascript' }));
    worker = new Worker(url);
    return await new Promise((resolve, reject) => {
      abort = () => resolve(null);
      signal.addEventListener('abort', abort, { once: true });
      // A browser may reject blob workers asynchronously or fail silently.
      timer = setTimeout(abort, 5000);
      worker.onerror = (e) => {
        e.preventDefault();
        if (!ready) abort();
        else reject(Error('Export interrupted. Try fewer files.'));
      };
      worker.onmessageerror = () => reject(Error('Could not receive the exported files.'));
      worker.onmessage = async ({ data }) => {
        if (data.ready) {
          ready = true;
          clearTimeout(timer);
        } else if (data.unavailable) abort();
        else if (data.error) reject(Error(data.error));
        else if (data.result) resolve(data.result);
        else if (data.count) progress(data.count);
        else {
          const { id, frame, format, density } = data;
          try {
            if (data.bitmap && (await transferPage(worker, id, frame, signal))) return;
            if (!worker || signal.aborted) return;
            const bytes = await encodeFrame(frame, format, density);
            if (worker) worker.postMessage({ id, bytes }, [bytes.buffer]);
          } catch (err) {
            worker?.postMessage({ id, error: err.message });
          }
        }
      };
      worker.postMessage({ job, module: wasmModule });
    });
  } catch (err) {
    if (ready) throw err;
    return null;
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
    worker?.terminate();
    worker = null;
    if (url) URL.revokeObjectURL(url);
  }
}

async function prepareExport(plan, progress, signal) {
  const batch = plan.items.length * plan.formats.length > 1;
  // Keep the same click-time snapshot available to the fallback even if the
  // user resumes editing while the browser tries to instantiate the worker.
  const job = !batch
    ? plan
    : typeof structuredClone === 'function'
      ? structuredClone(plan)
      : JSON.parse(JSON.stringify(plan));
  if (batch && typeof Worker === 'function') {
    const result = await exportInWorker(job, progress, signal);
    if (result || signal.aborted) return result;
  }
  await new Promise((resolve) => setTimeout(resolve, 16));
  if (!signal.aborted) return renderBatch(job, encodeFrame, progress, 1, signal);
}

// A private worker per open image. Send only point coordinates on subsequent edits.
let engine;
async function modelPart(n) {
  const response = await fetch('./model-' + n + '.bin', {
    cache: 'force-cache',
    credentials: 'omit',
  });
  if (!response.ok) throw Error('Model unavailable');
  return new Uint8Array(await response.arrayBuffer());
}
async function prepare(bitmap) {
  const [vision, a, b] = await Promise.all([import('./vision.mjs'), modelPart(1), modelPart(2)]);
  const bytes = new Uint8Array(a.byteLength + b.byteLength);
  bytes.set(a);
  bytes.set(b, a.byteLength);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (
    Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') !==
    '38431bc66b883404e8397f74c3579404315b9b52b04a46c6346fe906a7309b03'
  )
    throw Error('Incomplete model');
  const tasks = await vision.FilesetResolver.forVisionTasks(
    new URL('.', location.href).href.slice(0, -1),
  );
  const segmenter = await vision.InteractiveSegmenter.createFromOptions(tasks, {
    baseOptions: { modelAssetBuffer: bytes, delegate: 'CPU' },
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  segmenter.setImage(canvas);
  return segmenter;
}
self.onmessage = async ({ data: { bitmap, points } }) => {
  try {
    if (!engine) engine = await prepare(bitmap);
    postMessage({ status: 'Finding edges…' });
    const mask = engine.segment(
      points.map(({ x, y, keep }) => ({
        brushMode: keep ? 1 : 2,
        point: [{ x, y }],
        isCompleted: true,
      })),
    );
    try {
      const raw = mask.getAsFloat32Array();
      const alpha = new Uint8ClampedArray(raw.length);
      for (let i = 0; i < raw.length; i++) alpha[i] = raw[i] * 255;
      postMessage({ alpha, width: mask.width, height: mask.height }, [alpha.buffer]);
    } finally {
      mask.close();
    }
  } catch (e) {
    postMessage({ error: true });
  }
};

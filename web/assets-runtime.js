// The renderer already contains the icon paths. Decode its read-only atlas
// only when a library or quick-action search first asks for an icon.
// Do not retain a view over memory that could grow on a later Wasm call.
Object.defineProperty(globalThis, 'SYMBOLS', {
  configurable: true,
  get() {
    const bytes = new Uint8Array(wasm.memory.buffer, wasm.icons_ptr(), wasm.icons_len());
    const paths = JSON.parse(dec.decode(bytes));
    Object.defineProperty(globalThis, 'SYMBOLS', { value: paths });
    return paths;
  },
});

// Avoid constructing full-size data URLs while searching photos or rendering
// their previews. Release each inert data block once its URL has been read.
PHOTOS.forEach((photo, index) => {
  Object.defineProperty(photo, 'src', {
    configurable: true,
    get() {
      const block = document.getElementById('photo-data-' + index);
      const src = 'data:image/jpeg;base64,' + block.textContent;
      Object.defineProperty(photo, 'src', { value: src });
      block.remove();
      return src;
    },
  });
});

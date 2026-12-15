// The agent sends a small layout vocabulary, never a Lukis document. Build
// independent pages from scratch, without copying private product fields.
function aiCreateDraft(args) {
  const ref = versionIdentity();
  const object = (value, keys) => {
    if (
      !value ||
      Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).some((k) => !keys.includes(k))
    )
      throw Error('Unexpected draft fields. Check the creation format.');
  };
  const choice = (value, options, label) => {
    if (!options.includes(value)) throw Error('Choose a supported ' + label + '.');
    return value;
  };
  const number = (value, min, max, label) => {
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error(label + ' must be between ' + min + ' and ' + max + '.');
    return value;
  };
  const paint = (value) => {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
      throw Error('Use six-digit hex colours such as #511B18.');
    return value;
  };
  const line = (value, max) => {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      enc.encode(value).length > max ||
      /[<>\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(value)
    )
      throw Error('Use one line of plain text up to ' + max + ' bytes.');
    return value.trim();
  };
  function layer(a, i, height) {
    const base = ['kind', 'x', 'y', 'w', 'h', 'fill', 'opacity', 'rotation'];
    const copy = a?.kind === 'text' || a?.kind === 'button';
    const art = a?.kind === 'art' || a?.kind === 'motif';
    if (copy) base.push('text', 'font', 'align', 'px', 'weight', 'italic', 'tracking');
    if (art) base.push('text');
    object(a, base);
    const kind = choice(
      a.kind,
      ['text', 'button', 'rect', 'ellipse', 'checks', 'art', 'motif'],
      'layer type',
    );
    const item = {
      id: 'draft-' + (i + 1),
      kind,
      x: number(a.x, 0, 1079, 'x'),
      y: number(a.y, 0, height - 1, 'y'),
      w: number(a.w, 1, 1080 - a.x, 'width'),
      h: number(a.h, 1, height - a.y, 'height'),
      fill: paint(a.fill === undefined ? '#222222' : a.fill),
      rotation: number(a.rotation === undefined ? 0 : a.rotation, -360, 360, 'rotation'),
      opacity: number(a.opacity === undefined ? 100 : a.opacity, 1, 100, 'opacity'),
      hidden: false,
      text: '',
      font: 'sans',
      align: 'center',
      px: 0,
    };
    if (copy) {
      item.text = line(a.text, 240);
      item.font = choice(
        a.font === undefined ? 'sans' : a.font,
        ['sans', 'poster', 'condensed', 'mono', 'serif'],
        'typeface',
      );
      item.align = choice(
        a.align === undefined ? 'center' : a.align,
        ['left', 'center', 'right'],
        'alignment',
      );
      item.px = number(
        a.px === undefined ? Math.max(8, Math.min(1600, a.h)) : a.px,
        8,
        1600,
        'type size',
      );
      if (a.weight !== undefined) {
        if (!Number.isInteger(a.weight)) throw Error('Use a whole number for weight.');
        item.weight = number(a.weight, 100, 1000, 'weight');
      }
      if (a.italic !== undefined) item.italic = choice(a.italic, [true, false], 'italic value');
      if (a.tracking !== undefined) item.tracking = number(a.tracking, -20, 80, 'tracking');
    }
    // The renderer also validates the built-in illustration and motif names.
    if (art) item.text = line(a.text, 24);
    return item;
  }
  function build(d) {
    const preset = d && Object.hasOwn(d, 'preset');
    object(
      d,
      preset ? ['name', 'preset', 'palette', 'mascot'] : ['name', 'size', 'bg', 'accent', 'layers'],
    );
    const name = line(d.name, 70);
    const format = preset
      ? choice(d.preset, ['menu', 'logo', 'box'], 'preset') === 'menu'
        ? 'portrait'
        : 'square'
      : choice(d.size === undefined ? 'portrait' : d.size, Object.keys(SIZES), 'page size');
    const product = {
      sku: 'L' + uid(),
      name_en: name,
      name_ms: name,
      price_myr: '0.00',
      cta_en: 'Order now',
      cta_ms: 'Pesan sekarang',
      lang,
      independent: true,
      size: format,
    };
    const scene = make(product, lang, format);
    if (preset) {
      const mascot = choice(
        d.mascot === undefined ? 'bao' : d.mascot,
        Object.keys(RestaurantKit.mascots),
        'mascot',
      );
      const palette = choice(
        d.palette === undefined ? 'cherry' : d.palette,
        Object.keys(RestaurantKit.palettes),
        'palette',
      );
      const config = RestaurantKit.parse(
        new URLSearchParams({ restaurant: name, mascot, palette }),
      );
      if (!config) throw Error('Use a restaurant name of up to 20 Latin characters.');
      Object.assign(scene, RestaurantKit.build(scene, config, d.preset));
    } else {
      if (!Array.isArray(d.layers) || !d.layers.length || d.layers.length > 36)
        throw Error('Supply 1 to 36 layers per page.');
      scene.template = 'blank';
      scene.bg = paint(d.bg === undefined ? '#FFFFFF' : d.bg);
      scene.accent = paint(d.accent === undefined ? '#DD391B' : d.accent);
      scene.layers = d.layers.map((a, i) => layer(a, i, SIZES[format]));
    }
    // Catch unsupported glyphs and overflow on every page before offering any.
    if (render(scene).includes('data-overflow="true"'))
      throw Error('Text does not fit. Enlarge the text boxes or shorten the copy.');
    return { product, scene, id: key(product, lang, format) };
  }

  versionCheckSave();
  object(args, ['designs']);
  if (!Array.isArray(args.designs) || !args.designs.length || args.designs.length > 3)
    throw Error('Supply 1 to 3 designs.');
  const pieces = args.designs.map(build);
  const ids = pieces.map((p) => p.id);
  function checkRoom() {
    if ((doc.boards?.length || 0) + pieces.length > 1000)
      throw Error('Adding these designs would exceed 1,000 extra artboards.');
    const codes = new Set([...doc.products, ...(doc.boards || [])].map((p) => p.sku.toLowerCase()));
    for (const { product } of pieces) {
      const code = product.sku.toLowerCase();
      if (codes.has(code)) throw Error('That artboard already exists. Request a new draft.');
      codes.add(code);
    }
  }
  checkRoom();
  let applied = false;
  return {
    scenes: pieces.map(({ id, product, scene }) => ({
      id,
      name: product.name_en,
      scene: structuredClone(scene),
    })),
    apply() {
      if (applied) throw Error('This draft was already added.');
      versionCheckSave();
      if (!versionEqual(ref, versionIdentity()))
        throw Error('The project or branch changed. Request a new draft.');
      if (inlineSession || pull || hitDrag) throw Error('Finish the current edit first.');
      checkRoom();
      // These are append-only. Keep intervening edits and other agents’ new
      // pages. Reserve a fresh strip and commit the group as one Undo.
      addRestaurantKit(pieces);
      if (key() !== ids[0]) throw Error('Could not add these designs. Check the project size.');
      applied = true;
      return ids;
    },
  };
}

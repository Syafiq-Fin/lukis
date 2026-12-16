// The brief is data, never markup. Only local catalogue keys can load artwork.
// Keep the PNG in the scene so a saved design needs no network or asset server.
const studioIllustrations = [
  'cup',
  'cold',
  'bake',
  'fruit',
  'pastry',
  'pie',
  'cookie',
  'cake',
  'bao',
  'toast',
  'kopi',
  'breakfast',
  'carton',
];

const studioPhotoFrame = (() => {
  // Bound decoded data when iterating through alternatives from the same shoot.
  const cache = new Map();
  async function decode(photo, ratio) {
    const image = new Image();
    image.src = photo.src;
    await image.decode();
    if (!ratio)
      return {
        text: flatten(image, image.naturalWidth, image.naturalHeight),
        aspect: image.naturalWidth / image.naturalHeight,
      };
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1080, Math.round(1080 * ratio));
    canvas.height = Math.round(canvas.width / ratio);
    const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    return { text: flatten(canvas, canvas.width, canvas.height), aspect: ratio };
  }
  return async (photo, ratio) => {
    const key = photo.id + '/' + ratio;
    if (cache.has(key)) return cache.get(key);
    const frame = await decode(photo, ratio);
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    cache.set(key, frame);
    return frame;
  };
})();

async function studioAssetLayer(assetId, crop = 0) {
  if (typeof assetId !== 'string' || !/^(icon|art|photo):[a-z0-9-]{1,64}$/.test(assetId))
    throw Error('Choose a built-in photo, illustration or icon by its catalogue ID.');
  const [kind, key] = assetId.split(':');
  const ink = '#271913';
  if (kind === 'icon') {
    const base = key.replace(/-(fill|regular|duotone)$/, '');
    if (Object.hasOwn(ICON_NAMES, base)) {
      const symbol = key === base ? base + '-fill' : key;
      if (Object.hasOwn(SYMBOLS, symbol)) return shape('icon', symbol, ink, 0, 0, 360, 360);
    }
  }
  if (kind === 'art' && studioIllustrations.includes(key))
    return shape('art', key, ink, 0, 0, 720, 504);
  if (kind === 'photo') {
    const photo = PHOTOS.find((p) => p.id === key);
    if (photo) {
      if (!Number.isFinite(crop) || crop < 0 || (crop > 0 && crop < 0.25) || crop > 4)
        throw Error('Choose a valid crop ratio.');
      const frame = await studioPhotoFrame(photo, crop);
      const width = Math.min(720, 900 * frame.aspect);
      return {
        ...shape('image', frame.text, ink, 0, 0, width, width / frame.aspect),
        photoId: photo.id,
      };
    }
  }
  throw Error('Unknown asset. Search the built-in library and use an exact ID.');
}

// Create fresh, independently editable scenes. Never inherit hidden layers,
// customer assets, campaign bindings, metadata or approvals from the source.
async function studioDirections(brief, source, brandKit = []) {
  if (!brief || typeof brief !== 'object' || Array.isArray(brief))
    throw Error('Enter a design brief with a title.');
  function read(key, max = 160) {
    const v = brief[key] ?? '';
    if (
      typeof v !== 'string' ||
      v.length > max ||
      /[\x00-\x1f\x7f]/.test(v) ||
      enc.encode(v).length > 512
    )
      throw Error('Use a single line of up to ' + max + ' characters for ' + key + '.');
    return v.trim();
  }
  const title = read('title', 120),
    eyebrow = read('eyebrow'),
    subtitle = read('subtitle'),
    cta = read('cta'),
    price = read('price'),
    style = read('style', 240),
    asset = read('asset_id', 72);
  if (!title) throw Error('Add a title to your brief.');
  const { sku, lang, size } = source,
    height = SIZES[size];
  if (!Object.hasOwn(SIZES, size)) throw Error('Choose a supported artboard size.');
  const subject = (title + ' ' + eyebrow + ' ' + subtitle + ' ' + style).toLowerCase();
  const restrained = /\b(minimal\w*|quiet|clean|simple|sparse|subtle|ringkas)\b/i.test(style);
  const formal = /\b(elegant|lux\w*|premium|serif|classic|mewah)\b/i.test(style);
  const bold = /\b(bold|impact|loud|maximal\w*|tebal)\b/i.test(style);

  // Keywords guide local art and colour choices, never the copy of the poster.
  const cues = [
    [/cold brew|iced|ais |boba|matcha|tea\b|teh\b/, 'art:cold', 'latte', 'tea-bag'],
    [
      /kopi|coffee|kopitiam|latte|cappuccino|cafe|café|espresso|mocha|kafe|roast|barista|brew/,
      'art:cup',
      'latte',
      'coffee-bean',
    ],
    [/bread|bake|pastry|croissant|baker|roti|toast/, 'art:pastry', 'latte', 'bread'],
    [/cookie|biskut|biscuit/, 'art:cookie', 'latte', 'cookie'],
    [/cake|kek\b|birthday|dessert/, 'art:cake', 'vase', 'cake'],
    [/citrus|smoothie|\bjus|juice|fruit|buah|pineapple/, 'art:fruit', 'tropics', 'orange-slice'],
    [/food|lunch|kitchen|restaurant|makan|bao\b/, 'art:bao', 'tropics', 'bowl-steam'],
    [
      /music|vinyl|stereo|gig\b|concert|festival|jazz|beats|night|muzik|\bdj\b|malam/,
      'icon:vinyl-record',
      'dusk',
      'music-notes',
    ],
    [/flower|bloom|flor|spring|bunga|botanic|garden/, 'icon:flower', 'vase', 'flower-tulip'],
    [/sale|shop|deal|market|launch|diskaun|store/, 'icon:shopping-bag', 'bauhaus', 'tag'],
    [/outdoor|summit|hike|mountain|gunung/, 'icon:mountains', 'summit', 'compass'],
    [/summer|sea\b|surf|beach|wave|island|ocean|laut|pantai/, 'icon:tree-palm', 'surf', 'waves'],
    [/plant|green|leaf|nature|forest|hutan/, 'icon:plant', 'rubber', 'leaf'],
    [/wedding|love|romantic|cinta|kahwin/, 'icon:heart', 'vase', 'heart'],
  ];
  const [, defaultArt, defaultPhoto, symbol] = cues.find(([pattern]) => pattern.test(subject)) || [
    null,
    'icon:smiley',
    'bauhaus',
    'sparkle',
  ];
  const photoId = asset.startsWith('photo:') ? asset : 'photo:' + defaultPhoto;
  const illustration = asset && !asset.startsWith('photo:') ? asset : defaultArt;
  const subjectArt = await studioAssetLayer(illustration);
  const mark = await studioAssetLayer(asset.startsWith('icon:') ? asset : 'icon:' + symbol);
  const kitColours = (brandKit || []).filter((v) => v.kind === 'colour' && kitHex(v.value));
  const styles = (brandKit || []).filter(
    (v) => v.kind === 'type' && typefaces.some(([k]) => k === v.value?.font),
  );
  const palette = kitColours
    .map((v) => v.value.toUpperCase())
    .filter((v, i, a) => a.indexOf(v) === i);
  const lum = (hex) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, n, i) => {
      const v = parseInt(hex.slice(i * 2 + 1, i * 2 + 3), 16) / 255;
      return sum + n * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0);
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const byContrast = (ref, items) =>
    items.slice().sort((a, b) => contrast(ref, b) - contrast(ref, a))[0];

  function colours(index) {
    const key = style.toLowerCase();
    let base = [
      ['#FFD25A', '#321813', '#FA593A'],
      ['#F9F3E6', '#192D25', '#B53720'],
      ['#2724BE', '#F9FF8C', '#FF7D59'],
    ];
    if (restrained)
      base = [
        ['#F6F1DB', '#16433A', '#FD9C60'],
        ['#FAF9F5', '#1E1D17', '#753519'],
        ['#202124', '#FAF5E8', '#A0CFD9'],
      ];
    if (formal)
      base = [
        ['#F7EBCC', '#2F1927', '#C07740'],
        ['#182E23', '#F5E9C3', '#D1A45A'],
        ['#301421', '#F7E9B3', '#E5987C'],
      ];
    if (bold)
      base = [
        ['#FFDB0F', '#170E22', '#FF503E'],
        ['#FFF2D0', '#0B0B0D', '#CC1B0A'],
        ['#1D0B4E', '#BEFF16', '#FF5842'],
      ];
    if (/pink|rose|floral|pastel|blush/.test(key))
      base = [
        ['#FFCECD', '#661638', '#E44841'],
        ['#FFF2E7', '#502036', '#AB3655'],
        ['#551442', '#FFDAEE', '#FF6851'],
      ];
    else if (/green|sage|leaf|mint|forest|hijau/.test(key))
      base = [
        ['#CDEAC6', '#123E2D', '#FE7C40'],
        ['#F2F1D9', '#113F2A', '#AC3B15'],
        ['#00473F', '#EAFF83', '#46DABD'],
      ];
    else if (/blue|ocean|azure|cobalt|biru/.test(key))
      base = [
        ['#B0DCF8', '#112663', '#F66333'],
        ['#EDEFF2', '#112F53', '#993839'],
        ['#1338CA', '#F9FF9D', '#5FE2CB'],
      ];
    else if (/red|merah|cherry|orange|sunset/.test(key))
      base = [
        ['#FFE5AB', '#6E151A', '#FF4722'],
        ['#FFF3D9', '#691719', '#A83313'],
        ['#95172A', '#FFF0B8', '#FF9660'],
      ];
    else if (/dark|night|black|neon|noir|gelap/.test(key))
      base = [
        ['#301D27', '#FFEDBD', '#FF7538'],
        ['#191D22', '#EDE7DA', '#F09B6B'],
        ['#1B1827', '#DAFF4F', '#CF82FF'],
      ];
    else if (/retro|vintage|nostalg|heritage|kopitiam/.test(key))
      base = [
        ['#FFE291', '#452012', '#EF4D25'],
        ['#F7F0DC', '#133F35', '#A03719'],
        ['#A62418', '#FFF0C9', '#FFAB40'],
      ];
    let [bg, ink, accent] = base[index];
    if (palette.length) {
      bg = palette[0];
      ink = byContrast(bg, palette);
      if (contrast(bg, ink) < 4.5)
        ink = byContrast(bg, ['#171413', '#FFFBF3', '#000000', '#FFFFFF']);
      accent = palette.find((c) => c !== ink && c !== bg && contrast(c, bg) >= 1.4) || ink;
      if (index === 2) [ink, bg] = [bg, ink];
      if (index === 1 && lum(bg) < lum(ink)) [ink, bg] = [bg, ink];
    }
    if (/mono|greyscale|grayscale/.test(key) && !palette.length)
      [bg, ink, accent] =
        index === 2 ? ['#171717', '#FAF8ED', '#919191'] : ['#FAF8ED', '#171717', '#C2BFB5'];
    return { bg, ink, accent };
  }
  function board(index) {
    const { bg, ink, accent } = colours(index);
    const priceNumber = /^(?:RM\s*)?(\d{1,6}\.\d{2})$/i.exec(price)?.[1] || '0.00';
    const scene = {
      version: 1,
      sku,
      lang,
      size,
      name: title,
      price: priceNumber,
      cta,
      bg,
      accent,
      layers: [],
      template: 'blank',
    };
    const Y = (n) => Math.round((n * height) / 1350);
    const K = height / 1350;
    const swatch = (c) => kitColours.find((v) => v.value.toUpperCase() === c);
    if (swatch(bg)) kitApply(scene, swatch(bg));
    function put(kind, text, fill, x, y, w, h, extra = {}) {
      const a = {
        font: 'sans',
        align: 'center',
        px: 0,
        hidden: false,
        ...extra,
        id: 'direction-' + index + '-' + scene.layers.length,
        kind,
        text,
        fill,
        x,
        y,
        w,
        h,
      };
      if (swatch(fill) && kitAccepts(a, 'colour')) kitApply(a, swatch(fill));
      scene.layers.push(a);
      return a;
    }
    function words(value, role, x, y, w, h, px, font, fill, extra = {}) {
      if (!value) return;
      const style =
        styles.find((s) =>
          role === 'headline'
            ? /head|title|display/i.test(s.name)
            : /body|label|copy|caption/i.test(s.name),
        ) || styles[0];
      const attrs = {
        ...extra,
        role: role === 'headline' ? 'title' : role === 'action' ? 'cta' : role,
        px: Math.round(px * Math.min(K, 1.19)),
        font,
      };
      if (role === 'headline') {
        if (restrained)
          Object.assign(attrs, {
            font: index === 1 ? 'serif' : 'sans',
            weight: 550,
            px: Math.round(attrs.px * 0.73),
          });
        if (formal)
          Object.assign(attrs, { font: index === 2 ? 'condensed' : 'serif', weight: 600 });
        if (bold) Object.assign(attrs, { weight: index === 1 ? 900 : 700 });
      }
      if (style) {
        attrs.font = style.value.font;
        attrs.weight = style.value.weight;
        attrs.italic = style.value.italic;
      }
      return put('text', value, fill, x, Y(y), w, Y(y + h) - Y(y), attrs);
    }
    const rule = (x, y, w, h, fill = ink) => put('rect', '', fill, x, Y(y), w, h);
    const ellipse = (x, y, w, h, fill, rotation = 0) =>
      put('ellipse', '', fill, x - w / 2, Y(y) - h / 2, w, h, { rotation });
    const spark = (x, y, d, fill, rotation = 0) =>
      put('motif', 'spark', fill, x - d / 2, Y(y) - d / 2, d, d, { rotation });
    function symbolAt(layer, fill, x, y, width, rotation = 0) {
      const h = (width * layer.h) / layer.w;
      put(layer.kind, layer.text, fill, x - width / 2, Y(y) - h / 2, width, h, { rotation });
    }
    return { scene, bg, ink, accent, put, words, rule, ellipse, spark, symbolAt, Y, K };
  }

  // A loose typographic canopy and a large character read well on packaging.
  function playful() {
    const { scene, bg, ink, accent, put, words, rule, ellipse, spark, symbolAt, Y, K } = board(0);
    const solid = lum(ink) < lum(bg) ? ink : bg;
    const topic = eyebrow || subtitle;
    if (topic) {
      rule(64, 80, 144, 4);
      rule(872, 80, 144, 4);
      spark(243, 82, 36, ink);
      spark(837, 82, 36, ink);
      words(topic, 'label', 289, 45, 502, 74, 38, 'mono', ink, { weight: 750, tracking: 1 });
    } else {
      spark(478, 84, 27, ink);
      spark(540, 76, 58, ink);
      spark(602, 84, 27, ink);
    }
    words(title, 'headline', 55, 152, 970, 242, 306, 'poster', ink, { leading: 0.94 });
    if (eyebrow && subtitle)
      words(subtitle, 'label', 104, 420, 872, 82, 49, 'sans', ink, { weight: 620 });
    const top = eyebrow && subtitle ? 533 : 453;
    const bottom = price || cta ? 1087 : 1235;
    const mid = (top + bottom) / 2;
    const d = Math.min(Y(bottom - top), 770);
    const halo = contrast(accent, bg) > 1.05 && accent !== ink ? accent : ink;
    const hasMascot = subjectArt.kind === 'art';
    const graphic = contrast(ink, halo) > 3 ? ink : bg;
    const burstW = d * 1.08;
    if (restrained) ellipse(540, mid, d, d, halo);
    else put('motif', 'burst', halo, 540 - burstW / 2, Y(mid) - d / 2, burstW, d, { rotation: 9 });
    if (hasMascot) {
      const width = Math.min(850, d * 1.5);
      symbolAt(subjectArt, solid, 540, mid, width, -6);
    } else {
      symbolAt(subjectArt, graphic, 540, mid, d * 0.66, -12);
    }
    if (!restrained) {
      if (!hasMascot) {
        spark(133, mid - 120, Math.min(103, 92 * K), ink, -12);
        spark(955, mid + 70, Math.min(102, 90 * K), ink, 14);
      }
      spark(960, mid - 122, Math.min(56, 54 * K), ink, 8);
      spark(146, mid + 151, Math.min(52, 47 * K), ink, -8);
    }
    if (price || cta) {
      const both = price && cta;
      rule(64, 1123, 952, 4);
      words(price, 'price', 64, 1156, both ? 483 : 952, 112, 121, 'poster', ink, {
        align: both ? 'left' : 'center',
      });
      if (cta) {
        const pillWidth = both ? 408 : 640,
          x = both ? 608 : 220;
        if (contrast('#FFF6DF', ink) >= 4.5 && !styles.length)
          put('button', cta, ink, x, Y(1155), pillWidth, Y(119), {
            role: 'cta',
            px: Math.round(48 * Math.min(K, 1.2)),
            weight: 750,
          });
        else
          words(cta, 'action', x, 1155, pillWidth, 119, 55, 'sans', ink, {
            weight: 800,
            align: both ? 'right' : 'center',
          });
      }
    }
    if (!restrained) put('checks', '', ink, 0, height - Y(42), 1080, Y(42));
    return { name: 'Playful', description: 'A central illustration and a cut-paper seal.', scene };
  }
  // Give the subject a full-width photograph and a much quieter lower register.
  async function editorial() {
    const { scene, bg, ink, accent, put, words, rule, symbolAt, Y, K } = board(1);
    const top = eyebrow ? 122 : 0;
    const edge = price || cta || subtitle ? 798 : 941;
    if (eyebrow) {
      words(eyebrow, 'label', 65, 34, 805, 55, 35, 'mono', ink, {
        weight: 550,
        align: 'left',
        tracking: 2,
      });
      symbolAt(mark, ink, 985, 61, Math.min(56, 57 * K));
    }
    const frame = Y(edge) - Y(top);
    const pic = await studioAssetLayer(photoId, 1080 / frame);
    put('image', pic.text, bg, 0, Y(top), 1080, frame, {
      photoId: pic.photoId,
      label: PHOTOS.find((p) => p.id === pic.photoId).name,
    });
    const delta = price || cta ? 0 : 60;
    const upper = edge + 42;
    const lower = subtitle ? 1062 + delta : price || cta ? 1144 : 1295;
    words(title, 'headline', 60, upper, 960, lower - upper, 222, 'serif', ink, {
      italic: true,
      weight: 600,
      align: 'left',
      leading: 1.08,
    });
    if (subtitle)
      words(subtitle, 'label', 65, 1084 + delta, 947, 76 + delta, 43, 'sans', ink, {
        weight: 500,
        align: 'left',
      });
    if (price || cta) {
      const keyline = contrast(accent, bg) >= 4.5 ? accent : ink;
      rule(65, 1197, 950, 3);
      words(price, 'price', 65, 1220, cta ? 405 : 950, 91, 73, 'serif', ink, {
        weight: 700,
        align: 'left',
      });
      if (cta) {
        words(cta, 'action', price ? 536 : 65, 1220, price ? 387 : 844, 91, 43, 'sans', keyline, {
          weight: 700,
          align: price ? 'right' : 'left',
        });
        put('icon', 'arrow-up-right-regular', keyline, 950, Y(1266) - 32, 64, 64);
      }
    }
    return { name: 'Editorial', description: 'A wide photograph with a serif headline.', scene };
  }
  // Nested tilted rings form one editable, kinetic screen-print composition.
  function electric() {
    const { scene, bg, ink, accent, put, words, rule, ellipse, spark, symbolAt, Y, K } = board(2);
    const orbit = accent === bg ? ink : accent;
    const upper = eyebrow ? 128 : 59;
    if (eyebrow) {
      words(eyebrow, 'label', 62, 36, 829, 58, 38, 'sans', ink, {
        weight: 800,
        align: 'left',
        tracking: 1.6,
      });
      for (let i = 0; i < 3; i++) ellipse(932 + i * 35, 65, 26, 26, ink);
    }
    const finish = price || cta ? 1169 : 1291;
    const lower = subtitle ? finish - 112 : finish;
    const sh = title.length > 20 ? 340 : 284;
    words(title, 'headline', 58, upper, 964, sh, 330, 'condensed', ink, {
      weight: 400,
      leading: 0.99,
      align: 'left',
    });
    const top = upper + sh + 22,
      mid = (top + lower) / 2;
    // The editor rotates rectangular handles about the ellipse's centre.
    // Leave room for those handles too, including on tall story boards.
    const rad = Math.PI / 9;
    const room = (2 * (height - Y(mid) - 10)) / (Math.cos(rad) + 1.48 * Math.sin(rad));
    const h = Math.min(Y(lower - top) * 0.86, 770, room);
    const w = Math.min(952, h * 1.48, (1060 - h * Math.sin(rad)) / Math.cos(rad));
    const count = restrained ? 5 : 9;
    for (let i = 0; i < count; i++) {
      const k = 1 - (i * 0.616) / (count - 1);
      ellipse(540, mid, w * k, h * k, i % 2 ? bg : orbit, -20 + (i * 40) / (count - 1));
    }
    const d = Math.min(w * 0.35, h * 0.43);
    ellipse(540, mid, d, d, ink);
    symbolAt(mark, bg, 540, mid, d * 0.68, 12);
    spark(119, top + 82, 88, ink);
    spark(950, lower - 66, 69, ink, 17);
    if (subtitle)
      words(subtitle, 'label', 62, finish - 95, 954, 78, 52, 'sans', ink, {
        weight: 740,
        align: 'left',
      });
    if (price || cta) {
      put('rect', '', ink, 0, Y(1195), 1080, height - Y(1195));
      words(price, 'price', 63, 1214, cta ? 442 : 954, 113, 103, 'condensed', bg, {
        align: 'left',
      });
      if (cta) {
        words(cta, 'action', price ? 530 : 63, 1214, price ? 386 : 837, 113, 54, 'sans', bg, {
          weight: 800,
          align: price ? 'right' : 'left',
        });
        put('icon', 'arrow-right-fill', bg, 941, Y(1272) - 36, 72, 72);
      }
    }
    return { name: 'Electric', description: 'Tilted rings and bold condensed type.', scene };
  }
  const directions = [playful(), await editorial(), electric()];
  for (const { scene } of directions) {
    if (overflow(scene)) throw Error('Shorten the brief so the text fits the chosen format.');
  }
  return directions;
}

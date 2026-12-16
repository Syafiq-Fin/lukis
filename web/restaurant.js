// One scene per piece, shared by the browser editor and the landing page build.
const RestaurantKit = (() => {
  const mascots = { bao: 'Bao', kopi: 'Kopi', toast: 'Toast' };
  // Cream, type and outlines, accent, logo background
  const palettes = {
    cherry: ['#FFF4DB', '#511B18', '#DD391B', '#FFC9C2'],
    pandan: ['#FDFAE0', '#133830', '#087455', '#C4EDA8'],
    berry: ['#FFEFEB', '#530F2C', '#BD1541', '#FFA5C8'],
    ocean: ['#F5F7DC', '#12284B', '#174BBA', '#A1E0F6'],
    plum: ['#FFF5E8', '#351753', '#6334BF', '#DBCAFF'],
  };
  // Keep the original three slots and URL keys for existing café links and
  // saved projects. Each set owns its vocabulary, layouts and default colours.
  function colourways(name, colours) {
    return {
      [name]: colours,
      cherry: palettes.cherry,
      pandan: palettes.pandan,
      ocean: palettes.ocean,
      plum: palettes.plum,
    };
  }
  const examples = {
    restaurant: {
      title: 'Restaurant',
      tab: 'Café',
      names: [
        'Kedai Pagi',
        'Kopi Kawan',
        'Bao Club',
        'Rumah Kaya',
        'Kopi Oyen',
        'Roti Ria',
        'Kedai Kita',
        'Kopi & Co',
      ],
      pieces: { menu: 'Menu', logo: 'Logo', box: 'Takeaway box' },
      marks: mascots,
      palettes,
    },
    barber: {
      title: 'Barbershop',
      tab: 'Barber',
      names: ['Sikat Club', 'Potong Co.', 'Gunting KL', 'The Fade Room', 'Kedai Rambut'],
      pieces: { menu: 'Service poster', logo: 'Barber badge', box: 'Loyalty card' },
      marks: { scissors: 'Shears', crown: 'Crown', diamond: 'Gem' },
      palettes: colourways('classic', ['#FFF1CF', '#14283D', '#D64327', '#9FD9CD']),
    },
    school: {
      title: 'School',
      tab: 'School',
      names: ['Sekolah Ria', 'Tunas Academy', 'Bintang School', 'Pintar Junior', 'Little Oaks'],
      pieces: { menu: 'Open day poster', logo: 'School emblem', box: 'Notebook' },
      marks: { 'book-open': 'Book', 'pencil-ruler': 'Pencil', planet: 'Planet' },
      palettes: colourways('pine', ['#FFFADE', '#0D3544', '#086651', '#FFCB43']),
    },
    event: {
      title: 'Event',
      tab: 'Event',
      names: ['Gema Fest', 'Malam Nada', 'Ritma Live', 'Warna Week', 'Neon Nights'],
      pieces: { menu: 'Festival poster', logo: 'Event logo', box: 'Ticket' },
      marks: { 'vinyl-record': 'Vinyl', lightning: 'Bolt', 'music-notes': 'Music' },
      palettes: colourways('disco', ['#FFF4DC', '#1A1038', '#5320D6', '#FF85C4']),
    },
  };
  function initial(kit) {
    const { names, marks, palettes } = examples[kit];
    return {
      restaurant: names[0],
      mascot: Object.keys(marks)[0],
      palette: Object.keys(palettes)[0],
      ...(kit === 'restaurant' ? {} : { kit }),
    };
  }
  const defaults = initial('restaurant');
  function nameLabel(template) {
    const kit = (template || '').split('-')[0];
    return (Object.hasOwn(examples, kit) ? examples[kit].title : 'Brand') + ' name';
  }

  function parse(params) {
    const kit = params.get('kit') ?? 'restaurant';
    if (!Object.hasOwn(examples, kit)) return null;
    const example = examples[kit];
    const restaurant = (params.get('restaurant') || '').normalize('NFC').trim().replace(/ +/g, ' ');
    const mascot = params.get('mascot'),
      palette = params.get('palette');
    if (
      !Object.hasOwn(example.marks, mascot) ||
      !Object.hasOwn(example.palettes, palette) ||
      !/^[a-zA-Z0-9À-ÖØ-öø-ÿ &.!?()+,'’/-]{1,20}$/.test(restaurant)
    )
      return null;
    return { restaurant, mascot, palette, ...(kit === 'restaurant' ? {} : { kit }) };
  }
  function build(source, config, kind) {
    const { restaurant, mascot, palette, kit = 'restaurant' } = config;
    const [paper, ink, accent, tint] = examples[kit].palettes[palette];
    const layers = [];
    const unit = 1080 / 500;
    function put(id, kind, fill, x, y, w, h, extra = {}) {
      layers.push({
        id,
        kind,
        fill,
        x: x * unit,
        y: y * unit,
        w: w * unit,
        h: h * unit,
        hidden: false,
        text: '',
        font: 'sans',
        px: 0,
        align: 'center',
        ...extra,
      });
    }
    function text(
      id,
      copy,
      x,
      y,
      w,
      h,
      px,
      font = 'poster',
      fill = ink,
      align = 'center',
      weight = 0,
      spacing = 0,
      rotation = 0,
    ) {
      put(id, 'text', fill, x, y, w, h, {
        text: copy,
        font,
        px: px * unit,
        align,
        weight,
        leading: 5,
        tracking: spacing * unit,
        rotation,
      });
    }
    function star(id, x, y, d, fill = accent) {
      put(id, 'motif', fill, x - d / 2, y - d / 2, d, d, { text: 'spark' });
    }
    function face(cx, cy, width, angle = 0) {
      const height = (width * 190) / 240;
      put('mascot', 'art', ink, cx - width / 2, cy - height / 2, width, height, {
        text: mascot,
        rotation: angle,
      });
    }
    function mark(cx, cy, diameter, fill, rotation = 0) {
      put('mascot', 'icon', fill, cx - diameter / 2, cy - diameter / 2, diameter, diameter, {
        text: mascot + '-fill',
        rotation,
      });
    }
    let bg = { menu: paper, logo: tint, box: accent }[kind];
    if (kit !== 'restaurant') {
      bg = BrandArt[kit]({ kind, restaurant, paper, ink, accent, tint, put, text, star, mark });
    } else if (kind === 'menu') {
      put('checks-top', 'checks', accent, 0, 0, 500, 21);
      put('checks-bottom', 'checks', accent, 0, 604, 500, 21);
      text('category', 'KOPITIAM', 27, 29, 163, 19, 14.5, 'mono', ink, 'left', 800, 1.2);
      text('city', 'KUALA LUMPUR', 308, 29, 165, 19, 14.5, 'mono', ink, 'right', 800, 0.9);
      face(250, 42, 45, -4);
      star('left', 210, 41, 15);
      star('right', 290, 41, 15);
      text('restaurant-name', restaurant, 23, 68, 454, 70, 93, 'poster', accent);
      put('breakfast', 'art', ink, 79, 142, 342, 191.52, { text: 'breakfast' });
      put('ribbon', 'button', accent, 28, 337, 444, 37, {
        text: 'BREAKFAST SETS',
        font: 'sans',
        px: 21 * unit,
        weight: 950,
        tracking: 2 * unit,
      });
      star('ribbon-left', 56, 355, 18, paper);
      star('ribbon-right', 444, 355, 18, paper);
      const dishes = [
        ['Kaya toast set', 'Toast, two soft eggs and kopi', '8.50'],
        ['Nasi lemak', 'Coconut rice, sambal and fried egg', '9.00'],
        ['Roti telur', 'Egg roti, dhal and teh tarik', '7.50'],
      ];
      for (const [i, [dish, desc, price]] of dishes.entries()) {
        const y = 388 + i * 63;
        text('dish-' + i, dish, 32, y, 292, 23, 30, 'poster', ink, 'left');
        text('amount-' + i, 'RM ' + price, 329, y, 138, 23, 27, 'poster', accent, 'right');
        text('description-' + i, desc, 33, y + 29, 436, 17, 16.8, 'sans', ink, 'left', 585);
        put('line-' + i, 'rect', ink, 32, y + 53, 436, 1.2);
      }
      text('hours', 'EVERY DAY    7 AM – 11 AM', 30, 576, 440, 18, 15, 'mono', ink, 'center', 800, 1.3);
    } else if (kind === 'logo') {
      face(250, 177, 265, -6);
      star('left', 82, 176, 36, ink);
      star('right', 418, 144, 40);
      star('top', 123, 85, 29);
      star('high', 377, 85, 18, ink);
      text('restaurant-name', restaurant, 39, 296, 422, 72, 94);
      text('tagline', 'KOPITIAM', 65, 387, 370, 22, 20, 'sans', ink, 'center', 900, 4.4);
    } else if (kind === 'box') {
      put('carton', 'art', ink, 0, 0, 500, 500, { text: 'carton' });
      put('checks-top', 'checks', accent, 44, 175, 332, 18, { rotation: 3 });
      put('checks-bottom', 'checks', accent, 79, 401, 283, 19, { rotation: 3 });
      face(210, 259, 148, -3);
      star('left', 117, 265, 18, ink);
      star('right', 305, 243, 20);
      star('top', 141, 215, 15);
      star('high', 283, 214, 11, ink);
      text('restaurant-name', restaurant, 84, 324, 260, 44, 58, 'poster', ink, 'center', 0, 0, 3);
      text('tagline', 'KOPITIAM', 105, 377, 220, 14, 12.5, 'sans', ink, 'center', 900, 2.8, 3);
    } else throw Error('Unknown restaurant design.');
    return {
      ...source,
      template: kit + '-' + kind,
      size: kind === 'menu' ? 'portrait' : 'square',
      name: restaurant,
      bg,
      accent,
      layers,
    };
  }
  return { examples, initial, nameLabel, defaults, mascots, palettes, parse, build };
})();

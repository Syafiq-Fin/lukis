// Original editable layouts. Dimensions use a 1080 × 1350 design grid.
// Scale vertical intervals for each format. Type stays live, and illustrations
// retain their aspect ratio. The renderer fits long campaign strings on import.
const TEMPLATES = (() => {
  const presets = [];

  function template(id, name, category, bg, accent, compose, linked = false) {
    presets.push({
      id,
      name,
      category,
      bg,
      linked,
      build(source) {
        const scene = { ...source, bg, accent, layers: [] };
        const k = { square: 1080, portrait: 1350, story: 1920 }[scene.size] / 1350;
        const productArt = source.layers.find((a) => a.id === 'art')?.text || 'cup';

        function place(kind, fill, x, y, width, height, extra = {}) {
          const layer = {
            id: 'piece-' + scene.layers.length,
            kind,
            fill,
            x,
            y,
            w: width,
            h: height,
            text: '',
            hidden: false,
            px: 0,
            align: 'center',
            font: 'sans',
            ...extra,
          };
          scene.layers.push(layer);
          return layer;
        }

        // Page frames follow the available height. Inside an illustration
        // scale offsets and sizes together about the same anchor, including
        // rotated parts. Keep the original layer order and editable objects.
        function graphics(cx = 0, cy = 0, maxScale) {
          const sx = maxScale === undefined ? 1 : Math.min(k, maxScale);
          const sy = maxScale === undefined ? k : sx;
          function frame(kind, fill, x, y, width, height, options) {
            return place(
              kind, fill,
              cx + (x - cx) * sx, cy * k + (y - cy) * sy,
              width * sx, height * sy, options,
            );
          }
          function rect(fill, x, y, width, height, options) {
            return frame('rect', fill, x, y, width, height, options);
          }
          function oval(fill, x, y, width, height, options) {
            return frame('ellipse', fill, x - width / 2, y - height / 2, width, height, options);
          }
          function motif(text, fill, x, y, width, height, options) {
            return frame('motif', fill, x - width / 2, y - height / 2, width, height, {
              text,
              ...options,
            });
          }
          function disc(fill, x, y, d, options) {
            const size = d * Math.min(sx, sy);
            return oval(fill, x, y, size / sx, size / sy, options);
          }
          function star(fill, x, y, d, angle = 0) {
            const size = d * Math.min(sx, sy);
            return motif('spark', fill, x, y, size / sx, size / sy, { rotation: angle });
          }
          return { rect, oval, disc, motif, star };
        }
        function line(text, font, px, fill, x, y, width, height, options = {}) {
          return place('text', fill, x, y * k, width, height * k, {
            text,
            font,
            px: Math.round(px * Math.min(1.22, k)),
            ...options,
          });
        }
        function art(fill, cx, cy, width) {
          const d = width * Math.min(1.12, k);
          return place('art', fill, cx - d / 2, cy * k - d * 0.35, d, d * 0.7, {
            text: productArt,
            id: 'art',
          });
        }
        // All three campaign text bindings use the same ids as make_scene.
        const product = {
          name: scene.name,
          price: 'RM ' + scene.price,
          cta: scene.cta,
          lang: source.lang,
        };
        compose({ ...graphics(), graphics, line, art, product, bg, accent, k });
        return scene;
      },
    });
  }

  template(
    'stereo',
    'Stereo Nights',
    'Events',
    '#2335CC',
    '#FF742E',
    ({ rect, disc, line, star, bg, accent, k }) => {
      const cream = '#FFF5DA';
      line('OPEN AIR', 'mono', 30, cream, 55, 40, 340, 45, { align: 'left', tracking: 3 });
      line('VOL. 06', 'mono', 30, cream, 685, 40, 340, 45, { align: 'right', tracking: 3 });
      star(cream, 540, 64, 58);
      line('STEREO', 'condensed', 357, cream, 43, 112, 994, 278);
      disc(accent, 540, 655, 508 * Math.max(1, k));
      // The horizon cuts the lower half into increasingly narrow bars.
      [5, 9, 14, 18, 23, 28, 33, 38].forEach((h, i) => rect(bg, 165, 628 + i * 37, 750, h));
      star(cream, 134, 550, 131);
      star(cream, 954, 679, 114);
      star(cream, 842, 469, 61);
      line('NIGHTS', 'condensed', 350, cream, 46, 913, 988, 276);
      rect(cream, 56, 1224, 968, 4);
      line('18 JUL    /    8 PM', 'sans', 35, cream, 55, 1250, 490, 54, { align: 'left', weight: 760 });
      line('REX ROOFTOP, KL', 'sans', 35, cream, 556, 1250, 470, 54, { align: 'right', weight: 760 });
    },
  );

  template(
    'flower-market',
    'Flower Market',
    'Social',
    '#FFDADC',
    '#EF4C2F',
    ({ rect: rule, graphics, line, accent }) => {
      const { rect, oval, disc, motif } = graphics(540, 844, 1.1);
      const green = '#163F30',
        sunny = '#FFB831',
        paper = '#FFF4CC';
      line('PETALING STREET', 'sans', 29, green, 56, 44, 968, 49, { weight: 740, tracking: 7 });
      line('Flower', 'serif', 231, green, 75, 101, 930, 205, { weight: 680 });
      line('Market', 'serif', 217, green, 77, 298, 926, 198, { italic: true, weight: 520 });

      // Three cut-paper blooms and a tapered pair of leaves.
      rect(green, 530, 696, 19, 468);
      rect(green, 381, 810, 16, 368, { rotation: -36 });
      rect(green, 693, 791, 16, 391, { rotation: 33 });
      oval(green, 383, 1093, 301, 98, { rotation: 26 });
      oval(green, 690, 1084, 308, 111, { rotation: -31 });
      for (const [x, y, d, petal, centre, tilt] of [
        [258, 801, 315, sunny, green, 11],
        [839, 780, 305, paper, accent, -18],
        [536, 704, 417, accent, sunny, 7],
      ]) {
        motif('flower', petal, x, y, d, d, { rotation: tilt });
        disc(centre, x, y, d * 0.31);
      }
      rule(green, 60, 1203, 960, 3);
      line('EVERY SUNDAY', 'sans', 35, green, 60, 1238, 503, 54, { align: 'left', weight: 750 });
      line('8 AM TO 2 PM', 'sans', 35, green, 580, 1238, 440, 54, { align: 'right', weight: 750 });
    },
  );

  presets.push({
    id: 'kopi',
    name: 'Kopi Club',
    category: 'Food',
    bg: '#FFD35C',
    linked: true,
    build: (source) => ({ ...source, layers: source.layers.map((a) => ({ ...a })) }),
  });

  template(
    'form',
    'Form Study',
    'Brand',
    '#F5EFDE',
    '#EB4926',
    ({ rect: rule, graphics, line, bg, accent }) => {
      const { rect, oval, motif } = graphics(540, 745, 1);
      const ink = '#181815',
        blue = '#224AAA',
        yellow = '#F7B916';
      line('Form', 'sans', 234, ink, 56, 38, 610, 202, { weight: 930, align: 'left', tracking: -7 });
      line('02', 'sans', 222, ink, 720, 40, 306, 198, { weight: 400, align: 'right' });
      rule(ink, 60, 259, 960, 5);
      // A nine-tile construction. Move any component to break the repeat.
      const full = (x, y, fill) => rect(fill, x, y, 320, 300);
      const ball = (x, y, fill, d = 1) => oval(fill, x + 160, y + 150, 320 * d, 300 * d);
      full(60, 295, blue);
      ball(60, 295, yellow);
      full(380, 295, accent);
      rect(ink, 380, 295, 160, 300);
      motif('arch', ink, 860, 445, 320, 300);
      full(60, 595, ink);
      for (let i = 0; i < 4; i++) rect(bg, 60 + i * 80, 595, 39, 300);
      ball(380, 595, blue);
      ball(380, 595, bg, 0.47);
      full(700, 595, yellow);
      ball(700, 595, accent);
      full(60, 895, yellow);
      rect(blue, 60, 1045, 320, 150);
      motif('arch', accent, 540, 1045, 320, 300);
      full(700, 895, ink);
      ball(700, 895, bg);
      ball(700, 895, ink, 0.65);
      line('STUDIES IN COLOUR', 'mono', 31, ink, 60, 1232, 638, 63, { align: 'left', tracking: 3 });
      line('EXHIBITION', 'mono', 31, ink, 703, 1232, 317, 63, { align: 'right', weight: 700 });
    },
  );

  template(
    'nusa',
    'Nusa Atelier',
    'Brand',
    '#48242C',
    '#EFB993',
    ({ rect, graphics, line, bg, accent }) => {
      const { oval, motif, star } = graphics(540, 736, 1.07);
      const sand = '#FFE8C8';
      line('NUSA', 'serif', 303, sand, 66, 44, 948, 235, { weight: 430, tracking: 7 });
      line('A T E L I E R', 'sans', 33, sand, 60, 300, 960, 50, { weight: 470, tracking: 9 });
      for (let i = 0; i < 8; i++) {
        const left = 393 + 42 * i;
        motif('arch', i % 2 ? bg : accent, 540, (left + 1080) / 2, 676 - 76 * i, 1080 - left);
      }
      oval(accent, 540, 873, 83, 85);
      star(sand, 143, 725, 85);
      star(sand, 936, 725, 85);
      line('The linen collection', 'serif', 81, sand, 70, 1119, 940, 105, {
        italic: true,
        weight: 480,
      });
      rect(accent, 91, 1254, 243, 2);
      rect(accent, 746, 1254, 243, 2);
      line('KUALA LUMPUR', 'sans', 28, sand, 343, 1230, 394, 51, { tracking: 4, weight: 540 });
    },
  );

  template(
    'tidal',
    'Moon Pool',
    'Events',
    '#081F36',
    '#65D0E5',
    ({ graphics, line, star, bg, accent }) => {
      const { disc } = graphics(540, 341, 1.32);
      const { motif } = graphics(540, 736, 1);
      const moon = '#FFE5AF';
      line('NIGHT SWIM', 'mono', 31, accent, 60, 48, 440, 52, { align: 'left', tracking: 3 });
      line('24 AUGUST', 'mono', 31, accent, 593, 48, 427, 52, { align: 'right', tracking: 3 });
      disc(moon, 540, 341, 417);
      disc(bg, 462, 295, 372);
      for (const [x, y, d] of [
        [172, 368, 79],
        [884, 276, 43],
        [836, 429, 80],
        [410, 322, 42],
        [524, 217, 32],
        [304, 198, 35],
      ]) {
        star(moon, x, y, d);
      }
      for (let i = 0; i < 6; i++) {
        motif('wave', i === 1 ? moon : accent, 540, 606 + 52 * i, 963, 68, { opacity: 100 - 9 * i });
      }
      line('Moon Pool', 'serif', 206, moon, 40, 929, 1000, 205, { weight: 480 });
      line('SATURDAY   /   9 PM   /   BANGSAR', 'sans', 33, accent, 45, 1203, 990, 60, {
        weight: 600,
        tracking: 4,
      });
    },
  );

  template(
    'paper',
    'Cut & Fold',
    'Events',
    '#FBD049',
    '#E8412B',
    ({ rect: rule, graphics, line, accent }) => {
      const { rect, oval, motif } = graphics(540, 647, 1.18);
      const ink = '#1E1C21',
        paper = '#FFF9E9',
        blue = '#1B4BBB';
      line('PAPER WORKSHOP', 'sans', 31, ink, 58, 42, 700, 48, { align: 'left', tracking: 4 });
      line('22 MAR', 'sans', 31, ink, 781, 42, 241, 48, { align: 'right', tracking: 4 });
      line('CUT', 'condensed', 328, ink, 53, 119, 665, 275, { align: 'left' });
      line('&', 'serif', 301, '#AA2716', 722, 114, 302, 276, { italic: true, weight: 800 });
      // Tilted stock, a perforated spine and screen-printed overprints.
      rect(blue, 189, 440, 484, 398, { rotation: -9 });
      rect(accent, 461, 432, 421, 393, { rotation: 14 });
      rect(paper, 331, 478, 429, 373, { rotation: -4 });
      for (let j = 0; j < 7; j++) oval(ink, 365 + j * 52, 520 - j * 3.6, 23, 23);
      motif('burst', accent, 476, 681, 216, 230);
      motif('flower', blue, 613, 700, 209, 217);
      oval(ink, 613, 700, 61, 60);
      line('FOLD', 'condensed', 385, ink, 52, 892, 976, 291);
      rule(ink, 59, 1211, 962, 5);
      line('BOOKBINDING STUDIO', 'sans', 36, ink, 58, 1242, 703, 57, { align: 'left' });
      line('10 AM', 'sans', 36, ink, 772, 1242, 250, 57, { align: 'right' });
    },
  );

  template(
    'roast',
    'Morning Roast',
    'Food',
    '#F7F1DB',
    '#DB3525',
    ({ rect, graphics, line, art, product: p, accent }) => {
      const { oval } = graphics(540, 529, 1.12);
      const ink = '#252422';
      line('KISSATEN', 'mono', 37, ink, 60, 56, 530, 58, { align: 'left', tracking: 8, weight: 800 });
      line('07:00 - 16:00', 'mono', 29, ink, 608, 58, 411, 52, { align: 'right' });
      rect(ink, 60, 137, 960, 3);
      oval(accent, 546, 486, 610, 606);
      art(ink, 537, 529, 806);
      for (let i = 0; i < 3; i++) {
        rect(ink, 59, 798 + i * 15, 963, 5);
      }
      line(p.name, 'serif', 163, ink, 57, 873, 966, 217, { id: 'title', weight: 630, align: 'left' });
      rect(ink, 60, 1129, 960, 3);
      line(p.price, 'sans', 94, '#B32D1C', 58, 1160, 506, 126, {
        id: 'price',
        align: 'left',
        weight: 850,
      });
      line(p.cta, 'sans', 51, ink, 584, 1160, 438, 126, { id: 'cta', align: 'right', weight: 650 });
    },
    true,
  );

  template('stride', 'Stride Club', 'Social', '#D3FF3F', '#FF5B21', ({ rect, graphics, line, bg, accent }) => {
    const { rect: stripe } = graphics(240, 822, 1.1);
    const ink = '#172220';
    line('STRIDE', 'condensed', 355, ink, 47, 48, 986, 307, { italic: true });
    rect(ink, 55, 393, 966, 6);
    line('KL RUN CLUB', 'sans', 35, ink, 56, 416, 568, 51, { align: 'left', weight: 930, tracking: 4 });
    line('06:30 AM', 'sans', 35, ink, 633, 416, 392, 51, { align: 'right', weight: 930, tracking: 4 });
    rect(ink, 0, 503, 1080, 646);
    // Speed trail. Every stripe stays inside the black centre band.
    for (let i = 0; i < 7; i++) stripe(accent, 95 + i * 44, 574, 11 + i * 3, 497, { rotation: 11 });
    line('5K', 'condensed', 582, bg, 414, 561, 617, 517, { italic: true });
    line('ALL PACES WELCOME', 'sans', 48, ink, 57, 1195, 968, 103, { align: 'left', weight: 920 });
  });

  template(
    'counter',
    'Small Batch',
    'Food',
    '#173D32',
    '#F6AB3B',
    ({ rect, line, motif, art, accent, product: p, bg }) => {
      const paper = '#FFF1CD';
      motif('arch', paper, 540, 658, 953, 1115);
      rect(paper, 63.5, 1012, 953, 229);
      line('SMALL BATCH', 'sans', 44, bg, 212, 188, 656, 71, { tracking: 8, weight: 900 });
      art('#272018', 539, 507, 675);
      line(p.name, 'poster', 154, bg, 112, 756, 856, 211, { id: 'title' });
      rect(bg, 117, 1002, 846, 4);
      line(p.price, 'sans', 78, bg, 112, 1048, 470, 140, { id: 'price', align: 'left' });
      line(p.cta, 'sans', 48, bg, 577, 1048, 386, 140, { id: 'cta', align: 'right', weight: 700 });
      rect(accent, 64, 1240, 952, 21);
    },
    true,
  );

  template(
    'orbit',
    'Orbit Radio',
    'Brand',
    '#E9E5FC',
    '#592BE4',
    ({ rect, graphics, line, bg, accent }) => {
      const { oval, disc } = graphics(540, 788, 1.1);
      const ink = '#18162B';
      line('ORBIT', 'sans', 311, ink, 54, 31, 972, 244, { weight: 970, tracking: -7 });
      rect(ink, 60, 295, 960, 4);
      line('INDEPENDENT RADIO', 'mono', 30, ink, 60, 317, 659, 46, { align: 'left', tracking: 2 });
      line('101.7 FM', 'mono', 30, ink, 720, 317, 300, 46, { align: 'right' });
      // A contour plot built from offset elliptical paper cutouts.
      for (let i = 0; i < 12; i++) {
        const d = i * 41;
        oval(accent, 540, 788, 927 - d, 593 - d, { rotation: -27 });
        oval(bg, 540, 788, 901 - d, 567 - d, { rotation: -27 });
      }
      disc('#FF512E', 536, 788, 171);
      rect(ink, 60, 1197, 960, 4);
      line('LIVE FROM KL', 'mono', 32, ink, 60, 1228, 515, 75, { align: 'left', tracking: 2 });
      line('MON - FRI', 'mono', 32, ink, 598, 1228, 424, 75, { align: 'right' });
    },
  );

  template(
    'vows',
    'Garden Vows',
    'Social',
    '#FFF3E2',
    '#5B743D',
    ({ rect, graphics, line, accent }) => {
      const ink = '#364524',
        coral = '#CC593A',
        butter = '#FFBA48';
      // Hand-set botanical corners around a central invitation.
      for (const side of [-1, 1]) {
        const x = side < 0 ? 155 : 925;
        const y = side < 0 ? 155 : 1195;
        const { oval, disc, motif } = graphics(x, y, 1.1);
        oval(accent, x + side * 53, y - side * 134, 60, 172, { rotation: 19 });
        oval(accent, x - side * 130, y + side * 57, 181, 59, { rotation: -21 });
        motif('flower', coral, x, y, 185, 185, { rotation: side * 13 });
        disc(butter, x, y, 55);
      }
      line('SAVE THE DATE', 'sans', 30, ink, 220, 193, 640, 71, { tracking: 8, weight: 620 });
      line('Nadia', 'serif', 201, ink, 116, 313, 848, 213, { weight: 450 });
      line('&', 'serif', 140, '#B2402B', 393, 554, 294, 138, { weight: 480, italic: true });
      line('Adam', 'serif', 206, ink, 107, 713, 866, 205, { weight: 450 });
      rect(accent, 407, 963, 266, 2);
      line('26 JUNE 2027', 'sans', 44, ink, 193, 1006, 694, 73, { tracking: 6, weight: 600 });
      line('Taman Tun, Kuala Lumpur', 'serif', 40, ink, 185, 1092, 710, 72, {
        italic: true,
        weight: 500,
      });
    },
  );
  return presets;
})();

// Generated prints use the template workflow without changing the library.
function findTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || Prints.fromId(id);
}

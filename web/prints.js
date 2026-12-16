// A print ID is a recipe, not serialized artwork. Both the homepage and the
// editor run this code. Keep v1 stable so older poster links remain reproducible.
const Prints = (() => {
  // Dark and light stocks are shuffled separately, one of each on the desk.
  const stocks = [
    [
      ['#131B42', '#FFF3D4', '#FF592D', '#80DBEA'],
      ['#452047', '#FFEFCD', '#FF7959', '#F3AEF6'],
      ['#063F38', '#FFF8D7', '#F5C032', '#FC7453'],
      ['#1D2EB7', '#FFF3D8', '#FF6230', '#BADD55'],
      ['#201B22', '#FFEBD7', '#FB6A9B', '#FFD441'],
    ],
    [
      ['#FFF2DA', '#2A262B', '#F04B27', '#174FC2'],
      ['#FFD349', '#3C1B38', '#EE4323', '#FFF4CA'],
      ['#FFD6D8', '#103D37', '#ED4925', '#FFF4AD'],
      ['#D5E0FF', '#20183F', '#5C36D1', '#FF6630'],
      ['#DEEF8C', '#103D37', '#F14D2E', '#FFF9DA'],
    ],
  ];
  const series = [
    ['ritma', 'Ritma', 'RITMA', 'condensed', 320, 'VINYL SESSION', '03'],
    ['ombak', 'Ombak', 'Ombak', 'serif', 266, 'PANTAI TIMUR', '06'],
    ['sinar', 'Sinar', 'SINAR', 'sans', 293, 'CAHAYA MALAM', '09'],
    ['tingkat', 'Tingkat', 'TINGKAT', 'condensed', 304, 'KUALA LUMPUR', '12'],
    ['jubin', 'Jubin', 'Jubin', 'sans', 283, 'CORAK TEMPATAN', '04'],
    ['mekar', 'Mekar', 'Mekar', 'serif', 267, 'TAMAN BUNGA', '07'],
    ['arus', 'Arus', 'ARUS', 'condensed', 314, 'SOUND SYSTEM', '10'],
    ['kebun', 'Kebun', 'Kebun', 'poster', 312, 'BUAH TEMPATAN', '01'],
  ];
  // Limit artwork to the width between the two page margins on Story.
  const storyScale = {
    ritma: 1.06, ombak: 1, sinar: 1.28, tingkat: 1.08,
    jubin: 1.25, mekar: 1.23, arus: 1.09, kebun: 1.25,
  };
  const groups = [series.slice(0, 4), series.slice(4)];
  function fromId(id) {
    const match = typeof id === 'string' && /^print1-([a-z]+)-([0-9a-f]{8})$/.exec(id);
    if (!match) return;
    const entry = series.find(([key]) => key === match[1]);
    if (!entry) return;
    const seed = parseInt(match[2], 16);
    return {
      id, name: entry[1], preferredSize: 'portrait',
      build: (base) => compose(base, entry, seed),
    };
  }
  function compose(base, entry, seed) {
    // Integer-only PRNG. Painting and the editor must consume identical draws.
    const pick = (n) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * n);
    };
    const [key, , title, font, px, detail, number] = entry;
    const stock = stocks[groups[0].includes(entry) ? 0 : 1];
    const [bg, ink, a, b] = stock[pick(stock.length)];
    const layers = [];
    const k = { square: 1080, portrait: 1350, story: 1920 }[base.size] / 1350;
    const place = (kind, fill, x, y, w, h, extra) => layers.push({
      id: 'print-' + layers.length, kind, fill, x, y, w, h,
      text: '', hidden: false, px: 0, align: 'center', font: 'sans', ...extra,
    });
    const rect = (c, x, y, w, h, rotation = 0) =>
      place('rect', c, x, y, w, h, { rotation });
    const oval = (c, x, y, w, h = w, rotation = 0) =>
      place('ellipse', c, x - w / 2, y - h / 2, w, h, { rotation });
    const mark = (text, c, x, y, w, h = w, rotation = 0) =>
      place('motif', c, x - w / 2, y - h / 2, w, h, { text, rotation });
    const low = ['ombak', 'sinar', 'mekar', 'arus'].includes(key);
    const cy = low ? 518 : 828;
    const turn = pick(2) ? 1 : -1;

    if (key === 'ritma') {
      // Offset vinyl echoes. A high contrast paper label pins the stack.
      const drift = 26 + pick(10);
      const count = 4 + pick(3);
      for (let i = count; i >= 0; i--) {
        const cx = 540 + turn * (i - count / 2) * drift;
        oval(i % 2 ? b : a, cx, cy + (i - count / 2) * 23, 668);
        oval(bg, cx, cy + (i - count / 2) * 23, 631);
      }
      const x = 540 - turn * count * drift / 2, y = cy - count * 11.5;
      for (let d = 568; d > 300; d -= 58) {
        oval(ink, x, y, d);
        oval(bg, x, y, d - 8);
      }
      oval(a, x, y, 289);
      oval(ink, x, y, 82);
      oval(bg, x, y, 36);
      mark('spark', b, 540 + turn * 392, cy - 304, 122);
      mark('spark', ink, 540 - turn * 407, cy + 321, 79);
    } else if (key === 'ombak') {
      const x = 360 + pick(361), d = 399 + pick(80);
      oval(a, x, cy - 125, d);
      const n = 6 + pick(4);
      for (let i = 0; i < n; i++) {
        const y = cy + 52 + i * 297 / n;
        mark('wave', bg, 540, y + 5, 962, 130);
        mark('wave', i === 0 || i === n - 2 ? ink : b, 540, y, 962, 114);
      }
      for (let i = 0; i < 5; i++)
        mark('spark', ink, i % 2 ? 131 + pick(69) : 870 + pick(76), cy - 357 + i * 77, 31 + pick(46));
    } else if (key === 'sinar') {
      const count = 15 + pick(11), tilt = pick(20);
      for (let i = 0; i < count; i++) {
        const h = 605 + pick(145);
        rect(i % 3 ? a : b, 520, cy - h / 2, 40, h, tilt + i * 180 / count);
      }
      oval(ink, 540, cy, 411);
      oval(bg, 540, cy, 355);
      mark('spark', b, 540, cy, 318, 318, tilt * turn);
      oval(ink, 540, cy, 56);
    } else if (key === 'tingkat') {
      // Receding arches and a stepped walkway.
      const n = 5 + pick(3);
      for (let i = 0; i < n; i++) {
        const w = 828 - i * 618 / n, h = 730 - i * 499 / n;
        const x = 540 + i * turn * 11;
        mark('arch', i === n - 1 ? bg : [a, ink, b, bg][i % 4], x, cy + 370 - h / 2, w, h);
      }
      oval(ink, 540 + turn * (n - 1) * 11, cy + 199, 91);
      for (let i = 0; i < 6; i++)
        rect(i % 2 ? bg : ink, 95, cy + 269 + i * 22, 890, 22);
    } else if (key === 'jubin') {
      const n = 3 + pick(2), d = 768 / n, paints = [ink, a, b];
      for (let i = 0; i < n * n; i++) {
        const x = 156 + (i % n) * d, y = cy - 384 + Math.floor(i / n) * d;
        const j = (pick(3) + i) % 3, fg = paints[(j + 1) % 3];
        rect(paints[j], x, y, d, d);
        const cx = x + d / 2, c = y + d / 2;
        switch (pick(5)) {
          case 0: oval(bg, cx, c, d); oval(fg, cx, c, d * .5); break;
          case 1: mark('flower', bg, cx, c, d * .91); oval(fg, cx, c, d * .24); break;
          case 2: mark('arch', fg, cx, c, d, d, pick(4) * 90); break;
          case 3: mark('spark', bg, cx, c, d); break;
          case 4: for (let s = 0; s < 4; s++) rect(bg, x + d * s / 4, y, d / 8, d); break;
        }
      }
    } else if (key === 'mekar') {
      const petals = 9 + pick(6), tilt = pick(50);
      const d = 330 + pick(47);
      for (let i = 0; i < petals; i++) {
        const angle = tilt + i * 360 / petals, rad = angle * Math.PI / 180;
        oval(i % 3 ? a : ink, 540 + Math.cos(rad) * 205, cy + Math.sin(rad) * 205,
          d, 132 + pick(38), angle + 15 * turn);
      }
      oval(b, 540, cy, 294);
      mark('burst', ink, 540, cy, 244);
      oval(bg, 540, cy, 114);
      oval(ink, 540, cy, 63);
    } else if (key === 'arus') {
      const n = 12 + pick(8), w = 884 / n, phase = pick(60) / 10;
      for (let i = 0; i < n; i++) {
        const x = 98 + i * w, y = cy + 22 + Math.sin(phase + i * .44) * 95;
        const h = 155 + Math.abs(Math.cos(phase + i * .37)) * 315;
        rect(i % 4 ? ink : a, x, y - h / 2, w * .74, h);
        oval(i % 2 ? a : ink, x + w * .37, y - h / 2 - 46, w * .7);
      }
    } else if (key === 'kebun') {
      const d = 555 + pick(81);
      oval(ink, 540, cy + 346, 712, 78);
      oval(a, 540, cy + 46, d);
      oval(b, 540, cy + 46, d * .83);
      oval(a, 540, cy + 46, d * .73);
      const slices = 4 + pick(3);
      for (let i = 0; i < slices; i++)
        rect(b, 531, cy + 46 - d * .375, 18, d * .75, i * 180 / slices + 12);
      oval(b, 540, cy + 46, 88);
      oval(ink, 540 - 115 * turn, cy - 312, 326, 114, 25 * turn);
      oval(ink, 540 + 104 * turn, cy - 298, 227, 92, -32 * turn);
    }

    // Fit the entire illustration around its original centre. One scale for
    // positions and dimensions keeps grooves, rotated petals and tiles together.
    const story = base.size === 'story';
    if (base.size !== 'portrait') {
      const scale = story ? storyScale[key] : 0.78;
      const center = story ? (low ? 745 : 1175) : (low ? 421 : 654);
      for (const layer of layers) {
        layer.x = 540 + (layer.x - 540) * scale;
        layer.y = center + (layer.y - cy) * scale;
        layer.w *= scale;
        layer.h *= scale;
      }
    }

    // Keep rules, type and swatches aligned to the page margins.
    // The homepage uses the original portrait type outlines and layer order.
    rect(ink, 58, 117 * k, 964, 4);
    rect(ink, 58, 1235 * k, 964, 4);
    const type = (text, font, px, y, h, opts = {}) =>
      place('text', ink, 60, y, 960, h, {
        text, font, px: Math.round(px * Math.min(1.2, k)), ...opts,
      });
    type('LUKIS     /     ' + number, 'mono', 36, 32 * k, 65 * k, { align: 'left', tracking: 3 });
    type(detail, 'mono', 33, 1250 * k, 73 * k, { tracking: 6 });
    const titleY = story ? (low ? 1330 : 270) : (low ? 938 : 138) * k;
    type(title, font, px, titleY, story ? 320 : 262 * k, {
      weight: font === 'serif' ? 595 : 900, italic: key === 'mekar', tracking: -3,
    });
    for (let i = 0; i < 3; i++) oval([ink, a, b][i], 894 + i * 52, 65 * k, 39);
    return { ...base, layers, bg, accent: a };
  }
  return { fromId, groups };
})();

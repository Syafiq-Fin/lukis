// Editable artwork for the brand demo. All coordinates are in the 500-unit
// layout grid shared with the restaurant. The renderer scales to 1080 px.
const BrandArt = { barber: drawBarber, school: drawSchool, event: drawEvent };

function drawBarber({ kind, restaurant, paper, ink, accent, tint, put, text, star, mark }) {
  const rect = (id, c, x, y, w, h) => put(id, 'rect', c, x, y, w, h);
  const disc = (id, c, x, y, d) => put(id, 'ellipse', c, x - d / 2, y - d / 2, d, d);
  const label = (id, s, x, y, w, h, c, spacing = 1.7) =>
    text(id, s, x, y, w, h, h * 1.15, 'mono', c, 'center', 800, spacing);

  if (kind === 'menu') {
    rect('keyline', paper, 12, 12, 476, 601);
    rect('sign', ink, 15, 15, 470, 595);
    label('year', 'EST. 2016', 39, 43, 148, 18, tint);
    mark(250, 52, 56, paper);
    label('town', 'BANGSAR', 313, 43, 148, 18, tint);
    text('restaurant-name', restaurant, 35, 84, 430, 78, 105, 'poster', paper);
    rect('banner', accent, 16, 179, 468, 50);
    label('trade', 'BARBER SHOP', 76, 189, 348, 29, paper, 5);
    star('banner-left', 60, 204, 24, paper);
    star('banner-right', 440, 204, 24, paper);

    // A glass cylinder with alternating ribbons, end caps and a reflection.
    disc('globe', paper, 110, 273, 42);
    disc('foot', tint, 110, 500, 44);
    rect('pole', paper, 72, 305, 76, 182);
    for (let i = 0; i < 6; i++) {
      put('stripe-' + i, 'rect', i % 2 ? ink : accent, 55, 304 + i * 35, 110, 16, { rotation: -30 });
    }
    rect('left-trim', ink, 46, 268, 26, 243);
    rect('right-trim', ink, 148, 268, 26, 243);
    rect('upper-trim', ink, 72, 279, 76, 28);
    rect('lower-trim', ink, 72, 485, 76, 26);
    rect('top-cap', tint, 62, 288, 96, 15);
    rect('bottom-cap', tint, 62, 489, 96, 15);
    put('glass', 'rect', paper, 82, 307, 7, 178, { opacity: 55 });
    star('glint', 58, 352, 27, paper);
    star('spark', 161, 451, 22, tint);

    const services = [
      ['HAIRCUT', 35],
      ['SKIN FADE', 45],
      ['HOT SHAVE', 28],
      ['BEARD TRIM', 20],
    ];
    services.forEach(([service, price], i) => {
      const y = 260 + 68 * i;
      text('cut-' + i, service, 198, y, 165, 39, 37, 'condensed', paper, 'left');
      text('rate-' + i, 'RM ' + price, 374, y, 81, 39, 26, 'condensed', tint, 'right');
      if (i < 3) rect('rule-' + i, tint, 198, y + 53, 257, 1.5);
    });
    rect('bottom-line', paper, 36, 548, 428, 2);
    label('hours', 'WALK IN   /   10 AM – 8 PM', 38, 567, 424, 22, paper, 1.5);
    return ink;
  }
  if (kind === 'logo') {
    disc('outer', ink, 250, 250, 398);
    disc('rim', paper, 250, 250, 382);
    disc('seal', ink, 250, 250, 370);
    disc('inset', accent, 250, 250, 333);
    disc('field', paper, 250, 250, 322);
    mark(250, 154, 110, ink);
    star('gleam-left', 164, 166, 34);
    star('gleam-right', 336, 166, 34);
    rect('ribbon-edge', ink, 22, 206, 456, 112);
    rect('ribbon', accent, 29, 213, 442, 98);
    text('restaurant-name', restaurant, 45, 220, 410, 81, 99, 'poster', paper);
    label('trade', 'BARBER SHOP', 133, 333, 234, 26, ink, 2.4);
    star('lower-star', 250, 383, 28);
    return tint;
  }
  if (kind === 'box') {
    // Printed loyalty card with a perforated tear-off stub.
    rect('shadow', ink, 41, 121, 438, 284);
    rect('stock', paper, 30, 108, 438, 284);
    rect('header', ink, 30, 108, 438, 101);
    mark(86, 158, 72, tint);
    text('restaurant-name', restaurant, 132, 126, 311, 59, 78, 'poster', paper);
    label('offer', 'YOUR SIXTH CUT IS FREE', 47, 223, 404, 25, ink);
    for (let i = 0; i < 6; i++) {
      const x = 84 + i * 66;
      disc('ring-' + i, ink, x, 294, 54);
      disc('stamp-' + i, i < 3 ? accent : paper, x, 294, 49);
      if (i < 3) star('punch-' + i, x, 294, 36, paper);
      else label('visit-' + i, String(i + 1), x - 19, 284, 38, 20, ink, 0);
    }
    for (let i = 0; i < 21; i++) rect('dash-' + i, ink, 45 + i * 20, 337, 9, 2);
    disc('notch-left', accent, 30, 338, 22);
    disc('notch-right', ink, 468, 338, 22);
    disc('notch-shadow', accent, 479, 351, 22);
    label('loyalty', 'LOYALTY CARD', 43, 353, 194, 19, ink);
    label('serial', 'Nº  000624', 299, 353, 146, 19, accent);
    return accent;
  }
  throw Error('Unknown barbershop piece.');
}

function drawSchool({ kind, restaurant, paper, ink, accent, tint, put, text, star, mark }) {
  const box = (id, fill, x, y, w, h, rotation = 0) => put(id, 'rect', fill, x, y, w, h, { rotation });
  const disc = (id, fill, cx, cy, d) => put(id, 'ellipse', fill, cx - d / 2, cy - d / 2, d, d);
  const arch = (id, fill, x, y, w, h) => put(id, 'motif', fill, x, y, w, h, { text: 'arch' });
  if (kind === 'menu') {
    text('restaurant-name', restaurant, 90, 25, 320, 46, 59, 'poster', ink);
    star('twinkle-west', 50, 48, 29, paper);
    star('twinkle-east', 450, 48, 29, paper);
    text('occasion', 'OPEN DAY', 23, 83, 454, 126, 154, 'condensed', accent);
    disc('sun', paper, 250, 399, 343);
    for (const [side, x] of [34, 379].entries()) {
      disc('cloud-' + side, paper, x + 31, 268, 45);
      disc('puff-' + side, paper, x + 62, 276, 30);
      disc('wisp-' + side, paper, x + 12, 280, 21);
      box('cloud-base-' + side, paper, x + 12, 277, 49, 14);
    }
    // The clock tower and its two classroom wings sit on the hill.
    box('flagpole', ink, 248, 244, 4, 50);
    box('school-flag', accent, 252, 245, 45, 24);
    box('wings', paper, 73, 361, 354, 98);
    box('eaves', accent, 61, 346, 378, 21);
    for (const [i, x] of [92, 136, 334, 378].entries()) {
      arch('window-' + i, accent, x, 380, 30, 51);
      box('mullion-' + i, paper, x + 13, 389, 4, 43);
      box('transom-' + i, paper, x, 399, 30, 4);
    }
    box('gable', ink, 191, 306, 118, 118, 45);
    box('tower', ink, 184, 349, 132, 110);
    disc('clock-ring', tint, 250, 339, 50);
    disc('clock-face', paper, 250, 339, 42);
    box('minute', ink, 248, 323, 4, 17);
    box('hour', ink, 239, 337, 13, 4);
    arch('door', tint, 219, 378, 62, 75);
    box('door-seam', ink, 248.5, 378, 3, 76);
    for (const [i, x] of [239, 261].entries()) disc('knob-' + i, ink, x, 423, 6);
    for (const [i, x] of [52, 448].entries()) {
      arch('tree-' + i, accent, x - 30, 308, 60, 117);
      box('trunk-' + i, ink, x - 3, 351, 6, 107);
      box('branch-' + i, ink, x + (i ? -3 : -18), 374, 21, 5, i ? -45 : 45);
    }
    box('lawn', accent, 0, 451, 500, 174);
    box('top-step', ink, 197, 451, 106, 9);
    box('step', ink, 186, 461, 128, 8);
    text('date', '16 JAN', 25, 500, 184, 38, 61, 'poster', paper);
    mark(250, 519, 52, tint);
    text('time', '9AM–1PM', 286, 500, 194, 38, 61, 'poster', paper);
    box('divider', tint, 31, 561, 438, 2);
    text(
      'programme',
      'CAMPUS TOURS   +   ART LAB   +   GAMES',
      26,
      578,
      448,
      22,
      17,
      'mono',
      paper,
      'center',
      800,
      0.9,
    );
    return tint;
  }
  if (kind === 'logo') {
    // A scalloped school seal. The rays and the book remain separate layers.
    for (let i = 0; i < 14; i++) {
      const angle = (i * Math.PI) / 7;
      disc('petal-' + i, accent, 250 + 106 * Math.cos(angle), 177 + 106 * Math.sin(angle), 68);
    }
    disc('seal', accent, 250, 177, 225);
    disc('ring', tint, 250, 177, 214);
    disc('centre', accent, 250, 177, 201);
    disc('sun', tint, 250, 157, 85);
    for (let i = -3; i <= 3; i++) {
      const a = (i * Math.PI) / 7;
      box('ray-' + (i + 3), tint, 247 + 57 * Math.sin(a), 149 - 57 * Math.cos(a), 6, 16, (i * 180) / 7);
    }
    box('horizon', accent, 153, 159, 194, 46);
    mark(250, 203, 108, paper);
    for (const [i, x] of [69, 431].entries()) {
      star('spark-' + i, x, 175, 47, ink);
      star('twinkle-' + i, x + (i ? 19 : -19), 143, 16, tint);
    }
    text('restaurant-name', restaurant, 28, 336, 444, 70, 94, 'poster', accent);
    text('home', 'KUALA LUMPUR', 70, 425, 360, 25, 21, 'sans', ink, 'center', 950, 4);
    return paper;
  }
  // A spiral-bound exercise book with a two-by-three geometry print.
  box('shadow', ink, 104, 54, 318, 416);
  box('pages', paper, 92, 43, 318, 416);
  box('cover', tint, 89, 34, 318, 416);
  box('spine', ink, 89, 34, 38, 416);
  for (let i = 0; i < 10; i++) {
    const y = 61 + i * 40;
    disc('eyelet-' + i, accent, 111, y, 18);
    box('coil-' + i, paper, 74, y - 4, 40, 8);
  }
  text('restaurant-name', restaurant, 137, 68, 260, 43, 57, 'poster', ink);
  text('subject', 'EXERCISE BOOK', 145, 122, 244, 18, 15.5, 'mono', ink, 'center', 800, 1.8);
  box('tiles', paper, 147, 166, 240, 160);
  arch('arch', accent, 147, 166, 80, 80);
  box('night', ink, 227, 166, 80, 80);
  star('spark', 267, 206, 78, tint);
  disc('orb', accent, 347, 206, 80);
  disc('dot', paper, 347, 206, 36);
  box('mark-bg', ink, 147, 246, 80, 80);
  mark(187, 286, 60, paper);
  put('flower', 'motif', tint, 227, 246, 80, 80, { text: 'flower' });
  disc('flower-centre', ink, 267, 286, 23);
  box('tile', accent, 307, 246, 80, 80);
  put('inverted-arch', 'motif', tint, 307, 246, 80, 80, { text: 'arch', rotation: 180 });
  for (const [i, label] of ['NAME', 'CLASS'].entries()) {
    const y = 355 + i * 33;
    text('label-' + i, label, 147, y, 58, 18, 15, 'mono', ink, 'left', 800);
    box('line-' + i, ink, 207, y + 14, 180, 1.5);
  }
  return accent;
}

function drawEvent({ kind, restaurant, paper, ink, accent, tint, put, text, star, mark }) {
  // Offset vinyl sleeves form a wave. The same elliptical grooves become
  // the event rosette and the security pattern on the ticket.
  function groove(id, x, y, w, h, rotation, fill) {
    put(id, 'ellipse', fill, x - w / 2, y - h / 2, w, h, { rotation });
  }
  function label(id, copy, x, y, w, px, fill, align = 'left') {
    text(id, copy, x, y, w, px * 1.3, px, 'mono', fill, align, 800, 1);
  }
  if (kind === 'menu') {
    label('series', 'ELECTRONIC MUSIC', 24, 22, 198, 16, tint);
    label('city', 'KUALA LUMPUR', 273, 22, 203, 16, tint, 'right');
    star('head-star', 250, 32, 23, tint);
    text('restaurant-name', restaurant, 19, 60, 462, 89, 115, 'poster', paper);
    star('glint-west', 62, 221, 55, paper);
    star('glint-east', 436, 410, 58, tint);
    star('glint-small', 398, 448, 23, paper);
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const x = 104 + 292 * t;
      const y = 316 + 42 * Math.cos(t * Math.PI);
      const angle = 26 - 52 * t;
      const fill = i < 8 ? tint : paper;
      groove('disc-' + i, x, y, 130, 228, angle, fill);
      groove('track-' + i, x, y, 115, 210, angle, i < 8 ? ink : accent);
    }
    mark(396, 274, 90, paper, -26);
    put('divider', 'rect', tint, 24, 493, 452, 3);
    text('date', '22 AUG', 23, 516, 185, 86, 88, 'condensed', tint, 'left');
    text('venue', 'REXKL', 240, 520, 235, 39, 44, 'sans', paper, 'right', 950);
    label('doors', 'DOORS  7.00 PM', 234, 571, 241, 21, paper, 'right');
    return ink;
  }
  if (kind === 'logo') {
    for (let i = 0; i < 12; i++) {
      groove('sleeve-' + i, 250, 183, 302, 83, i * 15, accent);
      groove('groove-' + i, 250, 183, 287, 66, i * 15, tint);
    }
    groove('label', 250, 183, 144, 144, 0, ink);
    mark(250, 183, 115, paper);
    star('left-glint', 67, 132, 42, ink);
    star('right-glint', 432, 242, 43, ink);
    text('restaurant-name', restaurant, 80, 345, 340, 64, 91, 'poster', ink);
    label('city', 'KUALA LUMPUR', 42, 423, 416, 19, ink, 'center');
    return tint;
  }
  if (kind === 'box') {
    put('shadow', 'rect', ink, 39, 132, 436, 252);
    put('ticket', 'rect', paper, 30, 120, 436, 252);
    put('stub', 'rect', tint, 369, 120, 97, 252);
    for (let i = 0; i < 13; i++) {
      put('perforation-' + i, 'rect', ink, 368, 143 + i * 16, 2, 8);
    }
    groove('top-notch', 369, 120, 34, 34, 0, accent);
    groove('notch-shadow', 378, 384, 34, 34, 0, accent);
    groove('bottom-notch', 369, 372, 34, 34, 0, accent);
    label('admission', 'ALL ACCESS', 47, 138, 169, 17, ink);
    label('serial', 'NO. 0086', 200, 138, 149, 17, ink, 'right');
    text('restaurant-name', restaurant, 48, 176, 300, 60, 76, 'poster', ink);
    for (let i = 0; i < 12; i++) {
      const x = 73 + i * 23;
      const tilt = 36 - i * 6;
      const fill = i < 6 ? accent : ink;
      groove('sound-' + i, x, 277, 36, 67, tilt, fill);
      groove('echo-' + i, x, 277, 24, 54, tilt, i < 6 ? paper : tint);
    }
    label('date', '22 AUG', 47, 328, 119, 22, ink);
    label('venue', 'REXKL', 213, 328, 136, 22, ink, 'right');
    mark(417, 172, 67, ink);
    let y = 226;
    for (let i = 0; i < 24; i++) {
      const weight = [2, 5, 3, 2, 2, 4][i % 6];
      put('barcode-' + i, 'rect', ink, 388, y, 58, weight);
      y += weight + 2.4;
    }
    return accent;
  }
  throw Error('Unknown event design.');
}

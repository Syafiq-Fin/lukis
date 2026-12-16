// Two independent demos. The examples never replace the headline posters.
(() => {
  const hero = document.querySelector('.hero');
  const desk = document.querySelector('.worktop');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = !!(Element.prototype.animate && window.IntersectionObserver);

  // Stop on a real link while somebody decides what to open. Each section
  // only spends time on animation while its own work is in view.
  function playback(area, change, threshold = 0) {
    let inView = false, hovered = false, held = false;
    function update() {
      const hidden = document.hidden || !inView;
      change({
        still: !canAnimate || reduced.matches,
        hidden,
        stopped: hidden || hovered || held || !!area.querySelector('.print:focus'),
      });
    }
    if (canAnimate) {
      for (const link of area.querySelectorAll('.print')) {
        link.addEventListener('pointermove', (e) => {
          if (e.pointerType === 'mouse' && !hovered) { hovered = true; update(); }
        });
        link.addEventListener('pointerleave', (e) => {
          if (e.pointerType === 'mouse') { hovered = false; update(); }
        });
        link.addEventListener('pointerdown', () => { held = true; update(); });
      }
      const release = () => {
        if (held) { held = false; update(); }
      };
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
      area.addEventListener('focusin', update);
      area.addEventListener('focusout', () => queueMicrotask(update));
      reduced.addEventListener('change', update);
      document.addEventListener('visibilitychange', update);
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting && entry.intersectionRatio >= threshold;
        update();
      }, { threshold }).observe(area);
    }
    return update;
  }

  const take = 8600;
  const loop = 2 * take;
  const ease = 'cubic-bezier(.42,0,.22,1)';
  const snap = 'cubic-bezier(.22,1,.36,1)';
  const step = 'steps(1,end)';
  const animations = [];

  // All tracks share one timeline. Positions are in the editor's 1080 x 1350 artboard.
  function track(target, property, keys, duration = take) {
    const el = typeof target === 'string' ? hero.querySelector(target) : target;
    const frames = keys.map(([time, value, easing = ease]) => ({
      offset: time / duration,
      [property]: value,
      easing,
    }));
    animations.push(el.animate(frames, { duration, iterations: Infinity }));
  }

  const point = (x, y) => 'translate(' + x / 10.8 + '%, ' + y / 13.5 + '%)';
  const home = 'var(--home)';
  function flash(target, start, end) {
    track(target, 'opacity', [
      [0, 0],
      [start, 0],
      [start + 100, 1],
      [end, 1],
      [end + 130, 0],
      [take, 0],
    ]);
  }
  function clicks(side, times) {
    const ring = side + ' .pulse';
    track(ring, 'opacity', [
      [0, 0],
      ...times.flatMap((t) => [
        [t, 0],
        [t + 45, 1],
        [t + 310, 0],
      ]),
      [take, 0],
    ]);
    track(ring, 'transform', [
      [0, 'scale(0)'],
      ...times.flatMap((t) => [
        [t, 'scale(.18)', snap],
        [t + 310, 'scale(1)'],
      ]),
      [take, 'scale(1)'],
    ]);
  }

  // Add slight arcs between picks. Keep the tip locked to its handle during drags.
  function curve(side, moves) {
    if (!CSS.supports('translate', '1% 1%')) return;
    const keys = moves.flatMap(([a, b, offset]) => [
      [a, '0% 0%'],
      [(a + b) / 2, offset],
      [b, '0% 0%'],
    ]);
    track(side + ' .track', 'translate', [[0, '0% 0%'], ...keys, [take, '0% 0%']]);
  }

  function resizeSun() {
    // The same scale drives the artwork, corner handles and pointer tip.
    const size = [];
    const pointer = [];
    for (const [start, from, to] of [
      [0, 1, 0.76],
      [take, 0.76, 1],
    ]) {
      const drag = [
        [1440, from],
        [1580, from],
        [2130, to === 1 ? 0.93 : 0.67],
        [2480, to],
        [2680, to],
      ];
      const corner = (scale) => point(540 + 254 * scale, 655 + 254 * scale);
      size.push(
        [start, 'scale(' + from + ')'],
        ...drag.map(([t, s]) => [start + t, 'scale(' + s + ')']),
        [start + take, 'scale(' + to + ')'],
      );
      pointer.push(
        ...[
          [0, home],
          [170, home],
          [830, point(639, 585)],
          [900, point(639, 585) + ' scale(.82)'],
          [1030, point(639, 585)],
          ...drag.map(([t, s]) => [t, corner(s) + (t >= 1580 && t <= 2480 ? ' scale(.86)' : '')]),
          [3390, home],
          [5350, home],
          [5940, point(443, 1045)],
          [6020, point(443, 1045) + ' scale(.82)'],
          [6150, point(443, 1045)],
          [6260, point(443, 1045)],
          [6790, 'var(--exit)'],
          [7490, home],
          [take, home],
        ].map(([time, pose]) => [start + time, pose]),
      );
    }
    track('.sun', 'transform', size, loop);
    track('.sun-box', 'transform', size, loop);
    track('.left .track', 'transform', pointer, loop);
    curve('.left', [
      [170, 830, '-6% 1%'],
      [1030, 1440, '4% -2%'],
      [2680, 3390, '-3% 2%'],
      [5350, 5940, '2% -5%'],
      [6260, 6790, '1% 3%'],
    ]);
    clicks('.left', [870, 1560, 6000]);
    flash('.sun-box', 860, 2720);
    flash('.guides', 2160, 2660);
  }

  function recolorFlower() {
    const pointer = [];
    for (const [start, x] of [
      [0, 540],
      [take, 404],
    ]) {
      const swatch = point(x, 1066);
      pointer.push(
        ...[
          [0, home],
          [2880, home],
          [3520, point(536, 704)],
          [3610, point(536, 704) + ' scale(.82)'],
          [3750, point(536, 704)],
          [3920, point(536, 704)],
          [4470, swatch],
          [4560, swatch + ' scale(.82)'],
          [4710, swatch],
          [4970, swatch],
          [5680, home],
          [take, home],
        ].map(([time, pose]) => [start + time, pose]),
      );
    }
    track('.right .track', 'transform', pointer, loop);
    curve('.right', [
      [2880, 3520, '1% -6%'],
      [3920, 4470, '5% 0%'],
      [4970, 5680, '-8% 1%'],
    ]);
    clicks('.right', [3580, 4540]);
    flash('.flower-box', 3580, 5020);
    flash('.palette', 3620, 5020);
    track('.palette', 'transform', [
      [0, 'scale(.88)'],
      [3620, 'scale(.88)', snap],
      [3900, 'scale(1)'],
      [5020, 'scale(1)'],
      [5180, 'scale(.94)'],
      [take, 'scale(.94)'],
    ]);
    track(
      '.palette em',
      'transform',
      [
        [0, 'translateX(0)'],
        [4540, 'translateX(0)'],
        [4700, 'translateX(120%)'],
        [take + 4540, 'translateX(120%)'],
        [take + 4700, 'translateX(0)'],
        [loop, 'translateX(0)'],
      ],
      loop,
    );
    track(
      '.violet-petals',
      'opacity',
      [
        [0, 0],
        [4540, 0],
        [4730, 1],
        [take + 4540, 1],
        [take + 4730, 0],
        [loop, 0],
      ],
      loop,
    );
    track('.bloom', 'transform', [
      [0, 'scale(1)'],
      [4540, 'scale(1)'],
      [4650, 'scale(.91)'],
      [4830, 'scale(1.04)'],
      [5050, 'scale(1)'],
      [take, 'scale(1)'],
    ]);
  }

  function retypeTitle() {
    const nights = hero.querySelector('.nights');
    const beats = hero.querySelector('.beats');
    const caret = [];
    const svg = nights.ownerSVGElement;
    const inverse = svg.getScreenCTM().inverse();
    // Place the caret against the real glyph outlines, including the narrow I.
    for (const [word, start] of [
      [beats, 0],
      [nights, take],
    ]) {
      const paths = [...word.querySelectorAll('path')];
      const edges = paths.map((path) => {
        const box = path.getBBox();
        const matrix = inverse.multiply(path.getScreenCTM());
        return [box.x, box.x + box.width].map((x) => new DOMPoint(x, 0).matrixTransform(matrix).x);
      });
      const at = (time, x) => [start + time, point(x, 0), step];
      caret.push(at(0, edges[0][0] - 8), at(6420, edges[0][0] - 8));
      paths.forEach((path, i) => {
        const t = 6540 + i * 138;
        caret.push(at(t, edges[i][1] + 9));
        const on = word === nights;
        const keys = on
          ? [
              [0, 1],
              [6420, 0],
              [take + t, 1],
              [loop, 1],
            ]
          : [
              [0, 0],
              [t, 1],
              [take + 6420, 0],
              [loop, 0],
            ];
        track(
          path,
          'opacity',
          keys.map(([t, v]) => [t, v, step]),
          loop,
        );
      });
      caret.push(at(take, edges.at(-1)[1] + 9));
    }
    beats.style.opacity = '1';
    track('.caret', 'transform', caret, loop);
    track('.caret', 'opacity', [
      [0, 0, step],
      [6420, 1, step],
      [7420, 0, step],
      [7630, 1, step],
      [7860, 0, step],
      [take, 0],
    ]);
    flash('.highlight', 6000, 6310);
  }

  playback(hero, ({ still, stopped }) => {
    if (still) {
      for (const animation of animations.splice(0)) animation.cancel();
      hero.querySelector('.beats').style.removeProperty('opacity');
      return;
    }
    if (!animations.length && !stopped) {
      retypeTitle();
      resizeSun();
      recolorFlower();
    }
    for (const animation of animations) {
      if (stopped) animation.pause();
      else animation.play();
    }
  });

  // Deal every design once per group. The opening pair reproduces the
  // green record and pink citrus posters, even with motion disabled.
  const first = ['print1-ritma-0000021e', 'print1-kebun-00000227'];
  const series = Prints.groups.flat().map(([key]) => key);
  const bags = Prints.groups.map((group, side) =>
    group.map(([key]) => key).filter(key => key !== first[side].split('-')[1]));
  const latest = new Map();
  const links = series.map((_, i) => {
    const sample = desk.querySelector('template').content.firstElementChild.cloneNode(true);
    sample.hidden = i >= 2;
    sample.classList.add(i % 2 ? 'right' : 'left');
    const badge = sample.querySelector('.cursor span');
    if (i % 2) {
      badge.className = 'assistantMarks';
      badge.append(...Array.from(document.getElementById('inviteCursor').children, logo => logo.cloneNode(true)));
    } else badge.textContent = 'You';
    desk.append(sample);
    return sample.querySelector('.print');
  });
  const pair = links.slice(0, 2);
  function randomId(key) {
    const seed = Math.floor(Math.random() * 4294967296).toString(16).padStart(8, '0');
    return 'print1-' + key + '-' + seed;
  }
  function nextId(side) {
    const bag = bags[side];
    if (!bag.length) bag.push(...Prints.groups[side].map(([key]) => key));
    const choices = bag.filter(key => key !== links[side].dataset.series);
    const key = choices[Math.floor(Math.random() * choices.length)];
    bag.splice(bag.indexOf(key), 1);
    return randomId(key);
  }
  function draw(id) {
    const key = id.split('-')[1];
    const print = Prints.fromId(id);
    const scene = print.build({ size: 'portrait' });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'art');
    svg.setAttribute('viewBox', '0 0 1080 1350');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.background = scene.bg;
    // Only the simple geometric layers need drawing here. Lettering and
    // motif outlines come directly from the same Rust renderer as the editor.
    const shapes = scene.layers.filter((l) => l.kind !== 'text');
    const ink = scene.layers.find((l) => l.kind === 'text').fill;
    svg.innerHTML = shapes.map(({ kind, x, y, w, h, text, fill, rotation }) => {
      const figure = kind === 'rect'
        ? `<rect width="${w}" height="${h}"/>`
        : kind === 'ellipse'
          ? `<ellipse cx="${w/2}" cy="${h/2}" rx="${w/2}" ry="${h/2}"/>`
          : `<g transform="scale(${w/100} ${h/100})">${DATA.marks[text]}</g>`;
      const pose = `translate(${x} ${y}) rotate(${rotation} ${w/2} ${h/2})`;
      return `<g transform="${pose}" fill="${fill}"><g class="impression">${figure}</g></g>`;
    }).join('') + `<g color="${ink}">${DATA.lettering[key]}</g>`;
    const lowTitle = scene.layers.find((l) => l.kind === 'text' && l.px > 100).y > 675;
    return { art: svg, key, lowTitle, name: print.name, href: editor + '#template=' + print.id };
  }

  function mount(link, id) {
    const { art, key, name, href, lowTitle } = draw(id);
    latest.set(key, id);
    link.dataset.series = key;
    const old = link.querySelector('.art');
    if (old) old.replaceWith(art);
    else link.append(art);
    link.classList.toggle('low-title', !!lowTitle);
    link.href = href;
    link.querySelector('.art-label span').textContent = name;
    link.setAttribute('aria-label', 'Edit the ' + name + ' template');
    return { art, lowTitle };
  }

  const strokes = [];
  let clock, side = 0;
  let expanded = false;
  function reveal(el, frames, duration, delay = 0, easing = snap) {
    strokes.push(el.animate(frames, { duration, delay, easing, fill: 'backwards' }));
  }

  function paint(side) {
    const link = links[side];
    const next = mount(link, nextId(side));
    const dots = [...next.art.querySelectorAll('.impression')];
    const pointer = link.querySelector('.track');
    // The last five marks are the framing rules and ink swatches.
    const pieces = dots.slice(0, -5);
    const y = next.lowTitle ? 518 : 828;
    reveal(next.art, [{ opacity: .25, transform: 'translateY(2%)' }, { opacity: 1, transform: 'none' }], 320);
    reveal(pointer, [
      { transform: home, offset: 0, easing: ease },
      { transform: point(540, y), offset: .27 },
      { transform: point(540, y) + ' scale(.82)', offset: .31 },
      { transform: point(540, y), offset: .37, easing: ease },
      { transform: point(side ? 800 : 304, y + 138), offset: .69, easing: ease },
      { transform: home, offset: 1 },
    ], 1590, 0, 'linear');
    reveal(link.querySelector('.pulse'), [
      { transform: 'scale(.15)', opacity: 0 },
      { transform: 'scale(.28)', opacity: 1, offset: .15 },
      { transform: 'scale(1.4)', opacity: 0 },
    ], 365, 475, ease);
    pieces.forEach((el, i) => {
      reveal(el, [
        { transform: 'scale(.2)', opacity: 0 },
        { transform: 'scale(1)', opacity: 1 },
      ], 425, 470 + i * 980 / pieces.length);
    });
  }

  function clear() {
    if (clock) {
      clock.onfinish = null;
      clock.cancel();
      clock = null;
    }
    for (const animation of strokes.splice(0)) animation.cancel();
  }

  first.forEach((id, i) => mount(links[i], id));
  const update = playback(desk, ({ still, hidden, stopped }) => {
    if (still || expanded) return clear();
    if (!stopped && (!clock || clock.playState === 'finished')) {
      const advance = !!clock;
      clear();
      if (advance) {
        paint(side);
        side = 1 - side;
      }
      clock = desk.animate([], { duration: advance ? 3100 : 4600 });
      clock.onfinish = update;
    }
    if (clock) {
      if (stopped) clock.pause();
      else clock.play();
    }
    // Finish drawing the selected print while its link is held.
    for (const stroke of strokes) {
      if (stroke.playState === 'finished') continue;
      if (hidden) stroke.pause();
      else stroke.play();
    }
  }, .35);

  function fillGrid(shuffle = false) {
    const remaining = series.filter(key => !pair.some(link => link.dataset.series === key));
    links.slice(2).forEach((link, i) => {
      const key = remaining[i];
      if (expanded) mount(link, shuffle ? randomId(key) : latest.get(key) || randomId(key));
      link.parentElement.hidden = !expanded;
    });
  }
  const status = document.getElementById('printStatus');
  const all = document.getElementById('allPrints');
  all.addEventListener('click', () => {
    clear();
    expanded = !expanded;
    all.setAttribute('aria-expanded', String(expanded));
    all.querySelector('span').textContent = expanded ? 'Show pair' : 'View all 8';
    desk.classList.toggle('all', expanded);
    fillGrid();
    status.textContent = expanded ? 'Showing all eight posters.' : 'Showing two posters.';
    update();
  });
  document.getElementById('shufflePrints').addEventListener('click', () => {
    clear();
    pair.forEach((link, i) => mount(link, nextId(i)));
    if (expanded) fillGrid(true);
    const names = pair.map(link => link.querySelector('.art-label span').textContent);
    status.textContent = (expanded ? 'New set starting with ' : 'Showing ') + names.join(' and ') + '.';
    update();
  });
})();

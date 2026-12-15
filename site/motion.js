// A looping example, independent of the editor and any connected agent.
(() => {
  const hero = document.querySelector('.hero');
  const control = hero.querySelector('#motion');
  if (!Element.prototype.animate || !window.IntersectionObserver) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const take = 8600;
  const loop = 2 * take;
  const ease = 'cubic-bezier(.42,0,.22,1)';
  const snap = 'cubic-bezier(.22,1,.36,1)';
  const step = 'steps(1,end)';
  let inView = false;
  let paused = false;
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

  function update() {
    if (reduced.matches) {
      for (const animation of animations.splice(0)) animation.cancel();
      hero.querySelector('.beats').style.removeProperty('opacity');
      control.hidden = true;
      return;
    }
    if (!animations.length) {
      retypeTitle();
      resizeSun();
      recolorFlower();
    }
    control.hidden = false;
    control.classList.toggle('paused', paused);
    control.title = (paused ? 'Play' : 'Pause') + ' poster animation';
    control.setAttribute('aria-label', control.title);
    for (const animation of animations) {
      if (paused || document.hidden || !inView) animation.pause();
      else animation.play();
    }
  }

  control.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  reduced.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    update();
  }).observe(hero);
  update();
})();

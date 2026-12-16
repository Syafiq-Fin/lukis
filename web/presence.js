// Presence is local UI. Neither the cursor nor its message enters the document.
function agentPresence(agent, manage) {
  const name = agent === 'mcp' ? 'MCP' : agent === 'codex' ? 'Codex' : 'Claude';
  const desk = $('desk');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cursor = document.createElement('div');
  cursor.className = 'guestCursor ' + agent;
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML =
    '<svg viewBox="0 0 32 36"><path d="M2 2 13 32l4-13 13-4Z" stroke="white" stroke-linejoin="round" stroke-width="2.5" fill="currentColor"/></svg><b>' +
    name +
    '</b>';
  const note = document.createElement('div');
  note.className = 'guestNote ' + agent;
  const { markup, spoken } = guestSticker(agent);
  note.id = 'guest-' + agent + '-' + crypto.randomUUID();
  note.setAttribute('role', 'dialog');
  note.setAttribute('aria-modal', 'false');
  note.setAttribute('aria-label', name + ' · ' + spoken);
  note.hidden = true;
  desk.append(note, cursor);
  let parkTimer,
    exitTimer,
    flourish,
    gone = false;
  const slot = agent === 'codex' ? 0 : 1;
  function move(x, y) {
    const host = cursor.parentElement;
    if (!host) return;
    x = clamp(x, 4, host.clientWidth - 85);
    y = clamp(y, 5, host.clientHeight - 58);
    cursor.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  }
  const activity = guestActivity(agent, name, note, welcome, park, manage);
  function hold() {
    clearTimeout(exitTimer);
    clearTimeout(parkTimer);
    note.classList.remove('leaving');
  }
  note.addEventListener('focusin', hold);
  function park() {
    hold();
    flourish?.cancel();
    flourish = null;
    note.hidden = true;
    activity.expanded(false);
    cursor.classList.add('resting');
    move(desk.clientWidth - 91, 54 + 60 * slot);
  }
  function welcome(pinned = false) {
    if (gone) return;
    park();
    desk.dispatchEvent(new Event('lukis-greeting'));
    note.innerHTML = markup;
    note.classList.remove('leaving');
    note.hidden = false;
    activity.expanded(true);
    cursor.classList.remove('resting');
    const w = note.offsetWidth,
      h = note.offsetHeight;
    const x = note.offsetLeft - w / 2,
      y = (desk.clientHeight - h) / 2;
    const tip = (u, v) =>
      'translate3d(' +
      clamp(x + w * u, 4, desk.clientWidth - 85) +
      'px,' +
      clamp(y + h * v, 5, desk.clientHeight - 58) +
      'px,0)';
    const from = cursor.style.transform;
    const anchor = tip(0.865, 0.865);
    cursor.style.transform = anchor;
    if (!reduced.matches) {
      // Set down the sticker, then sweep across the underline with its ink.
      const slide = 'cubic-bezier(.4,0,.2,1)';
      const poses = [
        [0, from],
        [0.18, tip(0.68, 0.32)],
        [0.42, tip(0.405, 0.54)],
        [0.5, tip(0.405, 0.54)],
        [0.745, tip(0.85, 0.46)],
        [1, anchor],
      ];
      flourish = cursor.animate(
        poses.map(([offset, transform]) => ({
          offset,
          transform,
          easing: slide,
        })),
        { duration: 1550 },
      );
      if (pinned !== true) exitTimer = setTimeout(() => note.classList.add('leaving'), 4550);
    }
    if (pinned !== true) parkTimer = setTimeout(park, 4800);
  }
  function point(snapshot, changes = {}) {
    if (gone || (!note.hidden && !Object.keys(changes).length)) return;
    park();
    const tile = boardMap.get(snapshot.design);
    if (!tile) return;
    const layer = snapshot.layers.find(
      (l) =>
        l.id ===
        (changes.layer ||
          (changes.price_myr ? 'price' : changes.title ? 'title' : changes.cta ? 'cta' : null)),
    );
    let x = layer ? (changes.x ?? layer.x) + layer.w / 2 : changes.bg ? 75 : 540;
    let y = layer ? (changes.y ?? layer.y) + layer.h / 2 : changes.bg ? 75 : tile.h / 2;
    cursor.classList.remove('resting');
    move(
      (tile.x + x - cam.x) * cam.z + view.clientWidth / 2,
      (tile.y + y - cam.y) * cam.z + view.clientHeight / 2,
    );
    parkTimer = setTimeout(park, 1950);
  }
  let priorWidth = desk.clientWidth,
    priorHeight = desk.clientHeight;
  const resize = new ResizeObserver(() => {
    if (priorWidth !== desk.clientWidth || priorHeight !== desk.clientHeight) {
      priorWidth = desk.clientWidth;
      priorHeight = desk.clientHeight;
      park();
    }
  });
  resize.observe(desk);
  const interrupt = (event) => {
    if (event?.target instanceof Element && event.target.closest('.guestStrip')) return;
    if (!note.hidden) {
      const focusBack = note.contains(document.activeElement);
      park();
      if (focusBack) activity.dock.focus({ preventScroll: true });
    }
  };
  const escape = (e) => {
    if (e.key === 'Escape') interrupt();
  };
  reduced.addEventListener('change', interrupt);
  desk.addEventListener('pointerdown', interrupt, true);
  desk.addEventListener('lukis-greeting', interrupt);
  document.addEventListener('keydown', escape);
  park();
  return {
    welcome,
    point,
    idle: activity.idle,
    pending: activity.pending,
    working(snapshot, ms, label) {
      if (gone) return;
      park();
      return activity.working(snapshot, ms, label);
    },
    remove() {
      gone = true;
      park();
      activity.remove();
      resize.disconnect();
      reduced.removeEventListener('change', interrupt);
      desk.removeEventListener('pointerdown', interrupt, true);
      desk.removeEventListener('lukis-greeting', interrupt);
      document.removeEventListener('keydown', escape);
      cursor.remove();
      note.remove();
    },
    draft(stage, scenes) {
      // Move through real, locally rendered SVG layer groups in drawing order.
      // Only the preview animates. Apply and Discard are available immediately.
      if (gone || reduced.matches) return;
      const pointer = cursor.cloneNode(true);
      pointer.classList.remove('resting');
      pointer.style.transform = 'translate(22px,18px)';
      stage.append(pointer);
      const steps = [];
      const root = stage.getBoundingClientRect();
      stage.querySelectorAll('figure svg').forEach((svg, i) => {
        const box = svg.getBoundingClientRect();
        const layers = scenes[i].scene.layers;
        const groups = Array.from(svg.querySelectorAll('g[data-layer]'));
        const chunk = Math.max(1, Math.ceil(groups.length / 5));
        for (let j = 0; j < groups.length; j += chunk) {
          const group = groups.slice(j, j + chunk);
          const layer = layers.find((l) => l.id === group[0].dataset.layer);
          const height = svg.viewBox.baseVal.height;
          const x = layer ? (layer.x + layer.w / 2) / 1080 : 0.5;
          const y = layer ? (layer.y + layer.h / 2) / height : 0.5;
          steps.push({
            canvas: svg.parentElement,
            group,
            x: box.left - root.left + box.width * x,
            y: box.top - root.top + box.height * y,
          });
        }
      });
      const beat = 255;
      let lit = null;
      steps.forEach(({ group, canvas, x, y }, i) => {
        group.forEach((g) =>
          g.animate([{ opacity: 0 }, { opacity: getComputedStyle(g).opacity }], {
            duration: 180,
            delay: (i + 1) * beat,
            fill: 'backwards',
          }),
        );
        setTimeout(() => {
          if (!pointer.isConnected) return;
          if (lit !== canvas) {
            lit?.classList.remove('draftGlow', agent);
            lit = canvas;
            lit.classList.add('draftGlow', agent);
          }
          pointer.style.transform =
            'translate3d(' +
            clamp(x, 0, root.width - 90) +
            'px,' +
            clamp(y, 0, root.height - 60) +
            'px,0)';
        }, i * beat);
      });
      setTimeout(
        () => {
          lit?.classList.remove('draftGlow', agent);
          pointer.remove();
        },
        steps.length * beat + 500,
      );
    },
  };
}

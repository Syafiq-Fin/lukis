// A guest can light only the exact shared page. The frame is a sibling of
// the artwork so no interface element becomes part of the SVG or its export.
const guestFrames = new Map();
function clearGuestFrames() {
  for (const work of guestFrames.values()) work.idle();
}
addEventListener('storage', (event) => {
  if (guestFrames.size && (event.key === null || event.key === versionsPointer)) clearGuestFrames();
});
function syncGuestFrames(viewportW, viewportH) {
  const active = new Set();
  for (const [frame, work] of guestFrames) {
    if (
      work.write !== versionLastWrite ||
      work.project !== versionRef.project ||
      work.branch !== versionRef.branch
    ) {
      work.idle();
      continue;
    }
    const item = work.id === key() ? holder : nearby.get(work.id);
    frame.hidden = !item;
    frame.classList.toggle('outer', active.has(work.id));
    active.add(work.id);
    if (!item) continue;
    // Neighbour thumbnails share a transform at overview scale. Position
    // the guest frame in viewport coordinates even when that layer moves.
    const tile = boardMap.get(work.id);
    if (tile) place(frame, tile, viewportW ?? view.clientWidth, viewportH ?? view.clientHeight);
  }
}
function guestActivity(agent, name, note, show, minimize, manage) {
  const desk = $('desk');
  let shelf = $('guestShelf');
  if (!shelf) {
    shelf = document.createElement('div');
    shelf.id = 'guestShelf';
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Canvas guests');
    desk.append(shelf);
  }
  const frame = document.createElement('div');
  frame.className = 'agentFrame ' + agent;
  frame.setAttribute('aria-hidden', 'true');
  const dock = document.createElement('button');
  dock.className = 'guestDock ' + agent;
  dock.type = 'button';
  dock.setAttribute('aria-haspopup', 'dialog');
  dock.setAttribute('aria-controls', note.id);
  dock.innerHTML =
    '<svg viewBox="0 0 28 30" width="18" height="19" aria-hidden="true"><path fill="currentColor" d="M1 1 11 28l4-12 12-4Z"/></svg><b>' +
    name +
    '</b><span role="status"></span><svg class="expandGuest" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  shelf.append(dock);
  const bar = document.createElement('div');
  bar.className = 'guestStrip';
  bar.innerHTML =
    '<b>' +
    name +
    '</b><span role="status"></span><button class="guestManage" type="button">Manage</button><button class="guestMinimize" aria-label="Minimise ' +
    name +
    ' popup" title="Minimise" type="button"><svg width="19" height="19" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9h12" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg></button>';
  const minus = bar.querySelector('.guestMinimize');
  const action = bar.querySelector('.guestManage');
  const status = bar.querySelector('span');
  let live = false,
    pending = false,
    timer,
    removed = false;
  const render = (label) => {
    status.textContent = label;
    dock.querySelector('span').textContent = label;
    dock.setAttribute('aria-label', 'Open ' + name + ' · ' + label);
    for (const el of [dock, bar]) {
      el.classList.toggle('working', live);
      el.classList.toggle('pending', pending);
    }
    action.textContent = pending ? 'Review' : 'Manage';
    action.hidden = !manage;
  };
  const expanded = (open) => {
    if (open) note.append(bar);
    dock.hidden = open;
    dock.setAttribute('aria-expanded', String(open));
  };
  dock.onclick = () => {
    show(true);
    minus.focus({ preventScroll: true });
  };
  minus.onclick = () => {
    // Follow the controls up to their new home so it's clear where to reopen.
    const from = bar.getBoundingClientRect();
    minimize();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const to = dock.getBoundingClientRect();
      const dx = from.left - to.left + (from.width - to.width) / 2;
      const dy = from.top - to.top + (from.height - to.height) / 2;
      dock.animate(
        [
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.08)' },
          { transform: 'translate(0,0) scale(1)' },
        ],
        { duration: 265, easing: 'cubic-bezier(.22,.8,.28,1)' },
      );
    }
    dock.focus({ preventScroll: true });
  };
  action.onclick = () => {
    minimize();
    manage?.();
  };
  function idle() {
    clearTimeout(timer);
    live = false;
    guestFrames.delete(frame);
    frame.remove();
    if (guestFrames.size === 1) guestFrames.keys().next().value.classList.remove('outer');
    if (!removed) render(pending ? 'For review' : 'Connected');
  }
  function working(snapshot, ms = 90000, label) {
    if (removed || pending) return;
    idle();
    live = true;
    if (snapshot) {
      guestFrames.set(frame, {
        id: snapshot.design,
        write: versionLastWrite,
        ...versionIdentity(),
        idle,
      });
      view.append(frame);
      syncGuestFrames();
    }
    render(label || (snapshot ? 'Editing' : 'Drawing'));
    timer = setTimeout(idle, ms);
    const ticket = timer;
    // A delayed preview must not relight an expired or cancelled activity.
    return () => live && timer === ticket;
  }
  render('Connected');
  return {
    working,
    idle,
    expanded,
    dock,
    pending(value) {
      pending = value;
      idle();
    },
    remove() {
      removed = true;
      idle();
      dock.remove();
      bar.remove();
      if (!shelf.children.length) shelf.remove();
    },
  };
}

// Keep the native textarea's input, clipboard, IME and undo behavior. Its visible
// counterpart is the renderer's SVG, including its font fitting and line wraps.
let inlineSession = null;

function stopInline(commit = true) {
  const s = inlineSession;
  if (!s) return;
  inlineSession = null;
  s.events.abort();
  s.editor.remove();
  s.help.remove();
  holder.classList.remove('editingText');
  positionActions();
  if (s.key !== key() || s.id !== selected) return;
  const copy = $('copyText');
  if (commit && copy && s.input.value !== s.original) {
    // The inspector already knows how to propagate products and invalidate approvals.
    copy.value = s.input.value;
    copy.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    if (copy) copy.value = s.original;
    draw();
  }
}

// Each outlined row has an origin and font scale. Within it one path per
// non-space character gives the pen positions, including any tracking.
// Convert them to UTF-16 offsets, the same units used by textarea selections.
function inlineRows(group, l, text, prefix) {
  const letters = [...text.matchAll(/\S/gu)];
  const rows = [...group.children].filter((g) => g.localName === 'g');
  if (!rows.length) {
    const h = Math.min(l.h, l.px * 0.85);
    const x = l.align === 'left' ? 0 : l.align === 'right' ? l.w : l.w / 2;
    return [{ top: (l.h - h) / 2, h, points: [{ i: 0, x }] }];
  }
  const scale = rows[0].transform.baseVal.getItem(1).matrix.a;
  const em = scale * (l.font === 'condensed' ? 2048 : 1000);
  const ascent = Math.max(
    em * 0.67,
    ...rows.map((g) => {
      const box = g.getBBox();
      return (box.y + box.height) * scale;
    }),
  );
  const descent = Math.max(em * 0.12, ...rows.map((g) => -g.getBBox().y * scale));
  let next = 0,
    offset = 0;
  return rows.map((row) => {
    const { e: x, f: y } = row.transform.baseVal.getItem(0).matrix;
    const points = [];
    const add = (i, x) => {
      if (i >= prefix) points.push({ i: i - prefix, x });
    };
    let edge = x;
    for (const path of row.querySelectorAll('path')) {
      const char = letters[next++];
      const pen = x + path.transform.baseVal.getItem(0).matrix.e * scale;
      // Normalize whitespace as the renderer does, while keeping every offset
      // in the input reachable using the keyboard.
      const gap = char.index - offset;
      for (let j = 0; j < gap; j++) add(offset + j, edge + ((pen - edge) * j) / gap);
      add(char.index, pen);
      const box = path.getBBox();
      edge = pen + (box.x + box.width) * scale;
      offset = char.index + char[0].length;
    }
    const end = letters[next]?.index ?? text.length;
    const newline = text.indexOf('\n', offset);
    const hardBreak = newline !== -1 && newline < end;
    const stop = hardBreak ? newline : next === letters.length ? end : end - 1;
    for (; offset <= stop; offset++) {
      add(offset, Math.min(l.w, edge));
      edge += em * 0.25;
    }
    if (!points.length) points.push({ i: 0, x: Math.min(l.w, edge) });
    const h = Math.min(l.h, ascent + descent + em * 0.06);
    return { top: clamp(y - ascent - em * 0.03, 0, l.h - h), h, points };
  });
}

function beginInline(id) {
  if (inlineSession?.id === id) return;
  stopInline();
  const scene = design();
  const l = scene.layers.find((a) => a.id === id);
  if (!l || l.hidden || l.locked || !['text', 'button'].includes(l.kind)) return;
  // On touch screens prefer native text selection handles and keyboard scrolling.
  if (narrow() || matchMedia('(pointer: coarse)').matches) return pick(id, true);
  if (cam.z < 0.14) centerBoard();
  pick(id);
  const copy = $('copyText');
  if (!copy) return;
  const linked =
    ['title', 'cta', 'price'].includes(id) || (id === 'restaurant-name' && !!row().restaurantKit);
  const prefix = id === 'price' ? 'RM ' : '';
  const editor = document.createElement('div');
  editor.id = 'inlineEditor';
  position(editor, l);
  editor.innerHTML =
    '<textarea id="inlineText" spellcheck="false" wrap="off"></textarea>' +
    '<div id="inlineSelection" aria-hidden="true"></div><div id="inlineHelp" role="status"></div>';
  holder.classList.add('editingText');
  holder.append(editor);
  const input = $('inlineText'),
    highlight = $('inlineSelection'),
    help = $('inlineHelp');
  positionActions();
  // Keep the shortcut hint horizontal even on rotated text.
  const rect = bounds(l);
  holder.append(help);
  help.style.left = (l.x + l.w / 2) / 10.8 + '%';
  const bottom = ((rect.y + rect.h) / SIZES[size]) * 100;
  if (bottom < 94) help.style.top = 'calc(' + bottom + '% + 8px)';
  else help.style.bottom = 'calc(' + (100 - (rect.y / SIZES[size]) * 100) + '% + 8px)';
  input.maxLength = copy.maxLength;
  input.value = copy.value;
  input.setAttribute('aria-label', id === 'price' ? 'Price in RM' : 'Edit text on canvas');
  input.setAttribute('aria-describedby', help.id);
  input.enterKeyHint = linked ? 'done' : 'enter';
  if (prefix) input.inputMode = 'decimal';
  const keyLabel = linked ? 'Enter' : /Mac/.test(navigator.platform) ? '⌘ Enter' : 'Ctrl Enter';
  const hint = keyLabel + ' to finish  ·  Esc to cancel';
  const events = new AbortController();
  const options = { signal: events.signal };
  inlineSession = { id, key: key(), editor, input, help, original: copy.value, events };
  let group = $('poster').querySelector('[data-layer="' + CSS.escape(id) + '"]');
  let rows = [],
    dragFrom,
    lastSelection;
  const nearest = (items, distance) => items.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
  const at = (i) => nearest(rows, (r) => Math.max(0, r.points[0].i - i, i - r.points.at(-1).i));
  const point = (row, i) => nearest(row.points, (p) => Math.abs(p.i - i));
  const focus = () =>
    input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
  const anchor = () =>
    input.selectionDirection === 'backward' ? input.selectionEnd : input.selectionStart;
  function showSelection() {
    const start = input.selectionStart,
      end = input.selectionEnd;
    const selectionKey = start + '/' + end + '/' + input.selectionDirection;
    if (selectionKey === lastSelection) return;
    lastSelection = selectionKey;
    highlight.replaceChildren();
    if (!rows.length) return;
    function mark(row, x, w, kind) {
      const el = document.createElement('i');
      el.className = kind;
      Object.assign(el.style, {
        left: (x / l.w) * 100 + '%',
        top: (row.top / l.h) * 100 + '%',
        width: (w / l.w) * 100 + '%',
        height: (row.h / l.h) * 100 + '%',
      });
      highlight.append(el);
    }
    if (start !== end) {
      for (const row of rows) {
        if (row.points[0].i > end || row.points.at(-1).i < start) continue;
        const x = point(row, start).x;
        mark(row, x, Math.max(0, point(row, end).x - x), 'textRange');
      }
    }
    const row = at(focus());
    mark(row, point(row, focus()).x, 0, 'textCaret');
  }
  function preview() {
    lastSelection = null;
    if (linked && /[\n\t]/.test(input.value)) {
      const cursor = input.selectionStart;
      input.value = input.value.replace(/[\n\t]/g, ' ');
      input.setSelectionRange(cursor, cursor);
    }
    copy.value = input.value;
    const text = prefix + input.value;
    let note = hint;
    try {
      // Render just this layer. Large photos on other layers stay in place.
      const tmp = document.createElement('template');
      tmp.innerHTML = render({ ...scene, layers: [{ ...l, text }] });
      const updated = tmp.content.querySelector('[data-layer]');
      group.replaceWith(updated);
      group = updated;
      editor.classList.remove('nativeDraft');
      rows = inlineRows(group, l, text, prefix.length);
      if (tmp.content.querySelector('svg').dataset.overflow === 'true' && text.trim()) {
        note = 'Text may not fit  ·  ' + hint;
      }
    } catch (e) {
      // Let the user see and correct unsupported glyphs, including IME drafts.
      rows = [];
      group.style.visibility = 'hidden';
      editor.classList.add('nativeDraft');
      note = e.message;
    }
    if (help.textContent !== note) help.textContent = note;
    showSelection();
  }
  function select(a, b) {
    input.setSelectionRange(Math.min(a, b), Math.max(a, b), b < a ? 'backward' : 'forward');
    showSelection();
  }
  function pointer(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(group.getScreenCTM().inverse());
    const row = nearest(rows, (r) => Math.abs(r.top + r.h / 2 - p.y));
    return nearest(row.points, (q) => Math.abs(q.x - p.x)).i;
  }
  input.onpointerdown = (e) => {
    if (!rows.length || e.button !== 0) return;
    e.preventDefault();
    const i = pointer(e);
    dragFrom = e.shiftKey ? anchor() : i;
    input.setPointerCapture(e.pointerId);
    select(dragFrom, i);
  };
  input.onpointermove = (e) => {
    if (rows.length && input.hasPointerCapture(e.pointerId)) select(dragFrom, pointer(e));
  };
  input.ondblclick = (e) => {
    if (!rows.length) return;
    const i = pointer(e);
    const word = [...input.value.matchAll(/\S+/gu)].find(
      (w) => w.index <= i && w.index + w[0].length >= i,
    );
    if (word) select(word.index, word.index + word[0].length);
  };
  input.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' || (e.key === 'Enter' && (linked || e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      e.stopPropagation();
      stopInline(e.key !== 'Escape');
    } else if (
      rows.length &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)
    ) {
      e.preventDefault();
      const row = at(focus());
      const other = rows[rows.indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1)];
      const x = point(row, focus()).x;
      const i =
        e.key === 'Home'
          ? row.points[0].i
          : e.key === 'End'
            ? row.points.at(-1).i
            : other
              ? nearest(other.points, (p) => Math.abs(p.x - x)).i
              : e.key === 'ArrowUp'
                ? 0
                : input.value.length;
      select(e.shiftKey ? anchor() : i, i);
    }
  };
  input.oninput = preview;
  input.onkeyup = showSelection;
  input.onblur = () => stopInline();
  input.addEventListener('selectionchange', showSelection, options);
  document.addEventListener('selectionchange', showSelection, options);
  // Canvas gestures prevent native blur. Commit before they switch selection.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (editor.contains(e.target)) return;
      const target = e.target.closest('#hit .target');
      stopInline();
      if ($('modal').open) {
        e.stopPropagation();
        e.preventDefault();
      } else if (target && !target.isConnected) {
        // Committing repaints the hit targets. Route the gesture to its replacement.
        e.stopPropagation();
        const next = [...$('hit').querySelectorAll('.target')].find(
          (b) => b.dataset.id === target.dataset.id,
        );
        if (next)
          drag(
            e,
            next,
            design().layers.find((a) => a.id === next.dataset.id),
          );
      }
    },
    { ...options, capture: true },
  );
  preview();
  input.focus({ preventScroll: true });
  select(0, input.value.length);
}

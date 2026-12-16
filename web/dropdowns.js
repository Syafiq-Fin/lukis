// Build each sample once from the same font outlines as the Text library.
const dropdownFaces = new Map();
function dropdownFace(font) {
  if (!dropdownFaces.has(font)) {
    const scene = make(doc.products[0], 'en', 'square');
    scene.layers = [{ ...shape('text', 'Aa', scene.bg, 0, 0, 1080, 1080), font, px: 780 }];
    const template = document.createElement('template');
    template.innerHTML = render(scene);
    const sample = template.content.querySelector('[data-layer]');
    sample.removeAttribute('data-layer');
    for (const el of [sample, ...sample.querySelectorAll('[fill]')])
      el.setAttribute('fill', 'currentColor');
    for (const el of sample.querySelectorAll('[stroke]')) el.setAttribute('stroke', 'currentColor');
    dropdownFaces.set(font, '<svg viewBox="0 0 1080 1080">' + sample.outerHTML + '</svg>');
  }
  return dropdownFaces.get(font);
}

function optionPreview(select, option) {
  const { value } = option;
  if (select.id === 'iconfilter') {
    const symbols = {
      All: 'squares-four',
      Essentials: 'sparkle',
      Nature: 'leaf',
      Food: 'fork-knife',
      Design: 'pen-nib',
      Travel: 'airplane-tilt',
      Media: 'music-notes',
      Business: 'briefcase',
      Interface: 'cursor-click',
    };
    return libraryGlyph(Object.hasOwn(symbols, value) ? symbols[value] : symbols.All);
  }
  if (select.id === 'iconstyle') return libraryGlyph('star', value);
  if (select.name === 'asset_id') {
    if (!value) return icon('studioSpark');
    const [kind, id] = value.split(':');
    if (kind === 'icon' && Object.hasOwn(ICON_NAMES, id)) return libraryGlyph(id);
    const photo = kind === 'photo' && PHOTOS.find((p) => p.id === id);
    return photo ? '<img alt="" src="' + esc(photo.preview) + '">' : '';
  }
  if (select.id === 'font' || select.id === 'bkFont') {
    return typefaces.some(([id]) => id === value) ? dropdownFace(value) : '';
  }
  if (select.id === 'photoCrop') {
    if (value === 'original') return icon('crop');
    const [w, h] = value.split(':').map(Number);
    if (!(w > 0 && h > 0)) return '';
    const scale = 18 / Math.max(w, h);
    return `<svg viewBox="0 0 24 24"><rect x="${12 - (w * scale) / 2}" y="${12 - (h * scale) / 2}"
      width="${w * scale}" height="${h * scale}" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>`;
  }
  let symbols;
  switch (select.id) {
    case 'scope':
    case 'inspectScope':
      symbols = {
        one: 'frame',
        layers: 'layers',
        visible: 'eye',
        six: 'box',
        boards: 'pages',
        all: 'grid',
        changes: 'upload',
        inspected: 'checkScan',
        revision: 'pencil',
        checkpoint: 'historyTree',
      };
      break;
    case 'simMode':
      symbols = {
        feed: 'photo',
        story: 'story',
        chat: 'file',
        notice: 'device',
        print: 'portrait',
        board: 'rect',
        dim: 'eye',
      };
      break;
    case 'guideAxis':
      symbols = { x: 'middle', y: 'centerline' };
      break;
    case 'packFrom':
      symbols = { selection: 'pointer', art: 'photo', all: 'layers' };
      break;
    default:
      return '';
  }
  return Object.hasOwn(symbols, value) ? icon(symbols[value]) : '';
}

// Keep the select as the visible field and source of truth, including for forms,
// programmatic value changes, dynamic options and disabled fieldsets.
function setupDropdowns() {
  if (!HTMLElement.prototype.showPopover) return;
  const field = 'select:not([multiple], #boardSize, :disabled):is(:not([size]), [size="1"])';
  let current;
  function close(restore = false) {
    if (!current) return;
    const { select, menu } = current;
    current = null;
    select.removeAttribute('aria-hidden');
    select.setAttribute('aria-expanded', 'false');
    select.removeAttribute('aria-activedescendant');
    select.removeAttribute('aria-controls');
    menu.hidePopover();
    menu.remove();
    if (restore && select.isConnected) select.focus({ preventScroll: true });
  }

  function open(select) {
    close();
    select.focus({ preventScroll: true });
    if (!select.isConnected || !select.matches(field) || !select.options.length) return;
    const menu = document.createElement('div');
    menu.id = select.id === 'iconfilter' ? 'iconCategories' : 'editorDropdown';
    menu.className = 'editorDropdown';
    menu.classList.toggle('keyboard', select.matches(':focus-visible'));
    menu.popover = 'manual';
    menu.setAttribute('role', 'listbox');
    menu.tabIndex = -1;
    const label = select.labels?.[0];
    menu.setAttribute(
      'aria-label',
      select.getAttribute('aria-label') || label?.firstChild?.textContent.trim() || 'Options',
    );
    const choices = [];
    let group,
      active = -1,
      prefix = '',
      lastKey = 0;
    for (const option of select.options) {
      const parent = option.closest('optgroup');
      if (option.hidden || parent?.hidden) continue;
      if (parent && parent !== group) {
        const title = document.createElement('div');
        title.className = 'choiceGroup';
        title.textContent = parent.label;
        title.setAttribute('role', 'presentation');
        menu.append(title);
      }
      group = parent;
      const row = document.createElement('div');
      row.id = menu.id + '-' + option.index;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(option.selected));
      const preview = optionPreview(select, option);
      if (preview) {
        const mark = document.createElement('span');
        mark.className = 'choicePreview';
        mark.setAttribute('aria-hidden', 'true');
        mark.innerHTML = preview;
        row.append(mark);
      }
      const text = document.createElement('span');
      text.textContent = option.label;
      row.append(text);
      row.insertAdjacentHTML('beforeend', icon('check'));
      menu.append(row);
      if (option.matches(':disabled')) {
        row.setAttribute('aria-disabled', 'true');
      } else {
        if (option.selected) active = choices.length;
        choices.push({ row, option });
        row.onclick = () => choose(option);
      }
    }

    function choose(option) {
      close(true);
      if (
        !option ||
        option.selected ||
        option.matches(':disabled') ||
        !select.matches(field) ||
        !select.contains(option)
      )
        return;
      select.selectedIndex = option.index;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      // The inspector rebuilds its controls synchronously after a property edit.
      if (!select.isConnected && select.id && document.activeElement === document.body)
        $(select.id)?.focus({ preventScroll: true });
    }

    function highlight(index, block = 'nearest') {
      if (!choices.length) return;
      choices[active]?.row.classList.remove('highlighted');
      active = clamp(index, 0, choices.length - 1);
      const { row } = choices[active];
      row.classList.add('highlighted');
      select.setAttribute('aria-activedescendant', row.id);
      menu.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block });
    }

    function navigate(event) {
      menu.classList.add('keyboard');
      const key = event.key;
      if (key === 'Enter' || key === ' ') return choose(choices[active]?.option);
      if (key === 'Escape' || key === 'F4' || (event.altKey && key === 'ArrowUp'))
        return close(true);
      if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const letter = key.toLowerCase();
        prefix = event.timeStamp - lastKey < 600 ? prefix + letter : letter;
        lastKey = event.timeStamp;
        const match = () =>
          choices.findIndex(({ option }) => option.label.toLowerCase().startsWith(prefix));
        let index = match();
        if (index < 0) {
          prefix = letter;
          index = match();
        }
        if (index >= 0) highlight(index);
        return;
      }
      prefix = '';
      const next = {
        ArrowDown: active + 1,
        ArrowUp: active - 1,
        Home: 0,
        End: choices.length - 1,
        PageDown: active + 6,
        PageUp: active - 6,
      }[key];
      if (next !== undefined) highlight(next);
    }

    // A popover inside a modal stays interactive and escapes its scrolling body.
    const dialog = select.closest('dialog');
    (dialog || document.body).append(menu);
    menu.onmousedown = (event) => event.preventDefault();
    const rect = select.getBoundingClientRect();
    const fieldTop =
      select.closest('.categoryField, label')?.getBoundingClientRect().top ?? rect.top;
    const viewport = window.visualViewport;
    const y = viewport?.offsetTop || 0,
      x = viewport?.offsetLeft || 0;
    const right = x + (viewport?.width || innerWidth),
      bottom = y + (viewport?.height || innerHeight);
    const width = Math.min(Math.max(168, rect.width), right - x - 16);
    const above = fieldTop - y > bottom - rect.bottom;
    menu.style.setProperty('--room', (above ? fieldTop - y : bottom - rect.bottom) + 'px');
    menu.style.width = width + 'px';
    menu.style.left = clamp(rect.left, x + 8, right - width - 8) + 'px';
    if (above) menu.style.bottom = `calc(${innerHeight - fieldTop}px + var(--s))`;
    else menu.style.top = `calc(${rect.bottom}px + var(--s))`;
    current = { select, menu, navigate };
    select.setAttribute('aria-expanded', 'true');
    select.setAttribute('aria-controls', menu.id);
    menu.showPopover();
    // While open the listbox owns focus. Expose exactly one set of options
    // even on browsers that always publish the native select's children.
    menu.focus({ preventScroll: true });
    select.setAttribute('aria-hidden', 'true');
    highlight(active, 'center');
  }

  // Cancel the platform popup while keeping the real control focusable.
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (current && !current.menu.contains(event.target) && current.select !== event.target)
        close();
      if (event.button === 0 && event.target.matches(field)) event.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'mousedown',
    (event) => {
      if (event.button === 0 && event.target.matches(field)) event.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'click',
    (event) => {
      if (!event.target.matches(field)) return;
      event.preventDefault();
      if (current?.select === event.target) close(true);
      else open(event.target);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing) return;
      const select = event.target === current?.menu ? current.select : event.target;
      if (!(select instanceof HTMLSelectElement) || !select.matches(field)) return;
      if (event.key === 'Tab') return close(true);
      const typing = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
      const moves = ['Home', 'End', 'PageUp', 'PageDown'];
      if (
        !current &&
        !typing &&
        !moves.includes(event.key) &&
        !['Enter', 'ArrowDown', 'ArrowUp', 'F4'].includes(event.key)
      )
        return;
      if (event.key === 'Shift' || event.key === 'Meta' || event.key === 'Control') return;
      event.stopPropagation();
      event.preventDefault();
      if (current?.select === select) current.navigate(event);
      else {
        open(select);
        if ((typing && event.key !== ' ') || moves.includes(event.key)) current?.navigate(event);
      }
    },
    true,
  );
  document.addEventListener('focusin', (event) => {
    if (current && event.target !== current.select && !current.menu.contains(event.target)) close();
  });
  document.addEventListener(
    'scroll',
    (event) => {
      if (current && event.target.contains(current.select)) close();
    },
    true,
  );
  document.addEventListener(
    'close',
    (event) => {
      if (current && event.target.contains(current.menu)) close();
    },
    true,
  );
  window.addEventListener('blur', () => close());
  window.addEventListener('resize', () => close(true));
  window.visualViewport?.addEventListener('resize', () => close(true));
}

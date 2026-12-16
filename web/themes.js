'use strict';
// Loaded in the head so the opening screen uses the same colours as the editor.
const editorThemeNames = ['Sunset', 'Volt', 'Sorbet', 'Ember', 'Lukis', 'Classic', 'Clay', 'Midnight', 'Lagoon', 'Plum'];
const themeKey = 'lukis.theme';
const deskDitherKey = 'lukis.deskDither';
const themeRoot = document.documentElement;
themeRoot.dataset.theme = 'sunset';
themeRoot.dataset.deskDither = 'on';
try {
  const saved = localStorage.getItem(themeKey);
  if (editorThemeNames.some((name) => name.toLowerCase() === saved))
    themeRoot.dataset.theme = saved;
  if (localStorage.getItem(deskDitherKey) === 'off') themeRoot.dataset.deskDither = 'off';
} catch {
  // Storage can be disabled even when the offline editor is available.
}

// Offline builds can be opened from a separate local document with its own
// isolated storage. Honour a known theme only, without touching the project.
if (location.protocol === 'file:') {
  const url = new URL(location.href);
  const id = url.searchParams.get('theme');
  if (editorThemeNames.some(name => name.toLowerCase() === id)) {
    themeRoot.dataset.theme = id;
    try { localStorage.setItem(themeKey, id); } catch {}
    url.searchParams.delete('theme');
    try { history.replaceState(null, '', url); } catch {}
  }
}

function showEditorThemes() {
  // Each miniature uses the real editor tokens, scoped inside the radio label.
  const options = editorThemeNames.map((name) => {
    const id = name.toLowerCase();
    return `<label>
      <input type="radio" name="editorTheme" value="${id}" ${themeRoot.dataset.theme === id ? 'checked' : ''}>
      <svg class="themePreview" data-theme="${id}" viewBox="0 0 144 82" aria-hidden="true">
        <rect width="144" height="82" fill="var(--paper)"/>
        <path d="M0 0H144V17H0Z" fill="var(--themeTop, var(--paper))"/>
        <path d="M0 17H27V82H0Z" fill="var(--themeRail, var(--paper))"/>
        <path d="M0 17H144M27 17V82M117 17V82" stroke="var(--line)"/>
        <path d="M28 18H116V82H28Z" fill="var(--board)"/>
        <rect class="themeDesk" x="28" y="50" width="88" height="32" fill="var(--themePrint, var(--action))"/>
        <g fill="var(--action)">
          <circle cx="9" cy="8.5" r="4" fill="var(--brand-loop)"/>
          <rect x="113" y="5" width="25" height="7" rx="2" fill="var(--themeExport, var(--action))"/>
          <rect x="6" y="24" width="15" height="10" rx="2" fill="var(--themeSpot, var(--action))"/>
        </g>
        <path d="M17 8.5H37M124 26H137" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>
        <path d="M8 42H19M8 51H19M8 60H19M124 36H137M124 44H133" stroke="var(--muted)" stroke-width="3" stroke-linecap="round"/>
        <rect x="54" y="24" width="36" height="39" fill="var(--soft)" stroke="var(--action)"/>
        <use href="#lukisMark" x="60" y="32" width="24" height="24" color="var(--action)"/>
        <rect x="47" y="68" width="50" height="9" rx="4" fill="var(--dock)"/>
        <circle cx="53" cy="72.5" r="3" fill="var(--toolbar)"/>
        <path d="M61 72.5H90" stroke="var(--toolIcon)" stroke-dasharray="3 5" stroke-width="2"/>
      </svg>
      <span>${name}${icon('check')}</span>
    </label>`;
  });
  dialog(
    'Editor themes',
    '<p>Personalise your workspace. Your artwork and exports stay the same.</p>' +
      '<div id="themeChoices" class="colourChoices" role="radiogroup" aria-label="Editor theme">' +
      options.join('') +
      '</div>' +
      `<button type="button" id="deskDither" role="switch" aria-checked="${themeRoot.dataset.deskDither === 'on'}">
         <span class="deskSample" aria-hidden="true"></span>Dithered desk
         <span class="deskSwitch" aria-hidden="true"></span>
       </button>` +
      '<div class="themeFooter"><p id="themeStatus" role="status"></p>' +
      button('themeDone', 'Done', '', 'primary') +
      '</div>',
  );
  const choices = $('themeChoices');
  function remember(key, value) {
    try {
      localStorage.setItem(key, value);
      $('themeStatus').textContent = 'Saved in this browser';
    } catch {
      $('themeStatus').textContent = 'Storage unavailable. This choice lasts until you reload.';
    }
  }
  choices.onchange = (event) => {
    themeRoot.dataset.theme = event.target.value;
    remember(themeKey, themeRoot.dataset.theme);
  };
  act('deskDither', () => {
    const enabled = themeRoot.dataset.deskDither !== 'on';
    themeRoot.dataset.deskDither = enabled ? 'on' : 'off';
    $('deskDither').setAttribute('aria-checked', String(enabled));
    remember(deskDitherKey, themeRoot.dataset.deskDither);
  });
  act('themeDone', closeDialog);
  choices.querySelector(':checked').focus({ preventScroll: true });
}

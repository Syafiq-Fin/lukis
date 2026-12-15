// Original cut-paper characters for the two chat invitations. All paths and
// lettering belong to the interface. The canvas never receives an SVG layer.
function guestSticker(agent) {
  const star = agent === 'codex';
  const title = 'Jom lukis!';
  const line = star ? 'What are we making today?' : 'I brought the colours!';
  const paper =
    'M87 30 Q150 14 378 19 Q433 20 438 66 L441 96 Q443 136 396 141 L406 162 Q374 160 352 144 Q217 151 106 146 Q55 144 57 89 Q58 42 87 30Z';
  const silhouette = star
    ? 'M86 15 Q94 1 102 18 L119 52 155 59 Q174 62 160 77 L132 105 137 141 Q140 161 121 152 L87 135 52 152 Q34 161 37 141 L43 103 16 76 Q2 61 21 58 L58 52Z'
    : 'M56 43 C49 12 82 2 97 30 C117 3 151 23 137 53 C173 47 179 85 151 94 C178 117 151 145 127 129 C127 163 87 169 79 137 C59 164 25 145 39 115 C7 119 1 82 29 71 C6 47 33 22 56 43Z';
  const face = star
    ? `<path fill="#ffad21" stroke="none" d="M136 64 160 65 126 103 132 151 87 130 43 150 76 126 Q99 109 116 110 L119 99Z"/>
       <path d="M84 29 72 46" stroke="#fffaac" stroke-width="5"/>`
    : `<circle cx="89" cy="85" r="48" fill="#ffdb47"/>
       <path d="M58 62 Q64 51 80 49" stroke="#fff6ab" stroke-width="5"/>`;
  const spark = 'M0 -16 Q3 -3 13 0 Q3 2 0 16 Q-3 2 -13 0 Q-3 -2 0 -16Z';
  const markup = `<div class="helloPop" aria-hidden="true">
    <svg class="helloBase" viewBox="0 0 460 180" fill="none" stroke-linejoin="round">
      <path d="${paper}" fill="white" stroke="white" stroke-width="14" transform="translate(1 2)"/>
      <path d="${paper}" fill="currentColor" stroke="currentColor" stroke-width="4" transform="translate(1 5)"/>
      <path d="${paper}" fill="#fffced" stroke="currentColor" stroke-width="3.5"/>
    </svg>
    <svg class="helloBuddy" viewBox="0 0 180 180" fill="none" stroke="currentColor" stroke-width="3.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="${silhouette}" stroke="white" stroke-width="14" fill="white"/>
      <path d="${silhouette}" fill="currentColor" transform="translate(0 3)"/>
      <path d="${silhouette}" fill="${star ? '#ffda38' : '#ff8054'}"/>
      ${face}
      <g transform="rotate(-5 90 86)">
        <g stroke="none" fill="#ff8860">
          <ellipse cx="59" cy="94" rx="10" ry="5.5"/><ellipse cx="119" cy="94" rx="10" ry="5.5"/>
        </g>
        <g fill="currentColor" stroke="none">
          <ellipse cx="74" cy="76" rx="5" ry="11"/>
          <circle cx="75" cy="71" r="1.7" fill="white"/>
          <g class="helloEye"><ellipse cx="106" cy="76" rx="5" ry="11"/><circle cx="107" cy="71" r="1.7" fill="white"/></g>
        </g>
        <path class="helloWink" d="M99 79 Q105 68 114 77" stroke-width="4.6"/>
        <path d="M73 93 Q91 99 105 90 C103 119 77 120 73 93Z" fill="currentColor"/>
        <path d="M80 104 Q90 97 99 103 Q90 116 80 104" fill="#ff7e82" stroke="none"/>
      </g>
      <g class="helloHand">
        <path d="M34 123 Q16 119 19 98" stroke="white" stroke-width="16"/>
        <path d="M36 122 Q17 118 19 96" stroke-width="6"/>
        <g transform="translate(22 101) rotate(-22)">
          <path d="M-12 0Q-25 -12 -15 -26 L-18 -44 C-20 -56 -7 -58 -5 -46 L-1 -30 5 -49 C9 -59 21 -55 17 -44 L10 -23 Q23 -18 14 -6 L10 0Z" fill="white" stroke="white" stroke-width="12"/>
          <path d="M-12 0Q-25 -12 -15 -26 L-18 -44 C-20 -56 -7 -58 -5 -46 L-1 -30 5 -49 C9 -59 21 -55 17 -44 L10 -23 Q23 -18 14 -6 L10 0Z" fill="white" stroke-width="3.1"/>
          <path d="M-14 -25 Q-8 -29 -4 -21 L-3 -18 Q-3 -11 -9 -14 L-12 -18 M10 -23 Q5 -28 -1 -23 L-6 -17 Q-9 -11 -2 -10 L6 -15 Q-1 -10 3 -6" stroke-width="2.7"/>
          <rect x="-14" y="-4" width="27" height="10" rx="5" fill="white" stroke-width="3"/>
        </g>
      </g>
    </svg>
    <div class="helloText">
      <b>${Array.from(title, (char, i) => (char === ' ' ? ' ' : `<span style="--letter:${i}">${char}</span>`)).join('')}</b>
      <svg class="helloLine" viewBox="0 0 216 16" preserveAspectRatio="none"><path d="M1 10C51 -2 172 -1 209 5 Q220 9 207 11 Q126 4 4 15 Q-2 15 1 10Z"/></svg>
      <small>${line}</small>
    </div>
    <svg class="helloSparks" viewBox="0 0 460 180" stroke="currentColor" stroke-width="2.7" stroke-linejoin="round">
      <g transform="translate(421 32) rotate(10) scale(1.3)"><path class="helloGlint" fill="#ff84b6" d="${spark}"/></g>
      <g transform="translate(444 58) scale(.72)"><path class="helloGlint" fill="#ffdb3e" d="${spark}"/></g>
      <g transform="translate(39 151) rotate(14) scale(.8)"><path class="helloGlint" fill="${star ? '#74cdfa' : '#86e0bc'}" d="${spark}"/></g>
      <path class="helloRays" d="M135 14 143 1 M146 20 161 12 M123 10 123 3" stroke-linecap="round" stroke-width="4"/>
    </svg>
  </div>`;
  return { markup, spoken: title + ' ' + line };
}

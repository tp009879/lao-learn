// Xang (ຊ້າງ, "elephant"), drawn in code so every mood is sharp at any size.
// Moods: happy, sad, cheer, sleep.

const C = { trunk: '#7DADFB', skin: '#5B93F2', dark: '#3C70D6', light: '#8DB6FA', deep: '#17264D', gold: '#F5B32E', goldDark: '#D9921A', coral: '#FF6F59', blush: '#FF9A86', cream: '#FFF7E6', tusk: '#FFF1D2' };

const EARS = {
  happy: [0, 0], cheer: [14, -8], sad: [-20, 10], sleep: [-12, 6],
};

function ear(side, mood) {
  const [rot, dy] = EARS[mood];
  const flip = side === 'r' ? 'translate(200 0) scale(-1 1)' : '';
  return `<g transform="${flip}"><g class="x-ear" transform="rotate(${rot} 58 70) translate(0 ${dy})">
    <path d="M66 50C46 28 14 32 8 62c-6 32 12 62 34 64 16 1 26-12 28-26z" fill="${C.skin}"/>
    <path d="M60 58C46 44 24 47 20 68c-4 23 9 44 24 45 11 1 17-9 18-19z" fill="${C.coral}"/>
    <path d="M60 58C46 44 24 47 20 68c-1 5-1 10 0 15 4-20 20-30 41-22z" fill="${C.blush}"/>
  </g></g>`;
}

function eyes(mood) {
  if (mood === 'cheer') {
    return `<g fill="none" stroke="${C.deep}" stroke-width="5.5" stroke-linecap="round"><path d="M66 86q8-11 16 0"/><path d="M118 86q8-11 16 0"/></g>`;
  }
  if (mood === 'sleep') {
    return `<g fill="none" stroke="${C.deep}" stroke-width="5" stroke-linecap="round"><path d="M65 84q9 8 18 0"/><path d="M117 84q9 8 18 0"/></g>`;
  }
  const y = mood === 'sad' ? 87 : 84;
  const eye = (x) => `<g class="x-eye"><ellipse cx="${x}" cy="${y}" rx="7.500" ry="9.500" fill="${C.deep}"/><circle cx="${x + 2.6}" cy="${y - 3.6}" r="3" fill="#fff"/><circle cx="${x - 2.4}" cy="${y + 3.4}" r="1.500" fill="#fff" opacity=".8"/></g>`;
  const brows = mood === 'sad'
    ? `<g fill="none" stroke="${C.dark}" stroke-width="4.500" stroke-linecap="round"><path d="M63 74q8-7 17-8"/><path d="M137 74q-8-7-17-8"/></g>`
    : '';
  const tear = mood === 'sad' ? `<path class="x-tear" d="M134 99c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" fill="#BFE3FF" stroke="#fff" stroke-width="1.500"/>` : '';
  return eye(74) + eye(126) + brows + tear;
}

function trunk(mood) {
  // a fat rounded line, with a lighter tip and three soft creases
  const path = {
    happy: 'M100 92C100 122 98 142 114 149c13 5 26-2 27-17',
    sad: 'M100 92C100 120 99 138 99 154',
    cheer: 'M100 92C98 120 108 137 128 136c22-1 34-20 33-46',
    sleep: 'M100 92C100 122 102 142 86 149c-13 5-26-2-27-17',
  }[mood];
  const creases = {
    happy: 'M88 112q12 5 24 0M88 125q12 5 24 0M95 142q9-3 15-11',
    sad: 'M88 116q11 5 23 0M87 129q12 5 24 0M87 142q12 5 24 0',
    cheer: 'M89 112q11 4 22-1M98 131q8-5 12-12M133 146q0-10-5-19M157 124q-8-5-15-6',
    sleep: 'M88 112q12 5 24 0M88 125q12 5 24 0M105 142q-9-3-15-11',
  }[mood];
  const width = mood === 'cheer' ? 23 : 25;
  return `<g class="x-trunk"><path d="${path}" fill="none" stroke="${C.dark}" stroke-width="${width + 5}" stroke-linecap="round" opacity=".5"/>
    <path d="${path}" fill="none" stroke="${C.trunk}" stroke-width="${width}" stroke-linecap="round"/>
    <path d="${creases}" fill="none" stroke="${C.dark}" stroke-width="3" stroke-linecap="round" opacity=".55"/></g>`;
}

function mouth(mood) {
  if (mood === 'cheer') return `<path d="M66 112q5 25 30 25 -8-9-8-23z" fill="#B93A2B"/><path d="M73 127q8 10 23 10 -5-4-7-9z" fill="${C.blush}"/>`;
  if (mood === 'sad') return `<path d="M74 128q6-8 13-5" fill="none" stroke="${C.deep}" stroke-width="4" stroke-linecap="round"/>`;
  if (mood === 'sleep') return `<path d="M118 122q6 5 12 0" fill="none" stroke="${C.deep}" stroke-width="4" stroke-linecap="round"/>`;
  return `<path d="M66 115q6 15 21 13" fill="none" stroke="${C.deep}" stroke-width="4.500" stroke-linecap="round"/>`;
}

const tusks = (mood) => (mood === 'cheer'
  ? `<path d="M80 112q-3 13 6 18 5-7 3-17z" fill="${C.tusk}"/>`
  : `<path d="M81 113q-3 13 5 18 6-7 4-18z" fill="${C.tusk}"/><path d="M119 113q3 13-5 18-6-7-4-18z" fill="${C.tusk}"/>`);

function body(mood) {
  const arms = mood === 'cheer'
    ? `<g class="x-arms"><path d="M62 158C44 150 34 138 30 124" fill="none" stroke="${C.skin}" stroke-width="22" stroke-linecap="round"/><path d="M138 158c10-3 20-8 26-16" fill="none" stroke="${C.skin}" stroke-width="22" stroke-linecap="round"/><g fill="${C.tusk}"><circle cx="24" cy="117" r="3.500"/><circle cx="31" cy="113" r="3.500"/><circle cx="37" cy="117" r="3.500"/></g></g>`
    : '';
  return `${arms}<path d="M54 196c-8-34 8-66 46-66s54 32 46 66z" fill="${C.skin}"/>
    <path d="M74 196c-4-24 6-42 26-42s30 18 26 42z" fill="${C.light}"/>
    <path d="M42 198c-2-16 6-26 18-26s20 10 18 26z" fill="${C.dark}"/><path d="M122 198c-2-16 6-26 18-26s20 10 18 26z" fill="${C.dark}"/>
    <g fill="${C.tusk}"><ellipse cx="50" cy="194" rx="5" ry="4"/><ellipse cx="60" cy="193" rx="5" ry="4.500"/><ellipse cx="70" cy="194" rx="5" ry="4"/><ellipse cx="130" cy="194" rx="5" ry="4"/><ellipse cx="140" cy="193" rx="5" ry="4.500"/><ellipse cx="150" cy="194" rx="5" ry="4"/></g>`;
}

// a gold forehead piece cut like the diamonds woven into a Lao skirt border
const crown = `<path d="M62 50q38 24 76 0" fill="none" stroke="${C.gold}" stroke-width="6" stroke-linecap="round"/>
  <g fill="${C.goldDark}"><circle cx="72" cy="55.500" r="2.600"/><circle cx="84" cy="60" r="2.600"/><circle cx="116" cy="60" r="2.600"/><circle cx="128" cy="55.500" r="2.600"/></g>
  <path d="M100 38l15 21-15 21-15-21z" fill="${C.gold}"/><path d="M100 38l15 21h-30z" fill="#FFD36B"/><path d="M100 48l8 11-8 11-8-11z" fill="${C.coral}"/><path d="M100 54l3.600 5-3.600 5-3.600-5z" fill="${C.cream}"/>`;

const EXTRA = {
  cheer: `<g class="x-spark" fill="${C.gold}"><path d="M178 44l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/><path d="M20 22l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="${C.coral}"/><path d="M152 20l2.500 6 6 2.500-6 2.500-2.500 6-2.500-6-6-2.500 6-2.500z" fill="${C.light}"/></g>`,
  sleep: `<g class="x-zzz" fill="none" stroke="${C.gold}" stroke-linecap="round" stroke-linejoin="round"><path d="M146 36h14l-14 16h14" stroke-width="5"/><path d="M168 12h18l-18 20h18" stroke-width="6"/></g>`,
};

export function xang(mood = 'happy', { label = '', cls = '' } = {}) {
  const aria = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  const tilt = { sad: 'rotate(-4 100 110) translate(0 6)', sleep: 'rotate(7 100 120) translate(0 8)' }[mood] || '';
  return `<svg class="xang xang-${mood} ${cls}" viewBox="0 0 200 200" ${aria}>
  <g class="x-body">${body(mood)}</g>
  <g class="x-head" transform="${tilt}">${ear('l', mood)}${ear('r', mood)}
    <path d="M100 26c34 0 55 24 55 54 0 32-22 56-55 56S45 112 45 80c0-30 21-54 55-54z" fill="${C.skin}"/>
    <path d="M100 26c34 0 55 24 55 54 0 4 0 8-1 11-4-32-26-49-54-49S50 59 46 91c-1-3-1-7-1-11 0-30 21-54 55-54z" fill="${C.light}" opacity=".55"/>
    <ellipse cx="60" cy="104" rx="10" ry="6.500" fill="${C.blush}" opacity=".85"/><ellipse cx="140" cy="104" rx="10" ry="6.500" fill="${C.blush}" opacity=".85"/>
    ${mouth(mood)}${tusks(mood)}${trunk(mood)}${eyes(mood)}${crown}
  </g>${EXTRA[mood] || ''}</svg>`;
}

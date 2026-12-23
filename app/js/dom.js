// Small helpers for building the page.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** h('button.btn.big', { onclick }, 'Text', child) */
export function h(spec, props, ...kids) {
  if (props instanceof Node || Array.isArray(props) || typeof props === 'string' || typeof props === 'number') { kids.unshift(props); props = null; }
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ` ${v}`;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && !['list', 'style', 'role'].includes(k) && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k instanceof Node ? k : String(k));
  }
}
/** Turn a string of our own SVG into an element. */
export function svg(markup, cls = '') {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  const el = t.content.firstElementChild;
  if (cls) el.classList.add(...cls.split(' '));
  return el;
}

/**
 * Reads img/pics.svg into the page, once. Pictures are then there the moment a card opens. Pointing at the file
 * instead makes the phone read all of it again for each new card, which takes a tenth of a second on an old one.
 */
let picsFile = './img/pics.svg';
export async function loadPics() {
  try {
    const r = await fetch(picsFile); if (!r.ok) return;
    const all = new DOMParser().parseFromString(await r.text(), 'image/svg+xml').documentElement;
    if (all.localName !== 'svg' || !all.querySelector('symbol') || all.querySelector('parsererror')) return;
    all.setAttribute('class', 'all-pics'); all.setAttribute('aria-hidden', 'true');
    document.documentElement.append(document.importNode(all, true));
    picsFile = '';
  } catch { /* then every picture points at the file, as before */ }
}
/** A picture from img/pics.svg. */
const INKY = new Set(['musical-notes', 'bust-in-silhouette', 'busts-in-silhouette', 'speaking-head', 'new-moon']); // nearly black, so they are lightened on dark colors
export const pic = (name, cls = '', label = '') => svg(
  `<svg class="pic${INKY.has(name) ? ' inky' : ''}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><use href="${picsFile}#p-${name}"/></svg>`, cls);

const S = 'fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  close: `<path ${S} d="M6 6l12 12M18 6L6 18"/>`,
  back: `<path ${S} d="M15 5l-7 7 7 7"/>`,
  next: `<path ${S} d="M9 5l7 7-7 7"/>`,
  check: `<path ${S} stroke-width="3.400" d="M5 12.500l4.700 4.700L19.500 7.500"/>`,
  heart: '<path fill="currentColor" d="M12 20.700C5.300 16.300 2.500 12.600 2.500 8.800 2.500 5.900 4.700 4 7.200 4c2 0 3.800 1.100 4.800 3 1-1.900 2.800-3 4.800-3 2.500 0 4.700 1.900 4.700 4.800 0 3.800-2.800 7.500-9.500 11.900z"/>',
  flame: '<path fill="currentColor" d="M12.800 2.300c.4 3.500-1.300 5.200-3 7.100C8 11.300 5.500 13 5.500 16.200 5.500 19.600 8.400 22 12 22s6.500-2.500 6.500-6.200c0-2.600-1.200-4.300-2.300-6-.4 1.300-1 2.100-2 2.600.5-3.700-.1-7.400-1.400-10.100z"/><path fill="#FFE3A3" d="M12.200 12.700c-.5 1.600-2.900 2.600-2.900 5 0 1.700 1.300 2.700 2.700 2.700s2.800-1 2.800-2.700c0-2-1.700-3-2.600-5z"/>',
  bolt: '<path fill="currentColor" d="M13.700 2.200L5 13.300c-.4.500 0 1.200.6 1.200H11l-1 7c-.1.800.8 1.100 1.300.5L20 10.800c.4-.5 0-1.200-.6-1.200H14l1-6.900c.1-.8-.8-1.100-1.300-.5z"/>',
  snow: `<path ${S} d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>`,
  sound: `<path fill="currentColor" d="M4 9.200h3.200L12 5c.6-.5 1.500-.1 1.500.7v12.600c0 .8-.9 1.200-1.500.7l-4.800-4.200H4c-.8 0-1.500-.7-1.500-1.500v-2.600c0-.8.700-1.500 1.500-1.500z"/><path ${S} d="M16.500 9a4.200 4.200 0 0 1 0 6M19 6.300a8 8 0 0 1 0 11.400"/>`,
  slow: `<path fill="currentColor" d="M4 13.500C4 9 7.300 6 11.300 6c3.700 0 6.200 2.500 6.700 5.700h.6c0-1.500.9-2.500 2-2.500 1.200 0 1.900.9 1.900 2.200 0 2.300-1.700 4-4.200 4.200L17.500 18h-2.400l-.8-2H8.700L8 18H5.600l.5-2.300C4.800 15.300 4 14.600 4 13.500z"/><path fill="none" stroke="var(--card, #fff)" stroke-width="1.300" d="M8 8.500l3.200 2.300 3.300-2.300M11.200 10.800v4.400"/>`,
  mic: `<rect x="8.500" y="2.500" width="7" height="12" rx="3.500" fill="currentColor"/><path ${S} d="M5 11.500a7 7 0 0 0 14 0M12 18.500v3"/>`,
  play: '<path fill="currentColor" d="M7 4.700v14.600c0 1 1.100 1.600 2 1.100l11.500-7.300c.8-.5.8-1.700 0-2.200L9 3.600c-.9-.5-2 .1-2 1.100z"/>',
  pause: '<rect x="5.500" y="4" width="4.800" height="16" rx="1.600" fill="currentColor"/><rect x="13.700" y="4" width="4.800" height="16" rx="1.600" fill="currentColor"/>',
  stop: '<rect x="5.500" y="5.500" width="13" height="13" rx="3" fill="currentColor"/>',
  skipf: '<path fill="currentColor" d="M5 5.500v13c0 .9 1 1.400 1.700.9L15 13v5.500c0 .8.600 1.500 1.500 1.500s1.500-.7 1.500-1.500v-13c0-.8-.6-1.500-1.500-1.500S15 4.700 15 5.500V11L6.700 4.600C6 4.100 5 4.600 5 5.500z"/>',
  skipb: '<path fill="currentColor" d="M19 5.500v13c0 .9-1 1.400-1.700.9L9 13v5.500c0 .8-.6 1.500-1.500 1.500S6 19.300 6 18.500v-13C6 4.700 6.600 4 7.500 4S9 4.700 9 5.500V11l8.300-6.400c.7-.5 1.700 0 1.700.9z"/>',
  gear: `<path ${S} stroke-width="2.300" d="M12 8.800a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400zM19.400 13.500l1.700 1.300-1.900 3.300-2-.8a7.500 7.500 0 0 1-2.500 1.500l-.3 2.100h-3.800l-.3-2.100a7.500 7.500 0 0 1-2.500-1.500l-2 .8-1.900-3.300 1.700-1.300a7.600 7.600 0 0 1 0-3L3.900 9.200l1.900-3.300 2 .8a7.500 7.500 0 0 1 2.500-1.500l.3-2.100h3.800l.3 2.100a7.500 7.500 0 0 1 2.500 1.500l2-.8 1.900 3.300-1.700 1.300a7.600 7.600 0 0 1 0 3z"/>`,
  search: `<circle ${S} cx="10.800" cy="10.800" r="6.300"/><path ${S} d="M15.500 15.500L20.500 20.500"/>`,
  lock: `<rect x="5" y="10.500" width="14" height="10.500" rx="3" fill="currentColor"/><path ${S} d="M8.200 10.500V7.800a3.800 3.800 0 0 1 7.600 0v2.700"/>`,
  pen: `<path ${S} d="M4.500 19.500l1-4.200L16 4.800a1.900 1.900 0 0 1 2.700 0l.5.5a1.900 1.900 0 0 1 0 2.700L8.700 18.500z"/>`,
  bulb: `<path ${S} d="M9 17.500c0-2.200-3-3.400-3-7.300a6 6 0 0 1 12 0c0 3.900-3 5.100-3 7.300zM9.800 21h4.400"/>`,
  share: `<path ${S} d="M12 15V3.500M8 7l4-3.800L16 7M6.500 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5"/>`,
  addbox: `<rect ${S} x="4" y="4" width="16" height="16" rx="4"/><path ${S} d="M12 8.500v7M8.500 12h7"/>`,
  river: `<path ${S} d="M7 3c0 4 10 4 10 9s-10 5-10 9"/><circle cx="7" cy="3.500" r="2.500" fill="currentColor"/><circle cx="17" cy="12" r="2.500" fill="currentColor"/><circle cx="7" cy="20.500" r="2.500" fill="currentColor"/>`,
  cards: `<rect ${S} x="3.500" y="7.500" width="12" height="13" rx="3"/><path ${S} d="M8.500 3.700h8.800a3.200 3.200 0 0 1 3.200 3.200v9.600"/>`,
  book: `<path ${S} d="M12 6.500C10 4.800 7 4.300 3.500 4.500v13.800c3.500-.2 6.500.3 8.500 2 2-1.700 5-2.200 8.500-2V4.500C17 4.300 14 4.800 12 6.500zM12 6.500v13.800"/>`,
  star: '<path fill="currentColor" d="M12 2.800l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 16.700l-5.600 3.100 1.200-6.200L3 9.300l6.300-.8z"/>',
  car: `<path fill="currentColor" d="M6.200 6.600L4.600 11C3.600 11.300 3 12.200 3 13.200V17c0 .8.600 1.400 1.400 1.400H5v.8c0 1 .8 1.800 1.800 1.800s1.700-.8 1.700-1.800v-.8h7v.8c0 1 .8 1.800 1.800 1.800S19 20.200 19 19.200v-.8h.6c.8 0 1.400-.6 1.400-1.400v-3.800c0-1-.6-1.900-1.600-2.200l-1.600-4.400A2.800 2.800 0 0 0 15.200 5H8.800c-1.200 0-2.200.6-2.600 1.600zM8 7.400c.1-.3.4-.6.8-.6h6.400c.4 0 .7.3.8.6l1.200 3.300H6.800zM6.500 16a1.400 1.400 0 1 1 0-2.800 1.400 1.400 0 0 1 0 2.800zm11 0a1.400 1.400 0 1 1 0-2.800 1.400 1.400 0 0 1 0 2.800z"/>`,
  head: '<path fill="currentColor" d="M12 4.500c1.700 0 3.200.6 4.300 1.600 1.200-.7 3-.6 4.200.8 1.900 2.200 1.200 6.600-1.700 7.200-.5.100-1 .1-1.400 0-.7 1.200-1.600 2-2.600 2.500.1 1.200.5 1.800 1.400 1.800.5 0 1 .4 1 1s-.5 1.100-1 1.100c-2.700.1-3.900-1.400-4.200-3.500-2.300 0-4.200-.9-5.400-2.900-.4.100-.9.100-1.400 0-2.900-.6-3.600-5-1.700-7.200C4.700 5.500 6.500 5.400 7.700 6.100 8.800 5.100 10.300 4.500 12 4.500z"/><circle cx="9.300" cy="10.700" r="1.100" fill="var(--bar, #fff)"/><circle cx="14.700" cy="10.700" r="1.100" fill="var(--bar, #fff)"/>',
  plus: `<path ${S} d="M12 5v14M5 12h14"/>`,
  clock: `<circle ${S} cx="12" cy="12" r="8.500"/><path ${S} d="M12 7.500V12l3 2"/>`,
};
export const icon = (name, cls = '') => svg(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`, cls);

/** The golden stupa that marks a unit quiz. */
export const stupa = (cls = '') => svg(`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4l2.500 9h-5z" fill="#FFE08A"/><path d="M32 11c1 7 3 10 5 14H27c2-4 4-7 5-14z" fill="#FFD25E"/><path d="M23 25h18l3 9H20z" fill="#F5B32E"/><path d="M14 34h36v7H14z" fill="#FFD25E"/><path d="M10 41h44v8H10z" fill="#F5B32E"/><path d="M6 49h52v8H6z" fill="#D9921A"/><path d="M12 26l1.500 8h-3zM52 26l1.500 8h-3z" fill="#FFD25E"/><path d="M27 41h10v8H27z" fill="#B97900"/><path d="M27 49h10v8H27z" fill="#8A5A00"/></svg>`, cls);

// ---------- sheets and toasts ----------
let openSheet = null;
export function sheet(content, { label = 'Details', onclose, cls = '', dismiss = true } = {}) {
  closeSheet();
  const before = document.activeElement;
  const box = h('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1', class: cls },
    h('div.grab', { 'aria-hidden': 'true' }), content);
  const wrap = h('div.sheet-wrap', { onclick: (e) => { if (e.target === wrap && dismiss) close(); } }, box);
  const onkey = (e) => { if (e.key === 'Escape' && dismiss) { e.stopPropagation(); close(); } };
  function close(silent) {
    if (openSheet !== api) return;
    openSheet = null;
    document.removeEventListener('keydown', onkey, true);
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 220);
    if (before?.isConnected) before.focus({ preventScroll: true });
    if (!silent) onclose?.();
  }
  const api = { close, box };
  openSheet = api;
  document.addEventListener('keydown', onkey, true);
  document.body.append(wrap);
  box.focus({ preventScroll: true });
  if (dismiss) swipeAway(box, close);
  return api;
}
export const closeSheet = () => openSheet?.close(true);
export const sheetOpen = () => !!openSheet;

function swipeAway(box, close) {
  let y0 = null; let dy = 0;
  box.addEventListener('touchstart', (e) => { y0 = box.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (box.scrollTop <= 0 && dy > 6) box.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  box.addEventListener('touchend', () => { if (y0 !== null && dy > 90) close(); else box.style.transform = ''; y0 = null; });
}

export function toast(text, pictured) {
  $('.toast')?.remove();
  const el = h('div.toast', { role: 'status' }, pictured, h('span', text));
  document.body.append(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

/** Yes/no question in a sheet. Resolves true, false, or null if it was dismissed. */
export function ask({ title, body, yes, no, danger, art }) {
  return new Promise((resolve) => {
    let answered = false;
    const done = (v) => { answered = true; s.close(); resolve(v); };
    const s = sheet(h('div.ask', art, h('h2', title), body && h('p', body),
      h('button.btn', { class: danger ? 'coral' : '', onclick: () => done(true) }, yes),
      h('button.btn.quiet', { onclick: () => done(false) }, no)), { label: title, onclose: () => { if (!answered) resolve(null); } });
  });
}
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Lao text on screen: each word is its own button, with the pronunciation under it.
import { h, icon, pic, sheet, toast } from './dom.js';
import { app, save, checkBadges } from './store.js';
import { tokensOf, PUNCT } from './course.js';
import { strength } from './game.js';

const LAO = /[\u0E80-\u0EFF]+/g;
const STRENGTH = ['Not met yet', 'New', 'Growing', 'Strong'];

/** Pronunciation text. Hidden everywhere at once by the Settings switch. */
export const rom = (text, cls = '') => h('span.rom', { class: cls, lang: 'lo-Latn' }, text);

/** Words like ຫຼຸດ hang lower than all others, so what comes under them needs more room. */
export const low = (text) => (/\u0ebc[\u0eb8\u0eb9]/.test(text) ? 'low' : '');

/**
 * A line of Lao.
 * size: s, m, l, xl. tap: 'full' opens the word, 'sound' only plays it (used while
 * the meaning is the question), 'none' is plain text. gapAt leaves a blank there.
 */
export function laoLine(lo, { size = 'm', tap = 'full', gapAt = -1, fill = null, showRom = true } = {}) {
  const line = h('span.lao-line', { class: `is-${size}` });
  let last = null;
  tokensOf(lo).forEach((t, i) => {
    if (t === '/') { line.append(h('span.lao-gap', { 'aria-hidden': 'true' })); return; }
    if (PUNCT.has(t)) {
      if (last?.matches('.blank') && !fill) line.append(h('span.lw', h('span.lo', t), showRom && rom('\u00a0'))); // after the line, not on it
      else last?.querySelector('.lo')?.append(t);
      return;
    }
    if (i === gapAt) {
      last = h('span.lw.blank', h('span.lo', { class: fill ? low(fill.lo) : '' }, fill ? fill.lo : '\u00a0\u00a0\u00a0\u00a0\u00a0'), showRom && rom(fill ? fill.rom : '\u00a0'));
      line.append(last);
      return;
    }
    const w = app.course.lookup(t) || app.course.extra?.get(t);
    last = wordBit(t, w, tap, showRom);
    line.append(last);
  });
  return line;
}

function wordBit(text, w, tap, showRom = true) {
  const inner = [h('span.lo', { lang: 'lo', class: low(text) }, text), showRom && rom(w?.rom || '')];
  if (tap === 'none') return h('span.lw', inner);
  return h('button.lw', {
    onclick: (e) => {
      e.stopPropagation();
      if (tap === 'full') { openWord(w || { lo: text, rom: '', en: '' }); return; }
      if (!app.audio.has(text)) toast('Its meaning is the question here');
      say(text, e.currentTarget);
    },
  }, inner);
}

/** Text that mixes English with Lao: every Lao word in it can be tapped. */
export function rich(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(LAO)) {
    // a quote mark or bracket before the Lao, and a full stop or comma after it, stay on the same line as the Lao
    const open = text.slice(at, m.index).match(/(?:^|\s)(["(]+)$/)?.[1] || '';
    if (m.index - open.length > at) out.push(text.slice(at, m.index - open.length));
    at = m.index + m[0].length;
    const close = text.slice(at).match(/^[.,:;!?")]+/)?.[0] || '';
    const els = split(m[0]).map((part) => {
      const w = app.course.lookup(part) || app.course.extra?.get(part);
      return w ? h('button.in-lao', { lang: 'lo', onclick: () => openWord(w) }, part) : h('span.in-lao', { lang: 'lo' }, part);
    });
    // a short phrase stays in one piece, a long one may go on to the next line
    if (m[0].length <= 14 || els.length < 2) out.push(h('span.keep', open, els, close));
    else out.push(h('span.keep', open, els[0]), ...els.slice(1, -1), h('span.keep', els.at(-1), close));
    at += close.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
/** Cut a run of Lao into known words, longest first. */
export function split(run) {
  const known = (t) => app.course.lookup(t) || app.course.extra?.get(t);
  const best = Array(run.length + 1).fill(null);
  best[run.length] = { cost: 0, parts: [] };
  for (let i = run.length - 1; i >= 0; i--) {
    for (let j = i + 1; j <= run.length; j++) {
      const part = run.slice(i, j);
      const cost = (known(part) ? 1 : 10 * (j - i)) + best[j].cost;
      if (!best[i] || cost < best[i].cost) best[i] = { cost, parts: [part, ...best[j].parts] };
    }
  }
  // glue unknown letters back together
  const out = [];
  for (const p of best[0].parts) {
    if (!known(p) && out.length && !known(out.at(-1))) out[out.length - 1] += p; else out.push(p);
  }
  return out;
}

export async function say(lo, btn, opts) {
  btn?.classList.add('on');
  await app.audio.play(lo, opts);
  btn?.classList.remove('on');
}

/** Play and slow buttons. Nothing is shown when the clip does not exist yet. */
export function soundButtons(lo, { size = '', slow = true } = {}) {
  if (!app.audio.has(lo)) return null;
  return h('span.snd', { class: size },
    h('button.snd-b', { 'aria-label': 'Play', onclick: (e) => { e.stopPropagation(); say(lo, e.currentTarget); } }, icon('sound')),
    slow && h('button.snd-b.slow', { 'aria-label': 'Play slowly', onclick: (e) => { e.stopPropagation(); say(lo, e.currentTarget, { rate: 0.65 }); } }, icon('slow')));
}

export const TONE_ORDER = { mid: 0, high: 1, rise: 2, fall: 3, low: 4 };
const MARKS = { '\u0301': 'high', '\u030c': 'rise', '\u0302': 'fall', '\u0300': 'low' };
/** Tones of a word read from its pronunciation, one per syllable. Weak syllables give null. */
export function tonesOf(romText) {
  const syl = romText.split(/[-\s]+/).filter(Boolean);
  return syl.map((s, i) => {
    const mark = [...s.normalize('NFD')].find((ch) => MARKS[ch]);
    if (mark) return MARKS[mark];
    const weak = i < syl.length - 1 && /^[^aeiouɛɔəʉ]*[aeiouɛɔəʉ]$/.test(s);
    return weak ? null : 'mid';
  });
}
/** A little drawing of how the voice moves. */
export function toneShape(id, { w = 44, ht = 30, label = true } = {}) {
  const t = app.course.tones.tones.find((x) => x.id === id);
  const pts = t.contour; const pad = 5;
  const X = (i) => pad + (i * (w - 2 * pad)) / (pts.length - 1);
  const Y = (v) => ht - pad - ((v - 1) * (ht - 2 * pad)) / 4;
  const d = pts.length === 2
    ? `M${X(0)} ${Y(pts[0])} L${X(1)} ${Y(pts[1])}`
    : `M${X(0)} ${Y(pts[0])} Q${X(1)} ${Y(pts[1])} ${X(2)} ${Y(pts[2])}`;
  const el = h('span.tone-shape', { class: `t-${id}`, html: `<svg viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}" ${label ? `role="img" aria-label="${t.name} tone"` : 'aria-hidden="true"'}><path d="${d}" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round"/></svg>` });
  return el;
}
export const toneName = (id) => app.course.tones.tones.find((x) => x.id === id).name;

// ---------- the word card ----------
export function openWord(w) {
  const s = app.state.srs[w.id];
  const tones = w.rom ? tonesOf(w.rom) : [];
  const alt = (w.alt || []).filter((a) => a !== w.en);
  const body = h('div.word-card',
    h('div.word-top',
      w.pic && pic(w.pic, 'big'),
      h('div',
        h('p.word-lo', { lang: 'lo', class: low(w.lo) }, w.lo),
        w.rom && rom(w.rom, 'word-rom'),
        h('p.word-en', w.en))),
    app.audio.has(w.lo) ? soundButtons(w.lo, { size: 'wide' }) : h('p.hint', 'No sound clip for this word yet.'),
    alt.length > 0 && h('p.word-alt', 'Also: ', alt.join(', ')),
    w.note && h('p.word-note', rich(w.note)),
    tones.some(Boolean) && h('div.word-tones', tones.map((t, i) => h('span.word-tone',
      t ? toneShape(t, { label: false }) : h('span.tone-shape.weak', '·'),
      h('small', t ? toneName(t) : 'Weak')))),
    s && s.seen > 0 && h('p.hint', `${STRENGTH[strength(s)]}. Seen ${s.seen} ${s.seen === 1 ? 'time' : 'times'}, missed ${s.miss}.`),
    w.status === 'unverified' && h('p.flag', 'Unverified: only one source backs this word. Check it with a Lao speaker.'),
    w.corrected && h('p.flag.ok', 'Changed by you'),
    w.id && app.course.words.has(w.id) && h('button.btn.quiet.small', { onclick: () => suggestFix(w) }, icon('pen'), 'Suggest a fix'));
  sheet(body, { label: w.lo });
  if (app.state.settings.autoplay) app.audio.play(w.lo);
}

/** Lets the learner (or a Lao-speaking friend) correct an entry. */
export function suggestFix(item, { sentence = false } = {}) {
  const old = app.state.corrections.find((c) => c.id === item.id) || {};
  const field = (name, label, value, attrs = {}) => h('label.field', h('span', label),
    h('input', { name, value: value || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', ...attrs }));
  const spoken = sentence ? app.course.romOf(item.lo) : item.rom;
  const form = h('form.fix', {
    onsubmit: (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const c = { id: item.id, kind: sentence ? 'sentence' : 'word', was: { lo: item.lo, rom: spoken, en: item.en }, lo: f.lo.trim(), rom: (f.rom || '').trim(), en: f.en.trim(), note: f.note.trim(), at: app.now() };
      if (!c.lo || !c.en) return;
      if (c.lo === item.lo && c.rom === (spoken || '') && c.en === item.en && !c.note) { s.close(); return; }
      if (old.was) c.was = old.was;
      app.state.corrections = [...app.state.corrections.filter((x) => x.id !== c.id), c];
      app.state.counts.fixes++;
      app.course.applyCorrections([c]);
      save(); checkBadges(); s.close();
      toast('Saved. All your fixes are in Settings.');
      app.refresh?.();
    },
  },
  h('h2', sentence ? 'Fix this sentence' : 'Fix this word'),
  field('lo', sentence ? 'Lao (keep a space between words)' : 'Lao', item.lo, { lang: 'lo' }),
  sentence ? h('input', { type: 'hidden', name: 'rom', value: spoken }) : field('rom', 'Pronunciation', item.rom),
  field('en', 'English', item.en),
  field('note', 'Note (optional)', old.note),
  h('button.btn', { type: 'submit' }, 'Save fix'));
  form.querySelector('button').type = 'submit';
  const s = sheet(form, { label: 'Suggest a fix' });
}

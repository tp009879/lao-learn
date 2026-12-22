// Review, Alphabet, Tones, Words, Profile and Settings.
import { h, icon, pic, sheet, toast, ask } from './dom.js';
import { app, save, resetState, backupText, restore, giveFile } from './store.js';
import { art } from './player.js';
import { startPractice, startTones, startLetters, startSpeaking } from './sessions.js';
import { openWord, rom, say, soundButtons, toneShape, rich } from './lao.js';
import { foldRom } from './course.js';
import { week } from './learn.js';
import * as G from './game.js';

const head = (title, ...right) => h('header.head', h('h1', title), ...right);
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

// ---------- Review ----------
export function reviewScreen() {
  const { state, course } = app; const now = app.now();
  const due = G.dueWords(state, now).filter((id) => course.words.has(id));
  const all = Object.entries(state.srs).filter(([id]) => course.words.has(id));
  const by = [0, 0, 0, 0];
  for (const [, w] of all) by[G.strength(w)]++;
  const missed = all.filter(([, w]) => w.miss > 0 && w.box <= 1).sort((a, b) => b[1].miss - a[1].miss).map(([id]) => id);
  const next = Math.min(...all.map(([, w]) => w.due).filter((d) => d > now));
  const nothing = !all.length;
  const hero = h('section.hero', { class: due.length ? 'ready' : '' },
    h('div.hero-text',
      h('h2', nothing ? 'Nothing to review yet' : due.length ? `${plural(due.length, 'word')} ready` : 'All caught up'),
      h('p', nothing ? 'Words from your lessons will come back here just before you would forget them.'
        : due.length ? 'Go over them now, while they are only half forgotten.' : `The next words come back ${whenText(next, now)}.`),
      h('button.btn', { class: due.length ? 'gold' : '', onclick: () => (nothing ? app.go('learn') : startPractice()) }, nothing ? 'Start a lesson' : due.length ? 'Review now' : 'Practice anyway')),
    art(nothing ? 'happy' : due.length ? 'happy' : 'sleep', 'hero-art'));
  const total = all.length;
  return h('div.screen', head('Review'),
    hero,
    total > 0 && h('section.panel', h('h2', 'Your words'),
      h('div.strength', { 'aria-hidden': 'true' }, [[1, 'coral'], [2, 'gold'], [3, 'jade']].map(([k, c]) => by[k] > 0 && h('i', { class: c, style: { 'flex-grow': by[k] } }))),
      h('ul.legend', [[1, 'coral', 'New'], [2, 'gold', 'Growing'], [3, 'jade', 'Strong']].map(([k, c, t]) => h('li', h('i', { class: c }), h('b', by[k]), t)))),
    h('section.rows',
      missed.length > 0 && row('repeat-button', 'Your misses', `${plural(missed.length, 'word')} that slipped`, () => startPractice(missed.slice(0, 10), 'Your misses')),
      row('musical-notes', 'Tones', app.audio.any ? 'Hear and tell apart similar words' : 'Tell similar words apart', () => app.go('tones')),
      app.audio.any && row('microphone', 'Speaking', 'Record yourself next to the clip', () => startSpeaking()),
      row('automobile', 'Drive mode', 'Hands-free: English, a pause, then Lao', () => app.go('drive'))));
}
function row(p, title, sub, onclick) {
  return h('button.row', { onclick }, pic(p, 'row-pic'), h('span.row-text', h('b', title), h('small', sub)), icon('next', 'chev'));
}
function whenText(t, now) {
  const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? 'later today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

// ---------- Alphabet ----------
const TABS = [['consonants', 'Consonants'], ['vowels', 'Vowels'], ['marks', 'Tone marks'], ['reading', 'Reading']];
export function alphabetScreen(part = 'consonants') {
  const a = app.course.alphabet;
  const tabs = h('div.seg', { role: 'tablist', 'aria-label': 'Alphabet parts' }, TABS.map(([id, t]) => h('button', { role: 'tab', 'aria-selected': id === part, class: id === part ? 'on' : '', onclick: () => app.go(`alphabet/${id}`) }, t)));
  const body = { consonants, vowels, marks, reading }[TABS.some(([id]) => id === part) ? part : 'consonants'](a);
  return h('div.screen', head('Alphabet', h('button.head-link', { onclick: () => app.go('tones') }, icon('sound'), 'Tones')), tabs, body);
}
const learnt = (lo) => app.state.letters[lo] > 0;
function letterTile(x, cls = '') {
  return h('button.letter', { class: `${cls} ${learnt(x.lo) ? 'known' : ''}`, onclick: () => letterSheet(x) },
    h('span.glyph', { lang: 'lo' }, x.lo), rom(x.sound, 'always'));
}
function consonants(a) {
  const n = a.consonants.filter((x) => learnt(x.lo)).length;
  // start with the letters met least
  const pick = () => a.consonants.slice().sort((p, q) => (app.state.letters[p.lo] || 0) - (app.state.letters[q.lo] || 0)).slice(0, 10);
  return h('div', h('p.lead', a.classNote),
    h('button.btn.wide', { onclick: () => startLetters('consonants', pick()) }, n ? `Practice letters (${n} of ${a.consonants.length} known)` : 'Practice letters'),
    ['mid', 'high', 'low'].map((cls) => h('section', h('h2.band', { class: `cls-${cls}` }, `${a.classes[cls]} class`),
      h('div.letters', a.consonants.filter((x) => x.cls === cls).map((x) => letterTile(x, `cls-${cls}`))))),
    h('section', h('h2.band.cls-high', 'Silent ຫ in front'), h('p.lead', rich(a.clusterNote)),
      h('div.letters', a.clusters.map((x) => h('button.letter.cls-high', { onclick: () => (x.word ? openWord(x.word) : toast(`${x.lo} sounds like ${x.sound}`)) }, h('span.glyph', { lang: 'lo' }, x.lo), rom(x.sound, 'always'))))));
}
function vowels(a) {
  const pick = () => a.vowels.slice().sort((p, q) => (app.state.letters[p.lo] || 0) - (app.state.letters[q.lo] || 0)).slice(0, 10);
  const group = (len) => a.vowels.filter((v) => v.len === len);
  return h('div', h('p.lead', a.vowelNote),
    h('button.btn.wide', { onclick: () => startLetters('vowels', pick()) }, 'Practice vowels'),
    h('section', h('h2.band', 'Long vowels'), h('div.letters', group('long').map((x) => letterTile(x)))),
    h('section', h('h2.band', 'Short vowels'), h('div.letters', group('short').map((x) => letterTile(x)))));
}
function letterSheet(x) {
  const w = x.word; const cls = x.cls && app.course.alphabet.classes[x.cls];
  sheet(h('div.word-card.letter-card',
    h('p.glyph.huge', { lang: 'lo' }, x.lo),
    h('p.word-en', x.sound === '(silent)' ? 'Silent' : `Sounds like ${x.sound}`),
    h('p.hint', cls ? `${cls} class. ` : `${x.len === 'long' ? 'Long' : 'Short'} vowel. `, x.final ? `At the end of a word: ${x.final}.` : '', x.cls && [' Called ', h('span', { lang: 'lo' }, x.say), '.']),
    soundButtons(x.say, { size: 'wide' }),
    h('p', rich(x.note || x.hint || '')),
    x.closed && h('p', 'Before a final letter it is written ', h('span.in-lao.strong', { lang: 'lo' }, x.closed), x.closedWord ? ', as in:' : '.'),
    x.closedWord && wordLine(x.closedWord),
    wordLine(w)), { label: `Letter ${x.lo}` });
  if (app.state.settings.autoplay) app.audio.play(x.say);
}
function wordLine(w) {
  return h('div.word-line', w.pic ? pic(w.pic) : h('span.no-pic'),
    h('button.lw', { onclick: () => openWord(w) }, h('span.lo.is-l', { lang: 'lo' }, w.lo), rom(w.rom)), h('span.word-line-en', w.en, w.status === 'unverified' && h('small.flag', 'Unverified')), soundButtons(w.lo, { slow: false }));
}
function marks(a) {
  const t = a.toneTable;
  const cell = (id, ex) => h('td', h('button.cell', { onclick: () => openWord(app.course.lookup(ex) || app.course.extra.get(ex)) }, toneShape(id, { w: 40, ht: 26 }), h('span.lo', { lang: 'lo' }, ex)));
  return h('div', h('p.lead', 'Lao has four tone marks. You will see the first two all the time.'),
    h('div.rows', a.marks.map((m) => h('div.mark', h('span.glyph', { lang: 'lo' }, m.lo), h('div', h('b', { lang: 'lo' }, m.name), ' ', rom(m.rom), h('p', m.about), m.example && wordLine(m.example))))),
    h('h2.band', 'Which tone will it be?'), h('p.lead', 'Find the row for the first letter, then the column for how the word ends or which mark it has.'),
    h('div.table-scroll', { tabindex: '0', role: 'region', 'aria-label': 'Tone table' }, h('table.tone-table', h('thead', h('tr', h('th', ''), t.columns.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', t.rows.map((r) => h('tr', h('th', { scope: 'row', class: `cls-${r.cls}` }, a.classes[r.cls]), r.tones.map((x, i) => cell(x, r.examples[i]))))))),
    h('p.lead', t.note));
}
function reading(a) {
  return h('div', h('p.lead', 'Read each word out loud before you tap it. Each step adds one new thing.'),
    a.levels.map((l) => {
      const words = a.reading.filter((w) => w.level === l.level);
      return h('section', h('div.band-row', h('h2.band', l.title), h('button.btn.small', { onclick: () => startLetters('reading', words) }, 'Practice')),
        h('div.read-list', words.map((w) => h('button.read', { onclick: () => openWord(app.course.lookup(w.lo) || w) }, h('span.lo.is-l', { lang: 'lo' }, w.lo)))));
    }));
}

// ---------- Tones ----------
export function tonesScreen() {
  const t = app.course.tones;
  const word = (lo) => app.course.extra.get(lo) || app.course.lookup(lo);
  return h('div.screen', head('Tones', h('button.head-link', { onclick: () => app.go('alphabet') }, 'Alphabet')),
    h('p.lead', t.about),
    h('div.tone-cards', t.tones.map((x) => {
      const w = word(x.example);
      return h('button.tone-card', { class: `t-${x.id}`, onclick: () => openWord(w) }, toneShape(x.id, { w: 74, ht: 50, label: false }), h('span', h('b', x.name), h('small', x.hint), h('span.tone-ex', h('span.lo', { lang: 'lo' }, w.lo), ' ', rom(w.rom), ` ${w.en}`)));
    })),
    h('button.btn.wide', { onclick: () => startTones() }, app.audio.any ? 'Practice hearing tones' : 'Practice tones'),
    !app.audio.any && h('p.hint', 'Once the sound clips are added, this practice plays a word and asks which one you heard.'),
    h('h2.band', 'Words only the tone tells apart'),
    h('div.sets', t.sets.map((s) => h('section.set', h('div.set-words', s.words.map((w) => h('button.set-word', { onclick: () => openWord(w) },
      toneShape(w.tone), h('span.lo.is-l', { lang: 'lo' }, w.lo), rom(w.rom), h('small', w.en)))),
    h('button.btn.small.soft', { 'aria-label': `Practice ${s.words.map((w) => w.en).join(', ')}`, onclick: () => startTones([s.id]) }, 'Practice')))));
}

// ---------- Words ----------
const wordFilter = { q: '', show: 'all' };
export function wordsScreen() {
  const { course, state } = app;
  const list = h('div.word-list');
  const count = h('p.hint', { role: 'status' });
  const input = h('input.search', { type: 'search', placeholder: 'Search Lao, sound or English', 'aria-label': 'Search words', value: wordFilter.q, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  const select = h('select', { 'aria-label': 'Which words to show' },
    [['all', 'All words'], ['met', 'Words I have met'], ['due', 'Ready to review'], ['flag', 'Unverified'], ...course.units.map((u) => [`u${u.id}`, `Unit ${u.id}: ${u.title}`])].map(([v, t]) => h('option', { value: v, selected: v === wordFilter.show }, t)));
  const draw = () => {
    const q = wordFilter.q.trim().toLowerCase(); const plain = foldRom(q);
    const now = app.now();
    const hit = (w) => {
      const s = state.srs[w.id];
      const f = wordFilter.show;
      if (f === 'met' && !(s?.seen > 0)) return false;
      if (f === 'due' && !(s && s.due <= now)) return false;
      if (f === 'flag' && w.status !== 'unverified') return false;
      if (/^u\d+$/.test(f) && w.unit !== Number(f.slice(1))) return false;
      if (!q) return true;
      return w.lo.includes(q) || [w.en, ...(w.alt || [])].some((e) => e.toLowerCase().includes(q))
        || (plain && foldRom(w.rom).includes(plain));
    };
    const words = [...course.words.values()].filter(hit);
    if (q) { // exact and early matches first
      const score = (w) => (w.en.toLowerCase() === q || w.lo === q ? 0 : w.en.toLowerCase().startsWith(q) || w.lo.startsWith(q) ? 1 : 2);
      words.sort((a, b) => score(a) - score(b) || a.n - b.n);
    }
    count.textContent = plural(words.length, 'word');
    const out = []; let unit = 0;
    for (const w of words) {
      if (!q && w.unit !== unit) { unit = w.unit; out.push(h('h2.band', `Unit ${unit}: ${course.unit(unit).title}`)); }
      out.push(wordRow(w));
    }
    list.replaceChildren(...(out.length ? out : [h('div.empty', art('sad', 'mid'), h('h2', 'No match'), h('p', q ? 'Try the English word, or the sound without tone marks, like "sabai".' : 'Finish a lesson and its words will show up here.'))]));
  };
  input.addEventListener('input', () => { wordFilter.q = input.value; draw(); });
  select.addEventListener('change', () => { wordFilter.show = select.value; draw(); });
  draw();
  return h('div.screen', head('Words'), h('div.search-box', h('label.search-wrap', icon('search'), input), select), count, list);
}
function wordRow(w) {
  const s = app.state.srs[w.id]; const k = s?.seen > 0 ? G.strength(s) : 0;
  return h('div.word-row',
    h('button.word-main', { onclick: () => openWord(w) },
      w.pic ? pic(w.pic) : h('span.no-pic'),
      h('span.word-text', h('span.lo', { lang: 'lo' }, w.lo), rom(w.rom), h('span.en', w.en)),
      w.status === 'unverified' && h('small.flag', 'Unverified'),
      h('i.dot', { class: ['', 'coral', 'gold', 'jade'][k], title: ['Not met yet', 'New', 'Growing', 'Strong'][k] })),
    app.audio.has(w.lo) && h('button.snd-b', { 'aria-label': `Play ${w.en}`, onclick: (e) => say(w.lo, e.currentTarget) }, icon('sound')));
}

// ---------- Profile ----------
export function profileScreen() {
  const { state, course } = app;
  const lv = G.levelOf(state.xp);
  const met = Object.entries(state.srs).filter(([id, w]) => w.seen > 0 && course.words.has(id)).length;
  const lessons = Object.values(state.done).filter((d) => d.n > 0).length;
  const got = G.BADGES.filter((b) => state.badges[b.id]).length;
  return h('div.screen', head('You', h('button.round', { 'aria-label': 'Settings', onclick: () => app.go('settings') }, icon('gear'))),
    h('section.level', art('happy', 'level-art'), h('div', h('p', `Level ${lv.level}`), h('h2', lv.title),
      h('div.meter.gold', h('div.bar-fill', { style: { width: `${Math.max(3, ((state.xp - lv.from) / (lv.to - lv.from)) * 100)}%` } })),
      h('small', `${(lv.to - state.xp).toLocaleString('en')} XP to level ${lv.level + 1}`))),
    h('section.panel', h('h2', 'This week'), week()),
    h('section.tiles',
      tile(icon('flame', 'coral'), state.streak.count, state.streak.count === 1 ? 'day streak' : 'days in a row'),
      tile(icon('star', 'gold'), state.streak.best, 'longest streak'),
      tile(icon('bolt', 'gold'), state.xp.toLocaleString('en'), 'XP in total'),
      tile(icon('book', 'blue'), `${met}`, `of ${course.words.size} words met`),
      tile(icon('check', 'jade'), lessons, lessons === 1 ? 'stop finished' : 'stops finished'),
      tile(icon('snow', 'blue'), state.streak.freezes, state.streak.freezes === 1 ? 'streak freeze' : 'streak freezes')),
    h('section.panel', h('h2', `Badges, ${got} of ${G.BADGES.length}`),
      h('div.badges', G.BADGES.map((b) => h('button.badge', { class: state.badges[b.id] ? 'got' : '', 'aria-label': `${b.name}: ${b.about}. ${state.badges[b.id] ? 'Earned' : 'Not earned yet'}`, onclick: () => badgeSheet(b) }, h('span.badge-pic', pic(b.pic)), h('small', b.name))))));
}
const tile = (ic, n, t) => h('div.tile-stat', ic, h('b', n), h('span', t));
function badgeSheet(b) {
  const at = app.state.badges[b.id];
  sheet(h('div.ask', h('span.badge-pic.big', { class: at ? 'got' : '' }, pic(b.pic)), h('h2', b.name), h('p', b.about), h('p.hint', at ? `Earned ${new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Not earned yet')), { label: b.name });
}

// ---------- Settings ----------
export function settingsScreen() {
  const s = app.state.settings;
  const set = (k, v) => { s[k] = v; save(); app.applySettings(); };
  const toggle = (k, title, sub) => {
    const b = h('button.switch', { role: 'switch', 'aria-checked': String(!!s[k]), onclick: () => { set(k, !s[k]); b.setAttribute('aria-checked', String(s[k])); } },
      h('span.row-text', h('b', title), sub && h('small', sub)), h('i.knob'));
    return b;
  };
  const choice = (k, title, opts) => h('fieldset.choice', h('legend', title), h('div.seg', opts.map(([v, t]) => {
    const b = h('button', { 'aria-pressed': String(s[k] === v), class: s[k] === v ? 'on' : '', onclick: () => { set(k, v); for (const x of b.parentNode.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); } } }, t);
    return b;
  })));
  const fixes = app.state.corrections.length;
  const fileIn = h('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, 'aria-label': 'Backup file' });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0]; fileIn.value = '';
    if (f) bringBack(await f.text());
  });
  return h('div.screen', h('header.head', h('button.round', { 'aria-label': 'Back to profile', onclick: () => app.go('profile') }, icon('back')), h('h1', 'Settings')),
    h('section.panel', h('h2', 'Learning'),
      choice('goal', 'Daily goal', G.GOALS.map((g) => [g.xp, `${g.xp} XP`])),
      toggle('rom', 'Show pronunciation', 'The sound of each word in our alphabet'),
      toggle('hearts', 'Use hearts', 'Turn off to make mistakes for free')),
    h('section.panel', h('h2', 'Sound'),
      soundStatus(),
      choice('voice', 'Voice', [['mix', 'Both'], ['f', 'Woman'], ['m', 'Man']]),
      toggle('autoplay', 'Play words automatically'),
      toggle('sfx', 'Sound effects')),
    h('section.panel', h('h2', 'Look'),
      choice('theme', 'Colors', [['auto', 'Like iPhone'], ['light', 'Light'], ['dark', 'Dark']]),
      choice('font', 'Lao letters', [['looped', 'With loops'], ['modern', 'Modern']]),
      h('p.font-demo', { lang: 'lo' }, 'ສະບາຍດີ')),
    h('section.panel', h('h2', 'Your fixes'),
      h('p', fixes ? `${plural(fixes, 'fix', 'fixes')} saved on this phone.` : 'When something looks wrong, open the word and tap "Suggest a fix". It is used straight away and listed here.'),
      fixes > 0 && h('button.btn.soft', { onclick: () => fixesSheet() }, 'See and export')),
    h('section.panel', h('h2', 'Backup'),
      h('p', 'Your progress lives only on this phone. Save a copy now and then.'),
      h('div.btn-row', h('button.btn.soft', { onclick: async () => { const r = await giveFile(`lao-learn-backup-${G.dayKey(app.now())}.json`, backupText(), 'application/json'); if (r !== 'cancelled') toast('Backup ready'); } }, 'Save backup'),
        h('button.btn.soft', { onclick: () => fileIn.click() }, 'Open backup')),
      fileIn,
      h('button.linkish', { onclick: pasteSheet }, 'Copy or paste a backup as text')),
    h('section.panel', h('h2', 'About'),
      h('p', 'Lao Learn teaches everyday Vientiane Lao. It works offline and sends nothing anywhere.'),
      h('p', `${app.course.words.size} words, of which ${[...app.course.words.values()].filter((w) => w.status === 'unverified').length} are marked unverified. The example sentences have not been checked by a Lao speaker yet.`),
      h('button.linkish', { onclick: creditsSheet }, 'Sources and licenses'),
      h('button.linkish.danger', { onclick: async () => {
        if (await ask({ title: 'Erase all progress?', body: 'XP, streak, badges and review history will be gone. Your fixes to the Lao stay. Save a backup first if you might want them back.', yes: 'Erase everything', no: 'Keep my progress', danger: true, art: art('sad', 'mid') })) { resetState(); toast('Progress erased'); app.go('learn'); }
      } }, 'Erase all progress')));
}

async function bringBack(text) {
  let info;
  try { info = JSON.parse(text).state; if (!info) throw 0; } catch { toast('That is not a Lao Learn backup.'); return; }
  if (!await ask({ title: 'Replace your progress?', body: `The backup has ${plural(info.xp || 0, 'XP', 'XP')} and ${plural(Object.keys(info.done || {}).length, 'finished stop')}. What is on this phone now will be replaced.`, yes: 'Use the backup', no: 'Cancel', art: art('happy', 'mid') })) return;
  try { restore(text); } catch (e) { toast(e.message); return; }
  toast('Backup restored');
  await app.reloadCourse();
  app.applySettings();
  app.go('profile');
}
function pasteSheet() {
  const box = h('textarea', { rows: 5, 'aria-label': 'Backup text', placeholder: 'Paste a backup here', spellcheck: 'false' });
  const s = sheet(h('div.ask.left', h('h2', 'Backup as text'),
    h('button.btn.soft', { onclick: async () => { try { await navigator.clipboard.writeText(backupText()); toast('Copied. Paste it somewhere safe, like Notes.'); } catch { box.value = backupText(); box.select(); toast('Select all and copy the text.'); } } }, 'Copy my backup'),
    box, h('button.btn', { onclick: () => { const t = box.value.trim(); s.close(); bringBack(t); } }, 'Restore from this text')), { label: 'Backup as text' });
}

function soundStatus() {
  const box = h('div.sound-status'); const a = app.audio;
  if (!a.any) {
    box.append(h('p', h('b', 'No sound clips yet.'), ' Listening and speaking exercises stay off until you run the audio script on your PC (see MORNING.md). They turn on by themselves after that.'));
    return box;
  }
  const n = Object.keys(a.map.lo).length;
  const line = h('p', { role: 'status' }, 'Checking what is saved on this phone.');
  const bar = h('div.bar-fill'); const m = h('div.meter', bar);
  const show = (ok, total) => { bar.style.width = `${total ? (ok / total) * 100 : 0}%`; line.textContent = ok >= total ? `All ${n.toLocaleString('en')} Lao recordings are saved for offline use.` : `${ok.toLocaleString('en')} of ${total.toLocaleString('en')} clips saved for offline use.`; };
  box.append(line, m);
  const total = a.files().length;
  a.stored().then((ok) => {
    show(ok, total);
    if (ok < total) box.append(h('button.btn.soft', { onclick: (e) => { e.currentTarget.disabled = true; a.storeAll(show); } }, 'Download the rest now'));
  });
  return box;
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
export function fixesCsv() {
  const rows = app.state.corrections.map((c) => [c.id, c.was?.lo, c.was?.rom, c.was?.en, c.lo !== c.was?.lo ? c.lo : '', c.rom && c.rom !== c.was?.rom ? c.rom : '', c.en !== c.was?.en ? c.en : '', c.note]);
  return `\uFEFF${[['id', 'lao', 'pronunciation', 'english', 'new_lao', 'new_pronunciation', 'new_english', 'note'], ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
function fixesSheet() {
  const list = h('ul.fix-list', app.state.corrections.map((c) => h('li', h('div', h('b', { lang: 'lo' }, c.lo.replace(/ /g, '')), ' ', c.en, c.note && h('small', c.note)),
    h('button.linkish.danger', { onclick: async () => { app.state.corrections = app.state.corrections.filter((x) => x.id !== c.id); save(); await app.reloadCourse(); s.close(); toast('Fix removed'); app.refresh(); } }, 'Undo'))));
  const s = sheet(h('div.ask.left', h('h2', 'Your fixes'), h('p', 'Export the list, then run the correction tool on your PC to build them into the app for good.'), list,
    h('button.btn', { onclick: () => giveFile('corrections.csv', fixesCsv(), 'text/csv') }, 'Export corrections.csv')), { label: 'Your fixes' });
}
function creditsSheet() {
  const full = h('button.linkish', { onclick: async () => { full.replaceWith(h('pre.licenses', { tabindex: '0' }, await (await fetch('./licenses.txt')).text())); } }, 'Read the full license texts');
  sheet(h('div.ask.left', h('h2', 'Sources and licenses'),
    h('p', 'Words were checked against English Wiktionary (CC BY-SA 4.0), the Lao-English dictionary published by the Lao government (through LaoNLP, MIT), Unicode CLDR (Unicode License) and the Lao translation of Android (Apache 2.0).'),
    h('p', 'Pictures: Fluent Emoji by Microsoft (MIT).'),
    h('p', 'Letters: Noto Sans Lao Looped and Noto Sans Lao (Google), Baloo 2 (Ek Type), Andika (SIL). All under the SIL Open Font License.'),
    h('p', 'Xang the elephant, the river and the woven borders were drawn for this app.'),
    full), { label: 'Sources and licenses' });
}


// Starts the app and moves between screens.
import { h, $, icon, sheet, closeSheet, toast, loadPics } from './dom.js';
import { app, loadState, save } from './store.js';
import { loadCourse } from './course.js';
import { AudioBox } from './audio.js';
import { Offline } from './offline.js';
import { noticeBar, noticeInline, canInstall, installGuide, installSheet } from './phone.js';
import { learnScreen } from './learn.js';
import { reviewScreen, alphabetScreen, tonesScreen, wordsScreen, profileScreen, settingsScreen } from './screens.js';
import { driveScreen } from './drive.js';
import { startLesson, startPractice, startSkip, startTones, startLetters, startSpeaking, offerInterrupted } from './sessions.js';
import { solution } from './engine.js';
import { art } from './player.js';
import * as G from './game.js';

const SCREENS = { learn: learnScreen, review: reviewScreen, alphabet: alphabetScreen, tones: tonesScreen, words: wordsScreen, profile: profileScreen, settings: settingsScreen, drive: driveScreen };
const TABS = [['learn', 'Learn', () => icon('river')], ['review', 'Review', () => icon('cards')], ['alphabet', 'Alphabet', () => h('span.tab-glyph', { lang: 'lo' }, 'ກ')], ['words', 'Words', () => icon('book')], ['profile', 'You', () => icon('head')]];
const PARENT = { tones: 'alphabet', settings: 'profile', drive: 'review' };

const query = new URLSearchParams(location.search);

let root; let tabs; let where = null;
const scrolls = {};

function route() {
  const [name, part] = location.hash.replace(/^#\/?/, '').split('/');
  return SCREENS[name] ? { name, part } : { name: 'learn' };
}
function render(keep = false) {
  const r = route(); const id = `${r.name}/${r.part || ''}`;
  if (where && !keep) scrolls[where] = scrollY;
  const y = keep ? scrollY : 0;
  root.replaceChildren(SCREENS[r.name](r.part));
  document.body.dataset.screen = r.name;
  const tab = PARENT[r.name] || r.name;
  for (const b of tabs.children) { const on = b.dataset.tab === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  const due = G.dueWords(app.state, app.now()).filter((w) => app.course.words.has(w)).length;
  $('[data-tab=review] .pip', tabs).hidden = !due;
  document.title = `${{ learn: 'Learn', review: 'Review', alphabet: 'Alphabet', tones: 'Tones', words: 'Words', profile: 'You', settings: 'Settings', drive: 'Drive mode' }[r.name]} | Lao Learn`;
  if (keep) scrollTo(0, y); else if (r.name === 'learn') toCurrent(); else scrollTo(0, 0);
  where = id;
}
function toCurrent() {
  const el = $('.is-here', root);
  if (!el) { scrollTo(0, 0); return; }
  const top = el.getBoundingClientRect().top + scrollY;
  // show the whole unit title when it fits on screen together with the current stop
  const title = el.closest('.unit-block').getBoundingClientRect().top + scrollY - $('.statbar', root).offsetHeight - 10;
  scrollTo(0, top - title < innerHeight * 0.7 ? Math.max(0, title) : top - innerHeight * 0.45);
}
app.go = (to) => { closeSheet(); const next = `#/${to}`; if (location.hash === next) render(); else location.hash = next; };
app.refresh = () => {
  const moved = route().name === 'learn' && G.currentLesson(app.state, app.course.order) !== app.lastLearn;
  render(!moved);
};
app.practice = () => startPractice();
app.onSaveError = () => toast('This browser is not letting the app save. Turn off private browsing.');

app.applySettings = () => {
  const s = app.state.settings; const el = document.documentElement;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  el.dataset.theme = dark ? 'dark' : 'light';
  el.dataset.font = s.font;
  el.classList.toggle('no-rom', !s.rom);
  $('meta[name=theme-color]').content = dark ? '#101b3a' : '#fff7e6';
};

app.reloadCourse = async () => {
  const c = await loadCourse('./content/');
  // example words from the alphabet and tones sections that no unit teaches
  c.extra = new Map();
  const addExtra = (w) => { if (w?.lo && !c.byLao.has(w.lo) && !c.extra.has(w.lo)) c.extra.set(w.lo, w); };
  for (const s of c.tones.sets) s.words.forEach(addExtra);
  for (const k of ['consonants', 'vowels', 'clusters', 'marks']) for (const x of c.alphabet[k]) { addExtra(x.word); addExtra(x.closedWord); addExtra(x.example); }
  c.alphabet.reading.forEach(addExtra);
  c.applyCorrections(app.state.corrections);
  app.course = c;
};

function welcome() {
  const s = app.state.settings;
  const install = canInstall();
  const box = h('div.welcome');
  const goalStep = () => {
    const opts = h('div.goals', { role: 'radiogroup', 'aria-label': 'Daily goal' }, G.GOALS.map((g) => h('button.goal', { role: 'radio', 'aria-checked': String(g.xp === s.goal), class: g.xp === s.goal ? 'on' : '', onclick: (e) => {
      s.goal = g.xp; for (const b of opts.children) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    } }, h('b', g.name), h('span', g.about), h('em', `${g.xp} XP`))));
    box.replaceChildren(art('happy', 'huge'), h('h1', 'How much a day?'), h('p', 'You can change this any time.'), opts,
      h('div.welcome-foot', h('button.btn', { onclick: () => {
        app.state.onboarded = true; save(); box.classList.add('out'); setTimeout(() => box.remove(), 250); startLesson('1-1');
      } }, 'Start lesson 1'), h('button.btn.quiet', { onclick: () => { app.state.onboarded = true; save(); box.remove(); render(); } }, 'Look around first')));
  };
  box.append(...[art('cheer', 'huge'), h('h1', { html: '<span lang="lo" class="lo">ສະບາຍດີ!</span>' }), h('p.rom.always', 'sa-bǎai-dǐi'),
    h('p', "That's hello in Lao. I'm Xang, and I'll help you speak everyday Lao, a few minutes at a time."),
    install && h('h2', 'Put me on your Home Screen first'), install && installGuide(), install && h('p.hint', 'Progress made here in Safari does not move over by itself.'),
    noticeInline(),
    h('div.welcome-foot', h('button.btn', { class: install ? 'quiet' : '', onclick: goalStep }, install ? 'Carry on in Safari' : "Let's go"))].filter(Boolean));
  document.body.append(box);
}

async function boot() {
  loadState();
  app.applySettings();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', app.applySettings);
  app.audio = new AudioBox();
  app.offline = new Offline();
  // the pictures too, but a slow connection may not hold up the first screen
  await Promise.all([app.reloadCourse(), app.audio.load(), Promise.race([loadPics(), new Promise((r) => setTimeout(r, 300))])]);
  root = $('#screen');
  tabs = $('#tabs');
  for (const [id, label, ic] of TABS) tabs.append(h('button.tab', { 'data-tab': id, onclick: () => app.go(id) }, ic(), h('span', label), id === 'review' && h('i.pip', { hidden: true })));
  const change = G.settleStreak(app.state, app.now());
  save();
  addEventListener('hashchange', () => { closeSheet(); render(); });
  render();
  $('#splash')?.remove();
  document.body.classList.add('up');
  if (!app.state.onboarded) welcome();
  else {
    if (app.offline.justUpdated()) toast('Updated. Your progress is safe.');
    if (change) streakNews(change, offerInterrupted);
    else if (!offerInterrupted() && canInstall()) installSheet();
  }

  // coming back to the app after a while: new day, new hearts
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const c = G.settleStreak(app.state, app.now()); G.settleHearts(app.state, app.now()); save();
    if (!app.session) { render(true); if (c) streakNews(c); }
  });
  setInterval(() => { if (!app.session && route().name === 'learn' && app.state.hearts.n < G.MAX_HEARTS) { const n = app.state.hearts.n; G.settleHearts(app.state, app.now()); if (n !== app.state.hearts.n) { save(); render(true); } } }, 20000);

  if (query.has('nosw')) app.offline.phase = 'off';
  noticeBar();
  app.offline.start();
}
function streakNews(c, onclose) {
  const okay = h('button.btn', { onclick: () => s.close() }, 'Okay');
  const s = c.type === 'frozen' ? sheet(h('div.ask', art('happy', 'mid'), icon('snow', 'blue big'), h('h2', 'Your streak is safe'), h('p', `${c.days === 1 ? 'A streak freeze covered the day' : `${c.days} streak freezes covered the ${c.days} days`} you missed. You are still on ${app.state.streak.count}.`), okay), { label: 'Streak freeze used', onclose })
    : sheet(h('div.ask', art('sad', 'mid'), h('h2', 'Your streak ended'), h('p', `You made it to ${c.days} days. Everything you learned is still here, so today can be day one.`), okay), { label: 'Streak ended', onclose });
}

if (query.has('test')) {
  // used by the automated tests only
  window.__lao = { app, G, solution: () => solution(app.course, app.session.ex), startLesson, startPractice, startSkip, startTones, startLetters, startSpeaking, save };
  if (query.has('at')) { const shift = Number(query.get('at')) - Date.now(); app.now = () => Date.now() + shift; }
}
boot().catch((e) => {
  console.error(e);
  window.laoFail?.();
});


// The Learn screen: units along a river, one stop per lesson.
import { h, icon, pic, stupa, svg, sheet } from './dom.js';
import { app } from './store.js';
import { art, tipCards } from './player.js';
import { startLesson, startSkip, startPractice, carryOn, doneSoFar, PASS } from './sessions.js';
import { saved } from './saved.js';

import * as G from './game.js';

// Things you might see on the bank, two per unit.
// pics: palm-tree lotus water-buffalo houses hindu-temple canoe sheaf-of-rice duck butterfly sailboat hibiscus rooster fishing-pole mango coconut peacock deciduous-tree person-rowing-boat herb tropical-fish
const BANK = [['palm-tree', 'lotus'], ['houses', 'butterfly'], ['rooster', 'palm-tree'], ['sailboat', 'coconut'], ['mango', 'sheaf-of-rice'], ['fishing-pole', 'herb'],
  ['lotus', 'palm-tree'], ['duck', 'hibiscus'], ['water-buffalo', 'houses'], ['canoe', 'deciduous-tree'], ['peacock', 'hibiscus'], ['hindu-temple', 'lotus']];

const STEP = 112; // height of one stop
const SWAY = [0, 0.78, 1, 0.35, -0.6, -0.9]; // how far each stop sits from the middle

export function learnScreen() {
  const { course, state } = app;
  const now = app.lastLearn = G.currentLesson(state, course.order);
  const wrap = h('div.path');
  course.units.forEach((u, i) => wrap.append(unitBlock(u, i, now)));
  wrap.append(h('div.sea', art(now ? 'sleep' : 'cheer', 'mid'),
    h('h2', now ? 'The river ends here, for now' : 'You reached the end of the river'),
    h('p', now ? `${course.order.length - course.order.filter((id) => state.done[id]).length} stops to go.` : 'Every unit is done. Review keeps your words strong.')));
  return h('div.screen.learn', statBar(), wrap);
}

export function statBar() {
  const { state } = app; const t = app.now();
  G.settleHearts(state, t);
  const goal = state.settings.goal; const today = G.todayXp(state, t);
  const part = Math.min(1, today / goal);
  const ring = svg(`<svg class="ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" fill="none" stroke="var(--line)" stroke-width="5"/><circle cx="14" cy="14" r="11" fill="none" stroke="var(--gold)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${part * 69.1} 70" transform="rotate(-90 14 14)" ${part ? '' : 'opacity="0"'}/></svg>`);
  const active = state.streak.last === G.dayKey(t);
  return h('div.statbar',
    h('button.stat-b', { class: active ? 'lit' : 'dim', 'aria-label': `Streak: ${state.streak.count} days`, onclick: streakSheet }, icon('flame'), h('b', state.streak.count)),
    h('button.stat-b', { 'aria-label': `Today: ${today} of ${goal} XP`, onclick: goalSheet }, ring, h('b', `${today}`), h('small', `/ ${goal} XP`)),
    state.settings.hearts
      ? h('button.stat-b.hearts', { 'aria-label': `${state.hearts.n} hearts`, onclick: heartSheet }, icon('heart'), h('b', state.hearts.n))
      : h('button.stat-b.hearts', { 'aria-label': 'Hearts are off', onclick: heartSheet }, icon('heart'), h('b', '∞')));
}

function unitBlock(u, index, now) {
  const { course, state } = app;
  const ids = u.lessonIds;
  const open = G.isOpen(state, course.order, ids[0]);
  const done = ids.filter((id) => state.done[id]).length;
  const banner = h('header.unit', { class: `c-${u.color} ${open ? '' : 'shut'}` },
    h('div.unit-in',
      pic(u.icon, 'unit-pic'),
      h('div.unit-text', h('p.unit-no', `Unit ${u.id}`), h('h2', u.title), h('p.unit-blurb', u.blurb))),
    h('div.unit-foot',
      h('button.unit-b', { onclick: () => tipSheet(u) }, icon('bulb'), 'Grammar tip'),
      open ? h('span.unit-count', `${done} of ${ids.length} done`)
        : h('button.unit-b', { onclick: () => startSkip(u.id) }, icon('skipf'), 'Skip to here')),
    h('div.sinh', { 'aria-hidden': 'true' }));

  const n = ids.length;
  const dir = index % 2 ? -1 : 1;
  const H = n * STEP + 24;
  const W = 390; const amp = 74;
  const pts = ids.map((id, i) => [W / 2 + SWAY[i] * amp * dir, i * STEP + STEP / 2 + 10]);
  const all = [[W / 2, -30], ...pts, [W / 2, H + 30]];
  let d = `M${all[0]}`;
  for (let i = 1; i < all.length; i++) {
    const [x0, y0] = all[i - 1]; const [x1, y1] = all[i]; const m = (y0 + y1) / 2;
    d += ` C${x0} ${m} ${x1} ${m} ${x1} ${y1}`;
  }
  const river = svg(`<svg class="river" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin slice" height="${H}" aria-hidden="true">
    <path d="${d}" class="r-bank"/><path d="${d}" class="r-water"/><path d="${d}" class="r-light"/><path d="${d}" class="r-flow"/></svg>`);
  const stops = h('ol.stops', { style: { height: `${H}px` } }, river);

  ids.forEach((id, i) => {
    const L = course.lessons.get(id);
    const isOpen = G.isOpen(state, course.order, id);
    const rec = state.done[id];
    const here = id === now;
    const right = pts[i][0] >= W / 2; // label goes on the roomier side
    const x = pts[i][0] - W / 2;
    const art1 = L.quiz ? stupa('stop-pic') : lessonPic(L);
    const status = rec ? (rec.skipped ? 'skipped' : 'done') : here ? 'start here' : isOpen ? 'open' : 'locked';
    const btn = h('button.stop', { class: `${rec ? 'done' : ''} ${here ? 'here' : ''} ${isOpen ? '' : 'locked'} ${L.quiz ? 'quiz' : ''}`, 'data-lesson': id, 'aria-label': `${L.quiz ? 'Quiz' : 'Lesson'}: ${L.title}, ${status}`, onclick: () => stopSheet(L, isOpen) },
      art1, rec && h('span.tick', icon('check')), !isOpen && h('span.tick.shut', icon('lock')));
    const label = h('span.stop-label', { class: right ? 'left' : 'right', 'aria-hidden': 'true' },
      h('b', L.quiz ? 'Unit quiz' : L.title), here && h('em', saved(sessionId(L)) ? 'Carry on' : state.done['1-1'] ? 'Up next' : 'Start here'));
    const li = h('li', { class: `stop-row ${here ? 'is-here' : ''}`, style: { top: `${pts[i][1]}px`, '--x': `${x}px` } }, btn, label);
    if (here) li.append(h('span.guide', { class: right ? 'right' : 'left', 'aria-hidden': 'true' }, art('happy')));
    stops.append(li);
  });
  // two things on the bank, on the side the labels leave free
  [[1, BANK[index][0]], [4, BANK[index][1]]].forEach(([i, name]) => {
    if (ids[i] === now) return;
    const right = pts[i][0] >= W / 2;
    stops.append(h('span.bank-pic', { class: right ? 'right' : 'left', style: { top: `${pts[i][1] + 8}px` }, 'aria-hidden': 'true' }, pic(name)));
  });
  return h('section.unit-block', { id: `unit-${u.id}`, 'aria-label': `Unit ${u.id}: ${u.title}` }, banner, stops);
}

function lessonPic(L) {
  const words = L.words.map((id) => app.course.words.get(id));
  const w = words.find((x) => x.pic && !x.picHint) || words.find((x) => x.pic);
  return pic(w?.pic || 'speech-balloon', 'stop-pic');
}

const sessionId = (L) => `${L.quiz ? 'quiz' : 'lesson'}:${L.id}`;

function stopSheet(L, isOpen) {
  const { state, course } = app;
  if (!isOpen) {
    const u = course.unit(L.unit);
    const first = u.lessonIds[0] === L.id || !G.isOpen(state, course.order, u.lessonIds[0]);
    const s = sheet(h('div.ask', art('sleep', 'mid'), h('h2', 'Locked for now'), h('p', 'Finish the stop before this one to open it.'),
      first && L.unit > 1 && h('button.btn', { onclick: () => { s.close(); startSkip(L.unit); } }, `Take the test to skip to unit ${L.unit}`),
      h('button.btn.quiet', { onclick: () => s.close() }, 'Okay')), { label: 'Locked' });
    return;
  }
  const rec = state.done[L.id];
  const half = saved(sessionId(L));
  const words = L.quiz ? [] : L.words.map((id) => course.words.get(id));
  const s = sheet(h('div.ask.lesson-card',
    L.quiz ? stupa('ask-pic') : lessonPic(L),
    h('h2', L.title),
    L.quiz ? h('p', `${PASS.quiz.count} questions. You can miss ${PASS.quiz.wrong}.`)
      : h('p', `${words.length} new words: ${words.map((w) => w.en.replace(/ \(.*?\)/g, '')).join(', ')}`),
    rec && !rec.skipped && h('p.hint', `Best so far: ${Math.round(rec.best * 100)}% right first time`),
    half && h('p.hint', `Your place is saved: ${doneSoFar(half)}.`),
    half && h('button.btn', { onclick: () => { s.close(); carryOn(sessionId(L)); } }, 'Carry on'),
    h('button.btn', { class: half ? 'quiet' : '', onclick: () => { s.close(); startLesson(L.id); } }, half ? 'Start over' : L.quiz ? (rec ? 'Take the quiz again' : 'Go to the quiz') : rec ? 'Do it again' : 'Start lesson')), { label: L.title });
}

export function tipSheet(u) {
  sheet(h('div', h('h2.sheet-title', `Grammar tip: ${u.title}`), tipCards(u)), { label: `Grammar tip for ${u.title}` });
}

export function goalSheet() {
  const { state } = app; const t = G.todayXp(state, app.now());
  sheet(h('div.ask', art(t >= state.settings.goal ? 'cheer' : 'happy', 'mid'), h('h2', t >= state.settings.goal ? "Today's goal is met" : `${state.settings.goal - t} XP to go today`),
    h('p', 'Lessons give 10 to 15 XP, practices 8 to 10, a unit quiz 25. You can change the goal in Settings.')), { label: 'Daily goal' });
}
export function streakSheet() {
  const { state } = app; const k = state.streak;
  sheet(h('div.ask', art(k.count ? 'happy' : 'sleep', 'mid'), h('h2', k.count ? `${k.count} ${k.count === 1 ? 'day' : 'days in a row'}` : 'No streak yet'),
    week(),
    h('p', k.last === G.dayKey(app.now()) ? 'Today counts already.' : 'Finish one lesson or practice today to keep it going.'),
    h('p.freeze-line', icon('snow', 'blue'), `${k.freezes} streak ${k.freezes === 1 ? 'freeze' : 'freezes'} ready. Each covers one missed day.`)), { label: 'Streak' });
}
export function heartSheet() {
  const { state } = app;
  if (!state.settings.hearts) { sheet(h('div.ask', art('happy', 'mid'), h('h2', 'Hearts are off'), h('p', 'Make as many mistakes as you like. You can turn hearts back on in Settings.')), { label: 'Hearts' }); return; }
  const full = state.hearts.n >= G.MAX_HEARTS;
  const mins = Math.ceil(G.nextHeartIn(state, app.now()) / 60000);
  const s = sheet(h('div.ask', art(full ? 'happy' : 'sad', 'mid'),
    h('div.heart-row', { 'aria-hidden': 'true' }, Array.from({ length: G.MAX_HEARTS }, (_, i) => icon('heart', i < state.hearts.n ? 'on' : 'off'))),
    h('h2', full ? 'Your hearts are full' : `${state.hearts.n} of ${G.MAX_HEARTS} hearts`),
    h('p', full ? 'A wrong answer in a lesson costs one. Practice is always free.' : `The next one arrives in ${mins} ${mins === 1 ? 'minute' : 'minutes'}. A practice brings one back right now.`),
    !full && h('button.btn', { onclick: () => { s.close(); startPractice(); } }, 'Practice for a heart')), { label: 'Hearts' });
}

/** The last seven days, each a small ring that fills towards the goal. */
export function week() {
  const { state } = app; const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(app.now()); d.setHours(12); d.setDate(d.getDate() - i);
    const key = G.dayKey(d.getTime()); const xp = state.days[key]?.xp || 0;
    const frozen = state.streak.frozen.includes(key);
    const part = Math.min(1, xp / state.settings.goal);
    const name = d.toLocaleDateString('en-US', { weekday: 'short' });
    out.push(h('div.day', { class: `${i === 0 ? 'today' : ''} ${part >= 1 ? 'full' : ''}`, 'aria-label': `${name}: ${frozen ? 'streak freeze used' : `${xp} XP`}`, role: 'img' },
      svg(`<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="14.500" fill="none" stroke="var(--line)" stroke-width="5"/>${part ? `<circle cx="18" cy="18" r="14.500" fill="none" stroke="var(--gold)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${part * 91.1} 92" transform="rotate(-90 18 18)"/>` : ''}</svg>`),
      frozen ? icon('snow', 'blue') : xp > 0 ? h('b', xp) : h('b.none', ''), h('small', name)));
  }
  return h('div.week', out);
}


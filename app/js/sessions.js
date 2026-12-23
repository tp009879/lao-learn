// Starts each kind of session and shows what happened at the end.
import { h, icon, pic, sheet, toast, reduced } from './dom.js';
import { app, save, checkBadges } from './store.js';
import { Session, art } from './player.js';
import { Generator } from './engine.js';
import { saved, forget, interrupted, setAside } from './saved.js';
import { openWord } from './lao.js';
import { lessonNo } from './course.js';
import { sfx } from './sfx.js';
import * as G from './game.js';

const gen = () => new Generator(app.course, { audio: (lo) => app.audio.has(lo) });
const furthest = () => {
  const done = app.course.order.filter((id) => app.state.done[id]);
  return done.at(-1) || '1-1';
};

export const PASS = { quiz: { count: 15, wrong: 3 }, skip: { count: 20, wrong: 4 } };

/**
 * Every kind of session: what it is called, and what happens at the end. Kept apart from the
 * questions, so a session that was cut off can be put together again from its saved copy.
 */
const KINDS = {
  lesson(id) {
    const { course, state } = app;
    const L = course.lessons.get(id);
    return {
      id: `lesson:${id}`, mode: 'lesson', title: L.title, fresh: new Set(L.words),
      onfinish: (r, ses) => {
        const first = G.finishLesson(state, id, r.accuracy, app.now());
        const xp = 10 + (r.wrong === 0 ? 5 : r.accuracy >= 0.8 ? 2 : 0);
        if (r.wrong === 0) state.counts.perfect++;
        for (const w of L.words) if (!r.words.has(w)) r.words.set(w, true);
        endScreen(ses, r, { xp, title: r.wrong === 0 ? 'Not one mistake!' : first ? 'Lesson complete' : 'Practiced again', sub: L.title, words: L.words });
      },
    };
  },
  quiz(id) {
    const L = app.course.lessons.get(id); const u = app.course.unit(L.unit);
    return {
      id: `quiz:${id}`, mode: 'test', title: L.title, maxWrong: PASS.quiz.wrong,
      onfinish: (r, ses) => {
        if (r.failed) { failScreen(ses, r, 'Almost there', `You can miss up to ${PASS.quiz.wrong}. Practice the tricky words, then try the quiz again.`); return; }
        const first = G.finishLesson(app.state, L.id, r.accuracy, app.now());
        const last = L.unit === app.course.units.length;
        endScreen(ses, r, { xp: first ? 25 : 12, title: last && first ? 'You finished the river!' : `${u.title}: passed`, sub: last ? 'All 12 units are done. Keep them fresh in Review.' : `Unit ${L.unit + 1} is open.`, big: true });
      },
    };
  },
  skip(unitId) {
    return {
      id: `skip:${unitId}`, mode: 'test', title: `Skip to ${app.course.unit(unitId).title}`, maxWrong: PASS.skip.wrong,
      onfinish: (r, ses) => {
        if (r.failed) { failScreen(ses, r, 'Not yet', 'Nothing was lost. The lessons before this will get you there.'); return; }
        G.skipTo(app.state, app.course, unitId, app.now());
        endScreen(ses, r, { xp: 25, title: `Welcome to unit ${unitId}`, sub: 'The words you skipped will show up in Review over the next two weeks.', big: true });
      },
    };
  },
  practice(ids, title) {
    return {
      id: `practice:${title}`, title,
      onfinish: (r, ses) => {
        app.state.counts.practice++;
        const heart = app.state.settings.hearts && G.gainHeart(app.state, app.now());
        endScreen(ses, r, { xp: 10, title: 'Practice done', sub: heart ? 'You got a heart back.' : 'Those words will stick a little longer.', heart, words: ids });
      },
    };
  },
  tones(setIds) {
    return {
      id: `tones:${setIds?.join() || 'all'}`, title: 'Tones',
      onfinish: (r, ses) => { app.state.counts.tones++; endScreen(ses, r, { xp: 8, title: 'Tones done', sub: 'Little and often works best with tones.' }); },
    };
  },
  letters(kind) {
    return {
      id: `letters:${kind}`, title: 'Letters',
      onfinish: (r, ses) => {
        for (const e of ses.list) if (!ses.missed.has(e.lo)) app.state.letters[e.lo] = (app.state.letters[e.lo] || 0) + 1;
        endScreen(ses, r, { xp: 8, ...{
          consonants: { title: 'Letters done', sub: 'Each letter you get right earns a dot on the chart.' },
          vowels: { title: 'Vowels done', sub: 'Each vowel you get right earns a dot on the chart.' },
          reading: { title: 'You can read that', sub: 'Reading gets easier a few words at a time.' },
        }[kind] });
      },
    };
  },
  speaking: () => ({ id: 'speaking', title: 'Speaking', onfinish: (r, ses) => endScreen(ses, r, { xp: 10, title: 'You said it out loud', sub: 'That is the part most people skip.' }) }),
};
const make = (kind, args, list) => new Session({ ...KINDS[kind](...args), kind, args, list });

// ---------- carrying on ----------
const tooTired = (kind) => { G.settleHearts(app.state, app.now()); return kind === 'lesson' && app.state.settings.hearts && app.state.hearts.n <= 0; };
export const doneSoFar = (o) => `${Math.min(o.solved, o.total)} of ${o.total} done`;
export function carryOn(id) {
  const o = saved(id);
  if (!o) return;
  if (tooTired(o.kind)) { noHearts(); return; }
  make(o.kind, o.args, o.list).continue(o).open();
}
/** Ask whether to carry on. Without a saved copy, just start. */
function orCarryOn(id, start) {
  const o = saved(id);
  if (!o) { start(); return; }
  const sh = sheet(h('div.ask', art('happy', 'mid'), h('h2', 'Carry on where you stopped?'), h('p', h('b', o.title)), h('p', `${doneSoFar(o)}.`),
    h('button.btn', { onclick: () => { sh.close(); carryOn(id); } }, 'Carry on'),
    h('button.btn.quiet', { onclick: () => { sh.close(); forget(id); start(); } }, 'Start over')), { label: 'Carry on where you stopped?' });
}
/** When the app opens again after it was closed in the middle of something. */
export function offerInterrupted() {
  const id = interrupted();
  if (!id) return false;
  const o = saved(id);
  const sh = sheet(h('div.ask', art('happy', 'mid'), h('h2', 'Carry on where you stopped?'), h('p', h('b', o.title)), h('p', `${doneSoFar(o)}. Your answers are saved.`),
    h('button.btn', { onclick: () => { sh.close(true); carryOn(id); } }, 'Carry on'),
    h('button.btn.quiet', { onclick: () => sh.close() }, 'Not now')), { label: 'Carry on where you stopped?', onclose: () => setAside(id) });
  return true;
}

// ---------- starting ----------
export function startLesson(id) {
  const { course, state } = app;
  const L = course.lessons.get(id);
  if (L.quiz) { startQuiz(L); return; }
  if (tooTired('lesson')) { noHearts(); return; }
  const due = G.dueWords(state, app.now());
  const s = make('lesson', [id], gen().lesson(id, { reviewIds: due.slice(0, 6) }));
  s.tip = lessonNo(id) === 1 && !state.done[id] ? course.unit(L.unit) : null;
  s.open();
}

function startQuiz(L) {
  const s = make('quiz', [L.id], gen().quiz([L.unit], PASS.quiz.count));
  introTest(s, app.course.unit(L.unit).title, `${PASS.quiz.count} questions from this unit. You can miss ${PASS.quiz.wrong}. Hearts are safe here.`, 'Start the quiz');
}

export function startSkip(unitId) {
  orCarryOn(`skip:${unitId}`, () => {
    const ids = app.course.units.filter((x) => x.id < unitId).map((x) => x.id);
    const s = make('skip', [unitId], gen().quiz(ids, PASS.skip.count));
    introTest(s, `${s.title}?`, `${PASS.skip.count} questions about everything before unit ${unitId}. You can miss ${PASS.skip.wrong}. If you pass, unit ${unitId} opens.`, 'Take the test');
  });
}
function introTest(session, title, body, yes) {
  const sh = sheet(h('div.ask', art('happy', 'mid'), h('h2', title), h('p', body),
    h('button.btn', { onclick: () => { sh.close(); session.open(); } }, yes),
    h('button.btn.quiet', { onclick: () => sh.close() }, 'Not now')), { label: title });
}

/** Words to practice: what is due, then what was missed, then the newest. */
export function practiceWords(n = 10) {
  const s = app.state; const now = app.now();
  const due = G.dueWords(s, now);
  const rest = Object.entries(s.srs).filter(([id]) => !due.includes(id))
    .sort((a, b) => a[1].box - b[1].box || b[1].miss - a[1].miss).map(([id]) => id);
  const ids = [...due, ...rest].filter((id) => app.course.words.has(id));
  return ids.length >= 3 ? ids.slice(0, n) : app.course.lessons.get('1-1').words.slice();
}

export function startPractice(ids = practiceWords(), title = 'Practice') {
  // words can come from lessons ahead of the path if a lesson was left half way
  orCarryOn(`practice:${title}`, () => make('practice', [ids, title], gen().practice(ids, furthest(), Math.max(8, Math.min(14, ids.length + 4)))).open());
}
export function startTones(setIds = null) {
  orCarryOn(`tones:${setIds?.join() || 'all'}`, () => make('tones', [setIds], gen().tonePractice(10, setIds)).open());
}
export function startLetters(kind, items) {
  orCarryOn(`letters:${kind}`, () => make('letters', [kind], gen().alphabetPractice(kind, items, app.course.alphabet[kind], 10)).open());
}
export function startSpeaking() {
  orCarryOn('speaking', () => {
    const g = gen();
    const pool = app.course.sentencesBy(furthest()).filter((x) => app.audio.has(x.lo));
    const list = pool.sort(() => Math.random() - 0.5).slice(0, 8).map((x) => g.speak(x, true)).filter(Boolean);
    if (!list.length) { toast('There are no clips to speak along with yet.'); return; }
    make('speaking', [], list).open();
  });
}

export function noHearts() {
  const mins = Math.ceil(G.nextHeartIn(app.state, app.now()) / 60000);
  const sh = sheet(h('div.ask', art('sad', 'mid'), h('h2', 'No hearts left'),
    h('p', `The next one arrives in ${mins} ${mins === 1 ? 'minute' : 'minutes'}. A practice brings one back right now.`),
    h('button.btn', { onclick: () => { sh.close(); startPractice(); } }, 'Practice for a heart'),
    h('button.btn.quiet', { onclick: () => sh.close() }, 'Wait')), { label: 'No hearts left' });
}

// ---------- the end of a session ----------
function endScreen(ses, r, { xp, title, sub, words = [], heart = false, big = false }) {
  const { state } = app; const now = app.now();
  for (const [id, ok] of r.words) if (app.course.words.has(id)) G.remember(state, id, ok, now);
  state.counts.speak += r.spoke;
  const gain = G.addXp(state, xp, now);
  const badges = checkBadges();
  save();
  sfx(badges.length ? 'badge' : 'done');
  if (badges.length) setTimeout(() => sfx('done'), 500);
  const rows = [
    h('div.stat', icon('bolt', 'gold'), h('b', `+${xp}`), h('span', 'XP')),
    r.total > 0 && h('div.stat', icon('check', 'jade'), h('b', `${Math.round(r.accuracy * 100)}%`), h('span', 'right first time')),
    h('div.stat', icon('flame', 'coral'), h('b', state.streak.count), h('span', state.streak.count === 1 ? 'day' : 'days in a row')),
  ];
  const missed = [...r.words].filter(([, ok]) => !ok).map(([id]) => app.course.words.get(id)).filter(Boolean);
  const shown = missed.length ? missed : words.map((id) => app.course.words.get(id)).filter(Boolean).slice(0, 8);
  const goal = state.settings.goal; const today = G.todayXp(state, now);
  ses.body.append(h('div.end-card',
    h('div.end-art', art('cheer', 'huge')),
    h('h1', title), sub && h('p.end-sub', sub),
    h('div.stats', rows),
    h('div.goal-line', h('div.goal-text', h('span', today >= goal ? "Today's goal is met" : "Today's goal"), h('b', `${Math.min(today, 999)} / ${goal} XP`)),
      h('div.meter.gold', h('div.bar-fill', { style: { width: `${Math.min(100, (today / goal) * 100)}%` } }))),
    gain.levelUp && h('div.news', pic('party-popper'), h('div', h('b', `Level ${gain.levelUp.level}`), h('span', gain.levelUp.title))),
    gain.streak?.freeze && h('div.news', icon('snow', 'blue'), h('div', h('b', 'Streak freeze earned'), h('span', 'It covers one missed day.'))),
    badges.map((b) => h('div.news', pic(b.pic), h('div', h('b', `Badge: ${b.name}`), h('span', b.about)))),
    shown.length > 0 && h('div.end-words', h('h2', missed.length ? 'Coming back in Review' : 'Words in this session'),
      h('div.chips', shown.map((w) => h('button.chip', { onclick: () => openWord(w) }, h('span.lo', { lang: 'lo' }, w.lo), h('small', w.en)))))));
  ses.setFoot(ses.goButton('Continue', () => ses.close()));
  if (big || r.wrong === 0) confetti(ses.el);
}

function failScreen(ses, r, title, body) {
  sfx('fail');
  const { state } = app; const now = app.now();
  for (const [id, ok] of r.words) if (!ok && app.course.words.has(id)) G.remember(state, id, false, now);
  save();
  const missed = [...r.words].filter(([, ok]) => !ok).map(([id]) => id);
  ses.body.append(h('div.end-card', art('sad', 'huge'), h('h1', title), h('p.end-sub', body)));
  ses.setFoot(
    ses.goButton(missed.length ? 'Practice the tricky words' : 'Practice', () => { ses.close(); if (missed.length >= 3) startPractice(missed, 'Tricky words'); else startPractice(); }),
    h('button.btn.quiet', { onclick: () => ses.close() }, 'Back to the path'));
}

/** Falling woven diamonds, in the colors of the app. */
function confetti(root) {
  if (reduced()) return;
  const box = h('div.confetti', { 'aria-hidden': 'true' });
  const colors = ['#2A5BD7', '#F5B32E', '#FF6F59', '#7FB4F5', '#17936B'];
  for (let i = 0; i < 42; i++) {
    box.append(h('i', { style: { left: `${Math.random() * 100}%`, background: colors[i % colors.length], '--d': `${1.8 + Math.random() * 1.6}s`, '--w': `${Math.random() * 0.7}s`, '--x': `${(Math.random() - 0.5) * 120}px`, '--s': `${7 + Math.random() * 9}px` } }));
  }
  root.append(box);
  setTimeout(() => box.remove(), 4500);
}


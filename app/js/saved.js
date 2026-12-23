// Keeps a lesson that is under way, so closing the app or running out of battery loses nothing.
//
// It is saved after every answer, inside the same record as the rest of the progress. Finishing a lesson
// adds its points and removes the saved copy in one go, so points can never count twice.
import { app, save } from './store.js';

const MOST = 6; // how many unfinished ones to remember
const DAY = 86400000;
const PATH = ['lesson', 'quiz', 'skip']; // these wait as long as needed. A practice is for today only

/** The course texts the questions depend on. If one was changed in the meantime, the old questions no longer fit. */
function texts(queue) {
  const c = app.course; const parts = [];
  const add = (x) => { if (!x) throw new Error('no longer in the course'); parts.push(x.lo, x.en, x.rom, x.alt, x.orders); };
  for (const e of queue) {
    if (e.word) add(c.words.get(e.word));
    if (e.sentence) add(c.sentences.get(e.sentence));
    for (const id of e.words || []) add(c.words.get(id));
    if (e.talk) parts.push(c.talks.get(e.talk).lines);
  }
  let n = 0;
  for (const ch of JSON.stringify(parts)) n = (Math.imul(n, 31) + ch.codePointAt(0)) | 0;
  return n;
}

export function keep(ses) {
  let fits;
  // an answered question is behind us, one that is only on screen comes back
  const queue = ses.busy ? ses.queue : [ses.ex, ...ses.queue];
  const { kind, args, title, total, solved, wrong, first, combo, spoke, steps } = ses;
  try { fits = texts(queue); } catch { return; } // a word was taken out of the course while the lesson was open
  const { open } = app.state;
  open[ses.id] = {
    kind, args, title, total, solved, wrong, first, combo, spoke, queue, texts: fits, steps: steps + (ses.busy ? 1 : 0),
    at: app.now(), ms: app.now() - ses.started, words: [...ses.words], missed: [...ses.missed], list: ses.list.map(({ type, lo }) => ({ type, lo })),
  };
  for (const old of Object.keys(open).sort((a, b) => open[b].at - open[a].at).slice(MOST)) delete open[old];
  save();
}
export function forget(id) { delete app.state.open[id]; }

/** The unfinished session with this name, if it still fits the course. */
export function saved(id) {
  const o = app.state.open[id];
  if (!o) return null;
  try {
    if ((PATH.includes(o.kind) || app.now() - o.at < DAY) && o.texts === texts(o.queue)) return o;
  } catch { /* the course has changed */ }
  forget(id);
  return null;
}
/** The one that was on screen when the app closed, if the person did not leave it on purpose. */
export function interrupted() {
  const ids = Object.keys(app.state.open).filter((id) => saved(id) && !app.state.open[id].left);
  return ids.sort((a, b) => app.state.open[b].at - app.state.open[a].at)[0] || null;
}
/** Left on purpose: still there to carry on with, but the app does not ask about it when it opens. */
export function setAside(id) {
  const o = app.state.open[id];
  if (o && !o.left) { o.left = true; save(); }
}

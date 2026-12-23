// Every kind of exercise as it looks before the answer, answered right and answered wrong, and the ways a lesson can end.
//   npm run kinds
//   SIZE=se|14|max|zoom|side  LOOK=dark|light  OUT=folder for the pictures
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Report } from './load.mjs';
import { serve } from './server.mjs';
import { helpers } from './inpage.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const SIZES = { se: [375, 667], 14: [390, 844], max: [430, 932], zoom: [320, 693], side: [844, 390] };
const [width, height] = SIZES[process.env.SIZE || '14'];
const out = process.env.OUT || mkdtempSync(path.join(tmpdir(), 'lao-kinds-')); mkdirSync(out, { recursive: true });
const site = await serve({ sound: 'real' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const t = new Report(`kinds of exercises, ${width} x ${height}${process.env.LOOK ? `, ${process.env.LOOK}` : ''}`);
const ctx = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: { width, height }, colorScheme: process.env.LOOK === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', permissions: ['microphone'] });
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
page.on('pageerror', (e) => t.ok(false, `error in the page: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') t.ok(false, m.text()); });
await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify({ onboarded: true })); });
await page.goto(`${site.url}?test&nosw`); await page.waitForSelector('body.up'); await page.evaluate(helpers);

const kinds = await page.evaluate(async () => {
  const L = window.__lao; const { app, G } = L; const c = app.course;
  G.skipTo(app.state, c, 6, Date.now()); L.save(); app.refresh();
  const { Generator } = await import(document.querySelector('script[type=module]').src.replace(/main\.js.*/, 'engine.js'));
  const g = new Generator(c, { audio: (x) => app.audio.has(x) }); const quiet = new Generator(c, { audio: () => false });
  const unit = c.unit(5); const pool = c.taughtBy('5-q'); const sp = c.sentencesBy('5-q');
  const long = [...unit.sentences].sort((a, b) => b.lo.length - a.lo.length)[0]; const S = unit.sentences; const talk = unit.talks[0]; const at = talk.lines.findIndex((l) => l.ask);
  const first = (list, f) => { for (const x of list) { const e = f(x); if (e) return e; } return null; };
  const alpha = (kind, mode) => first(Array(60).fill(0), () => g.alphabetPractice(kind, c.alphabet[kind], c.alphabet[kind], 10).find((e) => e.mode === mode));
  const tone = (gen, type) => gen.tonePractice(10).find((e) => e.type === type);
  window.__kinds = {
    'word card': { type: 'card', word: unit.words[0].id, focus: [] }, picture: first(unit.words, (w) => g.pic(w, pool)),
    'choose the meaning': first(unit.words, (w) => g.pick(w, pool, 'en')), 'choose the Lao': first(unit.words, (w) => g.pick(w, pool, 'lo')), 'choose the meaning of a sentence': first(S, (s) => g.pickS(s, sp)),
    'which word': first(unit.words, (w) => g.listen(w, pool)), 'what are they saying': g.listenS(long, sp) || first(S, (s) => g.listenS(s, sp)),
    'tone by ear': tone(g, 'tone'), 'tone by spelling': tone(quiet, 'toneRead'), blank: first(S, (s) => g.blank(s, pool)),
    'write in Lao': g.build(long, pool), 'write in English': g.toEnglish(long, sp), conversation: g.convo(talk, at), 'say a word': g.speak(unit.words[0]), 'say a sentence': g.speak(long, true), 'say a line': g.speakLine(talk, at),
    'letter read': alpha('consonants', 'read'), 'letter find': alpha('consonants', 'find'), 'letter hear': alpha('consonants', 'hear'), 'vowel read': alpha('vowels', 'read'), 'word read': alpha('reading', 'read'), 'word find': alpha('reading', 'find'), 'word hear': alpha('reading', 'hear'),
    pairs: g.pairs ? g.pairs(unit.words.slice(0, 5)) : null,
  };
  L.startLesson('5-1');
  return Object.entries(window.__kinds).map(([k, v]) => [k, v && v.type]);
});
const shot = async (name) => { await page.screenshot({ path: path.join(out, `${name.replace(/ /g, '_')}.jpg`), type: 'jpeg', quality: 80 }); };
const check = async (what) => { for (const x of await page.evaluate(() => window.__audit.layout())) t.ok(false, `${what}: ${x}`); t.ok(true); };
let n = 0;
for (const [name, type] of kinds) {
  t.ok(type, `there is an exercise of the kind "${name}"`); if (!type) continue;
  const id = String(++n).padStart(2, '0');
  const show = () => page.evaluate((k) => { const { app } = window.__lao; const s = app.session; const e = window.__kinds[k]; app.state.hearts = { n: 5, at: app.now() }; s.queue = [e, e, e]; s.next(); app.audio.stop(); }, name);
  await show(); await check(name); await shot(`${id} ${name} 1`);
  if (type === 'card') continue;
  if (type === 'speak') {
    await page.click('.mic'); await page.waitForSelector('.mic.live'); await shot(`${id} ${name} 2 recording`); await check(`${name}, recording`); await page.waitForTimeout(150);
    await page.click('.mic'); await page.waitForSelector('.rate:not([hidden])'); await page.waitForTimeout(80); for (const x of await page.evaluate(() => window.__audit.ratingSeen())) t.ok(false, `${name}, rating: ${x}`); await shot(`${id} ${name} 3 rating`); await check(`${name}, rating`); continue;
  }
  if (type === 'pairs') {
    await page.evaluate(() => { const lo = document.querySelector('.pair[data-side=lo]'); lo.click(); [...document.querySelectorAll('.pair[data-side=en]')].find((x) => x.dataset.id !== lo.dataset.id).click(); });
    await shot(`${id} ${name} 2 wrong`); await check(`${name}, wrong`); await page.waitForTimeout(700); await show(); await page.evaluate(() => window.__audit.answer(false)); await check(`${name}, right`); await shot(`${id} ${name} 3 right`); continue;
  }
  for (const wrongly of [false, true]) {
    await show(); const r = await page.evaluate((w) => window.__audit.answer(w), wrongly); const what = `${name}, ${wrongly ? 'wrong' : 'right'}`;
    for (const x of r.problems) t.ok(false, `${what}: ${x}`); t.ok(r.result, `${what}: says how it went`); await shot(`${id} ${name} ${wrongly ? '3 wrong' : '2 right'}`);
  }
}
// ---------- how a session can end ----------
const fresh = async (id, state = {}) => {
  await page.evaluate(async ([x, s]) => { const { app, startLesson, save } = window.__lao; document.querySelectorAll('.player').forEach((p) => p.remove()); if (app.session) app.session.close(); Object.assign(app.state, s); save(); app.refresh(); startLesson(x); }, [id, state]);
  if (id.endsWith('q')) { await page.waitForSelector('.sheet .btn'); await shot('30 quiz intro'); await check('quiz intro'); await page.click('.sheet .btn'); }
  await page.waitForFunction(() => window.__lao.app.session); await page.evaluate(() => { if (document.querySelector('.tip-intro')) window.__audit.skipTip(); });
};
const over = () => page.evaluate(() => window.__audit.look().over);
await fresh('5-1'); for (let i = 0; i < 60 && !await over(); i++) { await page.evaluate(() => window.__audit.answer(false)); await page.evaluate(() => window.__audit.next()); }
t.ok(await over(), 'a lesson ends'); await page.waitForTimeout(300); await check('lesson end'); await shot('31 lesson end'); await page.evaluate(() => window.__audit.end());
await fresh('5-q'); for (let i = 0; i < 60 && !await over(); i++) { await page.evaluate(() => window.__audit.answer(true)); await page.evaluate(() => window.__audit.next()); }
t.ok(await over(), 'a quiz that goes wrong ends'); await check('quiz failed'); await shot('32 quiz failed'); await page.evaluate(() => document.querySelector('.foot .btn.go, .foot .btn').click()); await page.waitForTimeout(300);
await fresh('5-2');
await page.evaluate(() => { const { app } = window.__lao; const s = app.session; const e = window.__kinds['choose the Lao']; app.state.hearts = { n: 1, at: app.now() }; s.queue = [e, e]; s.next(); app.audio.stop(); document.querySelectorAll('.opt')[(e.answer + 1) % e.options.length].click(); document.querySelector('.foot .btn.go').click(); });
await page.waitForSelector('.foot.result'); await check('the last heart'); await shot('33 last heart'); await page.click('.foot .btn.go'); await page.waitForTimeout(300); await check('out of hearts'); await shot('34 out of hearts');
t.ok(/hearts/i.test(await page.textContent('.player')), 'the lesson says that the hearts are gone');
await page.evaluate(() => { const { app } = window.__lao; if (app.session) app.session.close(); }); await page.waitForTimeout(300);
await fresh('5-3', { hearts: { n: 5, at: Date.now() } }); for (let i = 0; i < 4; i++) { await page.evaluate(() => window.__audit.answer(false)); await page.evaluate(() => window.__audit.next()); }
await page.click('.player-top .round'); await page.waitForTimeout(300); await check('leave the lesson'); await shot('35 leave');
// closed in the middle of a lesson: the next start asks
await fresh('5-4'); for (let i = 0; i < 4; i++) { await page.evaluate(() => window.__audit.answer(false)); await page.evaluate(() => window.__audit.next()); }
await page.reload(); await page.waitForSelector('body.up'); await page.evaluate(helpers); await page.waitForTimeout(300); await check('carry on'); await shot('36 carry on');
t.ok(/Carry on/.test(await page.textContent('body')), 'the app offers to carry on');
t.ok(!site.missing.length, `missing files: ${[...new Set(site.missing)]}`);
await site.close(); await browser.close();
console.log(`  ${n} kinds of exercises, pictures in ${out}`);
t.end();

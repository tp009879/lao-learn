// Screens a learner sees once in a while: streak news, the end of every kind of practice, the Drive player,
// the fix form, searching, the download notices, updates and the Home Screen guide.
//   npm run rare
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
const out = process.env.OUT || mkdtempSync(path.join(tmpdir(), 'lao-rare-')); mkdirSync(out, { recursive: true });
const site = await serve({ sound: 'real' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const t = new Report(`rare screens, ${width} x ${height}${process.env.LOOK ? `, ${process.env.LOOK}` : ''}`);
const DAY = 86400000; const key = (n) => { const d = new Date(Date.now() - n * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

let page; let n = 0;
/** A phone with this progress on it. home: opened from the Home Screen. */
async function open(state, { home = true } = {}) {
  await page?.context().close();
  const ctx = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: { width, height }, colorScheme: process.env.LOOK === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', permissions: ['microphone'] });
  page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => t.ok(false, `error in the page: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') t.ok(false, m.text()); });
  await page.addInitScript(([s, h]) => { if (h) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify({ onboarded: true, ...s })); }, [state, home]);
  await page.goto(`${site.url}?test&nosw`); await page.waitForSelector('body.up'); await page.evaluate(helpers);
}
/** Check how the screen looks and take a picture. says: words that must be on it. */
async function look(name, says) {
  await page.waitForTimeout(120);
  for (const x of await page.evaluate(() => window.__audit.layout())) t.ok(false, `${name}: ${x}`);
  if (says) { const all = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); t.ok(says.test(all), `${name}: says ${says}`); }
  t.ok(true);
  await page.screenshot({ path: path.join(out, `${String(++n).padStart(2, '0')}_${name.replace(/[^\w]+/g, '_')}.jpg`), type: 'jpeg', quality: 80 });
}
const close = () => page.evaluate(async () => { document.querySelector('.sheet-wrap:not(.out)')?.click(); await new Promise((r) => setTimeout(r, 260)); });
const go = (where) => page.evaluate(async (x) => { window.__lao.app.go(x); await new Promise((r) => setTimeout(r, 200)); }, where);
/** Answer everything until the end screen. */
async function play(wrongly = false) {
  for (let i = 0; i < 90; i++) {
    if (await page.evaluate(() => window.__audit.look().over)) return;
    await page.evaluate((w) => window.__audit.answer(w), wrongly); await page.evaluate(() => window.__audit.next());
  }
  t.ok(false, 'a practice that never ends');
}

const lessons = (upTo) => { const d = {}; for (let u = 1; u <= 12; u++) for (const l of [1, 2, 3, 4, 5, 'q']) { if (`${u}-${l}` === upTo) return d; d[`${u}-${l}`] = { n: 1, best: 0.9, at: Date.now() - DAY }; } return d; };

// ---------- streaks ----------
await open({ xp: 300, done: lessons('3-1'), streak: { count: 9, best: 9, last: key(2), freezes: 2, frozen: [] } }); await look('streak kept by a freeze', /Your streak is safe .*You are still on 9/);
await open({ xp: 300, done: lessons('3-1'), streak: { count: 9, best: 9, last: key(3), freezes: 2, frozen: [] } }); await look('streak kept by two freezes', /the 2 days you missed/);
await open({ xp: 300, done: lessons('3-1'), streak: { count: 23, best: 23, last: key(4), freezes: 1, frozen: [] } }); await look('streak ended', /Your streak ended You made it to 23 days/);

// ---------- everything good at once: level up, goal, freeze, badges ----------
const words = Array.from({ length: 48 }, (_, i) => i);
await open({ xp: 0, days: { [key(1)]: { xp: 30, n: 2 } }, done: lessons('4-1'), streak: { count: 6, best: 6, last: key(1), freezes: 0, frozen: [] } });
await page.evaluate((list) => {
  const { app, G, save, startLesson } = window.__lao; const s = app.state; s.settings.goal = 10;
  const ids = [...app.course.words.keys()]; for (const i of list) s.srs[ids[i]] = { box: 2, due: app.now() + 9e8, seen: 3, miss: 0 };
  let xp = 0; while (G.levelOf(xp + 12).level === G.levelOf(xp).level) xp += 5; s.xp = xp; save(); startLesson('4-1');
}, words);
await page.evaluate(() => { if (document.querySelector('.tip-intro')) window.__audit.skipTip(); });
await play(); await look('lesson end with everything', /Level \d+ .*Streak freeze earned .*Badge: /);
await page.evaluate(() => { document.querySelector('.player .ex').scrollTop = 1e6; }); await look('lesson end with everything, scrolled');

// ---------- the end of every kind of practice ----------
await open({ xp: 900, done: lessons('6-1'), streak: { count: 3, best: 4, last: key(0), freezes: 1, frozen: [] } });
await page.evaluate(() => { const { app, save } = window.__lao; const ids = [...app.course.words.keys()].slice(0, 90); ids.forEach((id, i) => { app.state.srs[id] = { box: i % 4, due: app.now() - 1000, seen: 3, miss: i % 3 }; }); save(); app.refresh(); });
for (const [name, start] of [
  ['review', (L) => L.startPractice()], ['misses', (L) => L.startPractice(Object.entries(L.app.state.srs).filter(([, w]) => w.miss).slice(0, 8).map(([id]) => id), 'Your misses')],
  ['tones', (L) => L.startTones()], ['letters', (L) => L.startLetters('consonants', L.app.course.alphabet.consonants)], ['vowels', (L) => L.startLetters('vowels', L.app.course.alphabet.vowels)], ['reading', (L) => L.startLetters('reading', L.app.course.alphabet.reading.filter((w) => w.level === 1))], ['speaking', (L) => L.startSpeaking()],
]) {
  await page.evaluate(`(${start})(window.__lao)`); await page.waitForTimeout(250);
  t.ok(await page.evaluate(() => !!window.__lao.app.session), `${name} starts`); await look(`${name} starts`);
  await play(); await look(`${name} ends`, /XP/); await page.evaluate(() => window.__audit.end()); await page.waitForTimeout(250);
}
for (const wrongly of [false, true]) {
  await page.evaluate(() => window.__lao.startSkip(8)); await page.waitForTimeout(250); if (!wrongly) await look('skip ahead asks');
  await page.evaluate(() => document.querySelector('.sheet .btn')?.click()); await page.waitForFunction(() => window.__lao.app.session);
  await play(wrongly); await look(wrongly ? 'skip ahead failed' : 'skip ahead passed');
  if (wrongly) await page.evaluate(() => window.__lao.app.session.close()); else { await page.evaluate(() => window.__audit.end()); await page.evaluate(() => { const s = window.__lao.app.state; delete s.done['7-q']; }); }
  await page.waitForTimeout(250);
}

// ---------- the fix form ----------
await page.evaluate(async () => {
  const { app } = window.__lao; const { suggestFix, openWord } = await import(document.querySelector('script[type=module]').src.replace(/main\.js.*/, 'lao.js'));
  const by = (list, f) => [...list].sort((a, b) => f(b) - f(a))[0]; window.__fix = suggestFix; window.__open = openWord;
  window.__longWord = by(app.course.words.values(), (w) => w.lo.length); window.__longSentence = by(app.course.sentences.values(), (s) => s.lo.length); window.__longNote = by(app.course.words.values(), (w) => (w.note || '').length);
  window.__fix(window.__longWord);
}); await look('fix a word', /Fix this word .*Save fix/); await close();
await page.evaluate(() => window.__fix(window.__longSentence, { sentence: true })); await look('fix a sentence', /Fix this sentence/); await close();
await page.evaluate(() => window.__open(window.__longNote)); await look('word with a long note'); await close();
await page.evaluate(() => window.__open(window.__longWord)); await look('longest word'); await close();

// ---------- words ----------
await go('words');
for (const [q, says] of [['sabai', /hello/], ['rice', /sticky rice/], ['zzzz', /No match/]]) { await page.fill('.search', q); await look(`search ${q}`, says); }
await page.fill('.search', ''); await page.selectOption('#screen select', 'due'); await look('words ready to review');

// ---------- the Drive player ----------
await go('drive'); await page.evaluate(() => { const { app } = window.__lao; app.state.settings.drive.minutes = 5; [...document.querySelectorAll('#screen .btn')].at(-1).click(); });
await page.waitForFunction(() => document.querySelector('.player.drive'), null, { timeout: 60000 }); await page.waitForTimeout(400);
await page.evaluate(() => { window.__lao.app.audio.el.pause(); }); await look('drive, the English'); t.ok(await page.evaluate(() => document.querySelector('.drive-lo').classList.contains('hide')), 'drive: the Lao waits');
await page.evaluate(() => { const { app } = window.__lao; const s = app.session; const long = [...s.track.marks].sort((a, b) => b.item.lo.length - a.item.lo.length)[0]; app.audio.el.currentTime = (long.lao + 60) / 1000; s.tick(); }); await look('drive, the longest Lao');
await page.evaluate(() => { const s = window.__lao.app.session; s.show(window.__longSentence, true, '12 of 40'); }); await look('drive, the longest sentence');
await page.evaluate(() => { const s = window.__lao.app.session; s.finished(); }); await look('drive, finished', /Nice driving/); await page.evaluate(() => window.__lao.app.session.close());

// ---------- small messages ----------
await go('learn');
for (const text of ['Saved. All your fixes are in Settings.', 'Those clips are not saved on this phone yet. Go online once.']) {
  await page.evaluate(async (x) => { const { toast } = await import(document.querySelector('script[type=module]').src.replace(/main\.js.*/, 'dom.js')); toast(x); }, text); await look(`message ${text.slice(0, 12)}`);
}
await page.waitForTimeout(3100);

// ---------- saving for offline use, updates ----------
const MB = 1048576;
for (const [name, o, says] of [
  ['saving', { phase: 'saving', saved: 9 * MB, total: 31 * MB, why: '' }, /Saving Lao Learn on your phone/], ['saving again', { phase: 'saving', redo: true, saved: 9 * MB, total: 31 * MB }, /Downloading everything again/],
  ['no internet', { phase: 'paused', why: 'offline', redo: false, saved: 9 * MB, total: 31 * MB }, /Download paused at 29%/], ['no space', { phase: 'paused', why: 'full', saved: 9 * MB, total: 31 * MB }, /Not enough space/], ['stopped', { phase: 'paused', why: 'server', saved: 9 * MB, total: 31 * MB }, /Download stopped/],
  ['ready', { phase: 'ready', why: '', saved: 31 * MB, total: 31 * MB, announce: true }, /Ready to use offline/], ['update', { phase: 'ready', why: '', announce: false, saved: 31 * MB, total: 31 * MB, update: { ready: true, saved: 31 * MB, total: 31 * MB, list: { version: 'next', files: [] } } }, /A new version is ready/],
]) {
  await go('learn'); await page.evaluate((x) => window.__lao.app.offline.set(x), o); await look(`notice, ${name}`, says);
  await go('settings'); await page.evaluate(() => document.querySelector('.offline').scrollIntoView({ block: 'center' })); await look(`settings, ${name}`);
}

// ---------- in Safari, before it is on the Home Screen ----------
await open({ xp: 120, done: lessons('1-4') }, { home: false }); await look('home screen guide', /Add Lao Learn to your Home Screen/);

t.ok(!site.missing.length, `missing files: ${[...new Set(site.missing)]}`);
await site.close(); await browser.close();
console.log(`  ${n} rare screens, pictures in ${out}`);
t.end();

// Goes through every lesson like a new learner with an iPhone, with the real sound clips, and looks for
// wrong answers, repeats, dead buttons and layout problems. It also writes down every question and takes a
// picture of every screen, so a person can read and look at them.
//   npm run audit                      all units, iPhone 14
//   UNITS=3-4  SIZE=se|14|max  LOOK=dark|light  TEXT=large  ENGINE is always Chromium
//   EVERY=1                            not lessons, but every word and sentence in every kind of exercise
//   OUT=folder                         where the questions (.txt) and pictures (.jpg) go
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { load, Report } from './load.mjs';
import { serve } from './server.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const SIZES = { se: [375, 667], 14: [390, 844], max: [430, 932] };
const [width, height] = SIZES[process.env.SIZE || '14'];
const [a, b] = (process.env.UNITS || '1-12').split('-').map(Number);
const out = process.env.OUT || mkdtempSync(path.join(tmpdir(), 'lao-audit-')); mkdirSync(out, { recursive: true });
const course = await load();
const site = await serve({ sound: 'real' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const t = new Report(`audit, units ${a}-${b || a}, ${width} x ${height}${process.env.LOOK ? `, ${process.env.LOOK}` : ''}`);

// ---------- helpers that live inside the page ----------
const helpers = () => {
  const L = window.__lao; const { app } = L;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]; const $ = (s) => document.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, what) => { for (let i = 0; i < 600; i++) { const v = f(); if (v) return v; await wait(5); } throw new Error(`waited for ${what}`); };
  let played = 0; const real = app.audio.playFile.bind(app.audio); app.audio.playFile = (...x) => { played++; return real(...x); };
  const settle = () => { for (const an of document.getAnimations()) { try { an.finish(); } catch { an.cancel(); } } };
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
  const text = (el) => el.innerText.replace(/\s+/g, ' ').trim();
  /** What is wrong with the way this screen looks? */
  const FIXED = '.foot, .player-top, #tabs, .statbar, #notice, .toast';
  const layout = () => {
    settle();
    const bad = []; const root = $('.sheet') || $('.player') || document.body;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('the page is wider than the screen');
    const leaves = $$('*', root).filter((el) => shown(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    const box = new Map();
    for (const el of leaves) {
      const cs = getComputedStyle(el); const range = document.createRange(); range.selectNodeContents(el); const r = range.getBoundingClientRect(); box.set(el, r);
      if (r.left < -1 || r.right > innerWidth + 1) bad.push(`text sticks out of the screen: ${text(el).slice(0, 40)}`);
      if (cs.overflow !== 'visible' && el.scrollWidth > el.clientWidth + 1) bad.push(`text is cut off: ${text(el).slice(0, 40)}`);
      if (parseFloat(cs.fontSize) < 11.5 && !el.closest('svg')) bad.push(`tiny text (${cs.fontSize}): ${text(el).slice(0, 40)}`);
      if (el.matches('[lang=lo]') || el.closest('[lang=lo]')) if (parseFloat(cs.fontSize) < 17) bad.push(`tiny Lao text (${cs.fontSize}): ${text(el)}`);
      const p = el.closest('.opt, .tile, .pair, .btn, .bubble, .say'); if (p) { const q = p.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 3 || r.bottom > q.bottom + 3) bad.push(`text spills out of its box: ${text(el).slice(0, 40)}`); }
    }
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
      const x = leaves[i]; const y = leaves[j]; if (x.contains(y) || y.contains(x) || x.closest(FIXED) !== y.closest(FIXED)) continue; // bars stay put while the page scrolls under them
      const p = box.get(x); const q = box.get(y); const w = Math.min(p.right, q.right) - Math.max(p.left, q.left); const hh = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (w > 3 && hh > 0.45 * Math.min(p.height, q.height)) // the lines of Lao are tall, so their edges may touch
        bad.push(`text on top of other text: ${text(x).slice(0, 24)} / ${text(y).slice(0, 24)} (${Math.round(hh)}px)`);
    }
    for (const el of $$('button, a[href], input, select', root)) if (shown(el)) {
      const r = el.getBoundingClientRect(); const name = text(el) || el.getAttribute('aria-label') || '';
      if (!name && !el.querySelector('[aria-label]')) bad.push(`button without a name: ${el.className}`);
      if ((r.height < 40 || r.width < 32) && !el.closest('p, h2')) bad.push(`small button (${Math.round(r.width)} x ${Math.round(r.height)}): ${name}`);
    }
    const ex = $('.ex'); const foot = $('.foot');
    if (ex && foot && root === $('.player')) {
      const f = foot.getBoundingClientRect(); if (f.bottom > innerHeight + 1) bad.push('the bottom bar is off the screen');
      const last = $$('.opt, .tile, .pair, .btn', ex).filter(shown).at(-1); if (last) { ex.scrollTop = 1e6; if (last.getBoundingClientRect().bottom > f.top + 1) bad.push('the last answer stays hidden behind the bottom bar'); ex.scrollTop = 0; }
      if (ex.clientHeight < 200) bad.push(`only ${ex.clientHeight}px left for the exercise`);
    }
    return [...new Set(bad)];
  };
  const describe = (ex) => {
    const c = app.course; const mark = (o, i) => `${i === ex.answer ? '*' : ' '}${o.en || ''}${o.lo && ex.type !== 'pic' ? ` [${o.lo}${o.rom ? ` ${o.rom}` : ''}]` : ''}${ex.type === 'pic' ? ` (${o.pic})` : ''}`;
    const w = ex.word && c.words.get(ex.word); const s = ex.sentence && c.sentences.get(ex.sentence);
    const head = `${ex.type}${ex.dir ? `-${ex.dir}` : ''} | ${text($('.ex h1') || $('.ex'))}`;
    const about = s ? `${s.en} [${s.lo}]` : ex.type === 'speak' ? `${ex.en} [${ex.lo}]` : ex.type === 'convo' ? c.talks.get(ex.talk).lines.slice(0, ex.at + 1).map((l, i) => (i === ex.at ? '...' : `${l.who}: ${l.en}`)).join(' / ') : w ? `${w.en} [${w.lo} ${w.rom}]` : ex.target || '';
    const rest = ex.type === 'pairs' ? ex.words.map((id) => `${c.words.get(id).lo}=${c.words.get(id).en}`).join(', ') : ex.tiles ? `tiles: ${ex.tiles.join(' | ')}` : ex.options ? ex.options.map(mark).join(' ;; ') : '';
    return `${head}\n      ${about}\n      ${rest}`;
  };
  /** Tap every button that is not an answer, and see whether something happens. */
  const deadButtons = async () => {
    const bad = []; const ses = app.session;
    for (const el of $$('.ex button:not(.opt):not(.tile):not(.pair):not(.mic), .foot .round')) {
      if (!shown(el) || el.disabled || !el.isConnected) continue;
      const n = played; const html = document.body.innerHTML; el.click(); await wait(25);
      if (played === n && document.body.innerHTML === html) bad.push(`dead button: ${text(el) || el.getAttribute('aria-label') || el.className}`);
      app.audio.stop();
      if ($('.sheet')) { bad.push(...layout().map((x) => `${x} (in the card of ${text(el)})`)); $('.sheet-wrap').click(); await until(() => !$('.sheet'), 'the card to close'); }
      if (app.session !== ses) { bad.push('a button closed the lesson'); break; }
    }
    return bad;
  };
  const go = () => $('.foot .btn.go');
  window.__audit = {
    layout, deadButtons, text,
    async begin(id) { app.state.hearts = { n: 5, at: app.now() }; L.startLesson(id); if (id.endsWith('q')) (await until(() => $('.sheet .btn'), 'the quiz intro')).click(); await until(() => app.session, 'the lesson'); settle(); return { tip: !!$('.tip-intro'), title: app.session.title }; },
    tipText: () => $$('.tip').map(text), skipTip: () => go().click(),
    look() { const s = app.session; if (!s || s.finished) return { over: true, text: text($('.ex')), layout: layout(), xp: app.state.xp }; const ex = s.ex; settle(); const el = $('.ex'); return { ex: JSON.parse(JSON.stringify(ex, (k, v) => (k === 'n' || k === 'unit' ? undefined : v))), about: ex.type === 'card' ? `card | ${text(el)}` : describe(ex), scroll: el.scrollHeight - el.clientHeight, layout: layout() }; },
    async answer(wrongly) {
      const s = app.session; const ex = s.ex; app.state.hearts = { n: 5, at: app.now() };
      if (ex.type === 'card') { go().click(); await until(() => s.ex !== ex || s.finished, 'the next one'); return { problems: [] }; }
      const right = L.solution(); const problems = [];
      if (ex.type === 'pairs') { for (const p of $$('.pair[data-side=lo]')) { p.click(); $(`.pair[data-side=en][data-id="${p.dataset.id}"]`).click(); } } else if (ex.type === 'speak') {
        $('.mic').click(); await until(() => $('.mic.live'), 'recording'); await wait(100); $('.mic').click(); await until(() => $('.rate:not([hidden])'), 'the rating'); settle(); problems.push(...layout()); $('[data-rate=good]').click(); await until(() => s.ex !== ex || s.finished, 'the next one'); return { problems };
      } else if (Array.isArray(right)) { const tile = (x) => $$('.bank .tile').find((y) => y.dataset.t === x); if (wrongly) (tile(ex.tiles.find((x) => !right.includes(x))) || $('.bank .tile')).click(); else for (const x of right) tile(x).click(); problems.push(...layout()); go().click(); } else { const o = $$('.opt'); o[wrongly ? (right + 1) % o.length : right].click(); go().click(); }
      const res = await until(() => $('.foot.result'), 'the result'); if (res.classList.contains('right') === !!wrongly) problems.push(wrongly ? 'a wrong answer was accepted' : 'the right answer was refused');
      problems.push(...layout());
      return { problems, result: text(res) };
    },
    async next() { const s = app.session; const ex = s.ex; if ($('.foot.result')) { go().click(); await until(() => s.ex !== ex || s.finished, 'the next one'); } },
    /** Every question that can be asked about a unit, right and wrong answers included. */
    async every(u) {
      const { Generator } = await import(document.querySelector('script[type=module]').src.replace(/main\.js.*/, 'engine.js'));
      const c = app.course; const unit = c.unit(u); const quiz = `${u}-q`; const pool = c.taughtBy(quiz); const sp = c.sentencesBy(quiz); const g = new Generator(c, { audio: (x) => app.audio.has(x) });
      const list = [
        ...unit.words.flatMap((w) => [{ type: 'card', word: w.id, focus: [] }, g.pic(w, pool), g.listen(w, pool), g.pick(w, pool, 'en'), g.pick(w, pool, 'lo'), g.speak(w)]),
        ...unit.sentences.flatMap((s) => [g.toEnglish(s, sp), g.build(s, pool), g.blank(s, pool), g.listenS(s, sp), g.pickS(s, sp), g.speak(s, true)]),
        ...unit.talks.flatMap((k) => k.lines.flatMap((l, i) => (l.ask ? [g.convo(k, i), g.speakLine(k, i)] : []))),
      ].filter(Boolean);
      L.startLesson(`${u}-1`); await until(() => app.session, 'the lesson'); const s = app.session;
      const found = []; let scrolls = 0; let most = 0; let mostAt = '';
      for (const ex of list) {
        app.state.hearts = { n: 5, at: app.now() }; s.queue = [ex]; s.next(); app.audio.stop();
        const add = (when) => {
          const el = $('.ex'); const over = el.scrollHeight - el.clientHeight;
          if (over > 4 && !when) { scrolls++; if (over > most) { most = over; mostAt = describe(ex).split('\n').slice(0, 2).join(''); } }
          for (const x of layout()) found.push(`${ex.type}${when} ${ex.sentence || ex.word || ex.talk}: ${x}`);
        };
        add('');
        if (ex.type === 'card' || ex.type === 'speak') continue;
        s.queue = [ex, ex]; // so the lesson does not end
        if (ex.tiles) for (const x of $$('.bank .tile')) x.click(); else $$('.opt')[(ex.answer + 1) % ex.options.length].click();
        add(', all tiles used'); go().click(); await until(() => $('.foot.result'), 'the result'); add(', answered');
      }
      return { found: [...new Set(found)], n: list.length, scrolls, most, mostAt };
    },
    async end() { go().click(); await until(() => !$('.player'), 'the path'); settle(); return { path: layout() }; },
  };
};

const small = new Set('a an the is are am to in at of do does it i you we he she they my your'.split(' '));
const bare = (en) => { const all = en.toLowerCase().replace(/[^a-z0-9' ]/g, '').split(' ').filter(Boolean); const big = all.filter((w) => !small.has(w)); return (big.length ? big : all).sort().join(' '); };
const units = Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); const todo = units.slice(); let screens = 0; const spoken = {}; const asked = {};
const worker = async () => {
  while (todo.length) {
    const u = todo.shift(); const lines = [`UNIT ${u}. ${course.unit(u).title}`];
    const ctx = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: { width, height }, colorScheme: process.env.LOOK === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', permissions: ['microphone'] });
    const page = await ctx.newPage(); page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => t.ok(false, `unit ${u}: error in the page: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') t.ok(false, `unit ${u}: ${m.text()}`); });
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify({ onboarded: true })); });
    await page.goto(`${site.url}?test&nosw`); await page.waitForSelector('body.up');
    if (process.env.TEXT === 'large') await page.evaluate(() => { const { app, save } = window.__lao; app.state.settings.size = 'large'; save(); }).then(() => page.reload()).then(() => page.waitForSelector('body.up'));
    if (u > 1) await page.evaluate((n) => { const { app, G, save } = window.__lao; G.skipTo(app.state, app.course, n, Date.now()); save(); app.refresh(); }, u);
    await page.evaluate(helpers);
    if (process.env.EVERY) {
      const r = await page.evaluate((x) => window.__audit.every(x), u); screens += r.n; asked[u] = r.n; spoken[u] = 0;
      for (const x of r.found) t.ok(false, `unit ${u} ${x}`);
      for (let i = r.found.length; i < r.n; i++) t.ok(true);
      console.log(`  unit ${u}: ${r.n} questions, ${r.scrolls} do not fit without scrolling${r.most ? `, at most ${r.most}px (${r.mostAt})` : ''}`);
      await ctx.close(); continue;
    }
    for (const id of course.unit(u).lessonIds) {
      const shot = async (k) => { screens++; await page.screenshot({ path: path.join(out, `${id}-${String(k).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 70 }); };
      const bad = (list, what) => { for (const x of list) { t.ok(false, `${id} ${what}: ${x}`); lines.push(`      !! ${x}`); } t.ok(true); };
      let k = 0; const seen = new Map(); const per = new Map(); let last = null;
      const start = await page.evaluate((x) => window.__audit.begin(x), id); lines.push('', `== ${id} ${start.title}`);
      if (start.tip) { await shot(k++); lines.push(...(await page.evaluate(() => window.__audit.tipText())).map((x) => `   tip: ${x}`)); bad(await page.evaluate(() => window.__audit.layout()), 'tips'); await page.evaluate(() => window.__audit.skipTip()); }
      for (let n = 0; n < 60; n++) {
        const at = await page.evaluate(() => window.__audit.look());
        await shot(k++);
        if (at.over) { lines.push(`   END ${at.text}`); bad(at.layout, 'end'); break; }
        const ex = at.ex; const again = ex.again ? ' (again)' : ''; lines.push(`${String(n + 1).padStart(3)}. ${at.about}${again}${at.scroll > 4 ? ` {scrolls ${at.scroll}px}` : ''}`);
        bad(at.layout, ex.type);
        const key = [ex.type, ex.dir, ex.word || '', ex.sentence || '', ex.talk || '', ex.at ?? '', ex.target || '', ex.lo || ''].join('/');
        if (!ex.again && ex.type !== 'card' && ex.type !== 'pairs') {
          t.ok(!seen.has(key), `${id} repeats a question: ${at.about.split('\n').slice(0, 2).join('')}`); seen.set(key, 1);
          const what = ex.sentence || (ex.lo && `say ${ex.word}`) || ex.word; if (what) { per.set(what, (per.get(what) || 0) + 1); t.ok(per.get(what) <= 3, `${id} asks about ${what} ${per.get(what)} times`); t.ok(what !== last, `${id} asks about ${what} twice in a row`); } last = what;
          spoken[id] = (spoken[id] || 0) + (ex.type === 'speak'); asked[id] = (asked[id] || 0) + 1;
        }
        if (ex.options) { const en = ex.options.map((o) => bare(o.en || '')); if (ex.type !== 'convo' && ex.kind !== 'reading') t.ok(new Set(en).size === en.length, `${id} ${ex.type}: two answers mean the same: ${ex.options.map((o) => o.en).join(' / ')}`); t.ok(new Set(ex.options.map((o) => o.lo)).size === ex.options.length, `${id} ${ex.type}: the same answer twice`); }
        if (ex.type !== 'card') bad(await page.evaluate(() => window.__audit.deadButtons()), ex.type);
        const wrongly = !ex.again && !['pairs', 'speak', 'card'].includes(ex.type) && !id.endsWith('q') && n % 7 === 6;
        const r = await page.evaluate((x) => window.__audit.answer(x), wrongly);
        bad(r.problems, `${ex.type}, answered`); if (wrongly) { lines.push(`      (answered wrongly) ${r.result}`); await shot(k++); }
        await page.evaluate(() => window.__audit.next());
      }
      bad((await page.evaluate(() => window.__audit.end())).path, 'path');
    }
    writeFileSync(path.join(out, `unit-${String(u).padStart(2, '0')}.txt`), `${lines.join('\n')}\n`); await ctx.close();
  }
};
await Promise.all([worker(), worker(), worker(), worker()].map((p) => p.catch((e) => t.ok(false, e.message.split('\n')[0]))));
t.ok(!site.missing.length, `missing files: ${[...new Set(site.missing)]}`);
await site.close(); await browser.close();
const n = Object.values(spoken); console.log(`  ${Object.keys(asked).length} lessons and quizzes, ${screens} screens looked at. Questions in a lesson: ${Math.min(...Object.values(asked))} to ${Math.max(...Object.values(asked))}. Said out loud: ${n.reduce((x, y) => x + y, 0)} in all, ${Math.min(...n)} to ${Math.max(...n)} in a lesson`);
console.log(`  Questions and pictures: ${out}`);
t.end();

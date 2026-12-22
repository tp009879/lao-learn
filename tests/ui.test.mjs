// Plays every lesson and quiz in the real app, in a phone-sized browser, the way a person would:
// tapping cards, options and tiles. Runs once without sound clips and once with them.
//   UNITS=3        only that unit (or 1-4)
//   SOUND=off|on   only one of the two
import { createRequire } from 'node:module';
import { load, Report } from './load.mjs';
import { serve } from './server.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const [a, b] = (process.env.UNITS || '1-12').split('-').map(Number);
const units = Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i);
const course = await load();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

/** Runs inside the page: plays one whole session with real clicks. Every 4th question is first answered wrong. */
async function playThrough({ id, missEvery }) {
  const L = window.__lao; const { app } = L;
  const log = { id, types: {}, wrongTried: 0, problems: [] };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, what) => { for (let i = 0; i < 400; i++) { const v = f(); if (v) return v; await wait(5); } throw new Error(`${id}: waited for ${what}`); };
  const $ = (s) => document.querySelector(s); const $$ = (s) => [...document.querySelectorAll(s)];
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  app.state.hearts = { n: 5, at: Date.now() };
  L.startLesson(id);
  const quiz = id.endsWith('q');
  if (quiz) (await until(() => $('.sheet .btn'), 'quiz intro')).click();
  const s = await until(() => app.session, 'session');
  const go = () => $('.foot .btn.go');
  if ($('.tip-intro')) { log.tip = true; go().click(); }
  let n = 0; let steps = 0;
  while (!s.finished && steps++ < 80) {
    const ex = s.ex;
    log.types[ex.type] = (log.types[ex.type] || 0) + 1;
    app.state.hearts = { n: 5, at: Date.now() }; // hearts have their own tests
    for (const an of s.el.getAnimations({ subtree: true })) { try { an.finish(); } catch { an.cancel(); } } // skip the slide-in before measuring
    // every button on screen has a name, and nothing is wider than the phone
    for (const el of $$('.player button')) if (visible(el) && !(el.textContent.trim() || el.getAttribute('aria-label') || el.querySelector('[aria-label]'))) log.problems.push(`${ex.type}: button without a name`);
    if (document.documentElement.scrollWidth > innerWidth + 1) log.problems.push(`${ex.type}: page is wider than the screen`);
    for (const el of $$('.opt, .tile, .pair, .btn')) { const r = el.getBoundingClientRect(); if (visible(el) && (r.left < -1 || r.right > innerWidth + 1)) log.problems.push(`${ex.type}: something sticks out of the screen (${el.textContent.trim()})`); if (visible(el) && r.height < 43) log.problems.push(`${ex.type}: tap target only ${Math.round(r.height)}px high`); }
    if (ex.type === 'card') { if (!$('.newword-en').textContent) log.problems.push('card without meaning'); go().click(); await until(() => s.ex !== ex || s.finished, 'next after card'); continue; }
    n++;
    const right = L.solution();
    const miss = missEvery && !ex.again && n % missEvery === 0 && !quiz && !['pairs', 'speak'].includes(ex.type);
    if (ex.type === 'pairs') {
      if (missEvery) { const x = $('.pair[data-side=lo]'); const y = $$('.pair[data-side=en]').find((p) => p.dataset.id !== x.dataset.id); x.click(); y.click(); if ($('.paired')) log.problems.push('wrong pair was accepted'); }
      for (const p of $$('.pair[data-side=lo]')) { p.click(); $(`.pair[data-side=en][data-id="${p.dataset.id}"]`).click(); }
    } else if (ex.type === 'speak') {
      $('.mic').click(); await until(() => $('.mic.live'), 'recording'); await wait(120); $('.mic').click();
      (await until(() => $('.rate:not([hidden]) [data-rate=good]'), 'self rating')).click();
      await until(() => s.ex !== ex || s.finished, 'next after speaking');
      continue;
    } else if (Array.isArray(right)) {
      const word = (t) => $$('.bank .tile').find((x) => x.dataset.t === t);
      if (miss) { const extra = $$('.bank .tile').find((x) => !right.includes(x.dataset.t)); (extra || $('.bank .tile')).click(); } else for (const t of right) { const el = word(t); if (!el) { log.problems.push(`${ex.type}: no tile for ${t}`); break; } el.click(); }
    } else {
      const opts = $$('.opt');
      if (opts.length !== ex.options.length) log.problems.push(`${ex.type}: ${opts.length} options shown, ${ex.options.length} expected`);
      if (!go().disabled) log.problems.push(`${ex.type}: Check is on before choosing`);
      opts[miss ? (right + 1) % opts.length : right].click();
    }
    if (ex.type !== 'pairs') { if (go().disabled) log.problems.push(`${ex.type}: Check stays off`); go().click(); }
    const res = await until(() => $('.foot.result'), 'result');
    const good = res.classList.contains('right');
    if (good === miss) log.problems.push(`${ex.type} ${ex.word || ex.sentence || ex.talk}: ${miss ? 'wrong answer marked right' : 'right answer marked wrong'}`);
    if (miss) { log.wrongTried++; if (!s.queue.some((q) => q.again)) log.problems.push(`${ex.type}: missed question does not come back`); }
    if (ex.options && !$('.opt.yes')) log.problems.push(`${ex.type}: right answer is not shown`);
    go().click();
    await until(() => s.ex !== ex || s.finished, `next after ${ex.type}`);
  }
  if (!s.finished) log.problems.push('the lesson never ended');
  await until(() => $('.end-card h1'), 'end screen');
  log.title = $('.end-card h1').textContent; log.scored = s.total; log.done = !!app.state.done[id]; log.solved = s.solved;
  go().click();
  await until(() => !app.session && !$('.player'), 'back to the path');
  return log;
}

const texts = course.audioTexts();
const modes = { off: null, on: texts };
await Promise.all(Object.entries(modes).filter(([m]) => !process.env.SOUND || process.env.SOUND === m).map(async ([mode, sound]) => {
  const t = new Report(`real app, units ${units[0]}-${units.at(-1)}, sound ${mode}`);
  const site = await serve({ sound });
  const kinds = {}; let lessons = 0; let missed = 0;
  // a few units at a time, each in its own browser profile
  const todo = units.slice();
  const worker = async () => {
    while (todo.length) {
      const u = todo.shift();
      const ctx = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', permissions: ['microphone'] });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => t.ok(false, `unit ${u}: error in the page: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') t.ok(false, `unit ${u}: ${m.text()}`); });
      await page.addInitScript(() => { if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify({ onboarded: true })); });
      await page.goto(`${site.url}?test&nosw`);
      await page.waitForSelector('body.up', { timeout: 8000 });
      if (u > 1) await page.evaluate((n) => { const { app, G, save } = window.__lao; G.skipTo(app.state, app.course, n, Date.now()); save(); app.refresh(); }, u);
      for (const id of course.unit(u).lessonIds) {
        const open = await page.evaluate((x) => !document.querySelector(`[data-lesson="${x}"]`).classList.contains('locked'), id);
        t.ok(open, `${id} is open when its turn comes`);
        let log;
        try { log = await page.evaluate(playThrough, { id, missEvery: 4 }); } catch (e) { t.ok(false, `${id}: ${e.message.split('\n')[0]}`); break; }
        lessons++; missed += log.wrongTried;
        for (const p of log.problems) t.ok(false, `${id}: ${p}`);
        t.ok(log.done, `${id} is marked as finished`);
        t.ok(id.endsWith('q') ? log.scored === 15 : log.scored >= 10 && log.scored <= 15, `${id} has the right number of exercises (${log.scored})`);
        t.ok(log.solved >= log.scored, `${id}: every exercise was solved`);
        t.ok(!id.endsWith('-1') || log.tip, `${id} opens with the grammar tip`);
        for (const [k, n] of Object.entries(log.types)) kinds[k] = (kinds[k] || 0) + n;
        if (mode === 'off') for (const k of ['listen', 'listenS', 'speak', 'tone']) t.ok(!log.types[k], `${id}: ${k} shown without sound`);
      }
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lao-learn')));
      t.ok(course.unit(u).words.every((w) => saved.srs[w.id]?.seen > 0), `unit ${u}: every word is saved for review`);
      await ctx.close();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (mode === 'on') for (const k of ['listen', 'listenS', 'speak', 'tone']) t.ok(kinds[k] > 0, `${k} exercises appear once there is sound`);
  t.ok(!site.missing.length, `missing files: ${[...new Set(site.missing)]}`);
  site.close();
  console.log(`  ${lessons} lessons and quizzes played, ${missed} wrong answers tried. Kinds: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  t.end();
}));
await browser.close();

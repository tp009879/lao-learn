// Tests everything around the lessons in the real app: the Home Screen, backups, corrections, skip tests,
// hearts, streaks, letter and tone practice, drive mode, settings and small screens.
//   ONLY=phone,autosave   only some of the tests
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, Report } from './load.mjs';
import { serve } from './server.mjs';
import { playThrough } from './play.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const course = await load();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const quiet = await serve(); // no sound clips
const loud = await serve({ sound: course.audioTexts() });
const DAY = 86400000;
const T0 = new Date(2026, 0, 12, 10).getTime(); // a Monday morning
const root = fileURLToPath(new URL('..', import.meta.url));

async function open(t, { site = quiet, state = { onboarded: true }, query = '', home = true, sw = false, size = { width: 390, height: 844 }, ctx } = {}) {
  const own = !ctx;
  ctx ||= await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: size, reducedMotion: 'reduce', permissions: ['microphone'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => t.ok(false, `error in the page: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !page.expectErrors) t.ok(false, `console: ${m.text()}`); });
  if (own && home) await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); });
  if (own) await page.addInitScript((s) => { if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify(s)); }, state);
  await page.goto(`${site.url}?test${sw ? '' : '&nosw'}${query}`);
  await page.waitForSelector('body.up', { timeout: 8000 });
  return { page, ctx, state: () => page.evaluate(() => JSON.parse(localStorage.getItem('lao-learn'))), play: (o) => page.evaluate(playThrough, o) };
}
const go = async (page, where) => { await page.evaluate((w) => window.__lao.app.go(w), where); await page.waitForTimeout(30); };
const press = (page, name, sel = 'button') => page.locator(sel, { hasText: name }).first().click();
const clean = (t, log, what) => { for (const p of log.problems) t.ok(false, `${what}: ${p}`); };

const tests = {
  /** "I can't speak now" is asked once, not three times in a lesson. In the Speaking practice it only skips one. */
  async quiet(t) {
    const { page, ctx, play } = await open(t, { site: loud });
    const at = await page.evaluate(() => { window.__lao.startLesson('1-2'); const x = window.__lao.app.session; const n = x.queue.filter((e) => e.type === 'speak').length; while (x.queue[0].type !== 'speak') { if (x.ex.type !== 'card') x.solved++; x.ex = x.queue.shift(); } x.solved++; x.next(); return { n, total: x.total }; });
    await press(page, "I can't speak now");
    const now = await page.evaluate(() => { const x = window.__lao.app.session; return { left: x.queue.filter((e) => e.type === 'speak').length, total: x.total, solved: x.solved, open: x.queue.length + 1 }; });
    t.ok(at.n === 3 && now.left === 0 && now.total === at.total - 2, `one tap turns off speaking for the rest of the lesson (${JSON.stringify({ at, now })})`);
    t.ok(now.solved + now.open === now.total, 'and the progress bar still ends at 100%');
    t.ok((await page.textContent('.toast')).includes('No more speaking'), 'it says so');
    await page.reload(); await page.waitForSelector('body.up');
    const rest = await play({ id: '1-2', carry: true }); clean(t, rest, 'the rest of the lesson');
    t.ok(!rest.types.speak && rest.solved === rest.scored && rest.done, 'the rest has no speaking either, also after closing the app');
    await page.evaluate(() => window.__lao.startSpeaking()); await page.waitForSelector('.mic'); await press(page, "I can't speak now");
    t.ok(await page.evaluate(() => (({ queue, list, ex }) => queue.length === list.length - 2 && ex.type === 'speak')(window.__lao.app.session)), 'Speaking practice goes on with the next sentence');
    await ctx.close();
  },
  /** What iPhone reads when the app is added to the Home Screen, and how the app fits around the notch. */
  async phone(t) {
    const { page, ctx } = await open(t, { site: loud });
    const head = await page.evaluate(async () => {
      const icon = async (href) => { const b = await createImageBitmap(await (await fetch(href)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 0, b.width, b.height).data; let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) clear++; return { w: b.width, h: b.height, clear }; };
      const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content; const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
      return { m, title: document.title, appTitle: meta('apple-mobile-web-app-title'), capable: meta('apple-mobile-web-app-capable'), view: meta('viewport'), touch: await icon(document.querySelector('link[rel=apple-touch-icon]').href), icons: await Promise.all(m.icons.map(async (i) => ({ ...i, ...(await icon(i.src)) }))) };
    });
    t.ok(head.m.name === 'Lao Learn' && head.m.short_name === 'Lao Learn' && head.appTitle === 'Lao Learn' && head.title.endsWith('Lao Learn'), 'the name is "Lao Learn" everywhere');
    t.ok(head.m.display === 'standalone' && head.capable === 'yes' && head.view.includes('viewport-fit=cover'), 'it opens full screen, without Safari bars, right to the edges');
    t.ok(head.m.start_url === './' && head.m.scope === './' && !!head.m.id, 'it starts at its own address');
    t.ok(head.touch.w === 180 && head.touch.h === 180 && !head.touch.clear, `the Home Screen icon is 180 x 180 with no see-through parts (${JSON.stringify(head.touch)})`);
    t.ok(head.icons.length >= 2 && head.icons.every((i) => i.sizes === `${i.w}x${i.h}`) && ['192x192', '512x512'].every((x) => head.icons.some((i) => i.sizes === x)), 'the manifest icons have the sizes it says');
    // the insets of an iPhone 14 Pro: upright, then on its side
    const cdp = await ctx.newCDPSession(page);
    const spot = (sel) => page.evaluate((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width ? { l: r.left, t: r.top, r: innerWidth - r.right, b: innerHeight - r.bottom } : null; }, sel);
    const settle = () => page.evaluate(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch { a.cancel(); } } });
    await page.evaluate(() => { const o = window.__lao.app.offline; o.set({ phase: 'paused', why: 'offline', saved: 4e6, total: 9e6 }); });
    for (const [width, height, top, bottom, side] of [[393, 852, 59, 34, 0], [852, 393, 0, 21, 59]]) {
      await page.setViewportSize({ width, height });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom, left: side, right: side } });
      const how = side ? 'on its side' : 'upright';
      const inside = (r) => r && r.t >= top - 0.5 && r.b >= bottom - 0.5 && r.l >= side - 0.5 && r.r >= side - 0.5;
      for (const s of ['learn', 'review', 'words', 'settings']) {
        await go(page, s); await settle(); await page.evaluate(() => scrollTo(0, 0));
        const first = await page.evaluate(() => { const r = [...document.querySelectorAll('#screen .screen *')].filter((e) => e.children.length === 0 && e.textContent.trim() && !e.closest('svg')).map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }).filter((x) => x.width && x.height); return { t: Math.min(...r.map((x) => x.top)), l: Math.min(...r.map((x) => x.left)), r: Math.min(...r.map((x) => innerWidth - x.right)) }; });
        t.ok(first.t >= top && first.l >= side && first.r >= side, `${s}, ${how}: the text keeps clear of the notch (${JSON.stringify(first)})`);
      }
      await go(page, 'learn'); await settle();
      for (const b of ['#tabs button:first-child', '#tabs button:last-child', '#notice']) { const r = await spot(b); t.ok(inside(r), `${b}, ${how}: clear of the notch and the home bar (${JSON.stringify(r)})`); }
      const [bar, tabs] = [await spot('#notice'), await spot('#tabs')];
      t.ok(bar && bar.b >= height - tabs.t - 0.5, `the notice sits above the tabs, ${how}`);
      await page.evaluate(() => window.__lao.startLesson('1-1')); await page.waitForSelector('.foot .btn'); await settle();
      for (const b of ['.player .foot .btn.go', '.player button']) { const r = await spot(b); t.ok(inside(r), `${b} in a lesson, ${how}: clear of the notch and the home bar (${JSON.stringify(r)})`); }
      await page.evaluate(() => { window.__lao.app.session = null; document.querySelector('.player').remove(); document.documentElement.classList.remove('playing'); });
      await page.evaluate(() => window.__lao.app.go('drive')); await page.waitForTimeout(50); await settle();
      const d = await page.evaluate(() => [...document.querySelectorAll('.drive button, #screen button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width).every((r) => r.left >= 0 && r.right <= innerWidth)); t.ok(d, `drive mode fits, ${how}`);
      await go(page, 'learn');
    }
    await ctx.close();
  },

  async backup(t) {
    const { page, state, play } = await open(t);
    await play({ id: '1-1' });
    const before = await state();
    await go(page, 'settings');
    const [file] = await Promise.all([page.waitForEvent('download'), press(page, 'Save backup')]);
    const text = readFileSync(await file.path(), 'utf8');
    t.ok(/^lao-learn-backup-\d{4}-\d\d-\d\d\.json$/.test(file.suggestedFilename()), 'backup file name');
    const kept = JSON.parse(text).state;
    t.ok(['xp', 'days', 'streak', 'done', 'srs', 'counts', 'badges', 'corrections', 'letters', 'settings'].every((k) => JSON.stringify(kept[k]) === JSON.stringify(before[k])), 'the backup holds everything');
    await press(page, 'Erase all progress');
    await press(page, 'Keep my progress');
    t.ok((await state()).xp === before.xp, 'erasing can be called off');
    await page.waitForTimeout(250);
    await press(page, 'Erase all progress');
    await press(page, 'Erase everything');
    t.ok((await state()).xp === 0, 'progress is erased');
    await go(page, 'settings');
    const box = page.locator('input[type=file]');
    await box.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await page.waitForSelector('.toast', { timeout: 2000 });
    t.ok((await page.textContent('.toast')).includes('not a Lao Learn backup') && (await state()).xp === 0, 'a wrong file is turned away');
    await box.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await press(page, 'Use the backup');
    await page.waitForFunction(() => location.hash === '#/profile', null, { timeout: 2000 });
    const after = await state();
    t.ok(after.xp === before.xp && JSON.stringify(after.srs) === JSON.stringify(before.srs) && after.done['1-1'], 'the backup brings everything back');
    // the same by copy and paste
    await page.evaluate(() => { window.__lao.app.state.xp = 1; window.__lao.save(); });
    await go(page, 'settings');
    await press(page, 'Copy or paste');
    await page.fill('textarea', text);
    await press(page, 'Restore from this text');
    await press(page, 'Use the backup');
    await page.waitForFunction((xp) => window.__lao.app.state.xp === xp, before.xp, { timeout: 2000 });
    // a damaged save does not stop the app
    await page.evaluate(() => localStorage.setItem('lao-learn', '{"xp": 12,'));
    await page.reload();
    await page.waitForSelector('body.up', { timeout: 8000 });
    t.ok(await page.evaluate(() => localStorage.getItem('lao-learn-damaged') === '{"xp": 12,'), 'a damaged save is kept aside and the app still opens');
  },

  async corrections(t) {
    const { page, state } = await open(t);
    await go(page, 'words');
    await page.fill('.search', 'younger brother');
    t.ok(await page.locator('.word-row').count() === 1, 'search by English');
    await page.click('.word-main');
    await press(page, 'Suggest a fix');
    await page.fill('[name=lo]', 'ນ້ອງບ່າວ');
    await page.fill('[name=rom]', 'nɔ̂ɔng-baao');
    await page.fill('[name=note]', 'Said "both", with a comma');
    await press(page, 'Save fix');
    t.ok((await page.textContent('.word-row')).includes('ນ້ອງບ່າວ'), 'the word list shows the fix');
    t.ok(await page.evaluate(() => window.__lao.app.course.sentences.get('s03-06').lo.includes('ນ້ອງບ່າວ')), 'sentences use the fix');
    // a sentence, fixed from the result bar of a lesson
    await page.evaluate(() => { const L = window.__lao; L.startLesson('1-1'); });
    await page.click('.foot .btn.go');
    for (let i = 0; i < 20; i++) {
      const type = await page.evaluate(() => { const L = window.__lao; const { ex } = L.app.session; if (ex.type === 'card') { document.querySelector('.foot .btn').click(); return 'card'; }
        const a = L.solution(); if (ex.type === 'pairs') { for (const p of document.querySelectorAll('.pair[data-side=lo]')) { p.click(); document.querySelector(`.pair[data-side=en][data-id="${p.dataset.id}"]`).click(); } } else if (Array.isArray(a)) for (const w of a) [...document.querySelectorAll('.bank .tile')].find((x) => x.dataset.t === w).click(); else document.querySelectorAll('.opt')[a].click();
        if (ex.type !== 'pairs') document.querySelector('.foot .btn').click(); return ex.sentence ? 'sentence' : ex.type; });
      if (type === 'sentence') break;
      if (type !== 'card') { await page.waitForSelector('.foot.result'); await page.click('.foot .btn.go'); }
    }
    await page.click('[aria-label="Suggest a fix for this sentence"]');
    const sid = await page.evaluate(() => window.__lao.app.session.ex.sentence);
    await page.fill('[name=en]', 'A better sentence.');
    await press(page, 'Save fix');
    t.ok(await page.evaluate((id) => window.__lao.app.course.sentences.get(id).en === 'A better sentence.', sid), 'a sentence can be fixed during a lesson');
    await page.reload();
    await page.waitForSelector('body.up');
    t.ok(await page.evaluate((id) => window.__lao.app.course.sentences.get(id).en === 'A better sentence.' && window.__lao.app.course.byLao.has('ນ້ອງບ່າວ'), sid), 'fixes are still there after a restart');
    // export, then build it into a copy of the course with the PC tool
    await go(page, 'settings');
    await press(page, 'See and export');
    const [file] = await Promise.all([page.waitForEvent('download'), press(page, 'Export corrections.csv')]);
    const tmp = mkdtempSync(path.join(tmpdir(), 'lao-'));
    try {
      for (const d of ['app', 'tools', 'review', 'data']) cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
      const csv = path.join(tmp, 'corrections.csv');
      writeFileSync(csv, readFileSync(await file.path()));
      const out = execFileSync('python3', [path.join(tmp, 'tools', 'apply_corrections.py'), csv], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' } });
      t.ok(out.includes('2 corrections are in'), `the PC tool reads the file from the app: ${out}`);
      t.ok(readFileSync(path.join(tmp, 'app/content/units/u03.json'), 'utf8').includes('ນ້ອງບ່າວ'), 'the fix is in the course file');
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    await page.locator('.fix-list .linkish').first().click();
    await page.waitForFunction(() => window.__lao.app.course.byLao.has('ນ້ອງຊາຍ'), null, { timeout: 3000 });
    t.ok((await state()).corrections.length === 1, 'a fix can be undone');
    await go(page, 'settings');
    await press(page, 'Erase all progress'); await press(page, 'Erase everything');
    t.ok((await state()).corrections.length === 1, 'erasing progress keeps the fixes');
  },

  async skip(t) {
    const { page, state, play } = await open(t);
    await page.click('[data-lesson="4-1"]');
    await press(page, 'Take the test to skip to unit 4');
    t.ok((await page.textContent('.sheet h2, .sheet:last-child h2')) !== '', 'the test explains itself');
    await page.evaluate(() => document.querySelectorAll('.scrim, .sheet-wrap').forEach((x) => x.remove()));
    await page.reload(); await page.waitForSelector('body.up');
    let log = await play({ start: 'startSkip', args: [4], missEvery: 1 });
    clean(t, log, 'skip test, all wrong');
    let s = await state();
    t.ok(log.failed && log.wrongTried === 5 && !s.done['3-q'] && s.xp === 0, `failing the skip test opens nothing (${log.wrongTried} wrong)`);
    await press(page, 'Back to the path');
    await page.waitForSelector('.player', { state: 'detached' });
    log = await play({ start: 'startSkip', args: [4], missEvery: 6 }); // three wrong is fine
    clean(t, log, 'skip test');
    s = await state();
    t.ok(!log.failed && log.scored === 20 && s.done['3-q']?.skipped && !s.done['4-1'], 'passing the skip test opens the unit');
    t.ok(Object.keys(s.srs).length >= course.unit(1).words.length + course.unit(2).words.length + course.unit(3).words.length, 'skipped words are queued for review');
    t.ok(await page.evaluate(() => document.querySelector('[data-lesson="4-1"]').classList.contains('here')), 'the path moves to unit 4');
    // a failed unit quiz
    log = await play({ id: '1-q', missEvery: 1 });
    t.ok(log.failed && log.wrongTried === 4, `four wrong fails the quiz (${log.wrongTried})`);
    t.ok((await state()).hearts.n === 5, 'quizzes do not cost hearts');
    await press(page, 'Practice the tricky words');
    await page.waitForFunction(() => window.__lao.app.session?.title === 'Tricky words', null, { timeout: 2000 });
  },

  async hearts(t) {
    const { page, state, play } = await open(t, { query: `&at=${T0}` });
    let log = await play({ id: '1-1', missEvery: 1, real: true });
    clean(t, log, 'lesson, all wrong');
    let s = await state();
    t.ok(log.title === 'Out of hearts' && s.hearts.n === 0 && !s.done['1-1'], `five wrong ends the lesson (${log.title}, ${s.hearts.n})`);
    await press(page, 'Back to the path');
    await page.waitForSelector('.player', { state: 'detached' });
    await page.click('[data-lesson="1-1"]');
    t.ok((await page.textContent('.sheet')).includes('Your place is saved: 0 of'), 'the lesson is kept when the hearts run out');
    await press(page, 'Carry on', '.sheet .btn');
    await page.waitForSelector('.sheet >> text=No hearts left');
    await press(page, 'Practice for a heart');
    await page.waitForFunction(() => window.__lao.app.session, null, { timeout: 2000 });
    await page.evaluate(() => { window.__lao.app.session.close(); });
    await page.waitForSelector('.player', { state: 'detached' });
    log = await play({ start: 'startPractice', args: [], missEvery: 2, real: true });
    clean(t, log, 'practice');
    s = await state();
    t.ok(s.hearts.n === 1 && s.counts.practice === 1, `a practice brings one heart back, and mistakes there are free (${s.hearts.n})`);
    await page.click('[data-lesson="1-1"]');
    log = await play({ id: '1-1', carry: true });
    clean(t, log, 'lesson after a practice'); t.ok(log.done && log.begin.wrong === 5, `with a heart back, the lesson goes on where it stopped (${log.begin.wrong} mistakes)`);
    await page.evaluate((x) => { window.__lao.app.state = JSON.parse(x); window.__lao.save(); }, JSON.stringify(s));
    await page.close();
    const saved = { ...s, hearts: { n: 1, at: T0 } };
    const later = await open(t, { state: saved, query: `&at=${T0 + 65 * 60000}` });
    t.ok((await later.state()).hearts.n === 3, 'two hearts come back in 65 minutes');
    await go(later.page, 'settings');
    await later.page.locator('.switch', { hasText: 'Use hearts' }).click();
    await go(later.page, 'learn');
    t.ok((await later.page.textContent('.stat-b.hearts')).includes('∞'), 'hearts can be turned off');
    log = await later.play({ id: '1-1', missEvery: 2, real: true });
    t.ok(log.done && log.wrongTried > 4, 'with hearts off, mistakes never end a lesson');
  },

  /** Clips never play over the next question, and sound buttons never stay lit. */
  async clips(t) {
    const { page, ctx, play } = await open(t, { site: loud });
    await page.evaluate(() => { const { audio } = window.__lao.app; window.__played = []; const f = audio.playFile; audio.playFile = function playFile(...a) { window.__played.push([a[0], window.__lao.app.session?.steps ?? 'closed']); return f.apply(this, a); }; });
    // answer and go on at once, faster than the clip that follows an answer
    const log = await page.evaluate(async () => {
      const L = window.__lao; L.startLesson('1-2'); const s = L.app.session; const go = () => document.querySelector('.foot .btn.go'); const out = [];
      s.queue = s.list.filter((e) => e.type === 'pick' && e.dir === 'en').slice(0, 1).concat(s.list.filter((e) => e.type === 'toEnglish').slice(0, 1)); s.next();
      document.querySelectorAll('.opt')[L.solution()].click(); go().click(); window.__played.length = 0; go().click();
      out.push(s.ex.type); await new Promise((r) => setTimeout(r, 700)); out.push(window.__played.length); s.close(); await new Promise((r) => setTimeout(r, 500)); out.push(window.__played.length); return out;
    });
    t.ok(log[1] <= 1 && log[2] === log[1], `only the new question may speak (${log})`);
    // tap play, slow, play, slow quickly
    await page.waitForSelector('.player', { state: 'detached' });
    await page.evaluate((lo) => { window.__lao.app.go('words'); }, null); await page.waitForTimeout(200);
    const lit = await page.evaluate(async () => { const b = [...document.querySelectorAll('.snd-b')].slice(0, 4); for (const x of [...b, ...b]) { x.click(); await new Promise((r) => setTimeout(r, 30)); } await new Promise((r) => setTimeout(r, 1500)); return [b.length, document.querySelectorAll('.snd-b.on').length, window.__lao.app.audio.playing]; });
    t.ok(lit[0] > 1 && lit[1] === 0 && lit[2] === false, `no sound button stays lit after quick taps (${lit})`);
    await ctx.close();
  },

  /** A lesson that is cut off carries on, with nothing lost and nothing counted twice. */
  async autosave(t) {
    const { page, ctx, state, play } = await open(t, { site: loud, query: `&at=${T0}` });
    const again = async () => { await page.reload(); await page.waitForSelector('body.up'); }; // as if the phone had closed the app
    const same = (a, b, what) => t.ok(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)} | ${JSON.stringify(b)}`);
    // on a question that was not answered yet
    let half = await play({ id: '1-1', missEvery: 3, stopAt: 5 }); clean(t, half, 'first half');
    let before = await state(); await again();
    t.ok((await state()).hearts.n === before.hearts.n, 'hearts lost before stay lost');
    let log = await play({ id: '1-1', carry: true, stay: true }); clean(t, log, 'second half');
    same(log.begin, half.stopped, 'it comes back on the same question, with the same score');
    t.ok(/^Hello! \d+ of \d+ done/.test(log.offer) && log.title === 'Lesson complete', `it says how far you were, and ends normally (${log.offer}, ${log.title})`);
    let s = await state();
    t.ok(s.done['1-1'].n === 1 && s.xp >= 10 && s.xp <= 12 && s.done['1-1'].best < 1, `points count once, and earlier mistakes still count (${s.xp} XP, ${s.done['1-1'].best})`);
    t.ok(!Object.keys(s.open).length, 'nothing is left over after the end');
    await again(); t.ok(!await page.locator('.sheet').count() && (await state()).xp === s.xp, 'and nothing is offered again');
    // after a wrong answer, before Got it
    half = await play({ id: '1-2', missEvery: 2, stopAt: 2, stopHow: 'answered' });
    await again(); log = await play({ id: '1-2', carry: true });
    clean(t, log, 'after a wrong answer'); t.ok(log.begin.wrong === 1 && log.begin.queue === half.stopped.queue - 1 && log.done, 'a wrong answer still counts, and its question comes back later');
    // after the very last answer: only the end screen is missing
    const xp = (await state()).xp;
    await page.evaluate(() => { window.__lao.startLesson('1-3'); const x = window.__lao.app.session; x.queue = x.list.filter((e) => e.options).slice(0, 1); x.next(); document.querySelectorAll('.opt')[window.__lao.solution()].click(); document.querySelector('.foot .btn.go').click(); });
    await again(); await press(page, 'Carry on', '.sheet .btn'); await page.waitForSelector('.end-card h1');
    t.ok((await state()).xp > xp && (await state()).done['1-3']?.n === 1, 'closing the app after the last answer still gives the points');
    s = await state(); await again(); t.ok((await state()).xp === s.xp && !await page.locator('.sheet').count(), 'only once');
    // leaving on purpose: no question, no nagging, and the stop on the path says Carry on
    half = await play({ id: '1-4', missEvery: 4, stopAt: 4 });
    await page.click('.player-top .round'); await page.waitForSelector('.player', { state: 'detached' });
    t.ok((await page.textContent('.toast')).includes('Your place is saved'), 'leaving says the place is saved');
    t.ok((await page.textContent('.is-here .stop-label')).includes('Carry on'), 'the path says Carry on');
    await again(); t.ok(!await page.locator('.sheet').count(), 'the app does not ask about a lesson that was left on purpose');
    await page.click('[data-lesson="1-4"]'); log = await play({ id: '1-4', carry: true, stopAt: 1 }); same(log.begin, half.stopped, 'it carries on from the path');
    await page.click('.player-top .round'); await page.waitForSelector('.player', { state: 'detached' });
    await page.click('[data-lesson="1-4"]'); await press(page, 'Start over', '.sheet .btn'); await page.waitForSelector('.player');
    t.ok(await page.evaluate(() => { const x = window.__lao.app.session; return x.solved === 0 && x.wrong === 0 && !x.resumed; }), 'Start over starts from zero');
    await page.click('.player-top .round'); await page.waitForSelector('.player', { state: 'detached' });
    // Not now
    await play({ id: '1-4', stopAt: 2 }); await again(); await press(page, 'Not now', '.sheet .btn'); await page.waitForSelector('.sheet', { state: 'detached' });
    await again(); t.ok(!await page.locator('.sheet').count() && (await state()).open['lesson:1-4'], '"Not now" is asked once, and the place stays saved');
    // a quiz keeps its mistakes, also when one too many was made just before closing
    await page.evaluate(() => { const { app, G, save } = window.__lao; app.state.open = {}; G.skipTo(app.state, app.course, 2, app.now()); save(); });
    await play({ id: '1-q', missEvery: 1, stopAt: 3 }); await again();
    log = await play({ id: '1-q', carry: true, missEvery: 1, stopAt: 1, stopHow: 'answered' }); t.ok(log.begin.wrong === 3 && log.stopped.wrong === 4, `mistakes in a quiz are kept (${log.begin.wrong})`);
    await again(); await press(page, 'Carry on', '.sheet .btn'); await page.waitForSelector('.end-card h1');
    t.ok((await page.textContent('.end-card h1')) === 'Almost there', 'closing the app does not rescue a failed quiz'); await press(page, 'Back to the path');
    // the other kinds
    for (const [start, args] of [['startSkip', [3]], ['startPractice', []], ['startTones', []], ['startLetters', ['consonants', course.alphabet.consonants.slice(0, 12)]], ['startSpeaking', []]]) {
      await page.waitForSelector('.player', { state: 'detached' });
      half = await play({ start, args, stopAt: start === 'startSpeaking' ? 2 : 4 }); clean(t, half, start);
      await again(); log = await play({ start, args, carry: true }); clean(t, log, `${start}, second half`);
      same(log.begin, half.stopped, `${start} carries on`);
    }
    t.ok((await state()).counts.practice === 1 && Object.keys((await state()).letters).length > 0, 'practices count as usual');
    // tapping the same practice again offers the saved one, for a day
    await play({ start: 'startTones', args: [], stopAt: 3 }); await page.click('.player-top .round'); await page.waitForSelector('.player', { state: 'detached' });
    await page.evaluate(() => { window.__lao.startTones(); }); t.ok(/Tones\d+ of \d+ done/.test(await page.textContent('.sheet')), 'the same practice offers to carry on'); await page.keyboard.press('Escape');
    await page.evaluate(() => { const o = window.__lao.app.state.open['tones:all']; o.at -= 2 * 86400000; window.__lao.startTones(); }); await page.waitForSelector('.player');
    t.ok(await page.evaluate(() => !window.__lao.app.session.resumed), 'an old practice is not offered any more'); await page.click('.player-top .round'); await page.waitForSelector('.player', { state: 'detached' });
    // the course changed: the old questions may no longer be right
    await play({ id: '2-1', stopAt: 5 });
    await page.evaluate(() => { const { app, save } = window.__lao; const o = app.state.open['lesson:2-1']; o.texts++; save(); });
    await again(); t.ok(!await page.locator('.sheet').count(), 'a lesson whose words were changed starts fresh');
    // a backup takes the open lesson along, and nonsense in it does no harm
    await play({ id: '2-1', stopAt: 3 });
    await page.evaluate(() => { const { app, save } = window.__lao; app.state.open.junk = { at: 9e15, kind: 'x' }; app.state.open.junk2 = null; save(); });
    await again(); t.ok((await page.textContent('.sheet')).includes('Carry on'), 'a damaged entry is ignored');
    await press(page, 'Not now', '.sheet .btn');
    for (let i = 0; i < 9; i++) await page.evaluate((x) => { window.__lao.startLetters('consonants', window.__lao.app.course.alphabet.consonants); const z = window.__lao.app.session; z.id = `t${x}`; }, i).then(() => page.evaluate(() => { const z = window.__lao.app.session; z.next(); z.close(); }));
    t.ok(Object.keys((await state()).open).length === 6, 'only the last few are kept');
    t.ok(JSON.stringify(await state()).length < 400000, 'the save stays small');
    await ctx.close();
  },

  async streak(t) {
    let s = { onboarded: true, xp: 0 };
    const day = async (n, play = true) => {
      const p = await open(t, { state: s, query: `&at=${T0 + n * DAY}` });
      const news = await p.page.evaluate(() => document.querySelector('.sheet h2')?.textContent || ''); // it opens together with the first screen
      if (play) { await p.page.evaluate(() => { const L = window.__lao; L.G.addXp(L.app.state, 10, L.app.now()); L.save(); }); }
      s = await p.state();
      await p.ctx.close();
      return news;
    };
    await day(0); await day(1);
    t.ok(s.streak.count === 2, 'two days in a row');
    const news = await day(3);
    t.ok(news === 'Your streak is safe' && s.streak.count === 3 && s.streak.freezes === 0, `a freeze covers one missed day (${news})`);
    const lost = await day(6, false);
    t.ok(lost === 'Your streak ended' && s.streak.count === 0 && s.streak.best === 3, `then the streak ends (${lost})`);
    await day(6);
    t.ok(s.streak.count === 1, 'and starts again');
  },

  async review(t) {
   for (const site of [quiet, loud]) {
    const words = course.unit(1).words;
    const srs = Object.fromEntries(words.slice(0, 8).map((w) => [w.id, { box: 1, due: T0 - 1, seen: 1, miss: 0 }]));
    const { page, ctx, state, play } = await open(t, { site, state: { onboarded: true, srs, done: { '1-1': { n: 1, best: 1, at: T0 }, '1-2': { n: 1, best: 1, at: T0 } } }, query: `&at=${T0}` });
    t.ok(await page.locator('[data-tab=review] .pip').isVisible(), 'the Review tab shows that words are ready');
    await go(page, 'review');
    t.ok((await page.textContent('.hero h2')) === '8 words ready', 'words that are due are counted');
    const log = await play({ start: 'startPractice', args: [], missEvery: 5 });
    clean(t, log, 'review');
    const s = await state(); const ids = words.slice(0, 8).map((w) => w.id);
    t.ok(ids.every((id) => id in log.words), 'every word that is due gets practiced');
    t.ok(ids.some((id) => log.words[id]) && ids.some((id) => !log.words[id]), 'some were right and some wrong');
    t.ok(ids.every((id) => !log.words[id] || (s.srs[id].box === 2 && s.srs[id].due > T0 + 2 * DAY)), 'words you knew come back in three days');
    t.ok(ids.every((id) => log.words[id] || (s.srs[id].box === 0 && s.srs[id].due <= T0 + 60000)), 'missed words come back right away');
    await ctx.close();
   }
  },

  async letters(t) {
    for (const [name, site] of [['no sound', quiet], ['sound', loud]]) {
      const { page, ctx, state, play } = await open(t, { site });
      for (const kind of ['consonants', 'vowels', 'reading']) {
        await go(page, `alphabet/${kind}`);
        const log = await page.evaluate(playThrough, { start: 'startLetters', args: [kind, course.alphabet[kind].slice(0, 10)], missEvery: 4 }).catch((e) => ({ problems: [e.message.split('\n')[0]] }));
        clean(t, log, `${kind}, ${name}`);
        t.ok(log.scored >= 5, `${kind} practice, ${name}: ${log.scored} exercises`);
      }
      t.ok(Object.keys((await state()).letters).length > 8, 'letters you know are marked');
      const log = await play({ start: 'startTones', args: [], missEvery: 3 });
      clean(t, log, `tones, ${name}`);
      t.ok(name === 'sound' ? log.types.tone > 0 : !log.types.tone && log.types.toneRead > 0, `tone practice fits the clips there are, ${name}`);
      if (name === 'sound') {
        const sp = await play({ start: 'startSpeaking', args: [] });
        clean(t, sp, 'speaking');
        t.ok(sp.types.speak >= 1 && (await state()).counts.speak >= 1, 'speaking practice records and lets you rate yourself');
      }
      await go(page, 'tones');
      await page.locator('.set .btn').first().click();
      await page.waitForSelector('.player');
      await ctx.close();
    }
  },

  async drive(t) {
    const { page, state } = await open(t, { site: loud });
    await go(page, 'drive');
    await page.evaluate(() => { const c = window.__lao.app.state.settings.drive; c.minutes = 0.4; c.pause = 2; });
    await press(page, 'Start driving');
    await page.waitForSelector('.player.drive', { timeout: 5000 });
    await page.waitForFunction(() => !window.__lao.app.audio.el.paused && window.__lao.app.audio.el.currentTime > 0.1, null, { timeout: 5000 });
    const info = await page.evaluate(() => { const { track } = window.__lao.app.session; return { ms: track.ms, real: window.__lao.app.audio.el.duration * 1000, marks: track.marks.map((m) => [m.at, m.lao, m.end]) }; });
    t.ok(Math.abs(info.ms - info.real) < 60, `the track is as long as planned (${info.ms} and ${info.real})`);
    t.ok(info.marks.every(([a, l, e]) => l - a >= 2000 && e > l), 'every item has a pause before the Lao');
    t.ok(await page.locator('.drive-lo.hide').count() === 1, 'the Lao is hidden during the pause');
    const first = await page.textContent('.drive-en');
    await page.click('[aria-label=Next]'); await page.waitForTimeout(150);
    const second = await page.textContent('.drive-en');
    t.ok(first === course.unit(1).words[0].en && second === course.unit(1).words[1].en, `Next moves on (${first}, ${second})`);
    await page.click('[aria-label=Previous]'); await page.waitForTimeout(100);
    t.ok(await page.textContent('.drive-en') === first, 'Previous goes back');
    await page.evaluate((s) => { window.__lao.app.audio.el.currentTime = s; }, info.marks[0][1] / 1000 + 0.05);
    await page.waitForSelector('.drive-lo:not(.hide)', { timeout: 2000 });
    await page.click('[aria-label=Pause]');
    t.ok(await page.evaluate(() => window.__lao.app.audio.el.paused), 'Pause works');
    await page.click('[aria-label=Play]');
    await page.evaluate(() => { const { el } = window.__lao.app.audio; el.currentTime = el.duration - 0.1; });
    await page.waitForSelector('text=Nice driving', { timeout: 4000 });
    t.ok((await state()).counts.drive === 1 && (await state()).xp === 10, 'finishing earns XP');
    await page.click('.player.drive [aria-label=Stop]');
    t.ok(await page.locator('.player').count() === 0, 'it closes');
    // no clips: cards on screen
    const q = await open(t); await go(q.page, 'drive');
    await q.page.evaluate(() => { const c = window.__lao.app.state.settings.drive; c.minutes = 0.3; c.pause = 0; });
    await press(q.page, 'Start the cards');
    t.ok(await q.page.locator('.drive-lo.hide').count() === 1, 'cards start with the English');
    await q.page.waitForSelector('.drive-lo:not(.hide)', { timeout: 2000 });
    for (let i = 0; i < 3; i++) await q.page.click('[aria-label=Next]');
    await q.page.waitForSelector('text=Nice driving', { timeout: 8000 });
  },

  async settings(t) {
    const { page, state } = await open(t);
    await go(page, 'words');
    t.ok(await page.locator('.word-row .rom').first().isVisible(), 'pronunciation shows at first');
    await go(page, 'settings');
    await page.locator('.switch', { hasText: 'Show pronunciation' }).click();
    await go(page, 'words');
    t.ok(!await page.locator('.word-row .rom').first().isVisible(), 'pronunciation can be hidden');
    await page.click('.word-main');
    t.ok(!await page.locator('.word-card .word-rom').isVisible(), 'also on the word card');
    await page.evaluate(() => { window.__lao.startLesson('1-1'); });
    await page.click('.foot .btn.go');
    t.ok(!await page.locator('.player .rom').first().isVisible(), 'also in lessons');
    await page.reload(); await page.waitForSelector('body.up'); await go(page, 'settings');
    const color = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const light = await color();
    await press(page, 'Dark', '.seg button'); await page.waitForTimeout(400);
    t.ok(await color() !== light && await page.getAttribute('html', 'data-theme') === 'dark', 'dark mode');
    await press(page, 'Modern', '.seg button');
    t.ok(await page.evaluate(() => getComputedStyle(document.querySelector('.font-demo')).fontFamily.includes('Modern')), 'the modern Lao font');
    await press(page, '50 XP', '.seg button');
    await page.reload(); await page.waitForSelector('body.up');
    const s = await state();
    t.ok(s.settings.goal === 50 && s.settings.theme === 'dark' && s.settings.font === 'modern' && !s.settings.rom, 'settings are kept');
    await go(page, 'learn');
    t.ok((await page.textContent('.statbar')).includes('/ 50 XP'), 'the daily goal changes');
    await go(page, 'settings');
    await press(page, 'Sources and licenses'); await press(page, 'Read the full license texts');
    await page.waitForSelector('.licenses');
    t.ok(/SIL OPEN FONT LICENSE[\s\S]*UNICODE LICENSE/i.test(await page.textContent('.licenses')), 'the license texts come with the app');
    // search
    await go(page, 'words');
    for (const [q, want] of [['sabai', 'ສະບາຍດີ'], ['ຂອບໃຈ', 'ຂອບໃຈ'], ['Water', 'ນ້ຳ'], ['kin', 'ກິນ'], ['khop jai', 'ຂອບໃຈ']]) { await page.fill('.search', q); t.ok((await page.locator('.word-list').textContent()).includes(want), `search finds ${want} for "${q}"`); }
    await page.fill('.search', 'zzzz'); t.ok(await page.locator('.empty').isVisible(), 'an empty search says so');
    await page.fill('.search', '');
    const unsure = [...course.words.values()].filter((w) => w.status === 'unverified').length;
    t.ok(await page.locator('select option[value=flag]').count() === (unsure ? 1 : 0), 'the filter for unverified words is there only when there are any');
    await page.selectOption('select', 'u3'); t.ok(await page.locator('.word-row').count() === course.unit(3).words.length, 'the words of one unit can be listed');
    if (unsure) { await page.selectOption('select', 'flag'); t.ok(await page.locator('.word-row').count() === unsure, 'the unverified words can be listed'); }
  },

  async welcome(t) {
    const { page, state } = await open(t, { state: {}, home: false });
    t.ok(await page.locator('.install').isVisible(), 'Safari on iPhone is told how to add the app to the Home Screen');
    await press(page, 'Carry on in Safari');
    await page.locator('.goal').nth(2).click();
    await press(page, 'Start lesson 1');
    await page.waitForSelector('.player');
    t.ok((await state()).settings.goal === 30 && (await state()).onboarded, 'the goal is saved');
    // hold a Lao answer to see what it means, without choosing it
    await page.click('.foot .btn.go');
    for (let i = 0; i < 25; i++) {
      const found = await page.evaluate(() => { const L = window.__lao; const s = L.app.session; const o = document.querySelector('.opt .lw, .bank .tile'); if (o && s.ex.type !== 'card') return true;
        if (s.ex.type === 'card') { document.querySelector('.foot .btn').click(); return false; }
        const a = L.solution(); if (s.ex.type === 'pairs') { for (const p of document.querySelectorAll('.pair[data-side=lo]')) { p.click(); document.querySelector(`.pair[data-side=en][data-id="${p.dataset.id}"]`).click(); } } else { document.querySelectorAll('.opt')[a].click(); document.querySelector('.foot .btn').click(); } return false; });
      if (found) break;
      if (await page.locator('.foot.result').count()) await page.click('.foot .btn.go');
    }
    const el = page.locator('.opt:has(.lw), .bank .tile').first(); const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
    t.ok(await page.locator('.peek, .toast, .sheet').count() > 0, 'holding a Lao answer shows its meaning');
    await page.evaluate(() => { document.querySelectorAll('.peek').forEach((x) => x.remove()); });
  },

  async sizes(t) {
    // smallest iPhone, a standard one, the largest, and a phone on its side
    const states = { onboarded: true, xp: 900, done: { '1-1': { n: 1, best: 1, at: T0 } }, srs: Object.fromEntries(course.unit(1).words.map((w, i) => [w.id, { box: i % 5, due: T0, seen: 2, miss: 1 }])), corrections: [] };
    await Promise.all([[320, 568], [375, 667], [430, 932], [844, 390]].map(async ([width, height]) => {
      const { page, ctx } = await open(t, { site: loud, size: { width, height }, state: states });
      const wide = () => page.evaluate(() => [...document.querySelectorAll('#screen *, .player *, .sheet *, #tabs *')].filter((el) => { if (el.closest('svg, .confetti, .bank-pic, .river, .stops')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1.5 || r.left < -1.5); }).slice(0, 2).map((el) => `${el.className} ${el.textContent.slice(0, 30)}`));
      for (const s of ['learn', 'review', 'alphabet', 'alphabet/vowels', 'alphabet/marks', 'alphabet/reading', 'tones', 'words', 'profile', 'settings', 'drive']) {
        await go(page, s);
        t.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${s} fits ${width} px`);
        const out = await wide(); t.ok(!out.length, `${s} at ${width} px: ${out}`);
        const small = await page.evaluate(() => [...document.querySelectorAll('#screen button, #tabs button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 36 || r.width < 36) && !b.matches('.linkish, .lw'); }).slice(0, 2).map((b) => `${b.className} ${Math.round(b.getBoundingClientRect().height)}`));
        t.ok(!small.length, `${s} at ${width} px has small buttons: ${small}`);
      }
      for (const id of ['1-1', '7-4', '12-4']) {
        const log = await page.evaluate(playThrough, { id, missEvery: 3 }).catch((e) => ({ problems: [e.message.split('\n')[0]] }));
        clean(t, log, `${id} at ${width} px`);
      }
      // the button at the bottom is always reachable
      await page.evaluate(() => window.__lao.startLesson('12-5')); await page.waitForSelector('.foot .btn');
      await page.evaluate(() => { for (const a of document.querySelector('.player').getAnimations({ subtree: true })) { try { a.finish(); } catch { a.cancel(); } } });
      const foot = await page.locator('.foot .btn.go').boundingBox();
      t.ok(foot.y + foot.height <= height + 1, `the main button is on screen at ${width}x${height} (ends at ${Math.round(foot.y + foot.height)})`);
      await ctx.close();
    }));
  },
};

const pick = process.env.ONLY?.split(',') || Object.keys(tests);
const queue = pick.slice();
await Promise.all([1, 2, 3, 4].map(async () => {
  while (queue.length) {
    const name = queue.shift(); const t = new Report(name);
    try { await tests[name](t); } catch (e) { t.ok(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')} ${e.stack.match(/screens\.test\.mjs:\d+/)?.[0] || ''}`); }
    t.end();
  }
}));
for (const s of [quiet, loud]) { if (s.missing.length) { console.log('FAIL missing files:', [...new Set(s.missing)].join(', ')); process.exitCode = 1; } await s.close(); }
await browser.close();

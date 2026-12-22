// Tests everything around the lessons in the real app: offline use, backups, corrections, skip tests,
// hearts, streaks, letter and tone practice, drive mode, settings and small screens.
//   ONLY=offline,hearts   only some of the tests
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

async function open(t, { site = quiet, state = { onboarded: true }, query = '', sw = false, size = { width: 390, height: 844 }, ctx } = {}) {
  const own = !ctx;
  ctx ||= await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: size, reducedMotion: 'reduce', permissions: ['microphone'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => t.ok(false, `error in the page: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !page.expectErrors) t.ok(false, `console: ${m.text()}`); });
  if (own) await page.addInitScript((s) => { if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify(s)); }, state);
  await page.goto(`${site.url}?test${sw ? '' : '&nosw'}${query}`);
  await page.waitForSelector('body.up', { timeout: 8000 });
  return { page, ctx, state: () => page.evaluate(() => JSON.parse(localStorage.getItem('lao-learn'))), play: (o) => page.evaluate(playThrough, o) };
}
const go = async (page, where) => { await page.evaluate((w) => window.__lao.app.go(w), where); await page.waitForTimeout(30); };
const press = (page, name, sel = 'button') => page.locator(sel, { hasText: name }).first().click();
const clean = (t, log, what) => { for (const p of log.problems) t.ok(false, `${what}: ${p}`); };

const tests = {
  async offline(t) {
    const site = await serve({ sound: { lo: ['ສະບາຍດີ', 'ຂອບໃຈ'], en: ['hello'] } });
    const { page, ctx, play } = await open(t, { site, sw: true });
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => { if (navigator.serviceWorker.controller) r(); else navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); })));
    const stored = await page.evaluate(async () => { await window.__lao.app.audio.storeAll(); return [await window.__lao.app.audio.stored(), window.__lao.app.audio.files().length]; });
    t.ok(stored[0] === 5 && stored[1] === 5, `all clips are saved on the phone (${stored})`);
    page.expectErrors = true;
    await page.close();
    site.close(); // the server is really gone
    await ctx.setOffline(true);
    const p2 = await open(t, { site, sw: true, ctx }).catch((e) => { t.ok(false, `the app does not open offline: ${e.message.split('\n')[0]}`); });
    if (!p2) return;
    t.ok(await p2.page.evaluate(() => !navigator.onLine), 'the phone is offline');
    for (const s of ['review', 'alphabet', 'alphabet/reading', 'tones', 'words', 'profile', 'settings', 'drive', 'learn']) { await go(p2.page, s); t.ok(await p2.page.locator('#screen .screen').count() === 1, `${s} opens offline`); }
    t.ok(await p2.page.evaluate(async () => { const { audio } = window.__lao.app; return audio.has('ສະບາຍດີ') && await audio.play('ສະບາຍດີ'); }), 'a clip plays offline');
    const pics = await p2.page.evaluate(async () => (await fetch('./img/pics.svg')).ok && (await fetch('./icons/icon-192.png')).ok && document.fonts.check('20px "Lao Looped"', 'ກ'));
    t.ok(pics, 'pictures and the Lao font are there offline');
    const log = await p2.play({ id: '1-1', missEvery: 4 });
    clean(t, log, 'offline lesson');
    t.ok(log.done, 'a lesson can be finished offline');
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
      for (const d of ['app', 'tools', 'review']) cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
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
    await page.waitForFunction(() => window.__lao.app.session?.title === 'Practice', null, { timeout: 2000 });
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
    await press(page, 'Start lesson');
    await page.waitForSelector('.sheet >> text=No hearts left');
    await press(page, 'Practice for a heart');
    await page.waitForFunction(() => window.__lao.app.session, null, { timeout: 2000 });
    await page.evaluate(() => { window.__lao.app.session.close(); });
    await page.waitForSelector('.player', { state: 'detached' });
    log = await play({ start: 'startPractice', args: [], missEvery: 2, real: true });
    clean(t, log, 'practice');
    s = await state();
    t.ok(s.hearts.n === 1 && s.counts.practice === 1, `a practice brings one heart back, and mistakes there are free (${s.hearts.n})`);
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

  async streak(t) {
    let s = { onboarded: true, xp: 0 };
    const day = async (n, play = true) => {
      const p = await open(t, { state: s, query: `&at=${T0 + n * DAY}` });
      const news = await p.page.locator('.sheet h2').first().textContent({ timeout: 120 }).catch(() => '');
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
    const words = course.unit(1).words;
    const srs = Object.fromEntries(words.slice(0, 8).map((w) => [w.id, { box: 1, due: T0 - 1, seen: 1, miss: 0 }]));
    const { page, state, play } = await open(t, { state: { onboarded: true, srs, done: { '1-1': { n: 1, best: 1, at: T0 }, '1-2': { n: 1, best: 1, at: T0 } } }, query: `&at=${T0}` });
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
    await page.selectOption('select', 'flag');
    t.ok(await page.locator('.word-row').count() === [...course.words.values()].filter((w) => w.status === 'unverified').length, 'the unverified words can be listed');
  },

  async welcome(t) {
    const { page, state } = await open(t, { state: {} });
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
    // leaving half way asks first
    await page.evaluate(() => { document.querySelectorAll('.peek').forEach((x) => x.remove()); });
  },

  async sizes(t) {
    // smallest iPhone, a standard one, the largest, and a phone on its side
    const states = { onboarded: true, xp: 900, done: { '1-1': { n: 1, best: 1, at: T0 } }, srs: Object.fromEntries(course.unit(1).words.map((w, i) => [w.id, { box: i % 5, due: T0, seen: 2, miss: 1 }])), corrections: [] };
    await Promise.all([[320, 568], [375, 667], [430, 932], [844, 390]].map(async ([width, height]) => {
      const { page, ctx } = await open(t, { site: loud, size: { width, height }, state: states });
      const wide = () => page.evaluate(() => [...document.querySelectorAll('#screen *, .player *, .sheet *, #tabs *')].filter((el) => { if (el.closest('.table-scroll, svg, .confetti, .bank-pic, .river, .stops')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1.5 || r.left < -1.5); }).slice(0, 2).map((el) => `${el.className} ${el.textContent.slice(0, 30)}`));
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
for (const s of [quiet, loud]) { if (s.missing.length) { console.log('FAIL missing files:', [...new Set(s.missing)].join(', ')); process.exitCode = 1; } s.close(); }
await browser.close();

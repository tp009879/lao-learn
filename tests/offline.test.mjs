// Tests the finished app the way a phone uses it: open it once, lose the network, close it, open it again.
// The server behaves like Cloudflare Pages, and every "close" ends the whole browser.
//   ENGINE=chromium|webkit   only one engine
//   ONLY=units,update        only some of the tests
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { load, Report } from './load.mjs';
import { buildCopy, serve } from './server.mjs';
import { playThrough } from './play.mjs';
import { chromium, webkit, profile } from './browsers.mjs';

const course = await load();
const texts = course.audioTexts();
const few = { lo: texts.lo.slice(0, 150), en: texts.en.slice(0, 100), ms: 120 }; // 400 clips are enough for most tests
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const URL_ = (site) => `${site.url}?test`;

// ---------- run inside the page ----------
const info = () => { const o = window.__lao.app.offline; return { phase: o.phase, why: o.why, saved: o.saved, total: o.total, version: document.querySelector('meta[name=app-version]').content, current: o.current?.version, update: o.update && { version: o.update.version, ready: o.update.ready } }; };
const isReady = () => window.__lao.app.offline.phase === 'ready';
const bar = () => { const b = document.getElementById('notice'); return b.hidden ? '' : b.textContent; };
const progress = () => { const s = JSON.parse(localStorage.getItem('lao-learn')); return { xp: s.xp, done: Object.keys(s.done).sort().join(), words: Object.keys(s.srs).length, streak: s.streak.count, goal: s.settings.goal }; };
/** Every saved file with the fingerprint of what is really in it, worked out without the app's own code. */
const savedFiles = async () => {
  const c = await caches.open('lao-files'); const out = {};
  for (const r of await c.keys()) { const u = new URL(r.url); const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await (await c.match(r)).arrayBuffer())); out[u.pathname.slice(1)] = [...d].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  return out;
};
// Replacing a clip in the few milliseconds while it loads, which no person can do, may lock up GStreamer,
// the sound library that WebKit uses on Linux (iPhones have Apple's own). So WebKit hears each clip out.
const play = (w, o) => w.evaluate(playThrough, { calm: !!w.calm, ...o });
const flat = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x)); // WebKit's driver shuffles the fields
const same = (a, b) => { if (flat(a) !== flat(b) && process.env.SHOW) console.log(`    ${flat(a)}\n    ${flat(b)}`); return flat(a) === flat(b); };

/** What is in the published folder, apart from the files the phone does not keep. */
function published(dist) {
  const out = {};
  const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p); else out[path.relative(dist, p)] = createHash('sha256').update(readFileSync(p)).digest('hex'); } };
  walk(dist);
  for (const f of ['sw.js', '404.html', '_headers', 'precache.json']) delete out[f];
  return out;
}
/** Tap Update once it can be seen, and wait for the app to restart. */
async function tapUpdate(w) {
  await w.until(() => { const b = document.querySelector('#notice .btn'); return !document.getElementById('notice').hidden && b?.textContent === 'Update'; }, null, { what: 'the Update button' });
  await w.evaluate(() => { window.__mark = 'old page'; setTimeout(() => document.querySelector('#notice .btn').click(), 0); });
  await w.until(() => window.__mark !== 'old page' && document.body.classList.contains('up'), null, { what: 'the app to restart' });
}
const downloads = (site) => site.hits.filter((p) => !['precache.json', 'sw.js'].includes(p));

const tests = {
  /** Open once, network off, close, open again, then a lesson in every unit. */
  async units(t, engine, { sound = few } = {}) {
    const site = await serve({ sound }); const phone = profile();
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    const seen = [];
    while (seen.length < 4000) { const i = await w.evaluate(() => { const o = window.__lao.app.offline; return { phase: o.phase, saved: o.saved, total: o.total, says: document.getElementById('notice').textContent }; }); if (i.phase === 'saving') { seen.push(i.saved / i.total); t.ok(!i.says.includes('Ready to use offline'), 'it does not say ready while saving'); } if (i.phase === 'ready' || i.phase === 'paused') break; await wait(25); }
    t.ok(seen.length > 0 && seen.every((x, i) => !i || x >= seen[i - 1]) && seen.every((x) => x <= 1), `progress is shown and only goes up (${seen.length} readings)`);
    await w.until(isReady);
    const inPhone = await w.evaluate(savedFiles); const online = published(site.dist);
    t.ok(same(Object.keys(inPhone).sort(), Object.keys(online).sort()), `every published file is on the phone (${Object.keys(inPhone).length} of ${Object.keys(online).length})`);
    t.ok(Object.keys(online).every((f) => inPhone[f] === online[f]), 'and every one is byte for byte the same');
    t.ok(await w.until(() => { const b = document.getElementById('notice'); return !b.hidden && b.textContent.includes('Ready to use offline'); }), 'it says "Ready to use offline"');
    t.ok(!w.outside.length, `nothing is loaded from other sites: ${w.outside.slice(0, 3)}`);
    await w.close();
    await site.stop(); // nobody answers any more

    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until(isReady, null, { what: 'ready offline' });
    for (const s of ['review', 'alphabet', 'alphabet/reading', 'tones', 'words', 'profile', 'settings', 'drive', 'learn']) {
      await w.evaluate((x) => window.__lao.app.go(x), s);
      t.ok(await w.until(() => document.querySelectorAll('#screen .screen').length === 1), `${s} opens offline`);
    }
    t.ok(await w.evaluate(async () => { await document.fonts.load('20px "Lao Looped"', 'ກ'); return document.fonts.check('20px "Lao Looped"', 'ກ') && (await fetch('./img/pics.svg')).ok && (await fetch('./licenses.txt')).ok; }), 'fonts, pictures and license texts are there offline');
    const kinds = {};
    for (const u of course.units) {
      await w.evaluate((n) => { const { app, G, save } = window.__lao; if (n > 1) G.skipTo(app.state, app.course, n, Date.now()); save(); app.refresh(); }, u.id);
      const id = u.lessonIds[(u.id - 1) % 5]; // a different lesson each time: 1-1, 2-2, 3-3 ...
      const log = await play(w, { id, missEvery: 4 });
      for (const p of log.problems) t.ok(false, `${id} offline: ${p}`);
      t.ok(log.done, `lesson ${id} is finished offline`);
      for (const [k, n] of Object.entries(log.types)) kinds[k] = (kinds[k] || 0) + n;
    }
    if (sound) {
      t.ok(kinds.listen > 0, `listening exercises work offline (${kinds.listen || 0})`);
      await w.until(() => !window.__lao.app.audio.playing);
      t.ok(await w.evaluate((lo) => window.__lao.app.audio.play(lo), sound.lo[0]), 'a clip plays offline');
    }
    const before = await w.evaluate(progress);
    // the app is closed in the middle of a lesson, with no network
    const half = await play(w, { id: '12-3', missEvery: 3, stopAt: 5 });
    await w.close();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    const rest = await play(w, { id: '12-3', carry: true });
    for (const p of [...half.problems, ...rest.problems]) t.ok(false, `cut-off lesson: ${p}`);
    t.ok(same(rest.begin, half.stopped) && rest.done, 'a lesson that was cut off carries on at the same question');
    t.ok(same((await w.evaluate(progress)).done.split(',').filter((x) => !before.done.split(',').includes(x)), ['12-3']), 'and counts as finished');
    const later = await w.evaluate(progress);
    await w.close();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    t.ok(same(await w.evaluate(progress), later) && later.xp > before.xp, 'progress is still there after closing and opening again');
    t.ok(await w.until(isReady) && !(await w.evaluate(bar)).includes('Update'), 'and the app is still ready');
    t.ok(!w.errors.length, `errors in the page: ${w.errors.slice(0, 3)}`);
    await w.close(); await site.close(); phone.remove();
  },
  /** The same without any clips, which is how the app ships until they are made. */
  silent: (t, engine) => tests.units(t, engine, { sound: null }),

  /** Cut the download off twice: once by losing the network, once by closing the app. */
  async cut(t, engine) {
    const site = await serve({ sound: few }); const phone = profile();
    const all = Object.keys(published(site.dist)).length;
    let left = 200; site.gate = () => left-- > 0; // then every connection drops
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until(() => window.__lao.app.offline.phase === 'paused', null, { what: 'the download to stop' });
    const first = await w.evaluate(info);
    t.ok(first.saved > 0 && first.saved < first.total, `part of it is saved (${Math.round((first.saved / first.total) * 100)}%)`);
    const words = await w.until(() => { const b = document.getElementById('notice').textContent; return /^Download/.test(b) && b; }, null, { what: 'the message that it stopped' });
    t.ok(/Download (paused|stopped) at \d+%/.test(words) && !words.includes('Ready'), `it says where it stopped, and not "ready" (${words})`);
    const got = Object.keys(await w.evaluate(savedFiles)).length;
    // a lesson in between, with most of the clips missing
    const log = await play(w, { id: '1-1', missEvery: 4 }); t.ok(log.done, 'a lesson can be finished while the download is stopped');
    const kept = await w.evaluate(progress);
    await w.close();
    // no network at all: the app itself was saved first, so it opens, but it must not say it is ready
    await site.stop();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until(() => window.__lao.app.offline.phase === 'paused', null, { what: 'paused offline' });
    t.ok(!(await w.evaluate(bar)).includes('Ready'), 'reopened offline half way, it does not claim to be ready');
    t.ok(same(await w.evaluate(progress), kept), 'progress is kept after the cut');
    await w.close();
    // back online: only what is missing is fetched, and closing the app half way loses nothing
    await site.start(); site.hits.length = 0; left = 1e9; site.slow = 25;
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until((n) => window.__lao.app.offline.phase === 'saving' && window.__lao.app.offline.saved > n, first.saved + 40000, { what: 'the download to carry on' });
    t.ok((await w.evaluate(info)).saved >= first.saved, 'it starts from where it stopped, not from zero');
    await w.close();
    const second = downloads(site).length;
    site.hits.length = 0; site.slow = 0;
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until(isReady);
    const third = downloads(site).length;
    t.ok(got + second + third <= all + 3 * 7, `no file is downloaded twice, apart from the few under way when it stopped (${got} + ${second} + ${third} for ${all})`);
    const inPhone = await w.evaluate(savedFiles); const online = published(site.dist);
    t.ok(Object.keys(online).every((f) => inPhone[f] === online[f]), 'in the end every file is there and correct');
    t.ok(await w.until(() => { const b = document.getElementById('notice'); return !b.hidden && b.textContent.includes('Ready to use offline'); }), 'and only now it says so');
    t.ok(same(await w.evaluate(progress), kept), 'progress is still the same');
    await w.close(); await site.close(); phone.remove();
  },

  /** A new version: offered, never forced, never during a lesson, and progress stays. */
  async update(t, engine) {
    const site = await serve({ sound: few }); const phone = profile(); const v1 = site.dist;
    const next = buildCopy({ sound: few, change: (dir, edit) => { edit('app/content/units/u01.json', (s) => s.replace('"title": "Greetings"', '"title": "Greetings, new"')); edit('app/js/sfx.js', (s) => `${s}\n// changed\n`); } });
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    const old = (await w.evaluate(info)).version;
    await w.evaluate(() => { const { app, save } = window.__lao; app.state.settings.goal = 30; app.offline.shown(); app.offline.set(); save(); });
    t.ok((await play(w, { id: '1-1', missEvery: 4 })).done, 'a lesson on the old version');
    t.ok(!(await w.evaluate(info)).update, 'no update is offered when there is none');

    // the new version goes online while a lesson is open
    await w.evaluate(() => { window.__lao.startLesson('1-2'); window.__mark = 'same page'; });
    site.dist = next.dist; site.hits.length = 0;
    await w.evaluate(() => window.dispatchEvent(new Event('online')));
    await w.until(() => window.__lao.app.offline.update?.ready, null, { what: 'the update to be saved' });
    const fetched = downloads(site);
    t.ok(fetched.length === 3, `only the files that changed are downloaded (${fetched})`);
    await wait(400);
    const hidden = await w.evaluate(() => { const b = document.getElementById('notice').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { same: window.__mark === 'same page', lesson: !!window.__lao.app.session, covered: !e?.closest('#notice') }; });
    t.ok(hidden.same && hidden.lesson, 'the lesson goes on undisturbed');
    t.ok(hidden.covered, 'the Update button cannot be seen or tapped during the lesson');
    await w.evaluate(() => { document.querySelector('#notice .btn').click(); }); await wait(300);
    t.ok(await w.evaluate(() => window.__mark === 'same page' && !!window.__lao.app.session), 'even a stray tap on it does nothing during a lesson');
    await w.evaluate(() => { const L = window.__lao; L.app.session = null; document.querySelector('.player')?.remove(); document.documentElement.classList.remove('playing'); });
    t.ok((await play(w, { id: '1-2' })).done && (await w.evaluate(info)).version === old, 'the lesson is finished on the old version');
    t.ok(await w.until(() => { const b = document.getElementById('notice'); return !b.hidden && /new version is ready.*Update/.test(b.textContent); }), 'afterwards the Update button is there');
    const before = await w.evaluate(progress);
    await w.close();

    // not tapping it changes nothing, online or offline
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    t.ok((await w.evaluate(info)).version === old, 'closing and opening does not update by itself');
    await w.until(() => window.__lao.app.offline.update?.ready); await w.close();
    await site.stop();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    t.ok((await w.evaluate(info)).version === old, 'the old version still works offline');
    await w.close(); await site.start();

    // tap it
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await tapUpdate(w);
    const after = await w.evaluate(info);
    t.ok(after.version === next.version && after.version !== old, 'one tap brings the new version');
    t.ok(await w.evaluate(() => document.querySelector('.unit-block').textContent.includes('Greetings, new')), 'the new text is on screen');
    t.ok(same(await w.evaluate(progress), before) && before.goal === 30 && before.done.includes('1-1'), 'progress and settings are the same after the update');
    await w.until(isReady); await w.until(() => !window.__lao.app.offline.running);
    const inPhone = await w.evaluate(savedFiles); const online = published(site.dist);
    t.ok(same(Object.keys(inPhone).sort(), Object.keys(online).sort()) && Object.keys(online).every((f) => inPhone[f] === online[f]), 'the phone holds exactly the new version, and the old files are gone');
    t.ok(await w.evaluate(async () => (await (await caches.open('lao-files')).keys()).length) === Object.keys(online).length, 'nothing is left over');
    await w.close(); await site.stop();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    t.ok((await w.evaluate(info)).version === next.version && same(await w.evaluate(progress), before), 'the new version works offline too, with the same progress');
    t.ok((await play(w, { id: '1-3' })).done, 'and a lesson can be finished on it');
    t.ok(!w.errors.length, `errors in the page: ${w.errors.slice(0, 3)}`);
    await w.close(); site.dist = v1; await site.close(); next.remove(); phone.remove();
  },

  /** An update that is cut off, and a new version that goes online during the very first download. */
  async updatecut(t, engine) {
    const site = await serve({ sound: few }); const phone = profile(); const v1 = site.dist;
    const more = { lo: texts.lo.slice(0, 300), en: few.en, ms: 144 }; // every clip is different and there are more of them
    const next = buildCopy({ sound: more });
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    const old = (await w.evaluate(info)).version;
    await play(w, { id: '1-1' }); const kept = await w.evaluate(progress);
    await w.close();
    site.dist = next.dist; let left = 120; site.gate = (p) => p === 'precache.json' || p === 'sw.js' || left-- > 0;
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until(() => window.__lao.app.offline.update && !window.__lao.app.offline.running, null, { what: 'the update to be cut off' });
    t.ok(!(await w.evaluate(info)).update.ready && !/Update/.test(await w.evaluate(bar)), 'half an update is not offered');
    t.ok((await w.evaluate(info)).phase === 'ready', 'the version in use is still ready');
    await w.close(); await site.stop();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    t.ok((await w.evaluate(info)).version === old && (await play(w, { id: '1-2' })).done, 'after a cut-off update the old version still works offline');
    await w.close(); await site.start(); left = 1e9; site.hits.length = 0;
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started();
    await w.until(() => window.__lao.app.offline.update?.ready, null, { what: 'the rest of the update' });
    const total = Object.keys(published(next.dist)).length;
    t.ok(downloads(site).length < total - 80, `the update carries on where it stopped (${downloads(site).length} of ${total} files)`);
    const now = await w.evaluate(progress);
    await tapUpdate(w);
    t.ok((await w.evaluate(info)).version === next.version && same(await w.evaluate(progress), now) && now.xp > kept.xp, 'then it updates, with all progress');
    await w.close(); phone.remove();

    // the site changes in the middle of the first download
    const phone2 = profile(); site.dist = v1; let n = 0;
    site.gate = () => { if (++n === 150) site.dist = next.dist; return true; };
    w = await engine.launch(phone2);
    await w.open(URL_(site)); await w.started();
    await w.until(() => window.__lao.app.offline.update?.ready || (window.__lao.app.offline.phase === 'ready' && !window.__lao.app.offline.running), null, { ms: 30000, what: 'the mixed download to settle' });
    t.ok(!(await w.evaluate(bar)).includes('Ready'), 'a half-saved version never claims to be ready');
    site.gate = null;
    if ((await w.evaluate(info)).update) await tapUpdate(w);
    await w.until(isReady); await w.close(); await site.stop();
    w = await engine.launch(phone2);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    const inPhone = await w.evaluate(savedFiles); const online = published(next.dist);
    t.ok((await w.evaluate(info)).version === next.version && Object.keys(online).every((f) => inPhone[f] === online[f]), 'a site that changes during the first download still ends in one whole version');
    await w.close(); site.dist = v1; await site.close(); next.remove(); phone2.remove();
  },

  /** Pieces of saved clips, which is how iPhone plays sound. */
  async pieces(t, engine) {
    const site = await serve({ sound: { lo: few.lo.slice(0, 2), en: ['hello'], ms: 1200 } }); const phone = profile();
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady); await w.close(); await site.stop();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    const whole = readFileSync(path.join(site.dist, 'audio/c/t0-f.mp3')); const size = whole.length;
    const cases = [['bytes=0-1', 0, 1], ['bytes=0-', 0, size - 1], ['bytes=100-199', 100, 199], [`bytes=${size - 5}-`, size - 5, size - 1], ['bytes=-50', size - 50, size - 1], ['bytes=10-999999', 10, size - 1]];
    for (const [range, a, b] of cases) {
      const r = await w.evaluate(async (x) => { const q = await fetch('./audio/c/t0-f.mp3', { headers: { Range: x } }); return { status: q.status, range: q.headers.get('content-range'), type: q.headers.get('content-type'), length: q.headers.get('content-length'), body: [...new Uint8Array(await q.arrayBuffer())] }; }, range);
      t.ok(r.status === 206 && r.range === `bytes ${a}-${b}/${size}` && r.type === 'audio/mpeg' && Number(r.length) === b - a + 1 && Buffer.from(r.body).equals(whole.subarray(a, b + 1)), `${range} gives exactly those bytes (${r.status}, ${r.range})`);
    }
    const beyond = await w.evaluate(async () => (await fetch('./audio/c/t0-f.mp3', { headers: { Range: 'bytes=999999-' } })).status);
    t.ok(beyond === 416, `asking beyond the end is refused properly (${beyond})`);
    const plain = await w.evaluate(async () => { const r = await fetch('./audio/c/t0-f.mp3'); return [r.status, (await r.arrayBuffer()).byteLength]; });
    t.ok(plain[0] === 200 && plain[1] === size, 'without Range the whole clip comes back');
    // straight from an audio tag, so the engine itself asks for the pieces
    const direct = await w.evaluate(() => new Promise((ok) => { const a = new Audio('./audio/c/t0-f.mp3'); const end = (x) => ok({ x, d: a.duration, e: a.error?.message }); a.onended = () => end('played'); a.onerror = () => end('error'); setTimeout(() => end('too slow'), 8000); a.play().catch((e) => end(e.name)); }));
    t.ok(direct.x === 'played' && direct.d > 1, `an audio tag plays a saved clip to the end offline (${JSON.stringify(direct)})`);
    t.ok(await w.evaluate(async (lo) => { const a = window.__lao.app.audio; const t0 = performance.now(); const ok = await a.play(lo); const once = performance.now() - t0; const t1 = performance.now(); const slow = await a.play(lo, { rate: 0.65 }); return ok && slow && performance.now() - t1 > once * 1.2; }, few.lo[0]), 'the app plays it at normal and at slow speed offline');
    // clips that replace each other at any moment: every one reports back, and the last one plays to its end
    const quick = await w.evaluate(async ([a, b]) => {
      const { audio } = window.__lao.app; const limit = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('no answer'), 6000))]); const out = [];
      for (const gap of [0, 1, 5, 20, 60, 150, 400]) { const one = audio.play(a); await new Promise((r) => setTimeout(r, gap)); const two = audio.play(b); out.push([gap, await limit(one), await limit(two), audio.playing]); }
      const cut = audio.play(a); audio.stop(); out.push(['stop', await limit(cut), true, audio.playing]);
      return out;
    }, few.lo).catch((e) => { if (/^WebKit gave no answer/.test(e.message)) throw e; return [e.message]; });
    t.ok(quick.every(([, one, two, playing]) => one === false && two === true && playing === false), `clips that replace each other all report back (${JSON.stringify(quick)})`);
    await w.close(); await site.close(); phone.remove();
  },

  /** Settings: status, storage, version, Download again. Bad answers from the network are never kept. */
  async settings(t, engine) {
    const site = await serve({ sound: few }); const phone = profile();
    // a hotel wifi that answers everything with its own sign-in page
    const real = site.dist; const portal = buildCopy(); const { writeFileSync } = await import('node:fs');
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    await w.evaluate(() => { window.__lao.app.offline.shown(); window.__lao.app.go('settings'); });
    const panel = () => document.querySelector('.offline')?.textContent || '';
    await w.until(() => /Storage used\s*\d+(\.\d)? MB/.test(document.querySelector('.offline')?.textContent || ''), null, { what: 'the storage used' });
    const text = await w.evaluate(panel); const v = (await w.evaluate(info)).version;
    t.ok(text.includes('Ready to use offline'), 'Settings shows the offline status');
    t.ok(text.includes(v.slice(0, 7)) && /[A-Z][a-z]{2} \d+, 20\d\d/.test(text), `Settings shows the app version and its date (${text})`);
    const press = (name) => w.evaluate((n) => { const b = [...document.querySelectorAll('.offline .btn')].find((x) => x.textContent === n && !x.hidden && !x.disabled); b?.click(); return !!b; }, name);
    site.hits.length = 0;
    t.ok(await press('Download again'), 'there is a "Download again" button');
    await w.until(() => window.__lao.app.offline.phase === 'saving'); await w.until(isReady);
    const all = Object.keys(published(real)).length;
    t.ok(new Set(downloads(site)).size === all, `it fetches every file again (${new Set(downloads(site)).size} of ${all})`);
    t.ok(await w.until(() => { const b = document.getElementById('notice'); return !b.hidden && b.textContent.includes('Ready to use offline'); }), 'and says when it is done');
    // cut it off half way: what was saved before must survive
    let left = 100; site.gate = () => left-- > 0;
    await press('Download again');
    await w.until(() => window.__lao.app.offline.phase === 'paused', null, { what: 'the second download to stop' });
    await w.close(); await site.stop();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady);
    t.ok((await play(w, { id: '1-1' })).done, 'cutting off "Download again" does not harm the copy on the phone');
    await w.close();
    // wrong answers: pages instead of files, and files that arrive damaged
    writeFileSync(path.join(portal.dist, 'precache.json'), '<html>Sign in to the hotel wifi</html>');
    site.gate = null; site.dist = portal.dist; await site.start();
    w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(() => !window.__lao.app.offline.running && window.__lao.app.offline.phase !== 'checking');
    t.ok((await w.evaluate(info)).phase === 'ready' && !(await w.evaluate(info)).update, 'a sign-in page from a hotel wifi is ignored');
    await w.close(); phone.remove();
    const phone2 = profile(); site.dist = real; const good = readFileSync(path.join(real, 'img/pics.svg'));
    writeFileSync(path.join(real, 'img/pics.svg'), good.subarray(0, 5000));
    w = await engine.launch(phone2);
    await w.open(URL_(site)); await w.started(20000);
    await w.until(() => window.__lao.app.offline.phase === 'paused', null, { ms: 30000, what: 'a damaged file to be refused' });
    t.ok(!(await w.evaluate(savedFiles))['img/pics.svg'] && !(await w.evaluate(bar)).includes('Ready'), 'a damaged file is not kept, and the app does not claim to be ready');
    writeFileSync(path.join(real, 'img/pics.svg'), good);
    await w.until(() => document.querySelector('#notice .btn')?.textContent === 'Try again'); await w.evaluate(() => document.querySelector('#notice .btn').click());
    await w.until(isReady); t.ok(true, '"Try again" finishes it');
    await w.close(); await site.close(); portal.remove(); phone2.remove();
  },

  /** A version that cannot start leaves a way out, and progress is safe. */
  async rescue(t, engine) {
    const site = await serve(); const phone = profile(); const v1 = site.dist;
    const broken = buildCopy({ change: (dir, edit) => edit('app/js/main.js', (s) => `throw new Error('broken on purpose');\n${s}`) });
    let w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await w.until(isReady); await play(w, { id: '1-1' });
    const kept = await w.evaluate(progress);
    site.dist = broken.dist;
    await w.evaluate(() => window.dispatchEvent(new Event('online'))); await w.until(() => window.__lao.app.offline.update?.ready);
    await w.evaluate(() => { window.__mark = 1; setTimeout(() => window.__lao.app.offline.applyUpdate(), 0); });
    await w.until(() => !!document.querySelector('.boot-fail'), null, { ms: 20000, what: 'the message that the app could not start' });
    site.dist = v1; // the mistake is fixed online
    await w.evaluate(() => { setTimeout(() => [...document.querySelectorAll('.boot-fail .btn')].find((b) => b.textContent === 'Get a fresh copy').click(), 0); });
    await w.started(); await w.until(isReady);
    t.ok(same(await w.evaluate(progress), kept) && kept.xp > 0, 'a fresh copy starts again with the same progress');
    await w.close(); await site.close(); broken.remove(); phone.remove();
  },

  /** Safari shows how to add the app. The Home Screen app does not. */
  async install(t, engine) {
    const site = await serve();
    let phone = profile(); let w = await engine.launch(phone, { home: false, state: null });
    await w.open(URL_(site)); await w.started();
    t.ok(await w.evaluate(() => { const g = document.querySelector('.welcome .install'); return /Share.*Add to Home Screen.*Add\./s.test(g?.textContent || ''); }), 'the first screen in Safari shows the Home Screen steps');
    await w.close(); phone.remove();
    phone = profile(); w = await engine.launch(phone, { home: false, state: { onboarded: true, xp: 40 } });
    await w.open(URL_(site)); await w.started();
    t.ok(await w.evaluate(() => /Add Lao Learn to your Home Screen.*Save backup/s.test(document.querySelector('.sheet')?.textContent || '')), 'later visits in Safari show the guide, and how to take progress along');
    await w.close(); phone.remove();
    phone = profile(); w = await engine.launch(phone);
    await w.open(URL_(site)); await w.started(); await wait(300);
    t.ok(await w.evaluate(() => !document.querySelector('.sheet, .install')), 'the Home Screen app does not show it');
    await w.close(); phone.remove(); await site.close();
  },
};

// ---------- run ----------
const engines = [chromium, webkit].filter((e) => !process.env.ENGINE || e.name.toLowerCase() === process.env.ENGINE);
const jobs = [];
for (const e of engines) {
  const why = e.missing?.();
  if (why) { console.log(`SKIPPED ${e.name}: ${why}`); if (process.env.ENGINE) process.exitCode = 1; continue; }
  for (const name of process.env.ONLY?.split(',') || Object.keys(tests)) jobs.push([e, name]);
}
await Promise.all([1, 2, 3].map(async () => {
  while (jobs.length) {
    const [e, name, again] = jobs.shift(); const t = new Report(`${e.name} ${name}`); const t0 = Date.now();
    try { await tests[name](t, e); } catch (x) {
      if (/^WebKit gave no answer/.test(x.message) && !again) { console.log(`NOTE ${e.name} ${name}: the sound library on this computer locked up. Trying once more.`); jobs.push([e, name, true]); continue; }
      t.ok(false, `stopped: ${x.message.split('\n')[0]} ${x.stack.match(/offline\.test\.mjs:\d+/g)?.join(' < ') || ''}`);
    }
    t.end(); if (process.env.TIMES) console.log(`  ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}));
process.exit(process.exitCode || 0); // a failed test may have left a browser open

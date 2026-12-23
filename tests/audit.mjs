// Goes through every lesson like a new learner with an iPhone, with the real sound clips, and looks for
// wrong answers, repeats, dead buttons and layout problems. It also writes down every question and takes a
// picture of every screen, so a person can read and look at them.
//   npm run audit                      all units, iPhone 14
//   UNITS=3-4  SIZE=se|14|max|zoom  LOOK=dark|light   (zoom: Display Zoom, which makes all text larger)
//   EVERY=1                            not lessons, but every word and sentence in every kind of exercise
//   OUT=folder                         where the questions (.txt) and pictures (.jpg) go
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { load, Report } from './load.mjs';
import { serve } from './server.mjs';
import { helpers } from './inpage.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const SIZES = { se: [375, 667], 14: [390, 844], max: [430, 932], zoom: [320, 693] };
const [width, height] = SIZES[process.env.SIZE || '14'];
const [a, b] = (process.env.UNITS || '1-12').split('-').map(Number);
const out = process.env.OUT || mkdtempSync(path.join(tmpdir(), 'lao-audit-')); mkdirSync(out, { recursive: true });
const course = await load();
const site = await serve({ sound: 'real' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const t = new Report(`audit, units ${a}-${b || a}, ${width} x ${height}${process.env.LOOK ? `, ${process.env.LOOK}` : ''}`);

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

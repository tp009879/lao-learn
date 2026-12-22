// Plays every lesson and quiz in the real app, in a phone-sized browser, the way a person would:
// tapping cards, options and tiles. Runs once without sound clips and once with them.
//   UNITS=3        only that unit (or 1-4)
//   SOUND=off|on   only one of the two
import { createRequire } from 'node:module';
import { load, Report } from './load.mjs';
import { serve } from './server.mjs';
import { playThrough } from './play.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const [a, b] = (process.env.UNITS || '1-12').split('-').map(Number);
const units = Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i);
const course = await load();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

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
      await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); if (!localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify({ onboarded: true })); });
      await page.goto(`${site.url}?test&nosw`);
      await page.waitForSelector('body.up', { timeout: 8000 });
      if (u > 1) await page.evaluate((n) => { const { app, G, save } = window.__lao; G.skipTo(app.state, app.course, n, Date.now()); save(); app.refresh(); }, u);
      for (const id of course.unit(u).lessonIds) {
        const open = await page.evaluate((x) => !document.querySelector(`[data-lesson="${x}"]`).classList.contains('locked'), id);
        t.ok(open, `${id} is open when its turn comes`);
        let log;
        try { log = await page.evaluate(playThrough, { id, missEvery: id.endsWith('q') ? 0 : 4 }); } catch (e) { t.ok(false, `${id}: ${e.message.split('\n')[0]}`); break; }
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
  await site.close();
  console.log(`  ${lessons} lessons and quizzes played, ${missed} wrong answers tried. Kinds: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  t.end();
}));
await browser.close();

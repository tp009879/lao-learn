// Opens every screen outside the lessons as a new learner, a busy one and one who has finished everything,
// taps every button on it and inside every card it opens, and looks for dead buttons and layout problems.
//   npm run tour
//   SIZE=se|14|max|zoom|side  LOOK=dark|light  WHO=new|busy|done  OUT=folder for the pictures
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { load, Report } from './load.mjs';
import { serve } from './server.mjs';
import { helpers } from './inpage.mjs';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const SIZES = { se: [375, 667], 14: [390, 844], max: [430, 932], zoom: [320, 693], side: [844, 390] };
const [width, height] = SIZES[process.env.SIZE || '14'];
const out = process.env.OUT || mkdtempSync(path.join(tmpdir(), 'lao-tour-')); mkdirSync(out, { recursive: true });
const course = await load();
const site = await serve({ sound: 'real' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const t = new Report(`tour, ${width} x ${height}${process.env.LOOK ? `, ${process.env.LOOK}` : ''}`);

const now = Date.now(); const day = 86400000; const key = (n) => { const d = new Date(now - n * day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const finished = (upTo) => Object.fromEntries(course.order.slice(0, upTo).map((id, i) => [id, { n: 1 + (i % 3), best: 0.7 + (i % 4) / 10, at: now - day }]));
const srs = (words) => Object.fromEntries(words.map((w, i) => [w.id, { box: i % 6, due: now + ((i % 5) - 2) * day, seen: 1 + (i % 7), miss: i % 3 }]));
const words = [...course.words.values()];
const one = words[3];
const WHO = {
  new: { onboarded: true },
  busy: { onboarded: true, xp: 640, done: finished(20), srs: srs(words.slice(0, 85)), days: { [key(0)]: { xp: 12 }, [key(1)]: { xp: 30 }, [key(3)]: { xp: 20 } }, streak: { count: 2, best: 12, last: key(1), freezes: 1, frozen: [key(2)] }, hearts: { n: 2, at: now }, badges: { first: now, streak3: now }, letters: Object.fromEntries(course.alphabet.consonants.slice(0, 9).map((x) => [x.lo, 2])), corrections: [{ id: one.id, kind: 'word', was: { lo: one.lo, rom: one.rom, en: one.en }, lo: one.lo, rom: one.rom, en: one.en, note: 'Sounds a little formal', at: now }] },
  done: { onboarded: true, xp: 12640, done: finished(999), srs: srs(words), days: { [key(0)]: { xp: 60 } }, streak: { count: 128, best: 365, last: key(0), freezes: 2, frozen: [] }, settings: { hearts: false } },
};
const ROUTES = ['learn', 'review', 'alphabet', 'alphabet/vowels', 'alphabet/marks', 'alphabet/reading', 'tones', 'words', 'profile', 'settings', 'drive'];

// ---------- inside the page ----------
const inside = () => {
  const { app } = window.__lao; const A = window.__audit; const $ = (s, r = document) => r.querySelector(s); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const card = () => $('.sheet-wrap:not(.out) .sheet');
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  // an option that is already chosen has nothing left to do
  const buttons = (root) => [...root.querySelectorAll('button, a[href], select, input:not([type=hidden])')].filter((b) => shown(b) && !b.disabled && !(b.matches('.seg button') && b.classList.contains('on')));
  const link = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) files++; link.call(this); };
  let files = 0; const click = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') files++; else click.call(this); };
  const keep = JSON.stringify(app.state); const kinds = new Set(); let route = '';
  const nameOf = (b) => (A.text(b) || b.getAttribute('aria-label') || b.className).slice(0, 60);
  const kindOf = (s) => `${s.firstElementChild.nextElementSibling.className} ${s.querySelector('.word-lo, .glyph.huge, h2') ? (s.querySelector('h2') ? s.querySelector('h2').textContent.replace(/\d+/g, 'N') : 'word') : ''}`;
  const what = () => (card() ? 'card' : app.session ? 'session' : location.hash !== `#${route}` ? 'screen' : '');
  /** Tap one thing and say what happened. */
  const tap = async (b) => {
    const n = A.played(); const f = files; const html = document.body.innerHTML; const had = card(); const name = nameOf(b);
    if (b.matches('input')) { b.focus(); return { name, result: document.activeElement === b ? 'typing' : '' }; }
    if (b.matches('select')) { b.selectedIndex = b.options.length - 1; b.dispatchEvent(new Event('change', { bubbles: true })); } else b.click();
    for (let i = 0; i < 40; i++) {
      await wait(i ? 15 : 0);
      if ((card() !== had && (card() || had)) || app.session) return { name, result: what() || 'closed' };
      if (location.hash !== `#${route}` && !had) return { name, result: 'screen' };
      if (A.played() !== n) return { name, result: 'sound' };
      if (files !== f) return { name, result: 'file picker' };
      if (document.body.innerHTML !== html) return { name, result: 'change' };
    }
    return { name, result: '' };
  };
  const reset = async () => {
    if (app.session) app.session.close();
    if (card()) card().parentNode.click();
    document.querySelectorAll('.sheet-wrap, .player, .toast').forEach((x) => x.remove());
    app.audio.stop();
    app.state = JSON.parse(keep); app.applySettings();
    if (location.hash !== `#${route}`) { location.hash = route; await wait(10); }
    app.refresh();
  };
  window.__tour = {
    async open(r) {
      route = r; await reset(); scrollTo(0, 0); const layout = A.layout();
      // rows far down a long list are only drawn when they come near
      if (r === 'words') { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))); layout.push(...A.layout()); } scrollTo(0, 0); }
      return { layout: [...new Set(layout)], n: buttons($('#screen')).length };
    },
    /** Tap button number i of the screen. A card of a kind not seen before is looked at more closely. */
    async tap(i) {
      const b = buttons($('#screen'))[i]; if (!b) return null;
      const r = await tap(b); r.layout = r.result === 'card' || r.result === 'session' ? A.layout() : [];
      if (r.result === 'card') { r.kind = kindOf(card()); r.fresh = !kinds.has(r.kind); kinds.add(r.kind); if (r.fresh) r.inner = buttons(card()).length; }
      return r;
    },
    /** Open the card behind button i again and tap button k in it. */
    async inner(i, k) {
      await reset(); await tap(buttons($('#screen'))[i]); if (!card()) return { name: '?', result: '' };
      const b = buttons(card())[k]; if (!b) return null;
      const r = await tap(b); r.layout = card() || app.session ? A.layout() : [];
      if (r.result === 'card') { r.kind = kindOf(card()); r.fresh = !kinds.has(r.kind); kinds.add(r.kind); }
      return r;
    },
    reset,
  };
};

const names = process.env.WHO ? [process.env.WHO] : Object.keys(WHO); let taps = 0; let cards = 0; let pictures = 0;
const context = (state) => browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, deviceScaleFactor: 1, viewport: { width, height }, colorScheme: process.env.LOOK === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', permissions: ['microphone'], acceptDownloads: true }).then(async (ctx) => {
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => t.ok(false, `error in the page: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.includes('nothing-here')) t.ok(false, m.text()); });
  await page.addInitScript(([s, home]) => {
    if (home) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
    if (s && !localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', JSON.stringify(s));
  }, [state, !!state]);
  await page.goto(`${site.url}?test&nosw`); await page.waitForSelector('body.up'); await page.evaluate(helpers);
  return { ctx, page };
});
const shot = async (page, name, full) => { pictures++; await page.screenshot({ path: path.join(out, `${name.replace(/[^\w-]+/g, '_').slice(0, 70)}.jpg`), type: 'jpeg', quality: 70, fullPage: !!full }); };

const walk = async (who) => {
  const { ctx, page } = await context(WHO[who]); await page.evaluate(inside);
  for (const route of ROUTES) {
    const s = await page.evaluate((r) => window.__tour.open(r), route);
    await shot(page, `${who}-${route}`, route !== 'words');
    for (const x of s.layout) t.ok(false, `${who}, ${route}: ${x}`); t.ok(true);
    for (let i = 0; i < s.n; i++) {
      const r = await page.evaluate((n) => window.__tour.tap(n), i); if (!r) break; taps++;
      t.ok(r.result, `${who}, ${route}: nothing happens on "${r.name}"`);
      for (const x of r.layout) t.ok(false, `${who}, ${route}, ${r.kind || r.name}: ${x}`);
      if (r.fresh) {
        cards++; await shot(page, `${who}-${route}-card-${cards}-${r.kind}`);
        for (let k = 0; k < r.inner; k++) {
          const q = await page.evaluate(([a, b]) => window.__tour.inner(a, b), [i, k]); if (!q) break; taps++;
          t.ok(q.result, `${who}, ${route}, card "${r.kind}": nothing happens on "${q.name}"`);
          for (const x of q.layout || []) t.ok(false, `${who}, ${route}, ${r.kind}, ${q.name}: ${x}`);
          if (q.fresh) { cards++; await shot(page, `${who}-${route}-card-${cards}-${q.kind}`); }
        }
      }
      if (!['sound', 'typing'].includes(r.result)) await page.evaluate(() => window.__tour.reset());
    }
  }
  await ctx.close();
};
/** The very first start, in the installed app and in Safari. */
const welcome = async () => {
  for (const home of [true, false]) {
    const { ctx, page } = await context(home ? { onboarded: false } : null); const name = home ? 'welcome' : 'welcome-safari';
    const look = async (step) => { await shot(page, `${name}-${step}`); for (const x of await page.evaluate(() => window.__audit.layout())) t.ok(false, `${name} ${step}: ${x}`); t.ok(true); };
    await look(1); await page.click('.welcome-foot .btn'); await look(2);
    for (const g of await page.locator('.goal').all()) { await g.click(); t.ok(await g.getAttribute('aria-checked') === 'true', `${name}: the goal can be picked`); }
    await page.click('.welcome-foot .btn.quiet'); await page.waitForSelector('.welcome', { state: 'detached' }); await page.waitForSelector('#screen .path'); await look(3);
    await ctx.close();
  }
  const { ctx, page } = await context(WHO.new); const r = await page.goto(`${site.url}nothing-here`); t.ok(r.status() === 404 && (await page.textContent('h1')).includes("isn't here"), 'a wrong address gets a page that says so'); await shot(page, 'not-found'); await page.click('a'); await page.waitForSelector('body.up'); await ctx.close();
};
await Promise.all([...names.map(walk), welcome()].map((p) => p.catch((e) => t.ok(false, e.message.split('\n').slice(0, 2).join(' ')))));
t.ok(!site.missing.filter((x) => !x.includes('nothing-here')).length, `missing files: ${[...new Set(site.missing)]}`);
await site.close(); await browser.close();
console.log(`  ${taps} buttons tapped, ${cards} kinds of cards opened, ${pictures} pictures in ${out}`);
t.end();

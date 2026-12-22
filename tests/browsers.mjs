// The same small set of controls for two engines: Chromium (Playwright) and WebKit, the engine inside Safari.
// close() ends the whole browser, and opening again with the same profile is like starting the app
// again from the Home Screen: only what was really saved is still there.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

export const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const SIZE = { width: 390, height: 844 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** home: pretend to be opened from the Home Screen. state: progress to start with, if there is none yet. */
const startScript = ({ home, state }) => `${home ? "Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });" : ''}
if (location.protocol.startsWith('http') && ${JSON.stringify(!!state)} && !localStorage.getItem('lao-learn')) localStorage.setItem('lao-learn', ${JSON.stringify(JSON.stringify(state || {}))});`;

class Window {
  /** Wait until fn(arg) is truthy in the page. */
  async until(fn, arg, { ms = 15000, what = fn.toString().slice(0, 90) } = {}) {
    const end = Date.now() + ms;
    for (;;) {
      const v = await this.evaluate(fn, arg).catch((e) => { if (Date.now() > end) throw e; return null; });
      if (v) return v;
      if (Date.now() > end) throw new Error(`waited too long for: ${what} | ${JSON.stringify(await this.evaluate(() => ({ url: location.href, state: document.readyState, body: document.body?.className, text: document.body?.innerText.slice(0, 120), mark: window.__mark, update: window.__lao?.app.offline.update?.ready, phase: window.__lao?.app.offline.phase, saved: Object.keys(localStorage) })).catch((e) => e.message))}`);
      await wait(60);
    }
  }
  started(ms = 15000) { return this.until(() => document.body?.classList.contains('up') && !!window.__lao, null, { ms, what: 'the app to start' }); }
}

export function profile() {
  const dir = mkdtempSync(path.join(tmpdir(), 'lao-phone-'));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}

// ---------- Chromium ----------
class ChromiumWindow extends Window {
  constructor(ctx, page) { super(); this.ctx = ctx; this.page = page; this.errors = []; this.outside = []; }
  open(url) { return this.page.goto(url); }
  evaluate(fn, arg) { return this.page.evaluate(fn, arg); }
  shot(file) { return this.page.screenshot({ path: file }); }
  close() { return this.ctx.close(); }
}
export const chromium = {
  name: 'Chromium',
  async launch(phone, { home = true, state = { onboarded: true } } = {}) {
    const { chromium: c } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
    const ctx = await c.launchPersistentContext(phone.dir, { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], userAgent: IPHONE, viewport: SIZE, isMobile: true, hasTouch: true, reducedMotion: 'reduce', permissions: ['microphone'] });
    await ctx.addInitScript(startScript({ home, state }));
    const w = new ChromiumWindow(ctx, ctx.pages()[0] || await ctx.newPage());
    w.page.on('pageerror', (e) => w.errors.push(e.message));
    ctx.on('request', (r) => { if (!/^(blob:|data:|http:\/\/localhost:)/.test(r.url())) w.outside.push(r.url()); });
    return w;
  },
};

// ---------- WebKit ----------
const PY = process.env.WEBKIT_PYTHON || '/usr/bin/python3.12';
class WebKitWindow extends Window {
  constructor(child) {
    super(); this.child = child; this.calm = true; this.n = 0; this.calls = new Map(); this.errors = []; this.outside = [];
    this.ready = new Promise((ok, no) => { this.isUp = ok; this.isDown = no; });
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      if (!line.startsWith('@@')) { if (/CONSOLE (JS|SECURITY) ERROR|Unhandled Promise/i.test(line)) this.errors.push(line); return; }
      const m = JSON.parse(line.slice(2));
      if (m.ready) this.isUp(m.ready);
      else if (m.crash) this.fail(new Error(`WebKit stopped: ${m.crash}`));
      else { const c = this.calls.get(m.id); this.calls.delete(m.id); if (m.error) c?.no(new Error(m.error)); else c?.ok(m.ok); }
    });
    child.on('exit', () => { this.gone = true; this.fail(new Error('the WebKit window closed')); });
  }
  fail(e) { this.isDown(e); for (const c of this.calls.values()) c.no(e); this.calls.clear(); }
  send(m) { return new Promise((ok, no) => { if (this.gone) { no(new Error('the WebKit window closed')); return; } const id = ++this.n; this.calls.set(id, { ok, no }); setTimeout(() => { if (this.calls.delete(id)) no(new Error(`WebKit gave no answer to: ${(m.body || m.do).slice(0, 100)}`)); }, 30000).unref(); this.child.stdin.write(`${JSON.stringify({ id, ...m })}\n`); }); }
  open(url) { return this.send({ do: 'open', url }); }
  /** The promise is kept on the window, or WebKit may throw it away before it is finished. */
  evaluate(fn, arg) { return this.send({ do: 'eval', body: `const k = '__job' + Math.random(); window[k] = (async () => (${fn})(${JSON.stringify(arg) ?? 'undefined'}))(); try { const r = await window[k]; return r === undefined ? null : r; } finally { delete window[k]; }` }); }
  shot(file) { return this.send({ do: 'shot', path: file }); }
  async close() { const over = new Promise((r) => { if (this.gone) r(); else this.child.on('exit', r); }); this.send({ do: 'quit' }).catch(() => {}); await over; }
}
export const webkit = {
  name: 'WebKit',
  missing: () => spawnSync(PY, ['-c', "import gi; gi.require_version('WebKit2','4.1'); from gi.repository import WebKit2"]).status !== 0 && 'WebKitGTK is not installed (apt install gir1.2-webkit2-4.1 python3-gi xvfb)',
  async launch(phone, { home = true, state = { onboarded: true } } = {}) {
    const start = path.join(phone.dir, 'start.js'); writeFileSync(start, startScript({ home, state }));
    const child = spawn('xvfb-run', ['-a', '-s', `-screen 0 ${SIZE.width}x${SIZE.height}x24`, PY, fileURLToPath(new URL('./webkit_browser.py', import.meta.url)), phone.dir, IPHONE, start, String(SIZE.width), String(SIZE.height)], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, NO_AT_BRIDGE: '1', GTK_A11Y: 'none', GSETTINGS_BACKEND: 'memory' } });
    const w = new WebKitWindow(child);
    w.version = await w.ready;
    return w;
  },
};

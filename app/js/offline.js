// Saves the whole app on the phone, and brings in new versions without ever swapping one mid-lesson.
//
// Every file is checked against its fingerprint before it is kept, and kept as soon as it arrives.
// A download that is cut off therefore carries on where it stopped, and "ready" means every file is there.
const FILES = 'lao-files';
const APP = 'lao-app';
const BASE = new URL('./', document.baseURI).href;
const CURRENT = `${BASE}__current`;
const SEEN = 'lao-learn-offline-seen';
const UPDATED = 'lao-learn-updated';
const AT_ONCE = 6;
const TYPES = { js: 'text/javascript', json: 'application/json', css: 'text/css', html: 'text/html; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json', mp3: 'audio/mpeg', txt: 'text/plain; charset=utf-8' };

/** The version of the page that is running now. "dev" when it was not made by tools/build.py. */
export const VERSION = document.querySelector('meta[name=app-version]')?.content || 'dev';
export const supported = 'serviceWorker' in navigator && 'caches' in window && !!globalThis.crypto?.subtle;

const key = ([path, hash]) => `${BASE}${path}?h=${hash}`;
const isClip = ([path]) => path.startsWith('audio/c/');
const size = (files) => files.reduce((n, f) => n + f[2], 0);
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
class Stop extends Error { constructor(why) { super(why); this.why = why; } }

export class Offline {
  constructor() {
    this.phase = supported && VERSION !== 'dev' ? 'checking' : 'off'; // off, checking, saving, paused, ready
    this.why = ''; // when paused: offline, full, trouble, or update (tap Update to finish)
    this.saved = 0; this.total = 0; // bytes
    this.update = null; // { version, saved, total, ready, list } while a newer version is coming or waiting
    this.current = null; // the list of files for the version in use: { version, built, files: [[name, fingerprint, bytes]] }
    this.announce = false; // "Ready to use offline" still has to be shown
    this.redo = false; // "Download again" is running
    this.fresh = new Set(); // what "Download again" has fetched so far
    this.listeners = new Set();
  }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  set(o = {}) { Object.assign(this, o); for (const f of [...this.listeners]) f(this); }

  async start() {
    if (this.phase === 'off') return;
    addEventListener('online', () => this.sync());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (this.phase !== 'ready' || Date.now() - (this.checked || 0) > 15 * 60000)) this.sync();
    });
    // the connection can come back without the phone saying so
    setInterval(() => { if (document.visibilityState === 'visible' && ((this.phase === 'paused' && this.why !== 'full' && this.why !== 'update') || (this.update && !this.update.ready))) this.sync(); }, 20000);
    await this.sync();
  }

  /** Look for a new version, then save whatever is missing. Only one runs at a time. */
  sync() {
    if (this.phase === 'off') return Promise.resolve();
    this.running ||= this.attempt().finally(() => { this.running = null; });
    return this.running;
  }
  async attempt() {
    for (let tries = 1; ; tries++) {
      try { await this.work(); return; } catch (e) {
        if (e.why === 'changed' && tries < 3) continue; // a new version went online during the download: start over with its list
        if (!e.why) console.warn('Saving for offline use stopped:', e);
        const fine = this.phase === 'ready'; // only the check for news or the update was cut off
        this.set(fine ? {} : { phase: 'paused', why: ['offline', 'full'].includes(e.why) ? e.why : 'trouble' });
        return;
      }
    }
  }

  async work() {
    navigator.storage?.persist?.().catch(() => {});
    this.files = await caches.open(FILES);
    this.app = await caches.open(APP);
    this.current = await (await this.app.match(CURRENT))?.json() || null;
    if (this.current && !this.redo) {
      // what is already on the phone, before asking the internet
      const gap = await this.missing(this.current);
      const total = size(this.current.files);
      this.set({ total, saved: total - size(gap) });
      await this.worker();
      if (!gap.length) this.set({ phase: 'ready', why: '', announce: this.announce || !seen() });
    }
    const list = await this.latest();
    this.checked = Date.now();
    // A page that is older than the version online never changes by itself: it gets an Update button.
    if (this.current && list.version !== VERSION) await this.saveUpdate(list);
    else await this.saveThis(list);
    await this.tidy(list);
  }

  /** The very first download, one that was cut off, or "Download again". */
  async saveThis(list) {
    const todo = this.redo ? list.files.filter((f) => !this.fresh.has(key(f))) : await this.missing(list);
    const total = size(list.files);
    const step = (n) => this.set({ saved: this.saved + n });
    if (todo.length) this.set({ phase: 'saving', why: '', total, saved: total - size(todo) });
    // the app itself first, so it already opens offline while the clips are still coming
    await this.fetchAll(todo.filter((f) => !isClip(f)), step);
    if (this.current?.version !== list.version) await this.use(list);
    await this.worker();
    await this.fetchAll(todo.filter(isClip), step);
    if (todo.length) await this.prove(list);
    const again = this.redo;
    this.redo = false; this.fresh.clear();
    // if the site changed between opening the page and saving it, one tap brings the page up to date
    const update = list.version === VERSION ? null : { version: list.version, total, saved: total, ready: true, list };
    this.set({ phase: 'ready', why: '', total, saved: total, update, announce: this.announce || again || !seen() });
  }
  /** Save a newer version next to the one in use, which stays exactly as it is. */
  async saveUpdate(list) {
    const todo = await this.missing(list);
    const total = size(list.files);
    const u = { version: list.version, total, saved: total - size(todo), ready: false, list };
    this.set({ update: u });
    await this.fetchAll(todo, (n) => { u.saved += n; this.set(); });
    await this.prove(list);
    u.ready = true;
    this.redo = false; this.fresh.clear();
    this.set(this.phase === 'ready' ? {} : { phase: 'paused', why: 'update' });
  }

  async latest() {
    const r = await this.get('precache.json', 20000).catch(() => { throw new Stop('offline'); });
    const list = r.ok ? await r.json().catch(() => null) : null;
    if (!list?.version || !Array.isArray(list.files)) throw new Stop('trouble');
    return list;
  }
  async missing(list) {
    const have = new Set((await this.files.keys()).map((r) => r.url));
    return list.files.filter((f) => !have.has(new URL(key(f)).href));
  }
  /** Fetch from the internet, never from a saved copy. The time limit covers the whole file. */
  async get(url, ms) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(BASE + url, { cache: 'no-store', signal: c.signal });
      return new Response(await r.arrayBuffer(), { status: r.status });
    } finally { clearTimeout(t); }
  }
  /** Download files a few at a time. Each one is kept as soon as it is checked. */
  async fetchAll(files, step) {
    const todo = files.slice(); let stop = null;
    const one = async () => {
      while (todo.length && !stop) {
        const f = todo.shift();
        try { await this.fetchOne(f); step(f[2]); } catch (e) { stop ||= e; }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, one));
    if (stop) throw stop;
  }
  async fetchOne(f) {
    const [path, hash] = f;
    let why;
    for (let tries = 1; tries <= 3; tries++) {
      if (tries > 1) await pause(600 * tries);
      let r;
      // the host answers "index.html" with a redirect, so ask for the folder instead
      try { r = await this.get(`${path === 'index.html' ? '' : path}?h=${hash}`, 90000); } catch { why = 'offline'; if (navigator.onLine) continue; break; }
      why = 'trouble';
      if (!r.ok) { if (r.status === 404) why = 'changed'; continue; }
      const body = await r.arrayBuffer();
      if (!await good(path, hash, body)) { why = 'changed'; continue; }
      const headers = { 'Content-Type': TYPES[path.split('.').pop()] || 'application/octet-stream', 'Content-Length': String(body.byteLength) };
      try { await this.files.put(key(f), new Response(body, { headers })); } catch (e) { throw new Stop(e.name === 'QuotaExceededError' ? 'full' : 'trouble'); }
      if (this.redo) this.fresh.add(key(f));
      return;
    }
    throw new Stop(why);
  }
  /** Read every file back before saying the app is ready. */
  async prove(list) {
    let bad = 0;
    for (let i = 0; i < list.files.length; i += 24) {
      await Promise.all(list.files.slice(i, i + 24).map(async (f) => {
        const r = await this.files.match(key(f));
        if (r && (f[0] === 'index.html' || (await r.arrayBuffer()).byteLength === f[2])) return;
        bad++;
        await this.files.delete(key(f)); // so the next try fetches it again
      }));
    }
    if (bad) throw new Stop('trouble');
  }
  async use(list) {
    await this.app.put(CURRENT, new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
    this.current = list;
    navigator.serviceWorker.controller?.postMessage('reread');
  }
  async worker() {
    const reg = await navigator.serviceWorker.register(`${BASE}sw.js`, { updateViaCache: 'none' });
    if (!reg.active) await Promise.race([navigator.serviceWorker.ready, pause(15000).then(() => { throw new Stop('trouble'); })]);
  }
  /** Delete files that neither the version in use nor the newest one needs. */
  async tidy(list) {
    const keep = new Set([...this.current.files, ...list.files].map((f) => new URL(key(f)).href));
    for (const r of await this.files.keys()) if (!keep.has(r.url)) await this.files.delete(r);
  }

  // ---------- buttons ----------
  /** The Update button. Nothing else ever changes the version in use. */
  async applyUpdate() {
    if (!this.update?.ready) return;
    await this.use(this.update.list);
    try { localStorage.setItem(UPDATED, this.update.version); } catch { /* only for the message afterwards */ }
    location.reload();
  }
  /** "Download again". The saved copies stay in place until each new one has arrived. */
  async downloadAgain() {
    await this.running;
    this.redo = true;
    await this.sync();
  }
  /** "Ready to use offline" has been on screen. */
  shown() { this.announce = false; try { localStorage.setItem(SEEN, '1'); } catch { /* it will show again */ } }
  /** True once, right after an update. */
  justUpdated() {
    const v = localStorage.getItem(UPDATED);
    if (v) localStorage.removeItem(UPDATED);
    return !!v && v === VERSION;
  }

  /** Bytes everything takes up on this phone. */
  async used() {
    const known = new Map([...(this.current?.files || []), ...(this.update?.list.files || [])].map((f) => [new URL(key(f)).href, f[2]]));
    const files = this.files ? (await this.files.keys()).reduce((n, r) => n + (known.get(r.url) || 0), 0) : 0;
    const all = await navigator.storage?.estimate?.().catch(() => null);
    return Math.max(files, all?.usage || 0);
  }
  /** Has the phone promised not to clear the app when space runs low? */
  async kept() { return !!await navigator.storage?.persisted?.().catch(() => false); }
}
const seen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };

async function good(path, hash, body) {
  // the host may add its own tag to the page, so for that one file check whose version it is
  if (path === 'index.html') return new TextDecoder().decode(body).includes('name="app-version"');
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  return [...d.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('') === hash;
}

export const mb = (bytes) => `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB`;

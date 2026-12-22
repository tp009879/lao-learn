// Plays the Lao and English clips. Works out for itself which clips exist:
// if audio/manifest.json has no entry for a text, that text has no sound yet.
import { app } from './store.js';
import { silence } from './mp3.js';

const BASE = './audio/';
const CACHE = 'lao-audio';
export const SLOW = 0.65;

export class AudioBox {
  constructor() {
    this.map = { lo: {}, en: {} };
    this.el = new Audio();
    this.el.preload = 'auto';
    this.blobs = new Map();
    this.turn = 0;
    this.flip = false;
    // iPhone only lets a page play sound after a tap, so the same player is
    // woken on the first tap and reused for every clip after that.
    const wake = () => {
      removeEventListener('pointerup', wake); removeEventListener('keydown', wake); removeEventListener('touchend', wake);
      if (this.playing) return;
      this.el.src = URL.createObjectURL(new Blob([silence(100)], { type: 'audio/mpeg' }));
      this.el.play().catch(() => {});
    };
    addEventListener('pointerup', wake); addEventListener('keydown', wake); addEventListener('touchend', wake);
  }

  async load() {
    try {
      const r = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
      if (!r.ok) return;
      const m = await r.json();
      this.map = { lo: m.lo || {}, en: m.en || {} };
    } catch { /* no clips: the app simply stays silent */ }
  }

  get any() { return Object.keys(this.map.lo).length > 0; }
  has(lo) { return Array.isArray(this.map.lo[lo]) && this.map.lo[lo].length > 0; }
  hasEn(en) { return !!this.map.en[en]; }
  /** Files for a Lao text: [woman, man]. */
  fileFor(lo, voice = app.state.settings.voice) {
    const f = this.map.lo[lo];
    if (!f) return null;
    if (voice === 'f' || f.length === 1) return f[0];
    if (voice === 'm') return f[1];
    this.flip = !this.flip;
    return f[this.flip ? 0 : 1];
  }

  async blob(file) {
    if (this.blobs.has(file)) return this.blobs.get(file);
    const r = await fetch(BASE + file);
    if (!r.ok) throw new Error(`missing clip ${file}`);
    const b = new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' });
    this.blobs.set(file, b);
    if (this.blobs.size > 80) this.blobs.delete(this.blobs.keys().next().value);
    return b;
  }

  /** Play one clip. Resolves when it ends (or straight away if it cannot play). */
  async play(lo, { rate = 1, voice } = {}) {
    // asking for the slow version replays the voice you just heard
    const same = this.last?.lo === lo && rate !== 1;
    const file = same ? this.last.file : this.fileFor(lo, voice);
    if (!file) return false;
    this.last = { lo, file };
    return this.playFile(file, rate);
  }
  async playFile(file, rate = 1) {
    const turn = ++this.turn;
    try {
      const b = await this.blob(file);
      if (turn !== this.turn) return false;
      return await this.playBlob(b, rate, turn);
    } catch { return false; }
  }
  playBlob(blob, rate = 1, turn = ++this.turn) {
    return new Promise((resolve) => {
      const el = this.el;
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = URL.createObjectURL(blob);
      this.playing = true;
      const done = (ok) => { el.onended = el.onerror = el.onpause = null; if (turn === this.turn) this.playing = false; resolve(ok); };
      el.onended = () => done(true);
      el.onerror = () => done(false);
      el.src = this.url;
      el.preservesPitch = true; el.webkitPreservesPitch = true;
      el.defaultPlaybackRate = rate; el.playbackRate = rate;
      el.play().then(() => { el.onpause = () => { if (!el.ended) done(false); }; }, () => done(false));
    });
  }
  stop() { this.turn++; this.playing = false; this.el.pause(); }

  // ---------- keeping clips for offline use ----------
  files() {
    return [...new Set([...Object.values(this.map.lo).flat(), ...Object.values(this.map.en)])];
  }
  async stored() {
    if (!('caches' in window)) return 0;
    const c = await caches.open(CACHE);
    const have = new Set((await c.keys()).map((r) => r.url));
    return this.files().filter((f) => have.has(new URL(BASE + f, document.baseURI).href)).length;
  }
  /** Download every clip in the background, a few at a time. */
  async storeAll(onstep = () => {}) {
    if (!('caches' in window) || this.storing) return;
    this.storing = true;
    try {
      const c = await caches.open(CACHE);
      const files = this.files();
      const want = new Map(files.map((f) => [new URL(BASE + f, document.baseURI).href, f]));
      const have = new Set((await c.keys()).map((r) => r.url));
      for (const url of have) if (!want.has(url)) await c.delete(url); // clips that were replaced
      const todo = [...want.keys()].filter((u) => !have.has(u));
      let ok = files.length - todo.length;
      onstep(ok, files.length);
      const worker = async () => {
        while (todo.length) {
          const url = todo.shift();
          try { const r = await fetch(url); if (r.ok) { await c.put(url, r); ok++; } } catch { todo.length = 0; }
          onstep(ok, files.length);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    } finally { this.storing = false; }
  }
}

export function audioMode(type) {
  // tells iPhone whether we are playing, recording, or neither
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not supported */ }
}

// ---------- recording ----------
export class Recorder {
  static get supported() { return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder); }
  async start() {
    audioMode('play-and-record');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
    this.rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.start();
  }
  stop() {
    return new Promise((resolve) => {
      if (!this.rec || this.rec.state === 'inactive') { this.release(); resolve(null); return; }
      this.rec.onstop = () => {
        const b = new Blob(this.chunks, { type: this.rec.mimeType || 'audio/mp4' });
        this.release(); // the microphone must be off before playback, or iPhone plays very quietly
        resolve(b.size ? b : null);
      };
      this.rec.stop();
    });
  }
  release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    audioMode('auto');
  }
}

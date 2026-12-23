// Drive mode: hear the English, get a pause to say it yourself, then hear the Lao.
// Everything is joined into one long track, so it keeps playing with the phone locked.
import { h, icon, pic, toast } from './dom.js';
import { app, save, checkBadges } from './store.js';
import { laoLine } from './lao.js';
import { art } from './player.js';
import { audioMode } from './audio.js';
import { silence, frames, join } from './mp3.js';
import { shuffle } from './engine.js';
import * as G from './game.js';

const has = (x) => app.audio.has(x.lo) && app.audio.hasEn(x.en);

export function driveItems(cfg, needSound) {
  const out = [];
  for (const u of app.course.units) {
    if (!cfg.units.includes(u.id)) continue;
    if (cfg.what !== 'sentences') out.push(...u.words);
    if (cfg.what !== 'words') out.push(...u.sentences);
  }
  return needSound ? out.filter(has) : out;
}

/** Build the track. Returns the blob, its length and where each item starts. */
export async function buildTrack(items, cfg, onstep = () => {}) {
  const parts = []; const marks = []; let ms = 0;
  const put = (bytes, len) => { parts.push(bytes); ms += len; };
  const gap = (t) => { const b = silence(t); put(b, (b.length / 144) * 24); };
  const clip = async (file) => { const f = frames(await (await app.audio.blob(file)).arrayBuffer()); put(f.bytes, f.ms); };
  const limit = cfg.minutes * 60000;
  let list = items.slice();
  gap(400);
  for (let i = 0; ms < limit; i++) {
    if (i >= list.length) {
      if (list.length < 3 || ms > limit * 0.8) break;
      list = list.concat(shuffle(items, Math.random)); // go round again in a new order
    }
    const x = list[i]; const m = { item: x, at: ms };
    try {
      const [f, man] = app.audio.map.lo[x.lo];
      await clip(app.audio.map.en[x.en]);
      gap(cfg.pause * 1000);
      m.lao = ms;
      for (let r = 0; r < cfg.repeat; r++) {
        if (r) gap(900);
        const v = app.state.settings.voice;
        await clip(v === 'f' ? f : v === 'm' ? man || f : r % 2 ? man || f : f);
      }
      gap(1400);
      m.end = ms;
      marks.push(m);
    } catch { ms = m.at; break; } // a clip is missing and we are offline: use what we have
    if (i % 5 === 0) { onstep(Math.min(1, ms / limit)); await new Promise((r) => setTimeout(r)); }
  }
  return { blob: new Blob([join(parts)], { type: 'audio/mpeg' }), ms, marks };
}

export function driveScreen() {
  const cfg = app.state.settings.drive; cfg.minutes ||= 10;
  const sound = app.audio.any && driveItems({ units: app.course.units.map((u) => u.id), what: 'both' }, true).length > 0;
  const root = h('div.screen');
  const info = h('p.hint', { role: 'status' });
  const start = h('button.btn.wide.gold', { onclick: () => begin() }, icon('play'), sound ? 'Start driving' : 'Start the cards');
  const recount = () => { const n = driveItems(cfg, sound).length; info.textContent = n ? `${n} phrases to draw from.` : 'Pick at least one unit.'; start.disabled = !n; save(); };
  const seg = (k, title, opts) => h('fieldset.choice', h('legend', title), h('div.seg', opts.map(([v, t]) => {
    const b = h('button', { 'aria-pressed': String(cfg[k] === v), class: cfg[k] === v ? 'on' : '', onclick: () => { cfg[k] = v; for (const x of b.parentNode.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); } recount(); } }, t);
    return b;
  })));
  const unitChips = h('div.unit-chips', app.course.units.map((u) => {
    const b = h('button.chip', { 'aria-pressed': String(cfg.units.includes(u.id)), class: cfg.units.includes(u.id) ? 'on' : '', onclick: () => {
      cfg.units = cfg.units.includes(u.id) ? cfg.units.filter((x) => x !== u.id) : [...cfg.units, u.id].sort((a, z) => a - z);
      const on = cfg.units.includes(u.id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); recount();
    } }, `${u.id}. ${u.title}`);
    return b;
  }));
  root.append(h('header.head', h('button.round', { 'aria-label': 'Back to review', onclick: () => app.go('review') }, icon('back')), h('h1', 'Drive mode')),
    h('section.hero.ready', h('div.hero-text', h('h2', 'Eyes on the road'), h('p', sound ? 'You hear the English, get a pause to say it yourself, then hear the Lao. Press start before you set off. It keeps playing with the screen locked.'
      : 'There are no sound clips yet, so for now this shows cards on screen instead: English, a pause, then the Lao. Use it on the sofa, not in the car.')), pic('automobile', 'hero-pic')),
    h('section.panel', h('h2', 'Units'), unitChips),
    h('section.panel',
      seg('what', 'What to hear', [['words', 'Words'], ['sentences', 'Sentences'], ['both', 'Both']]),
      seg('pause', 'Time to answer', [[2, '2 s'], [4, '4 s'], [6, '6 s'], [8, '8 s']]),
      sound && seg('repeat', 'Say the Lao', [[1, 'Once'], [2, 'Twice'], [3, '3 times']]),
      seg('minutes', 'Length', [[5, '5 min'], [10, '10 min'], [20, '20 min'], [30, '30 min']]),
      seg('order', 'Order', [['course', 'As taught'], ['mix', 'Shuffled']])),
    info, start);
  recount();

  async function begin() {
    let items = driveItems(cfg, sound);
    if (cfg.order === 'mix') items = shuffle(items, Math.random);
    if (!sound) { new Cards(items, cfg).open(); return; }
    // starting sound inside the tap keeps iPhone happy while the track is built
    audioMode('playback');
    app.audio.playBlob(new Blob([silence(20000)], { type: 'audio/mpeg' }));
    start.disabled = true; const label = start.lastChild; const was = label.textContent;
    const track = await buildTrack(items, cfg, (p) => { label.textContent = `Getting ready, ${Math.round(p * 100)}%`; });
    start.disabled = false; label.textContent = was;
    if (!track.marks.length) { toast('Those clips are not saved on this phone yet. Go online once.'); return; }
    new Drive(track).open();
  }
  return root;
}

class Base {
  open() {
    this.en = h('p.drive-en'); this.lo = h('div.drive-lo'); this.count = h('p.hint');
    this.bar = h('div.bar-fill');
    this.toggleB = h('button.drive-play', { onclick: () => this.toggle() });
    this.el = h('div.player.drive', { role: 'region', 'aria-label': 'Drive mode' },
      h('header.player-top', h('button.round', { 'aria-label': 'Stop', onclick: () => this.close() }, icon('close')), h('div.meter.gold', this.bar)),
      h('main.ex.drive-main', this.en, this.lo, this.count),
      h('div.drive-foot', h('button.round.xl', { 'aria-label': 'Previous', onclick: () => this.jump(-1) }, icon('skipb')), this.toggleB, h('button.round.xl', { 'aria-label': 'Next', onclick: () => this.jump(1) }, icon('skipf'))));
    document.body.append(this.el);
    document.documentElement.classList.add('playing');
    app.session = this;
    this.lock();
    this.start();
  }
  async lock() { try { this.wake = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim */ } }
  playing(on) { this.toggleB.replaceChildren(icon(on ? 'pause' : 'play')); this.toggleB.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
  show(item, reveal, text) {
    if (this.shown !== item) { this.shown = item; this.en.textContent = item.en; this.lo.replaceChildren(laoLine(item.lo, { size: 'l' })); }
    this.lo.classList.toggle('hide', !reveal);
    this.count.textContent = text;
  }
  finished() {
    const s = app.state; s.counts.drive++;
    const gain = G.addXp(s, 10, app.now()); const badges = checkBadges(); save();
    this.shown = null;
    this.playing(false);
    this.over = true;
    this.lo.classList.remove('hide');
    this.en.textContent = 'Nice driving'; this.lo.replaceChildren(art('cheer', 'huge'));
    this.count.textContent = [`+${gain.xp} XP`, ...badges.map((b) => `Badge: ${b.name}`)].join('. ');
  }
  close() {
    this.stopped = true;
    this.wake?.release?.().catch?.(() => {});
    document.documentElement.classList.remove('playing');
    this.el.remove(); app.session = null; app.refresh?.();
  }
}

class Drive extends Base {
  constructor(track) { super(); this.track = track; }
  start() {
    const a = app.audio; const el = a.el;
    a.turn++; a.now?.(false); // the silence that kept the player awake is done
    if (a.url) URL.revokeObjectURL(a.url);
    a.url = URL.createObjectURL(this.track.blob);
    el.onended = el.onerror = el.onpause = null;
    el.src = a.url; el.defaultPlaybackRate = 1; el.playbackRate = 1;
    this.on = { timeupdate: () => this.tick(), play: () => this.playing(true), pause: () => this.playing(false), ended: () => this.finished() };
    for (const [k, f] of Object.entries(this.on)) el.addEventListener(k, f);
    this.playing(false);
    el.play().catch(() => {});
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      ms.setActionHandler('play', () => el.play()); ms.setActionHandler('pause', () => el.pause());
      ms.setActionHandler('previoustrack', () => this.jump(-1)); ms.setActionHandler('nexttrack', () => this.jump(1));
    }
    this.tick();
  }
  get t() { return app.audio.el.currentTime * 1000; }
  index() { const t = this.t; let i = this.track.marks.findIndex((m) => t < m.end); if (i < 0) i = this.track.marks.length - 1; return i; }
  tick() {
    if (this.over || this.stopped) return;
    const i = this.index(); const m = this.track.marks[i];
    this.show(m.item, this.t >= m.lao, `${i + 1} of ${this.track.marks.length}`);
    this.bar.style.width = `${(this.t / this.track.ms) * 100}%`;
    if (this.titled !== i && 'mediaSession' in navigator && window.MediaMetadata) {
      this.titled = i;
      navigator.mediaSession.metadata = new MediaMetadata({ title: m.item.en, artist: 'Lao Learn', artwork: [{ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    }
  }
  toggle() { const el = app.audio.el; if (this.over) { this.over = false; el.currentTime = 0; el.play(); return; } if (el.paused) el.play(); else el.pause(); }
  jump(n) { const i = Math.max(0, Math.min(this.track.marks.length - 1, this.index() + n)); app.audio.el.currentTime = this.track.marks[i].at / 1000 + 0.01; this.tick(); }
  close() {
    const el = app.audio.el;
    for (const [k, f] of Object.entries(this.on)) el.removeEventListener(k, f);
    app.audio.stop(); audioMode('auto');
    if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; for (const k of ['play', 'pause', 'previoustrack', 'nexttrack']) navigator.mediaSession.setActionHandler(k, null); }
    super.close();
  }
}

/** The silent version: the same rhythm, on screen. */
class Cards extends Base {
  constructor(items, cfg) { super(); this.cfg = cfg; this.items = items.slice(0, Math.max(3, Math.round((cfg.minutes * 60) / (cfg.pause + 5)))); this.i = 0; }
  start() { this.run = true; this.playing(true); this.step(); }
  step() {
    clearTimeout(this.timer);
    if (this.stopped) return;
    if (this.i >= this.items.length) { this.bar.style.width = '100%'; this.finished(); return; }
    const x = this.items[this.i]; const text = `${this.i + 1} of ${this.items.length}`;
    this.bar.style.width = `${(this.i / this.items.length) * 100}%`;
    this.show(x, false, text);
    if (!this.run) return;
    this.timer = setTimeout(() => {
      this.show(x, true, text);
      this.timer = setTimeout(() => { this.i++; this.step(); }, 4000);
    }, 1000 + this.cfg.pause * 1000);
  }
  toggle() { if (this.over) { this.over = false; this.i = 0; this.run = false; } this.run = !this.run; this.playing(this.run); this.step(); }
  jump(n) { if (this.over) return; this.i = Math.max(0, Math.min(this.items.length - 1, this.i + n)); this.step(); }
  close() { clearTimeout(this.timer); super.close(); }
}

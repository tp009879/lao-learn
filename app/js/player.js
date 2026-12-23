// Runs a session: shows one exercise at a time, checks it, and brings missed ones back.
import { h, $, $$, svg, icon, pic, sheet, closeSheet, sheetOpen, toast, reduced } from './dom.js';
import { app, save } from './store.js';
import { laoLine, soundButtons, say, rom, low, rich, toneShape, toneName, suggestFix, openWord } from './lao.js';
import { check, solution, reshuffle } from './engine.js';
import { displayLao, wordsOf } from './course.js';
import { sfx } from './sfx.js';
import { xang } from './xang.js';
import { Recorder } from './audio.js';
import { keep, forget, setAside } from './saved.js';
import * as G from './game.js';

export const art = (mood, cls = '') => svg(xang(mood), cls);
const speakLater = (lo) => { if (app.state.settings.autoplay && app.audio.has(lo)) app.audio.soon(() => app.audio.play(lo), 250); };
const PRAISE = ['Right!', 'Nice!', 'Yes!', 'Well done!', 'Just like that!'];

/**
 * opts: list, title, mode ('lesson' | 'test' | 'practice'), maxWrong (tests),
 *       onfinish(result) -> element or null, tip,
 *       id, kind, args: how to find and rebuild it after the app was closed
 */
export class Session {
  constructor(opts) {
    Object.assign(this, { mode: 'practice', maxWrong: Infinity }, opts);
    this.queue = this.list.slice();
    this.total = this.list.filter((e) => e.type !== 'card').length;
    this.solved = 0; this.wrong = 0; this.first = 0; this.combo = 0; this.spoke = 0;
    this.words = new Map(); // word id -> true if never missed this session
    this.missed = new Set();
    this.started = app.now();
    this.steps = 0; // cards and questions already behind us
  }
  /** Carry on from a saved copy. */
  continue(o) {
    const { queue, total, solved, wrong, first, combo, spoke, steps } = o;
    Object.assign(this, { queue: queue.slice(), total, solved, wrong, first, combo, spoke, steps, resumed: true });
    this.words = new Map(o.words); this.missed = new Set(o.missed);
    this.started = app.now() - o.ms;
    return this;
  }

  get usesHearts() { return this.mode === 'lesson' && app.state.settings.hearts; }

  open() {
    closeSheet();
    this.bar = h('div.bar-fill');
    this.meter = h('div.meter', { role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': 0, 'aria-valuemax': 100 }, this.bar);
    this.lives = h('div.lives');
    this.body = h('main.ex', { tabindex: '-1' });
    this.foot = h('div.foot');
    this.el = h('div.player', { role: 'region', 'aria-label': this.title },
      h('header.player-top', h('button.round', { 'aria-label': 'Leave', onclick: () => this.leave() }, icon('close')), this.meter, this.lives),
      this.body, this.foot);
    document.body.append(this.el);
    document.documentElement.classList.add('playing');
    this.onkey = (e) => this.key(e);
    addEventListener('keydown', this.onkey);
    app.session = this;
    this.progress();
    if (this.resumed) this.advance(); else if (this.tip) this.showTip(); else this.next();
  }
  close() {
    this.over = true;
    setAside(this.id);
    app.audio.stop();
    this.recorder?.release();
    removeEventListener('keydown', this.onkey);
    document.documentElement.classList.remove('playing');
    this.el.classList.add('out');
    setTimeout(() => this.el.remove(), 200);
    app.session = null;
    app.refresh?.();
  }
  leave() {
    const kept = !this.finished && this.steps + this.solved + this.wrong > 0;
    this.close();
    if (kept) toast('Your place is saved.');
  }
  key(e) {
    if (sheetOpen() || e.target.matches?.('input, textarea')) return;
    if (e.key === 'Enter') { const b = $('.btn.go:not([disabled])', this.foot); if (b && !document.activeElement?.matches('.btn, .round, .snd-b, .big-snd, .lw')) { e.preventDefault(); b.click(); } }
    if (/^[1-9]$/.test(e.key)) $$('.opt', this.body)[Number(e.key) - 1]?.click();
  }

  progress() {
    const p = this.total ? this.solved / this.total : 0;
    this.bar.style.width = `${p * 100}%`;
    this.meter.setAttribute('aria-valuenow', Math.round(p * 100));
    this.lives.replaceChildren();
    if (this.mode === 'test') {
      const left = Math.max(0, this.maxWrong - this.wrong);
      this.lives.append(icon('check'), h('b', left));
      this.lives.setAttribute('aria-label', `${left} mistakes left`);
      this.lives.className = 'lives test';
    } else if (this.usesHearts) {
      this.lives.append(icon('heart'), h('b', app.state.hearts.n));
      this.lives.setAttribute('aria-label', `${app.state.hearts.n} hearts left`);
    }
  }

  setFoot(...kids) { this.foot.className = 'foot'; this.foot.replaceChildren(...kids.filter(Boolean)); }
  goButton(label, onclick, disabled = false) { return h('button.btn.go', { onclick, disabled }, label); }

  showTip() {
    const u = this.tip;
    this.body.replaceChildren(h('div.tip-intro',
      h('div.tip-head', art('happy', 'mid'), h('h1', `Before you start ${u.title}`)),
      tipCards(u)));
    this.setFoot(this.goButton('Start the lesson', () => this.next()));
  }

  next() {
    app.audio.stop();
    this.recorder?.release();
    if (this.ex) this.steps++;
    const ex = this.queue.shift();
    if (!ex) { this.finish(); return; }
    this.ex = ex;
    this.busy = false;
    this.answer = undefined;
    this.reveal = null;
    this.body.className = `ex ex-${ex.type}`;
    const el = VIEWS[ex.type].call(this, ex);
    this.body.replaceChildren(el);
    // on a small screen the start of a conversation makes room for the answers
    const said = $$('.chat .say:not(.waiting)', el);
    while (said.length > 1 && this.body.scrollHeight > this.body.clientHeight + 4) said.shift().remove();
    this.body.scrollTop = 0;
    this.body.focus({ preventScroll: true });
    if (this.steps) keep(this);
  }

  /** Exercises call this when an answer is ready to check. */
  ready(answer) {
    this.answer = answer;
    const b = $('.btn.go', this.foot);
    if (b) b.disabled = answer === undefined;
  }
  checkFoot() { this.setFoot(this.goButton('Check', () => this.submit(), true)); }

  submit() {
    if (this.busy || this.answer === undefined) return;
    this.busy = true;
    const { ok } = check(app.course, this.ex, this.answer);
    this.mark(ok);
    this.result(ok);
  }

  mark(ok) {
    const ex = this.ex;
    if (ok) {
      for (const id of ex.focus || []) if (!this.words.has(id)) this.words.set(id, true);
    } else {
      for (const id of this.blame(ex)) this.words.set(id, false);
    }
    if (ok) {
      this.solved++;
      this.combo++;
      if (!ex.again) this.first++;
      sfx('right');
    } else {
      this.wrong++;
      this.combo = 0;
      this.missed.add(ex.word || ex.sentence || ex.talk || ex.target || ex.lo);
      sfx('wrong');
      if (this.usesHearts) { G.loseHeart(app.state, app.now()); save(); this.lives.classList.remove('hit'); void this.lives.offsetWidth; this.lives.classList.add('hit'); }
      if (this.mode !== 'test') this.queue.push(reshuffle(ex, Math.random));
    }
    keep(this);
    this.progress();
  }

  /** Which words a wrong answer counts against. A whole sentence is never blamed. */
  blame(ex) {
    if (ex.word) return [ex.word];
    if (ex.type === 'build') {
      const used = new Set(this.answer);
      return solution(app.course, ex).filter((t) => !used.has(t)).map((t) => app.course.byLao.get(t)?.id).filter(Boolean);
    }
    return (ex.focus || []).filter((id) => this.fresh?.has(id));
  }

  result(ok) {
    const ex = this.ex;
    this.body.classList.add(ok ? 'was-right' : 'was-wrong');
    this.reveal?.();
    const s = ex.sentence && app.course.sentences.get(ex.sentence);
    const right = this.rightAnswer(ex);
    const clip = right.lo && app.audio.has(right.lo) ? right.lo : null;
    this.foot.className = `foot result ${ok ? 'right' : 'wrong'}`;
    this.foot.replaceChildren(
      h('div.result-in',
        h('div.result-head', art(ok ? (this.combo && this.combo % 5 === 0 ? 'cheer' : 'happy') : 'sad', 'tiny'),
          h('div', h('h2', { role: 'status' }, ok ? (this.combo > 0 && this.combo % 5 === 0 ? `${this.combo} in a row!` : PRAISE[(this.solved + this.total) % PRAISE.length]) : 'Not quite'),
            !ok && this.mode !== 'test' && h('p', 'This one will come back later.')),
          s && h('button.round.small', { 'aria-label': 'Suggest a fix for this sentence', onclick: () => suggestFix(s, { sentence: true }) }, icon('pen'))),
        (!ok || right.always) && h('div.result-body',
          right.lo && h('div.result-lao', laoLine(right.lo, { size: 'm' }), clip && soundButtons(clip)),
          right.en && h('p.result-en', right.en))),
      this.goButton(ok ? 'Continue' : 'Got it', () => this.advance()));
    if (clip && ex.type !== 'listen' && ex.type !== 'listenS' && ex.type !== 'tone' && ex.mode !== 'hear') speakLater(clip);
  }

  rightAnswer(ex) {
    const c = app.course;
    if (ex.sentence) { const s = c.sentences.get(ex.sentence); return { lo: s.lo, en: s.en, always: true }; }
    if (ex.type === 'convo') { const l = ex.options[ex.answer]; return { lo: l.lo, en: l.en, always: true }; }
    if (ex.type === 'tone' || ex.type === 'toneRead') { const w = ex.options[ex.answer]; return { lo: w.lo, en: `${w.en}. ${toneName(w.tone)} tone.`, always: true }; }
    if (ex.type === 'glyph') { const x = ex.item; return ex.kind === 'reading' ? { lo: x.lo, en: x.en, always: true } : { lo: '', en: x.sound === '(silent)' ? `${x.lo} is silent.` : `${x.lo} sounds like ${x.sound}.`, always: true }; }
    if (ex.word) { const w = c.words.get(ex.word); return { lo: w.lo, en: w.en, always: true }; }
    return {};
  }

  advance() {
    if (this.usesHearts && app.state.hearts.n <= 0 && this.queue.length) { this.outOfHearts(); return; }
    if (this.mode === 'test' && this.wrong > this.maxWrong) { this.finish(true); return; }
    this.next();
  }

  outOfHearts() {
    sfx('fail');
    this.finished = true;
    const mins = Math.ceil(G.nextHeartIn(app.state, app.now()) / 60000);
    this.meter.style.visibility = 'hidden';
    this.body.className = 'ex end';
    this.body.replaceChildren(h('div.end-card', art('sad', 'huge'), h('h1', 'Out of hearts'),
      h('p', `Your place in this lesson is saved. Your next heart arrives in ${mins} ${mins === 1 ? 'minute' : 'minutes'}, and a quick practice brings one back right now.`)));
    this.setFoot(this.goButton('Practice for a heart', () => { this.close(); app.practice(); }),
      h('button.btn.quiet', { onclick: () => this.close() }, 'Back to the path'));
  }

  finish(failed = false) {
    this.finished = true;
    forget(this.id); // saved together with the points, in onfinish
    app.audio.stop();
    const scored = this.total;
    const result = {
      failed: failed || (this.mode === 'test' && this.wrong > this.maxWrong),
      wrong: this.wrong, total: scored, words: this.words, spoke: this.spoke,
      accuracy: scored ? this.first / scored : 1,
      ms: app.now() - this.started,
    };
    this.el.classList.add('done');
    this.body.className = 'ex end';
    this.body.replaceChildren();
    this.setFoot();
    this.onfinish(result, this);
    this.body.scrollTop = 0;
  }
}

export function tipCards(u) {
  return h('div.tips', u.tips.map((t) => h('section.tip', h('h2', rich(t.title)), h('p', rich(t.body)))));
}

// ---------- pieces shared by the exercises ----------
function prompt(title, ...rest) { return h('div.prompt', h('h1', title), ...rest); }

/** A list of answers where one can be chosen. */
function choices(session, ex, render, cls = '') {
  const box = h('div.opts', { class: cls, role: 'radiogroup' });
  ex.options.forEach((o, i) => {
    const b = h('button.opt', { role: 'radio', 'aria-checked': 'false', 'data-i': String(i) }, render(o, i));
    b.addEventListener('click', () => {
      if (session.busy || b.dataset.peeked) { delete b.dataset.peeked; return; }
      $$('.opt', box).forEach((x) => { x.classList.toggle('sel', x === b); x.setAttribute('aria-checked', x === b); });
      session.ready(i);
      if (o.lo && cls.includes('says')) app.audio.play(o.lo); else sfx('tap');
    });
    if (o.lo && cls.includes('lao')) holdToPeek(b, o.lo);
    box.append(b);
  });
  session.checkFoot();
  session.reveal = () => $$('.opt', box).forEach((x, i) => {
    x.classList.toggle('yes', i === ex.answer);
    x.classList.toggle('no', x.classList.contains('sel') && i !== ex.answer);
  });
  return box;
}

/** Press and hold any Lao tile to see what it means. */
function holdToPeek(el, lo) {
  let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  el.addEventListener('pointerdown', () => {
    delete el.dataset.peeked;
    timer = setTimeout(() => {
      el.dataset.peeked = '1';
      const toks = wordsOf(lo);
      if (toks.length === 1) openWord(app.course.lookup(lo) || app.course.extra?.get(lo) || { lo, rom: '', en: '' });
      else sheet(h('div.word-card', h('p.hint', 'Tap a word for its meaning'), laoLine(lo, { size: 'l' }), soundButtons(lo, { size: 'wide' })), { label: 'Words in this sentence' });
    }, 480);
  });
  for (const e of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(e, cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

const loRom = (w, size = 'm') => h('span.lw.big-opt', h('span.lo', { lang: 'lo', class: `is-${size} ${low(w.lo)}` }, displayLao(w.lo)), rom(w.rom || app.course.romOf(w.lo)));

function bigSound(lo) {
  const b = h('button.big-snd', { 'aria-label': 'Play', onclick: () => say(lo, b) }, icon('sound'));
  const s = h('button.big-snd.slow', { 'aria-label': 'Play slowly', onclick: () => say(lo, s, { rate: 0.65 }) }, icon('slow'));
  if (app.state.settings.autoplay) app.audio.soon(() => say(lo, b), 300);
  return h('div.big-snds', b, s);
}

/** Tiles that move between a bank and an answer line. */
function tileBoard(session, tiles, render, { lao = false } = {}) {
  const line = h('div.answer', { class: lao ? 'lao' : '', 'aria-label': 'Your answer', role: 'group' });
  const bank = h('div.bank', { role: 'group', 'aria-label': 'Word tiles' });
  const picked = [];
  const sync = () => session.ready(picked.length ? picked.map((i) => tiles[i]) : undefined);
  tiles.forEach((t, i) => {
    const slot = h('span.slot');
    const b = h('button.tile', { 'data-t': t, 'data-i': String(i) }, render(t));
    b.addEventListener('click', () => {
      if (session.busy || b.dataset.peeked) { delete b.dataset.peeked; return; }
      const from = b.getBoundingClientRect();
      const at = picked.indexOf(i);
      if (at < 0) {
        slot.style.width = `${from.width}px`; slot.style.height = `${from.height}px`; slot.classList.add('empty');
        picked.push(i); line.append(b);
        if (lao && app.audio.has(t)) app.audio.play(t); else sfx('tap');
      } else {
        picked.splice(at, 1); slot.append(b); slot.classList.remove('empty'); slot.style.width = slot.style.height = '';
      }
      glide(b, from);
      sync();
    });
    if (lao) holdToPeek(b, t);
    slot.append(b); bank.append(slot);
  });
  session.checkFoot();
  return h('div.board', line, bank);
}
function glide(el, from) {
  if (reduced() || !el.animate) return;
  const to = el.getBoundingClientRect();
  el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.2,.8,.3,1)' });
}

// ---------- one view per exercise type ----------
const VIEWS = {
  card(ex) {
    const w = app.course.words.get(ex.word);
    G.meet(app.state, w.id, app.now());
    speakLater(w.lo);
    this.setFoot(this.goButton('Continue', () => this.next()));
    return h('div.newword',
      h('p.kicker', art('happy', 'tiny'), 'New word'),
      h('div.newword-card',
        w.pic && pic(w.pic, 'huge'),
        laoLine(w.lo, { size: 'xl' }),
        h('p.newword-en', w.en),
        soundButtons(w.lo, { size: 'wide' }),
        w.note && h('p.word-note', rich(w.note)),
        w.status === 'unverified' && h('p.flag', 'Unverified: check with a Lao speaker')));
  },

  pic(ex) {
    const w = app.course.words.get(ex.word);
    speakLater(w.lo);
    return h('div', prompt('Find the picture', h('div.ask-lao', laoLine(w.lo, { size: 'l', tap: 'sound' }), soundButtons(w.lo))),
      choices(this, ex, (o) => [pic(o.pic, 'opt-pic', o.en), h('span.opt-after', o.en)], 'pics'));
  },

  pick(ex) {
    const w = app.course.words.get(ex.word);
    if (ex.dir === 'lo') {
      speakLater(w.lo);
      return h('div', prompt('What does this mean?', h('div.ask-lao', laoLine(w.lo, { size: 'l', tap: 'sound' }), soundButtons(w.lo))),
        choices(this, ex, (o) => o.en, 'text'));
    }
    return h('div', prompt('How do you say it in Lao?', h('p.ask-en', w.en)), choices(this, ex, (o) => loRom(o), 'lao says'));
  },

  listen(ex) {
    const w = app.course.words.get(ex.word);
    return h('div', prompt('Which word do you hear?'), bigSound(w.lo), choices(this, ex, (o) => loRom(o), 'lao'));
  },
  listenS(ex) {
    const s = app.course.sentences.get(ex.sentence);
    return h('div', prompt('What are they saying?'), bigSound(s.lo), choices(this, ex, (o) => o.en, 'text'));
  },

  pickS(ex) {
    const s = app.course.sentences.get(ex.sentence);
    return h('div', prompt('Choose the Lao', h('p.ask-en', s.en)), choices(this, ex, (o) => laoLine(o.lo, { size: 's', tap: 'none' }), 'lao long'));
  },

  toneRead(ex) {
    const w = ex.options[ex.answer];
    return h('div', prompt(rich(`Which one means "${w.en}"?`), h('p.sub', 'These sound alike at first. Only the tone is different.')),
      choices(this, ex, toneOption, 'tones'));
  },
  tone(ex) {
    return h('div', prompt('Which tone do you hear?'), bigSound(ex.target), choices(this, ex, (o) => [...toneOption(o), h('span.opt-sub', o.en)], 'tones'));
  },

  blank(ex) {
    const s = app.course.sentences.get(ex.sentence);
    const hold = h('div.ask-lao.wrap');
    const draw = (fill) => hold.replaceChildren(laoLine(s.lo, { size: 'm', gapAt: ex.at, fill }));
    draw(null);
    const box = choices(this, ex, (o) => loRom(o), 'lao says');
    box.addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b && !this.busy) draw(ex.options[Number(b.dataset.i)]); });
    return h('div', prompt('Fill in the blank', h('p.ask-en', s.en), hold), box);
  },

  build(ex) {
    const s = app.course.sentences.get(ex.sentence);
    return h('div', prompt('Write this in Lao', h('div.said', art('happy', 'small'), h('p.bubble', s.en))),
      tileBoard(this, ex.tiles, (t) => [h('span.lo', { lang: 'lo' }, t), rom(app.course.lookup(t)?.rom || '')], { lao: true }));
  },
  toEnglish(ex) {
    const s = app.course.sentences.get(ex.sentence);
    speakLater(s.lo);
    return h('div', prompt('Write this in English', h('div.said', art('happy', 'small'), h('div.bubble', laoLine(s.lo, { size: 'm' }), soundButtons(s.lo)))),
      tileBoard(this, ex.tiles, (t) => t));
  },

  convo(ex) {
    const t = app.course.talks.get(ex.talk);
    const from = Math.max(0, ex.at - 3);
    const me = t.lines[ex.at].who;
    const chat = h('div.chat', t.lines.slice(from, ex.at).map((l) => bubble(l, l.who === me)));
    const mine = h('div.say.me.waiting', h('span.dots', h('i'), h('i'), h('i')));
    chat.append(mine);
    const prev = t.lines[ex.at - 1];
    if (prev) speakLater(prev.lo);
    const first = ex.at === 0;
    const box = choices(this, ex, (o) => laoLine(o.lo, { size: 's', tap: 'none' }), 'lao long');
    box.addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b && !this.busy) mine.replaceChildren(laoLine(ex.options[Number(b.dataset.i)].lo, { size: 's', tap: 'none' })), mine.classList.remove('waiting'); });
    return h('div', prompt(first ? 'Start the conversation' : 'What fits next?', first && h('p.ask-en', t.lines[0].en)), chat, box);
  },

  pairs(ex) {
    const c = app.course; let slips = 0; let left = ex.words.length; let sel = null;
    const board = h('div.pairs');
    const btn = (id, side) => {
      const w = c.words.get(id);
      const b = h('button.pair', { 'data-id': id, 'data-side': side }, side === 'lo' ? loRom(w, 's') : w.en);
      b.addEventListener('click', () => {
        if (b.disabled || this.busy || b.dataset.peeked) { delete b.dataset.peeked; return; }
        if (side === 'lo' && app.audio.has(w.lo)) app.audio.play(w.lo); else sfx('tap');
        if (!sel || sel.dataset.side === side) { sel?.classList.remove('sel'); sel = sel === b ? null : b; sel?.classList.add('sel'); return; }
        const a = sel; sel = null; a.classList.remove('sel');
        if (a.dataset.id === b.dataset.id) {
          [a, b].forEach((x) => { x.classList.add('paired'); x.disabled = true; });
          sfx('match');
          if (--left === 0) this.pairsDone(slips);
        } else {
          slips++;
          this.words.set(b.dataset.id, false); this.words.set(a.dataset.id, false);
          [a, b].forEach((x) => { x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); });
          sfx('wrong');
        }
      });
      if (side === 'lo') holdToPeek(b, w.lo);
      return b;
    };
    ex.left.forEach((id, i) => board.append(btn(id, 'lo'), btn(ex.right[i], 'en')));
    this.setFoot(h('p.foot-hint', 'Tap a Lao word, then its meaning'));
    return h('div', prompt('Match the pairs'), board);
  },

  speak(ex) {
    const lines = h('div.ask-lao.wrap', laoLine(ex.lo, { size: 'l' }));
    const mine = h('button.btn.soft', { disabled: true, onclick: () => this.playMine() }, icon('play'), 'You');
    const theirs = h('button.btn.soft', { onclick: () => app.audio.play(ex.lo) }, icon('sound'), 'Clip');
    const slow = h('button.btn.soft', { onclick: () => app.audio.play(ex.lo, { rate: 0.65 }) }, icon('slow'), 'Slow');
    const note = h('p.sub', { role: 'status' }, 'Tap the microphone, say it, then tap again to stop.');
    const rec = h('button.mic', { 'aria-label': 'Record', 'aria-pressed': 'false' }, icon('mic'));
    const rate = h('div.rate', { hidden: true }, h('p', 'How did you do? You decide.'),
      h('div', [['again', 'Try again later'], ['ok', 'Close enough'], ['good', 'Sounds right']].map(([v, t]) => h('button.btn.soft', { 'data-rate': v, onclick: () => this.rated(v) }, t))));
    const canRecord = Recorder.supported;
    let on = false; let limit = null;
    const look = () => { rec.classList.toggle('live', on); rec.setAttribute('aria-pressed', String(on)); rec.setAttribute('aria-label', on ? 'Stop recording' : 'Record'); rec.replaceChildren(icon(on ? 'stop' : 'mic')); };
    const askRating = () => { rate.hidden = false; this.body.scrollTop = this.body.scrollHeight; }; // with a long sentence the buttons start below the edge
    const stop = async () => {
      clearTimeout(limit); on = false; look();
      const blob = await this.recorder.stop();
      if (!blob) { note.textContent = 'Nothing was recorded. Tap the microphone to try again.'; return; }
      this.mine = blob; mine.disabled = false;
      this.spoke++;
      note.textContent = 'Listen to yourself, then to the clip.'; askRating();
      await this.playMine();
      if (this.ex === ex && !this.busy) app.audio.play(ex.lo);
    };
    rec.addEventListener('click', async () => {
      if (this.busy) return;
      if (on) { stop(); return; }
      app.audio.stop();
      try {
        this.recorder = new Recorder();
        await this.recorder.start();
        on = true; look();
        note.textContent = 'Recording. Tap to stop.';
        limit = setTimeout(stop, 12000);
      } catch {
        this.recorder?.release();
        note.textContent = 'The microphone is not available. Say it out loud with the clip, then rate yourself.';
        rec.disabled = true; askRating();
      }
    });
    if (!canRecord) { rec.disabled = true; rate.hidden = false; note.textContent = 'This browser cannot record. Say it out loud with the clip, then rate yourself.'; }
    speakLater(ex.lo);
    this.setFoot(h('button.btn.quiet', { onclick: () => this.rated('skip') }, "I can't speak now"));
    return h('div', prompt('Say it out loud', h('p.ask-en', ex.en), lines), h('div.speak', h('div.speak-row', theirs, slow, mine), rec, note, rate));
  },

  glyph(ex) {
    const x = ex.item; const reading = ex.kind === 'reading';
    const says = x.say || x.lo;
    const label = (o) => (reading ? o.rom : o.sound);
    if (ex.mode === 'find') {
      return h('div', prompt(reading ? 'Which word is this?' : 'Which letter makes this sound?', h('p.ask-en.ask-rom', label(x)), reading && h('p.sub', x.en)),
        choices(this, ex, (o) => h('span.glyph', { lang: 'lo' }, o.lo), reading ? 'glyphs words' : 'glyphs'));
    }
    if (ex.mode === 'hear') {
      return h('div', prompt(reading ? 'Which word do you hear?' : 'Which letter do you hear?'), bigSound(says),
        choices(this, ex, (o) => h('span.glyph', { lang: 'lo' }, o.lo), reading ? 'glyphs words' : 'glyphs'));
    }
    return h('div', prompt(reading ? 'How do you read this?' : 'What sound does it make?', h('p.glyph.huge', { lang: 'lo', style: { 'font-size': `min(92px, calc((100vw - 56px) / ${(x.lo.replace(/\p{M}/gu, '').length * 0.68).toFixed(2)}))` } }, x.lo)),
      choices(this, ex, (o) => h('span.ask-rom', label(o)), 'glyphs small'));
  },
};
const toneOption = (o) => [toneShape(o.tone, { w: 60, ht: 40 }), loRom(o)];
const bubble = (l, me) => h('div.say', { class: me ? 'me' : 'them' }, laoLine(l.lo, { size: 's' }), h('p', l.en));

Session.prototype.pairsDone = function pairsDone(slips) {
  this.busy = true;
  for (const id of this.ex.words) if (!this.words.has(id)) this.words.set(id, true);
  this.solved++; this.combo++; if (slips === 0) this.first++;
  sfx('right');
  keep(this);
  this.progress();
  this.foot.className = 'foot result right';
  this.foot.replaceChildren(h('div.result-in', h('div.result-head', art(slips ? 'happy' : 'cheer', 'tiny'), h('div', h('h2', { role: 'status' }, slips ? 'All matched' : 'Perfect match!')))),
    this.goButton('Continue', () => this.advance()));
};
Session.prototype.playMine = async function playMine() { if (this.mine) await app.audio.playBlob(this.mine); };
Session.prototype.rated = function rated(v) {
  if (this.busy) return;
  this.busy = true;
  app.audio.stop(); this.recorder?.release();
  this.solved++; this.first++; this.mine = null;
  // no speaking now means none in the rest of this lesson either
  if (v === 'skip' && this.queue.some((e) => e.type !== 'speak')) {
    const rest = this.queue.filter((e) => e.type !== 'speak');
    if (rest.length < this.queue.length) { this.total -= this.queue.length - rest.length; this.queue = rest; toast('No more speaking in this one.'); }
  }
  if (v === 'again' && this.mode !== 'test') { this.total++; this.queue.push({ ...this.ex, again: true }); }
  this.progress();
  this.next();
};

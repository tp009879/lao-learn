// Turns course data into exercises, and checks answers.
// No DOM and no storage, so the tests can run every lesson thousands of times.

import { tokensOf, wordsOf, PUNCT, normEn, lessonNo, stripMarks } from './course.js';

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, r) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const sample = (arr, n, r) => shuffle(arr, r).slice(0, n);

// English words that could sneak a second correct answer into a tile bank
const SMALL_WORDS = new Set(("i i'm i'll i've i'd am is are was were be been being a an the it it's its not don't doesn't didn't isn't aren't won't can't do does did to of in at on for very really so too will would my your you you're he she we they this that that's these those there there's here and or but if please have has had with by from as some any yes no okay ok now then up out off down one already yet also go going get").split(' '));

/** Two exercises with the same name ask the same thing. */
const question = (e) => (e.type === 'speak' ? `speak/${e.lo}` : [e.type, e.dir, e.word, e.sentence, e.talk, e.at, e.target].join('/'));

/** Exercises that need sound. Everything else works in silence. */
export const AUDIO_TYPES = new Set(['listen', 'listenS', 'speak', 'tone']);

export class Generator {
  /**
   * @param course Course
   * @param opts.audio  (laoText) => boolean, true if a clip exists
   * @param opts.rand   random function
   */
  constructor(course, { audio = () => false, rand = Math.random } = {}) {
    this.c = course;
    this.audio = audio;
    this.r = rand;
  }

  // ---------- choosing wrong options ----------

  /** Wrong options for a word that cannot also be right. */
  decoys(word, pool, n, extra = () => true) {
    const ok = pool.filter((w) => w.id !== word.id && !this.c.tooSimilar(word, w) && extra(w));
    const near = ok.filter((w) => w.pos === word.pos);
    const picked = [];
    for (const w of [...shuffle(near, this.r), ...shuffle(ok, this.r)]) {
      if (picked.length === n) break;
      if (picked.some((p) => p.id === w.id || this.c.tooSimilar(p, w))) continue;
      picked.push(w);
    }
    return picked;
  }

  /** Two sentences clash if one could be accepted as a translation of the other. */
  sentenceClash(a, b) {
    if (a.lo === b.lo) return true;
    const A = this.c.sentEn(a);
    for (const x of this.c.sentEn(b)) if (A.has(x)) return true;
    return false;
  }

  sentenceDecoys(s, pool, n) {
    const mine = new Set(wordsOf(s.lo));
    const scored = shuffle(pool, this.r).slice(0, 40)
      .filter((x) => !this.sentenceClash(s, x))
      .map((x) => ({ x, k: wordsOf(x.lo).filter((t) => mine.has(t)).length + this.r() }))
      .sort((p, q) => q.k - p.k);
    const out = [];
    for (const { x } of scored) {
      if (out.length === n) break;
      if (!out.some((o) => this.sentenceClash(o, x))) out.push(x);
    }
    return out;
  }

  place(answer, decoys) {
    const options = shuffle([answer, ...decoys], this.r);
    return { options, answer: options.indexOf(answer) };
  }

  // ---------- one builder per exercise type (each may return null) ----------

  pic(word, pool) {
    if (!word.pic || word.picHint) return null;
    const d = this.decoys(word, pool, 3, (w) => w.pic && !w.picHint && !this.c.lookAlike(word, w))
      .filter((w, i, a) => a.findIndex((z) => z.pic === w.pic) === i);
    if (d.length < 2) return null;
    return { type: 'pic', word: word.id, focus: [word.id], ...this.place(word, d) };
  }

  /** dir 'lo': see Lao, choose English. dir 'en': see English, choose Lao. */
  pick(word, pool, dir) {
    const d = this.decoys(word, pool, 3);
    if (d.length < 2) return null;
    return { type: 'pick', dir, word: word.id, focus: [word.id], ...this.place(word, d) };
  }

  listen(word, pool) {
    if (!this.audio(word.lo)) return null;
    // words that differ only in tone (near and far, not and the question word) belong in the Tones section
    const d = this.decoys(word, pool, 3, (w) => stripMarks(w.rom) !== stripMarks(word.rom));
    if (d.length < 2) return null;
    return { type: 'listen', word: word.id, focus: [word.id], ...this.place(word, d) };
  }

  listenS(s, pool) {
    if (!this.audio(s.lo)) return null;
    const d = this.sentenceDecoys(s, pool, 2);
    if (d.length < 2) return null;
    return { type: 'listenS', sentence: s.id, focus: this.focus(s), ...this.place(s, d) };
  }

  pairs(words) {
    const set = [];
    for (const w of words) {
      if (set.length === 5) break;
      if (!set.some((x) => this.c.tooSimilar(x, w))) set.push(w);
    }
    if (set.length < 3) return null;
    return {
      type: 'pairs', focus: set.map((w) => w.id), words: set.map((w) => w.id),
      left: shuffle(set, this.r).map((w) => w.id), right: shuffle(set, this.r).map((w) => w.id),
    };
  }

  /** English in, Lao tiles out. */
  build(s, pool) {
    const answer = wordsOf(s.lo);
    if (answer.length < 2) return null;
    const here = answer.map((t) => this.c.lookup(t));
    const extra = shuffle(pool, this.r).filter((w) =>
      this.c.canBeSpare(w, s) && !here.some((h) => h && this.c.tooSimilar(h, w)));
    const n = answer.length <= 3 ? 2 : 3;
    const tiles = shuffle([...answer, ...extra.slice(0, n).map((w) => w.lo)], this.r);
    return { type: 'build', sentence: s.id, focus: this.focus(s), tiles, slots: answer.length };
  }

  /** Lao in, English tiles out. */
  toEnglish(s, pool) {
    const answer = enTiles(s.en);
    if (answer.length < 2) return null;
    const used = new Set([s.en, ...(s.alt || [])].flatMap((x) => normEn(x).split(' ')));
    for (const t of wordsOf(s.lo)) {
      const w = this.c.lookup(t);
      if (w) for (const g of [w.en, ...(w.alt || [])]) normEn(g).split(' ').forEach((x) => used.add(x));
    }
    const extra = [];
    for (const o of shuffle(pool, this.r)) {
      for (const t of enTiles(o.en)) {
        const k = normEn(t);
        if (!used.has(k) && !SMALL_WORDS.has(k) && k.length > 1) { used.add(k); extra.push(t); }
      }
      if (extra.length >= 8) break;
    }
    return {
      type: 'toEnglish', sentence: s.id, focus: this.focus(s),
      tiles: shuffle([...answer, ...sample(extra, 3, this.r)], this.r),
    };
  }

  /** English in, choose the Lao sentence. */
  pickS(s, pool) {
    const d = this.sentenceDecoys(s, pool, 2);
    if (d.length < 2) return null;
    return { type: 'pickS', sentence: s.id, focus: this.focus(s), ...this.place(s, d) };
  }

  blank(s, pool, prefer = []) {
    const toks = tokensOf(s.lo);
    const spots = toks.map((t, i) => ({ t, i, w: this.c.byLao.get(t) }))
      .filter(({ t, w }) => w && w.pos !== 'part' && toks.filter((x) => x === t).length === 1);
    if (!spots.length || wordsOf(s.lo).length < 2) return null;
    const ranked = shuffle(spots, this.r).sort((a, b) => prefer.includes(b.w.id) - prefer.includes(a.w.id));
    for (const { i, w } of ranked) {
      const other = (x) => !toks.includes(x.lo) && x.pos !== 'part' && !this.c.fitsToo(x, s);
      let d = this.decoys(w, pool, 2, (x) => other(x) && x.pos !== 'phrase');
      if (d.length < 2) d = this.decoys(w, pool, 2, other); // the first lesson has only a few words
      if (d.length < 2) continue;
      return { type: 'blank', sentence: s.id, at: i, word: w.id, focus: [w.id], ...this.place(w, d) };
    }
    return null;
  }

  convo(talk, at) {
    const line = talk.lines[at];
    const right = { lo: line.lo, en: line.en };
    const options = shuffle([right, ...line.wrong], this.r);
    const focus = wordsOf(line.lo).map((t) => this.c.byLao.get(t)?.id).filter(Boolean);
    return { type: 'convo', talk: talk.id, at, focus, options, answer: options.indexOf(right) };
  }

  tone(maxUnit) {
    const sets = this.c.tones.sets.filter((s) => s.unit <= maxUnit);
    if (!sets.length) return null;
    const near = sets.filter((s) => s.unit >= maxUnit - 2);
    const pool = near.length ? near : sets;
    return this.toneFrom(pool[Math.floor(this.r() * pool.length)]);
  }

  /** With sound: "which one do you hear?". Without: "which spelling means …?" */
  toneFrom(set, target) {
    const t = target || set.words[Math.floor(this.r() * set.words.length)];
    const rest = shuffle(set.words.filter((w) => w.lo !== t.lo), this.r).slice(0, 2);
    const heard = this.audio(t.lo) && rest.every((w) => this.audio(w.lo));
    return { type: heard ? 'tone' : 'toneRead', set: set.id, target: t.lo, focus: [], ...this.place(t, rest) };
  }

  speak(item, isSentence) {
    if (!this.audio(item.lo)) return null;
    return {
      type: 'speak', lo: item.lo, en: item.en,
      focus: isSentence ? this.focus(item) : [item.id], [isSentence ? 'sentence' : 'word']: item.id,
    };
  }

  /** Say a line from a conversation. */
  speakLine(talk, at) {
    const l = talk.lines[at];
    return this.audio(l.lo) ? { type: 'speak', lo: l.lo, en: l.en, talk: talk.id, at, focus: this.focus(l) } : null;
  }

  focus(s) {
    return [...new Set(wordsOf(s.lo).map((t) => this.c.byLao.get(t)?.id).filter(Boolean))];
  }

  // ---------- whole sessions ----------

  /**
   * A lesson: new-word cards mixed in with 12-15 scored exercises.
   * Exercises that need sound are swapped for silent ones when clips are missing.
   */
  lesson(lessonId, { reviewIds = [] } = {}) {
    const L = this.c.lessons.get(lessonId);
    if (L.quiz) return this.quiz([L.unit]);
    const c = this.c;
    const news = L.words.map((id) => c.words.get(id));
    const pool = c.taughtBy(lessonId);
    const sents = L.sentences.map((id) => c.sentences.get(id));
    const sentPool = c.sentencesBy(lessonId);
    const before = sentPool.filter((s) => !L.sentences.includes(s.id));
    const talks = L.talks.map((id) => c.talks.get(id));
    const old = pool.filter((w) => !L.words.includes(w.id));
    const due = reviewIds.map((id) => c.words.get(id)).filter((w) => w && old.includes(w));
    const reviewWords = [...due, ...shuffle(old.filter((w) => !due.includes(w)), this.r)];
    // the very first lesson has few words, so the unit's other words help out when there are not enough wrong options
    const wide = pool.length >= 8 ? pool : c.unit(L.unit).words;
    const wideS = sentPool.length >= 4 ? sentPool : c.unit(L.unit).sentences;
    const known = (f) => [(s) => f(s, pool), (s) => f(s, wide)]; // any sentence with only taught words, before one that needs more
    const eitherS = (f) => (s) => f(s, sentPool) || f(s, wideS);

    const out = [];
    const push = (...tries) => {
      for (const t of tries) { const e = t(); if (e) { out.push(e); return true; } }
      return false;
    };

    const fresh = (e) => (e && !out.some((x) => question(x) === question(e)) ? e : null);

    // 1. Meet the words two or three at a time, checking each batch straight away.
    // The wrong options are words that were already on screen, as long as there are enough of them.
    const batches = [];
    for (let i = 0; i < news.length; i += 3) batches.push(news.slice(i, i + 3));
    if (batches.length > 1 && batches.at(-1).length === 1) batches.at(-2).push(...batches.pop());
    const met = old.slice();
    let k = 0;
    for (const batch of batches) {
      for (const w of batch) { out.push({ type: 'card', word: w.id, focus: [] }); met.push(w); }
      for (const w of batch) {
        const styles = [met, wide].map((from) => [
          () => this.pic(w, from),
          () => this.listen(w, from),
          () => this.pick(w, from, 'en'),
          () => this.pick(w, from, 'lo'),
        ]).flatMap((x) => [...x.slice(k % 4), ...x.slice(0, k % 4)]);
        push(...styles);
        k++;
      }
    }

    // 2. Use them in sentences. Each step takes the sentence that was used least, and never the one just seen.
    // One that is also in the conversation comes up there, so it starts at the back.
    const inTalk = new Set(talks.flatMap((t) => t.lines.map((l) => l.lo)));
    const used = new Map(shuffle(sents, this.r).map((s) => [s, inTalk.has(s.lo) ? 1 : 0]));
    let last = null;
    const next = (...makers) => {
      const order = [...used.keys()].filter((s) => s !== last && used.get(s) < 3).sort((a, b) => used.get(a) - used.get(b));
      for (const make of makers) for (const s of order) {
        const e = fresh(make(s));
        if (e) { used.set(s, used.get(s) + 1); last = s; out.push(e); return true; }
      }
      return false;
    };
    const say = (s) => this.speak(s, true);
    const sayWord = () => push(...shuffle(news, this.r).map((w) => () => fresh(w.pos !== 'part' && this.speak(w))));
    push(() => this.pairs([...shuffle(news, this.r), ...reviewWords]));
    next(...known((s, p) => this.blank(s, p, L.words)));
    next(say);
    next(eitherS((s, p) => this.toEnglish(s, p)));
    next(...known((s, p) => this.build(s, p)));
    for (const t of talks) {
      const asks = t.lines.map((l, i) => (l.ask ? i : -1)).filter((i) => i >= 0);
      for (const at of asks) push(() => this.convo(t, at));
      // then it is your turn to say it
      if (t === talks.at(-1)) push(...shuffle(asks, this.r).map((at) => () => fresh(this.speakLine(t, at)))) || sayWord();
    }
    next(eitherS((s, p) => this.listenS(s, p)), eitherS((s, p) => this.pickS(s, p)));
    push(() => this.tone(L.unit));
    next(...known((s, p) => this.build(s, p)));
    next(say) || sayWord() || next(eitherS((s, p) => this.toEnglish(s, p)), eitherS((s, p) => this.pickS(s, p)));

    // 3. Bring back something older
    if (before.length) push(() => this.build(sample(before, 1, this.r)[0], pool), () => this.pickS(sample(before, 1, this.r)[0], sentPool));
    if (reviewWords.length) push(() => this.pick(reviewWords[0], pool, 'lo'));

    return this.fit(out, 10, 15, { wide, wideS, sents, news });
  }

  /** Keep every session between min and max scored exercises. */
  fit(list, min, max, { wide, wideS, sents, news }) {
    const scored = () => list.filter((e) => e.type !== 'card');
    const drop = ['pick', 'toneRead', 'pickS', 'pic', 'listen', 'blank', 'build'];
    const covered = (skip) => new Set(scored().filter((e) => e !== skip).flatMap((e) => e.focus));
    const need = new Set(news.map((w) => w.id));
    for (const type of drop) {
      while (scored().length > max) {
        const at = list.findLastIndex((e) => e.type === type && e.focus.every((f) => !need.has(f) || covered(e).has(f)));
        if (at < 0) break;
        list.splice(at, 1);
      }
    }
    const fresh = (e) => e && !list.some((x) => question(x) === question(e)) && (!e.sentence || (e.sentence !== list.at(-1).sentence && list.filter((x) => x.sentence === e.sentence).length < 3)) && (!e.word || e.word !== list.at(-1).word);
    let guard = 0;
    while (scored().length < min && guard++ < 60) {
      const w = news[guard % news.length];
      const s = sents[guard % sents.length];
      const e = (guard % 2 ? [() => this.pick(w, wide, 'en'), () => this.pick(w, wide, 'lo')] : [() => this.build(s, wide), () => this.toEnglish(s, wideS), () => this.pickS(s, wideS)]).map((f) => f()).find(fresh);
      if (e) list.push(e);
    }
    return list;
  }

  /** Mixed quiz over whole units. Also used for the skip-ahead test. */
  quiz(unitIds, count = 15) {
    const c = this.c;
    const last = `${Math.max(...unitIds)}-q`;
    const pool = c.taughtBy(last);
    const units = unitIds.map((id) => c.unit(id));
    const words = shuffle(units.flatMap((u) => u.words), this.r);
    const sents = shuffle(units.flatMap((u) => u.sentences), this.r);
    const talks = shuffle(units.flatMap((u) => u.talks), this.r);
    const sentPool = c.sentencesBy(last);
    let wi = 0; let si = 0; let ti = 0;
    const W = () => words[wi++ % words.length];
    const S = () => sents[si++ % sents.length];
    const makers = [
      () => this.pick(W(), pool, 'lo'),
      () => this.listen(W(), pool) || this.pick(W(), pool, 'en'),
      () => this.build(S(), pool),
      () => this.blank(S(), pool),
      () => this.toEnglish(S(), sentPool),
      () => {
        const t = talks[ti++ % talks.length];
        const asks = t.lines.map((l, i) => (l.ask ? i : -1)).filter((i) => i >= 0);
        return this.convo(t, asks[Math.floor(this.r() * asks.length)]);
      },
      () => this.pic(W(), pool) || this.pick(W(), pool, 'en'),
      () => this.listenS(S(), sentPool) || this.pickS(S(), sentPool),
    ];
    const out = [];
    for (let i = 0, guard = 0; out.length < count && guard < 200; i++, guard++) {
      const e = makers[i % makers.length]();
      if (e) out.push(e);
    }
    return out;
  }

  /** Practice for particular words (review screen, hearts, mistakes). */
  practice(ids, lastLesson, count = 12) {
    const c = this.c;
    const pool = c.taughtBy(lastLesson);
    const wide = pool.length >= 8 ? pool : c.unit(1).words;
    const sentPool = c.sentencesBy(lastLesson);
    const wideS = sentPool.length >= 4 ? sentPool : c.unit(1).sentences;
    const words = ids.map((id) => c.words.get(id)).filter(Boolean);
    // one word asked eight times over is no practice, so a few others keep it company
    for (const w of shuffle(wide, this.r)) { if (words.length >= 4) break; if (!words.includes(w) && w.pos !== 'part') words.push(w); }
    const out = [];
    for (let i = 0, guard = 0; out.length < count && guard < 120; i++, guard++) {
      const w = words[i % words.length];
      const withWord = sentPool.filter((s) => wordsOf(s.lo).includes(w.lo) && s.id !== out.at(-1)?.sentence);
      const s = withWord.length ? withWord[Math.floor(this.r() * withWord.length)] : null;
      const turn = (i + Math.floor(i / words.length)) % 6;
      const kinds = [
        () => this.pick(w, wide, 'lo'),
        () => this.listen(w, wide) || this.pic(w, wide) || this.pick(w, wide, 'en'),
        () => (s && this.blank(s, wide, [w.id])) || this.pick(w, wide, 'en'),
        () => (s && this.build(s, wide)) || this.pick(w, wide, 'en'),
        () => (s && this.toEnglish(s, wideS)) || this.pick(w, wide, 'lo'),
        // speaking is never graded, so a word's first question has to be another kind, or it would stay due
        () => (i >= words.length && ((s && this.speak(s, true)) || this.speak(w))) || this.pick(w, wide, 'en'),
      ];
      // a question that was already asked makes room for another kind
      let e = null;
      for (let k = 0; k < 6 && !e; k++) {
        const x = kinds[(turn + k) % 6]();
        if (x && (guard > 60 || !out.some((y) => question(y) === question(x)))) e = x;
      }
      if (e) out.push(e);
      if (i === Math.min(4, words.length) && words.length >= 4) {
        const p = this.pairs(shuffle(words, this.r));
        if (p) out.push(p);
      }
    }
    return out.slice(0, count);
  }

  tonePractice(count = 10, setIds = null) {
    const sets = this.c.tones.sets.filter((s) => !setIds || setIds.includes(s.id));
    const all = shuffle(sets.flatMap((s) => s.words.map((w) => [s, w])), this.r);
    return Array.from({ length: count }, (_, i) => this.toneFrom(...all[i % all.length]));
  }

  /** Alphabet drills: letter to sound, sound to letter, and reading words. */
  alphabetPractice(kind, items, all, count = 10) {
    const out = [];
    const deck = shuffle(items, this.r);
    for (let i = 0, guard = 0; out.length < count && guard < 100; i++, guard++) {
      const x = deck[i % deck.length];
      const key = kind === 'reading' ? 'rom' : 'sound';
      const others = [];
      // reading: words of the same step first, so the length alone does not give it away
      for (const o of shuffle(all, this.r).sort((a, b) => (b.level === x.level) - (a.level === x.level))) {
        if (others.length === 3) break;
        if (o === x || o[key] === x[key] || o.lo === x.lo || others.some((z) => z[key] === o[key])) continue;
        others.push(o);
      }
      const { options, answer } = this.place(x, others);
      const says = x.say || x.lo;
      const modes = this.audio(says) ? ['read', 'find', 'hear'] : ['read', 'find'];
      const mode = kind === 'reading' && i % 2 ? (this.audio(says) ? 'hear' : 'read') : modes[i % modes.length];
      out.push({ type: 'glyph', kind, mode, key, lo: x.lo, item: x, options, answer, focus: [] });
    }
    return out;
  }
}

/** English sentence -> tiles, punctuation removed, capitals kept only for names and "I". */
export function enTiles(en) {
  return en.replace(/[.!?;:"“”…]/g, '').replace(/,(?!\d)/g, '').split(/\s+/).filter(Boolean)
    .map((t, i) => (i === 0 && !/^(I|I'm|I'll|I've|I'd|Lao|Laos|Vientiane|English|American|America|Anna|Somsak|Manee|Uncle|Auntie|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|TV)$/.test(t)
      ? t[0].toLowerCase() + t.slice(1) : t));
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Is this response right? Returns { ok, answer } where answer describes the right one. */
export function check(course, ex, response) {
  switch (ex.type) {
    case 'build': {
      const s = course.sentences.get(ex.sentence);
      const good = [s.lo, ...(s.orders || [])].map(wordsOf);
      return { ok: good.some((g) => same(g, response)) };
    }
    case 'toEnglish': {
      const s = course.sentences.get(ex.sentence);
      const got = normEn(response.join(' '));
      return { ok: [s.en, ...(s.alt || [])].some((a) => normEn(a) === got) };
    }
    case 'pairs':
      return { ok: response === 0 }; // number of wrong matches made
    case 'speak':
    case 'card':
      return { ok: true };
    default:
      return { ok: response === ex.answer };
  }
}

/** The right response, used by the automated tests and by "show answer". */
export function solution(course, ex) {
  switch (ex.type) {
    case 'build': return wordsOf(course.sentences.get(ex.sentence).lo);
    case 'toEnglish': return enTiles(course.sentences.get(ex.sentence).en);
    case 'pairs': return 0;
    case 'speak': return 'good';
    case 'card': return null;
    default: return ex.answer;
  }
}

/** Same question again later, with the options in a new order. */
export function reshuffle(ex, r) {
  const e = { ...ex, again: true };
  if (e.options) {
    const right = e.options[e.answer];
    e.options = shuffle(e.options, r);
    e.answer = e.options.indexOf(right);
  }
  if (e.tiles) e.tiles = shuffle(e.tiles, r);
  if (e.left) { e.left = shuffle(e.left, r); e.right = shuffle(e.right, r); }
  return e;
}



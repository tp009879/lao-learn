// Loads the course data files and answers questions about them.
// Pure data access: no DOM, so the same code runs in the automated tests.

export const PUNCT = new Set(['/', '?', '!', ',']);
export const tokensOf = (lo) => lo.trim().split(/\s+/);
export const wordsOf = (lo) => tokensOf(lo).filter((t) => !PUNCT.has(t));

/** Lao text as people write it: no spaces between words, a gap between clauses. */
export function displayLao(lo) {
  return tokensOf(lo).map((t) => (t === '/' ? ' ' : t)).join('');
}

export const stripMarks = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ɛ/g, 'e').replace(/ɔ/g, 'o').replace(/ə/g, 'e').replace(/ʉ/g, 'u');

/** For search: no marks, no hyphens, and doubled letters count once, so "sabai" finds sa-bǎai-dǐi. */
export const foldRom = (s) => stripMarks(s.toLowerCase()).replace(/[-\s]/g, '').replace(/(.)\1+/g, '$1');

export class Course {
  constructor(meta, units, alphabet, tones) {
    this.meta = meta;
    this.units = units;
    this.alphabet = alphabet;
    this.tones = tones;
    this.names = meta.names || {};
    this.index();
  }

  index() {
    this.glossCache = new WeakMap();
    this.sentCache = new WeakMap();
    this.words = new Map(); // id -> word
    this.byLao = new Map(); // Lao spelling -> word
    this.sentences = new Map();
    this.talks = new Map();
    this.lessons = new Map();
    this.order = []; // lesson ids in path order, quizzes included
    let n = 0;
    for (const u of this.units) {
      u.lessonIds = [];
      for (const w of u.words) {
        w.unit = u.id;
        w.n = n++;
        this.words.set(w.id, w);
        this.byLao.set(w.lo, w);
      }
      for (const s of u.sentences) { s.unit = u.id; this.sentences.set(s.id, s); }
      for (const t of u.talks) { t.unit = u.id; this.talks.set(t.id, t); }
      for (const l of u.lessons) {
        l.unit = u.id;
        for (const id of l.words) this.words.get(id).lesson = l.id;
        this.lessons.set(l.id, l);
        u.lessonIds.push(l.id);
      }
      const quiz = { id: `${u.id}-q`, unit: u.id, quiz: true, title: `${u.title} quiz` };
      this.lessons.set(quiz.id, quiz);
      u.lessonIds.push(quiz.id);
      this.order.push(...u.lessonIds);
    }
    // groups of words that could both be right; never offered against each other
    this.similar = together(this.meta.similar);
    // words that can take each other's place, or be added next to each other, and leave a sentence right
    this.standIns = together(this.meta.standIns);
    // family words and the like, which Lao speakers use in place of "you"
    this.people = new Set(this.meta.people || []);
  }

  unit(id) { return this.units.find((u) => u.id === id); }

  /** Put the learner's own corrections on top of the bundled data. */
  applyCorrections(list) {
    for (const c of list || []) {
      const isWord = this.words.has(c.id);
      const w = isWord ? this.words.get(c.id) : this.sentences.get(c.id);
      if (!w) continue;
      if (c.lo && c.lo !== w.lo) {
        // a sentence is only swapped in if every word in it is one the app knows;
        // otherwise the fix is kept for the correction tool
        if (!isWord && !wordsOf(c.lo).every((t) => this.lookup(t))) continue;
        if (isWord) this.renameToken(w.lo, c.lo);
        w.lo = c.lo;
        if (!isWord) delete w.orders;
      }
      if (c.rom && isWord) w.rom = c.rom;
      if (c.en && c.en !== w.en) { w.en = c.en; }
      w.corrected = true;
    }
    this.index();
  }

  renameToken(from, to) {
    const swap = (lo) => tokensOf(lo).map((t) => (t === from ? to : t)).join(' ');
    for (const u of this.units) {
      for (const s of u.sentences) {
        s.lo = swap(s.lo);
        if (s.orders) s.orders = s.orders.map(swap);
      }
      for (const t of u.talks) for (const l of t.lines) {
        l.lo = swap(l.lo);
        for (const w of l.wrong || []) w.lo = swap(w.lo);
      }
    }
    for (const g of [...(this.meta.similar || []), ...(this.meta.lookalikes || []), ...(this.meta.standIns || []), this.meta.neverSpare || [], this.meta.people || []]) {
      const i = g.indexOf(from);
      if (i >= 0) g[i] = to;
    }
    const also = this.meta.alsoEnglish;
    if (also && from in also) { also[to] = also[from]; delete also[from]; }
  }

  lookup(token) {
    const w = this.byLao.get(token);
    if (w) return w;
    const n = this.names[token];
    return n ? { lo: token, rom: n.rom, en: n.en, name: true, status: 'confirmed' } : null;
  }

  romOf(lo) {
    return tokensOf(lo).map((t) => {
      if (t === '/') return ',';
      if (PUNCT.has(t)) return t;
      const w = this.lookup(t);
      return w ? w.rom : '';
    }).join(' ').replace(/ ([,?!])/g, '$1');
  }

  /** Every way a word may be translated, tidied for comparison. */
  glosses(w) {
    let g = this.glossCache.get(w);
    if (!g) {
      g = new Set([w.en, ...(w.alt || [])].map((x) => normEn(x.replace(/\(.*?\)/g, ''))).filter(Boolean));
      g.add(normEn(w.en));
      this.glossCache.set(w, g);
    }
    return g;
  }

  /** True if two words could both be a correct answer to the same question. */
  tooSimilar(a, b) {
    if (a.lo === b.lo) return true;
    if (this.similar.get(a.lo)?.has(b.lo)) return true;
    const ga = this.glosses(a);
    for (const g of this.glosses(b)) if (ga.has(g)) return true;
    return false;
  }

  /** True if a wrong option could also be right in this sentence, or if its own English is in the question. */
  fitsToo(w, s) {
    if (wordsOf(s.lo).some((x) => this.standIns.get(x)?.has(w.lo))) return true;
    const en = plainEn(s);
    return [...this.glosses(w)].some((g) => en.includes(` ${g.replace(/ to$/, '')} `));
  }

  /**
   * True if a word may lie next to a sentence as a spare tile. It may not when adding it still makes a good
   * sentence: "Can I go with you?" needs no word for "you", but it can have one.
   */
  canBeSpare(w, s) {
    const words = wordsOf(s.lo);
    if (w.pos === 'part' || words.includes(w.lo) || (this.meta.neverSpare || []).includes(w.lo) || this.fitsToo(w, s)) return false;
    if (this.people.has(w.lo)) {
      // "Have you eaten yet?" has no word for "you", so "older sister" would make a good question too
      return words.includes('ເຈົ້າ') || words.some((x) => this.people.has(x))
        || (words.includes('ຂ້ອຍ') && !plainEn(s).includes(' you ') && !words.some((x) => x === 'ແດ່' || x === 'ເດີ'));
    }
    const partner = { ຂ້ອຍ: 'ເຈົ້າ', ເຈົ້າ: 'ຂ້ອຍ', ນີ້: 'ນັ້ນ', ນັ້ນ: 'ນີ້' }[w.lo];
    if (!partner) return true;
    // "I" is only wrong for sure where "you" is said, and "this" where "that" is said; an order can always name who should do it
    return words.includes(partner) && !words.some((x) => x === 'ແດ່' || x === 'ເດີ');
  }

  /** The stems of every English word that could be part of a right answer to a sentence. */
  englishFor(s) {
    const out = new Set([s.en, ...(s.alt || [])].flatMap((x) => normEn(x).split(' ')));
    const also = this.meta.alsoEnglish || {};
    for (const t of wordsOf(s.lo)) {
      for (const lo of [t, ...(this.similar.get(t) || [])]) {
        const w = this.lookup(lo);
        for (const g of w ? [w.en, ...(w.alt || [])] : []) for (const x of normEn(g).split(' ')) out.add(x);
      }
      for (const x of (also[t] || '').split(' ')) out.add(x);
    }
    return new Set([...out].map(stem));
  }

  /** True if the picture of one word could also stand for the other, such as a fork and a plate with a fork. */
  lookAlike(a, b) { return a.pic === b.pic || (this.meta.lookalikes || []).some((g) => g.includes(a.lo) && g.includes(b.lo)); }

  /** Every accepted English version of a sentence, tidied for comparison. */
  sentEn(s) {
    let g = this.sentCache.get(s);
    if (!g) { g = new Set([s.en, ...(s.alt || [])].map(normEn)); this.sentCache.set(s, g); }
    return g;
  }

  /** Words taught up to and including a lesson. */
  taughtBy(lessonId) {
    const l = this.lessons.get(lessonId);
    const out = [];
    for (const u of this.units) {
      if (u.id > l.unit) break;
      for (const w of u.words) {
        if (u.id < l.unit || l.quiz || lessonNo(w.lesson) <= lessonNo(lessonId)) out.push(w);
      }
    }
    return out;
  }

  sentencesBy(lessonId) {
    const l = this.lessons.get(lessonId);
    const out = [];
    for (const u of this.units) {
      if (u.id > l.unit) break;
      for (const les of u.lessons) {
        if (u.id < l.unit || l.quiz || lessonNo(les.id) <= lessonNo(lessonId)) {
          for (const id of les.sentences) out.push(this.sentences.get(id));
        }
      }
    }
    return out;
  }

  /** Every Lao clip the app can play, with who needs it. */
  audioTexts() {
    const lo = new Set();
    const en = new Set();
    for (const w of this.words.values()) { lo.add(w.lo); en.add(w.en); }
    for (const [k] of Object.entries(this.names)) lo.add(k);
    for (const s of this.sentences.values()) { lo.add(s.lo); en.add(s.en); }
    for (const t of this.talks.values()) for (const l of t.lines) {
      lo.add(l.lo);
      for (const w of l.wrong || []) lo.add(w.lo);
    }
    if (this.alphabet) {
      for (const g of ['consonants', 'vowels']) for (const x of this.alphabet[g]) lo.add(x.say);
      for (const x of this.alphabet.reading) lo.add(x.lo);
    }
    if (this.tones) for (const s of this.tones.sets) for (const w of s.words) lo.add(w.lo);
    return { lo: [...lo], en: [...en] };
  }
}

export const lessonNo = (id) => Number(id.split('-')[1]);

/** Loose comparison for English answers. */
/** For each word, the words it shares a group with. */
function together(groups = []) {
  const out = new Map();
  for (const group of groups) {
    for (const a of group) {
      if (!out.has(a)) out.set(a, new Set());
      for (const b of group) if (a !== b) out.get(a).add(b);
    }
  }
  return out;
}

/** All the English of a sentence in plain words: "I'm" holds "I", and "your" is about "you". */
function plainEn(s) {
  return [s.en, ...(s.alt || [])].map((x) => ` ${normEn(x).replace(/'(m|re|ll|ve|s|d)\b/g, ' ').replace(/\byour\b/g, 'you').replace(/\b(my|me)\b/g, 'i')} `).join('|');
}

/** "eaten", "eating" and "eats" all count as "eat". Rough, but the same word always gives the same stem. */
export function stem(x) {
  let s = x.replace(/'s$/, '');
  if (s.length < 5) return s.length === 4 ? s.replace(/([^s])s$/, '$1').replace(/e$/, '') : s;
  s = s.replace(/(ing|ed|en|es|ly)$/, '').replace(/([^s])s$/, '$1');
  return s.replace(/([^aeiouls])\1$/, '$1').replace(/e$/, '');
}

export function normEn(s) {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:()"“”…/]/g, '')
    .replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function loadCourse(base = './content/', get = fetchJson) {
  const meta = await get(`${base}course.json`);
  const nums = Array.from({ length: meta.units }, (_, i) => String(i + 1).padStart(2, '0'));
  const [alphabet, tones, ...units] = await Promise.all([
    get(`${base}alphabet.json`), get(`${base}tones.json`),
    ...nums.map((n) => get(`${base}units/u${n}.json`)),
  ]);
  return new Course(meta, units, alphabet, tones);
}

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url}`);
  return r.json();
}

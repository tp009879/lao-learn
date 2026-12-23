// Builds every lesson and quiz many times, with all sound, some sound and no sound,
// (SOUND=none|some|all runs just one of those; RUNS sets how many times)
// and checks that each exercise can be answered, and that wrong answers are refused.
import { load, Report } from './load.mjs';
import { wordsOf, normEn, stripMarks } from '../app/js/course.js';
import { Generator, check, solution, reshuffle, rng, AUDIO_TYPES, enTiles } from '../app/js/engine.js';

const RUNS = Number(process.env.RUNS || 30);
const c = await load();
const seenTypes = new Map();

// Written by hand, sentence by sentence: with these words there would be a second right answer.
const list = (o) => new Set(Object.entries(o).flatMap(([id, words]) => words.split(' ').map((w) => `${id} ${w}`)));
// ... if they were spare tiles
const ALSO_RIGHT = list({
  's01-03': 'ເຈົ້າ', 's01-04': 'ນີ້ ນັ້ນ', 's01-09': 'ເຈົ້າ', 's01-11': 'ດຽວນີ້', 's01-16': 'ເຈົ້າ', 's01-18': 'ຮູ້ຈັກ', 's02-05': 'ປະເທດ',
  's02-16': 'ຢູ່', 's02-17': 'ຢູ່', 's02-18': 'ໄດ້', 's03-20': 'ປະເທດ', 's04-01': 'ແລະ', 's04-02': 'ແລະ',
  's04-14': 'ລາຄາ ແມ່ນ', 's04-15': 'ແມ່ນ', 's04-16': 'ແມ່ນ ນີ້', 's04-18': 'ລາຄາ', 's04-19': 'ລາຄາ ເຈົ້າ', 's04-21': 'ລາຄາ',
  's05-01': 'ເຈົ້າ ຍັງ', 's05-03': 'ກິນ', 's05-07': 'ລາຄາ', 's05-12': 'ນີ້ ນັ້ນ', 's05-14': 'ກິນ', 's05-15': 'ຂອງ ກິນ ດື່ມ', 's05-18': 'ອັນ',
  's06-04': 'ເຈົ້າ', 's06-06': 'ນີ້', 's06-09': 'ຢາກ ເອົາ ເຈົ້າ', 's06-14': 'ເອົາ',
  's07-01': 'ກ່ອນ ເຈົ້າ', 's07-02': 'ເຈົ້າ ຢາກ ກິນ ດື່ມ', 's07-05': 'ເຈົ້າ ກິນ', 's07-06': 'ກິນ ຊື້ ສັ່ງ ຂໍ', 's07-07': 'ເອົາ ກິນ ດື່ມ',
  's07-08': 'ມາ ຂໍ ຊື້ ດື່ມ', 's07-09': 'ມີ ກິນ ດື່ມ ເຈົ້າ ອີກ', 's07-11': 'ດື່ມ ກິນ ມີ ເຈົ້າ', 's07-12': 'ຢາກ ເອົາ ເຈົ້າ', 's07-13': 'ເຈົ້າ',
  's07-14': 'ກ່ອນ ຊ່ວຍ ນາທີ', 's07-15': 'ມາ ຂໍ ຊ່ວຍ', 's07-16': 'ແມ່ນ ລາຄາ', 's07-17': 'ໃຫ້ ຊ່ວຍ', 's07-18': 'ແມ່ນ ໜຶ່ງ', 's07-19': 'ຂ້ອຍ ຂໍ ເງິນ', 's07-20': 'ຂ້ອຍ ຂໍ',
  's08-01': 'ຢູ່', 's08-03': 'ໄດ້', 's08-04': 'ປະເທດ', 's08-08': 'ມື້', 's08-10': 'ປະເທດ', 's08-11': 'ແມ່ນ ເວລາ', 's08-13': 'ກ່ອນ ຊ່ວຍ', 's08-17': 'ວ່າງ',
  's09-06': 'ເຈົ້າ', 's09-07': 'ໄປ ເວລາ', 's09-11': 'ໃຫ້ ເຈົ້າ ຊ່ວຍ', 's09-12': 'ໃຫ້ ເຈົ້າ ຊ່ວຍ',
  's10-01': 'ໄປ', 's10-02': 'ໄປ', 's10-03': 'ຍ່າງ ຂັບ', 's10-15': 'ລົດ ເອົາ', 's10-16': 'ເວລາ', 's10-20': 'ຂ້ອຍ',
  's11-05': 'ມີ', 's11-07': 'ເຈົ້າ', 's11-10': 'ຢູ່', 's11-17': 'ດີ',
  's12-01': 'ນຳ ເຈົ້າ', 's12-04': 'ເຈົ້າ ຂໍ', 's12-05': 'ດີ', 's12-15': 'ຢາກ', 's12-16': 'ດຽວນີ້',
});
// These say "you" in English, or ask for something, but have no Lao word for "you". A family word fits there: "Older sister, have you eaten yet?"
const NO_YOU = new Set(('s01-16 s01-18 s04-19 s05-01 s06-04 s06-09 s07-01 s07-02 s07-05 s07-07 s07-09 s07-11 s07-12 s07-13 s07-14 s07-15 s07-17 s07-20 s07-21 '
  + 's08-13 s09-06 s09-11 s09-12 s09-18 s11-03 s11-07 s11-24 s12-01 s12-02 s12-03 s12-04 s12-11 s12-15').split(' '));
const CALLED = 'ພໍ່ ແມ່ ອ້າຍ ເອື້ອຍ ນ້ອງຊາຍ ນ້ອງສາວ ປູ່ ຍ່າ ພໍ່ເຖົ້າ ແມ່ເຖົ້າ ລຸງ ປ້າ ຜົວ ເມຍ ລູກ ລູກຊາຍ ລູກສາວ ໝູ່ ຄູ'.split(' ');
// English words that would also make a right translation
const ALSO_SAYS = list({
  's01-01': 'fine well good', 's01-02': 'well good', 's01-04': 'nice', 's01-05': 'nice', 's01-06': 'nice fine', 's01-12': 'heading', 's01-18': 'nice happy',
  's02-07': 'heading', 's02-21': 'lives', 's05-11': 'eat eaten', 's05-12': 'good nice', 's05-13': 'good nice', 's05-14': 'eating', 's06-04': 'clean', 's06-05': 'watch', 's06-17': 'clean',
  's05-01': 'food', 's06-09': 'like', 's06-16': 'food', 's07-01': 'take', 's07-12': 'like', 's07-02': 'want order', 's07-06': 'take order want', 's07-09': 'want', 's07-11': 'want', 's07-17': 'total', 's08-03': 'heading', 's08-08': 'heading', 's08-19': 'heading',
  's09-02': 'home', 's09-06': 'washed clean', 's09-08': 'clean', 's09-10': 'seat', 's10-03': 'walk', 's10-09': 'home', 's10-13': 'take drive', 's10-14': 'take drive', 's10-18': 'careful',
  's11-01': 'glad', 's11-02': 'sorry', 's11-06': 'good fine', 's11-07': 'eaten eat', 's11-13': 'good', 's11-19': 'nice good', 's11-20': 'nice', 's12-04': 'come', 's12-10': 'like', 's12-15': 'come',
});
// ... if they were options for the blank
const ALSO_FITS = list({
  's05-03': 'ກິນ', 's07-02': 'ກິນ ດື່ມ ຊື້ ເອົາ', 's07-05': 'ກິນ ຊື້ ຂໍ', 's07-06': 'ກິນ ຊື້ ສັ່ງ ຂໍ', 's07-07': 'ເອົາ ກິນ ດື່ມ ຊື້',
  's07-08': 'ຂໍ ຊື້ ດື່ມ ສັ່ງ', 's07-09': 'ມີ ກິນ ດື່ມ ຊື້ ສັ່ງ ອີກ', 's07-11': 'ດື່ມ ກິນ ມີ ຊື້ ສັ່ງ', 's07-12': 'ເອົາ ຢາກ', 's06-09': 'ເອົາ ຢາກ',
  's10-01': 'ໄປ', 's10-02': 'ໄປ', 's10-03': 'ຍ່າງ ຂັບ', 's10-15': 'ເອົາ ຂັບ', 's11-05': 'ມີ', 's11-17': 'ດີ', 's03-18': 'ມັກ', 's02-13': 'ເທົ່າໃດ',
});

function verify(t, ex, where, audio) {
  seenTypes.set(ex.type, (seenTypes.get(ex.type) || 0) + 1);
  if (AUDIO_TYPES.has(ex.type)) {
    t.ok(audio !== 'none', `${where}: ${ex.type} needs sound but there is none`);
  }
  const right = solution(c, ex);
  t.ok(check(c, ex, right).ok, `${where}: the right answer is accepted (${ex.type} ${ex.sentence || ex.word || ''})`);

  if (ex.options) {
    t.ok(ex.options.length >= 2 && ex.options.length <= 4, `${where}: ${ex.type} has 2-4 options`);
    ex.options.forEach((o, i) => {
      if (i !== ex.answer) t.ok(!check(c, ex, i).ok, `${where}: wrong option refused`);
    });
    t.ok(new Set(ex.options.map((o) => o.lo)).size === ex.options.length, `${where}: ${ex.type} options are all different`);
    if (ex.options[0].en) {
      t.ok(new Set(ex.options.map((o) => normEn(o.en))).size === ex.options.length, `${where}: ${ex.type} meanings are all different (${ex.options.map((o) => o.en)})`);
    }
  }
  switch (ex.type) {
    case 'pic': case 'pick': case 'listen': case 'blank': {
      const w = ex.options[ex.answer];
      t.ok(w.id === ex.word, `${where}: answer points at the word`);
      for (const o of ex.options) if (o !== w) t.ok(!c.tooSimilar(w, o), `${where}: ${o.lo} could also be right for ${w.lo}`);
      if (ex.type === 'blank') for (const o of ex.options) t.ok(!ALSO_FITS.has(`${ex.sentence} ${o.lo}`), `${where}: ${o.lo} also fits in the blank`);
      if (ex.type === 'blank' && w.lo === 'ເຈົ້າ') for (const o of ex.options) t.ok(!CALLED.includes(o.lo), `${where}: ${o.lo} can stand for "you" in the blank`);
      if (ex.type === 'pic') for (const o of ex.options) if (o !== w) t.ok(!c.lookAlike(w, o), `${where}: the picture of ${o.en} could also stand for ${w.en}`);
      if (ex.type === 'pic') t.ok(new Set(ex.options.map((o) => o.pic)).size === ex.options.length, `${where}: pictures differ`);
      if (ex.type === 'listen') t.ok(ex.options.every((o) => o === w || stripMarks(o.rom) !== stripMarks(w.rom)), `${where}: listen options differ in more than the tone (${ex.options.map((o) => o.rom)})`);
      break;
    }
    case 'build': {
      const left = ex.tiles.slice();
      for (const w of right) { const i = left.indexOf(w); t.ok(i >= 0, `${where}: tile ${w} is there`); left.splice(i, 1); }
      t.ok(left.length >= 1 || ex.sentence === 's01-03', `${where}: build has extra tiles`); // the first lesson has too few words for one of its sentences
      for (const x of left) t.ok(!ALSO_RIGHT.has(`${ex.sentence} ${x}`), `${where}: with the spare tile ${x} there is a second right answer`);
      if (NO_YOU.has(ex.sentence)) for (const x of left) t.ok(!CALLED.includes(x), `${where}: ${x} can stand for "you"`);
      t.ok(!check(c, ex, right.slice(0, -1)).ok, `${where}: unfinished sentence refused`);
      if (left.length) {
        t.ok(!check(c, ex, [...right, left[0]]).ok, `${where}: extra word refused`);
        t.ok(!check(c, ex, [...right.slice(0, -1), left[0]]).ok, `${where}: wrong word refused`);
      }
      const s = c.sentences.get(ex.sentence);
      const okOrders = new Set([s.lo, ...(s.orders || [])].map((x) => wordsOf(x).join(' ')));
      const rev = right.slice().reverse();
      if (!okOrders.has(rev.join(' '))) t.ok(!check(c, ex, rev).ok, `${where}: reversed sentence refused`);
      for (const w of left) {
        for (const have of right) {
          const a = c.lookup(w); const b = c.lookup(have);
          if (a && b && !a.name && !b.name) t.ok(!c.tooSimilar(a, b), `${where}: spare tile ${w} could replace ${have} in ${s.id}`);
        }
      }
      break;
    }
    case 'toEnglish': {
      const left = ex.tiles.slice();
      for (const w of right) { const i = left.indexOf(w); t.ok(i >= 0, `${where}: English tile ${w} is there`); left.splice(i, 1); }
      t.ok(!check(c, ex, right.slice(0, -1)).ok || c.sentences.get(ex.sentence).alt?.some((a) => normEn(a) === normEn(right.slice(0, -1).join(' '))), `${where}: unfinished translation refused`);
      if (left.length) t.ok(!check(c, ex, [...right, left[0]]).ok, `${where}: extra English word refused`);
      t.ok(left.length >= 1, `${where}: English tiles have an extra one`);
      for (const x of left) t.ok(!ALSO_SAYS.has(`${ex.sentence} ${normEn(x)}`), `${where}: with the spare tile ${x} there is a second right answer`);
      break;
    }
    case 'pairs':
      t.ok(ex.words.length >= 3 && ex.words.length <= 5, `${where}: 3-5 pairs`);
      t.ok(!check(c, ex, 1).ok, `${where}: pairs with a mistake is not perfect`);
      for (const a of ex.words) for (const b of ex.words) if (a !== b) t.ok(!c.tooSimilar(c.words.get(a), c.words.get(b)), `${where}: pairs ${a}/${b} could be swapped`);
      break;
    case 'convo':
      t.ok(ex.options[ex.answer].lo === c.talks.get(ex.talk).lines[ex.at].lo, `${where}: right reply`);
      t.ok(ex.options.length === 3, `${where}: conversation has 3 replies`);
      break;
    default:
  }
  const again = reshuffle(ex, Math.random);
  t.ok(check(c, again, solution(c, again)).ok, `${where}: still right when it comes back`);
}

const SOUND = { none: () => false, all: () => true, some: (lo) => lo.length % 3 !== 0 };
for (const [name, audio] of Object.entries(SOUND)) {
  if (process.env.SOUND && process.env.SOUND !== name) continue;
  const t = new Report(`lessons and quizzes, sound: ${name}`);
  for (let run = 0; run < RUNS; run++) {
    for (const id of c.order) {
      const g = new Generator(c, { audio, rand: rng(run * 1000 + c.order.indexOf(id)) });
      const L = c.lessons.get(id);
      const list = g.lesson(id, { reviewIds: run % 2 ? [...c.words.keys()].slice(0, 5) : [] });
      const scored = list.filter((e) => e.type !== 'card');
      if (L.quiz) {
        t.ok(scored.length === 15, `${id} has 15 questions (${scored.length})`);
      } else {
        t.ok(scored.length >= 10 && scored.length <= 15, `${id} has 10-15 exercises (${scored.length})`);
        const covered = new Set(scored.flatMap((e) => e.focus));
        for (const w of L.words) {
          t.ok(list.some((e) => e.type === 'card' && e.word === w), `${id} introduces ${w}`);
          t.ok(covered.has(w), `${id} practises ${w}`);
        }
        const types = new Set(scored.map((e) => e.type));
        t.ok(types.size >= 5, `${id} mixes at least 5 kinds of exercise (${[...types]})`);
        t.ok(types.has('convo'), `${id} has a conversation`);
        // no question twice, no sentence too often, and never the same one twice in a row
        const keys = scored.filter((e) => e.type !== 'pairs').map((e) => (e.type === 'speak' ? `speak ${e.lo}` : [e.type, e.dir, e.word, e.sentence, e.talk, e.at, e.set, e.target].join('/')));
        t.ok(new Set(keys).size === keys.length, `${id} asks the same question twice (${keys.filter((k, i) => keys.indexOf(k) !== i)})`);
        const about = scored.map((e) => e.sentence || e.word || (e.talk && `${e.talk}.${e.at}`));
        for (const s of L.sentences) t.ok(about.filter((x) => x === s).length <= 3, `${id} uses ${s} more than three times`);
        about.forEach((x, i) => t.ok(!x || x !== about[i + 1] || scored[i].type === 'convo', `${id} asks about ${x} twice in a row`));
        if (name === 'all') {
          const inTalk = L.talks.flatMap((k) => c.talks.get(k).lines.map((l) => l.lo));
          for (const s of L.sentences) t.ok(about.includes(s) || inTalk.includes(c.sentences.get(s).lo) || L.sentences.length > 5, `${id} leaves out ${s}`);
          t.ok(scored.filter((e) => e.type === 'speak').length === 3, `${id} has you say three things out loud (${scored.filter((e) => e.type === 'speak').length})`);
        }
        // every word offered as an answer has been taught, in this lesson or before
        const taught = new Set(c.taughtBy(id).map((w) => w.lo));
        for (const e of scored) {
          const offered = ['pic', 'pick', 'listen', 'blank'].includes(e.type) ? e.options.map((o) => o.lo) : e.type === 'build' ? e.tiles : [];
          for (const x of offered) t.ok(taught.has(x) || !c.byLao.has(x), `${id}: ${e.type} offers ${x}, which has not been taught yet`);
        }
        // nothing asked about a word before its card
        const met = new Set();
        for (const e of list) {
          if (e.type === 'card') met.add(e.word);
          else for (const f of e.focus) if (L.words.includes(f)) t.ok(met.has(f), `${id} asks about ${f} before teaching it`);
        }
      }
      for (const e of list) verify(t, e, id, name);
    }
    // skip-ahead tests, practice, tones, alphabet
    const g = new Generator(c, { audio, rand: rng(run + 7) });
    for (let u = 2; u <= 12; u++) {
      const list = g.quiz(Array.from({ length: u - 1 }, (_, i) => i + 1), 20);
      t.ok(list.length === 20, `skip test to unit ${u} has 20 questions`);
      list.forEach((e) => verify(t, e, `skip-${u}`, name));
    }
    for (const id of ['1-1', '3-2', '12-5']) {
      const ids = c.taughtBy(id).slice(-6).map((w) => w.id);
      const list = g.practice(ids, id, 12);
      t.ok(list.length === 12, `practice has 12 questions (${list.length})`);
      list.forEach((e) => verify(t, e, `practice after ${id}`, name));
      const one = g.practice(ids.slice(0, 1), id, 8);
      t.ok(one.length === 8 && one[0].focus.includes(ids[0]), 'practice works with one word');
      for (const l of [list, one]) {
        const keys = l.map((e) => (e.type === 'speak' ? `speak ${e.lo}` : [e.type, e.dir, e.word, e.sentence, e.words].join('/')));
        t.ok(new Set(keys).size === keys.length, `practice after ${id} asks nothing twice (${keys.filter((k, i) => keys.indexOf(k) !== i)})`);
        l.forEach((e, i) => t.ok(!i || !e.sentence || e.sentence !== l[i - 1].sentence, `practice after ${id} uses a sentence twice in a row`));
      }
      // speaking is never graded, so every word needs another question too, or it would stay due for ever
      for (let n = 1; n <= 12; n++) {
        const due = c.taughtBy(id).slice(-n).map((w) => w.id);
        const asked = new Set(g.practice(due, id, Math.max(8, Math.min(14, due.length + 4))).flatMap((e) => (e.type === 'speak' ? [] : e.type === 'pairs' ? e.words : e.focus)));
        t.ok(due.every((x) => asked.has(x)), 'practice asks every word that is due');
      }
    }
    g.tonePractice(10).forEach((e) => verify(t, e, 'tones', name));
    for (const [kind, items] of [['consonants', c.alphabet.consonants], ['vowels', c.alphabet.vowels], ['reading', c.alphabet.reading]]) {
      const list = g.alphabetPractice(kind, items.slice(0, 8), items, 10);
      t.ok(list.length === 10, `${kind} practice has 10 questions`);
      list.forEach((e) => {
        verify(t, e, kind, name);
        if (e.mode === 'hear') t.ok(name !== 'none', `${kind}: hear needs sound`);
        const key = e.key;
        t.ok(new Set(e.options.map((o) => o[key])).size === e.options.length, `${kind}: options sound different`);
      });
    }
  }
  t.end();
}
console.log('Exercise kinds seen:', Object.fromEntries(seenTypes));

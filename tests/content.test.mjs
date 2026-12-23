// Checks the course data itself: nothing missing, nothing used before it is taught.
import { readFile } from 'node:fs/promises';
import { load, Report } from './load.mjs';
import { tokensOf, wordsOf, PUNCT, normEn, lessonNo } from '../app/js/course.js';
import { enTiles } from '../app/js/engine.js';

const c = await load();
const t = new Report('course content');
const sprite = await readFile(new URL('../app/img/pics.svg', import.meta.url), 'utf8');
const pics = new Set([...sprite.matchAll(/<symbol id="p-([^"]+)"/g)].map((m) => m[1]));
const LAO = /[\u0E80-\u0EFF]/;

t.ok(c.units.length === 12, 'there are 12 units');
const ids = new Set(); const laos = new Set();
for (const g of c.meta.similar) for (const x of g) t.ok(c.byLao.has(x), `${x}, in a group of similar words, is a word in the app`);
for (const g of [...c.meta.standIns, c.meta.neverSpare, c.meta.people, Object.keys(c.meta.alsoEnglish)]) for (const x of g) t.ok(c.byLao.has(x), `${x}, in a list of words that also fit, is a word in the app`);
for (const g of c.meta.lookalikes) for (const x of g) t.ok(c.byLao.get(x)?.pic && !c.byLao.get(x).picHint, `${x}, in a group of lookalikes, has a picture that is used in questions`);
for (const u of c.units) {
  const at = `unit ${u.id}`;
  t.ok(u.lessons.length === 5, `${at} has 5 lessons`);
  t.ok(u.words.length >= 20 && u.words.length <= 27, `${at} has 20-27 words (${u.words.length})`);
  t.ok(u.tips.length > 0 && u.tips.every((x) => x.title && x.body), `${at} has a grammar tip`);
  t.ok(pics.has(u.icon), `${at} icon ${u.icon} is in the sprite`);
  t.ok(new Set(u.lessons.flatMap((l) => l.words)).size === u.words.length, `${at} teaches each word in one lesson`);
  for (const w of u.words) {
    t.ok(!ids.has(w.id), `word id ${w.id} used once`); ids.add(w.id);
    t.ok(!laos.has(w.lo), `${w.lo} taught once`); laos.add(w.lo);
    t.ok(LAO.test(w.lo) && !/\s/.test(w.lo), `${w.id} has Lao text`);
    t.ok(w.rom && !LAO.test(w.rom), `${w.id} has a pronunciation`);
    t.ok(w.en, `${w.id} has English`);
    t.ok(['confirmed', 'unverified'].includes(w.status), `${w.id} has a status`);
    t.ok(w.status !== 'confirmed' || w.src.length >= 2, `${w.lo} is confirmed by two sources`);
    if (w.pic) t.ok(pics.has(w.pic), `picture ${w.pic} is in the sprite`);
    t.ok(w.lesson, `${w.id} belongs to a lesson`);
  }
  for (const l of u.lessons) {
    t.ok(l.words.length >= 3, `lesson ${l.id} teaches at least 3 words`);
    t.ok(l.sentences.length >= 3, `lesson ${l.id} has at least 3 sentences`);
    t.ok(l.talks.length >= 1, `lesson ${l.id} has a conversation`);
    const known = new Set(c.taughtBy(l.id).map((w) => w.lo));
    const check = (lo, where) => {
      for (const tok of tokensOf(lo)) {
        if (PUNCT.has(tok) || c.names[tok]) continue;
        t.ok(known.has(tok), `${where} uses ${tok}, which is not taught by then`);
      }
    };
    for (const id of l.sentences) {
      const s = c.sentences.get(id);
      t.ok(s, `sentence ${id} exists`);
      check(s.lo, `sentence ${id}`);
      for (const o of s.orders || []) {
        t.ok(wordsOf(o).slice().sort().join() === wordsOf(s.lo).slice().sort().join(), `${id}: other word orders use the same words`);
      }
      const tiles = enTiles(s.en);
      for (const a of s.alt || []) {
        t.ok(normEn(a) !== normEn(s.en), `${id}: alternative translation is different`);
      }
      t.ok(normEn(tiles.join(' ')) === normEn(s.en), `${id}: English tiles spell the answer`);
    }
    for (const id of l.talks) {
      const k = c.talks.get(id);
      t.ok(k, `conversation ${id} exists`);
      t.ok(k.lines.some((x) => x.ask), `conversation ${id} asks something`);
      for (const line of k.lines) {
        check(line.lo, `conversation ${id}`);
        if (!line.ask) continue;
        t.ok(line.wrong?.length >= 2, `${id} has two wrong replies`);
        for (const w of line.wrong || []) {
          check(w.lo, `${id} wrong reply`);
          t.ok(w.lo !== line.lo && normEn(w.en) !== normEn(line.en), `${id} wrong reply differs from the right one`);
        }
      }
    }
  }
}
// later units reuse earlier words
for (const u of c.units.slice(1)) {
  const mine = new Set(u.words.map((w) => w.lo));
  const older = new Set(u.sentences.flatMap((s) => wordsOf(s.lo)).filter((x) => !mine.has(x) && !c.names[x]));
  t.ok(older.size >= (u.id === 2 ? 5 : 8), `unit ${u.id} reuses earlier words (${older.size})`);
}
// every word is backed by a dictionary, has a checked tone, and is used at least once after it is taught
const table = async (name) => {
  const rows = []; let row = ['']; let q = false;
  for (const ch of (await readFile(new URL(`../data/${name}`, import.meta.url), 'utf8')).replace(/^\uFEFF/, '')) {
    if (ch === '"') q = !q; else if (q) row[row.length - 1] += ch; else if (ch === ',') row.push(''); else if (ch === '\n') { rows.push(row); row = ['']; } else if (ch !== '\r') row[row.length - 1] += ch;
  }
  return rows.slice(1);
};
const DICTIONARIES = new Set(['Wiktionary', 'MOPT dictionary', 'SEAlang']);
const evidence = [...await table('evidence.csv'), ...await table('evidence-alphabet-tones.csv')];
const tones = new Map((await table('tones.csv')).map((r) => [r[0], r]));
const lines = await table('sentences.csv');
const TONES = { '\u0301': 'high rising', '\u030c': 'low rising', '\u0302': 'high falling', '\u0300': 'low falling' };
const TONES_BY_ID = { mid: 'mid', high: 'high rising', rise: 'low rising', fall: 'high falling', low: 'low falling' };
const tonesOf = (rom) => rom.split(/[-\s]/).map((x) => TONES[x.normalize('NFD').match(/[\u0300-\u0302\u030c]/)?.[0]] || 'mid').join(', ');
const used = new Set([...[...c.sentences.values()], ...[...c.talks.values()].flatMap((k) => k.lines)].flatMap((x) => wordsOf(x.lo)));
const everyWord = new Map([...c.words.values()].map((w) => [w.lo, w]));
for (const x of [...c.alphabet.consonants, ...c.alphabet.vowels, ...(c.alphabet.clusters || [])]) if (x.word) everyWord.set(x.word.lo, x.word);
for (const w of [...c.alphabet.reading, ...c.tones.sets.flatMap((s) => s.words)]) everyWord.set(w.lo, w);
for (const w of everyWord.values()) {
  if (w.src.includes('Your review')) continue; // corrected by a person, who knows better than a dictionary
  t.ok(w.src.some((s) => DICTIONARIES.has(s)), `${w.lo} is in a dictionary`);
  t.ok(w.src.every((s) => evidence.some((r) => r[0] === w.lo && r[4] === s && r[5] && r[6])), `${w.lo}: what each source says is written down`);
  t.ok(tones.get(w.lo)?.[3] === tonesOf(w.rom), `${w.lo}: the tones of ${w.rom} are the ones in data/tones.csv (${tones.get(w.lo)?.[3]})`);
}
for (const w of c.words.values()) t.ok(used.has(w.lo), `${w.lo} (${w.en}) is used in a sentence or conversation`);
for (const s of c.sentences.values()) t.ok(s.checked || lines.some((r) => r[0] === s.id && r[1].replace(/\s/g, '') === s.lo.replace(/[\s/]/g, '')), `${s.id} is in data/sentences.csv`);
for (const r of c.alphabet.toneTable.rows) r.examples.forEach((lo, i) => {
  const w = everyWord.get(lo);
  t.ok(w && TONES_BY_ID[r.tones[i]] === tonesOf(w.rom), `tone table: ${lo} is a word in the app with the ${r.tones[i]} tone`);
});

// two different sentences must not share the same Lao
const seen = new Map();
for (const s of c.sentences.values()) {
  t.ok(!seen.has(s.lo), `${s.id} repeats ${seen.get(s.lo)}`); seen.set(s.lo, s.id);
}
// alphabet and tones
t.ok(c.alphabet.consonants.length === 27, '27 consonants');
for (const k of ['consonants', 'vowels']) for (const x of c.alphabet[k]) {
  t.ok(x.lo && x.sound && x.say && x.word?.lo && x.word?.rom, `${k} ${x.lo} is complete`);
  if (x.word.pic) t.ok(pics.has(x.word.pic), `picture ${x.word.pic}`);
}
t.ok(c.alphabet.reading.length >= 50, 'at least 50 reading words');
for (const s of c.tones.sets) {
  t.ok(s.words.length >= 2, `tone set ${s.id} has two words or more`);
  t.ok(new Set(s.words.map((w) => w.lo)).size === s.words.length, `tone set ${s.id} words differ`);
  t.ok(new Set(s.words.map((w) => w.rom)).size === s.words.length, `tone set ${s.id} words sound different: ${s.words.map((w) => w.rom)}`);
  for (const w of s.words) t.ok(w.rom.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), `${w.lo} pronunciation`);
}
t.end();

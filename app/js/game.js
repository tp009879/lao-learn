// The rules of the game: XP, levels, daily goal, streak, hearts, review schedule, badges.
// Pure functions over one plain state object, with the clock passed in, so tests can move time.

export const MAX_HEARTS = 5;
export const HEART_MS = 30 * 60 * 1000;
export const MAX_FREEZES = 2;
export const GOALS = [
  { xp: 10, name: 'Easy', about: 'About 1 lesson' },
  { xp: 20, name: 'Regular', about: 'About 2 lessons' },
  { xp: 30, name: 'Serious', about: 'About 3 lessons' },
  { xp: 50, name: 'Intense', about: 'About 4 lessons' },
];
/** Days until a word comes back, by how many times in a row it was remembered. */
export const GAPS = [0, 1, 3, 7, 16, 35, 80];
const DAY = 86400000;

export const LEVELS = ['First hello', 'Polite guest', 'Market shopper', 'Noodle stall regular', 'Tuk-tuk rider',
  'Festival dancer', 'River local', 'Village storyteller', 'Early riser with the temple bells', 'Friend of Xang'];
export const xpForLevel = (l) => 25 * (l - 1) * l;
export function levelOf(xp) {
  let l = 1;
  while (xp >= xpForLevel(l + 1)) l++;
  return { level: l, title: LEVELS[Math.min(l, LEVELS.length) - 1], from: xpForLevel(l), to: xpForLevel(l + 1) };
}

export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const dayNo = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
const keyOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);

export function freshState(now = Date.now()) {
  return {
    v: 1,
    created: now,
    onboarded: false,
    settings: {
      goal: 20, rom: true, theme: 'auto', font: 'looped', sfx: true, autoplay: true, hearts: true, voice: 'mix',
      drive: { units: [1], what: 'both', pause: 4, repeat: 2, order: 'course' },
    },
    xp: 0,
    days: {}, // '2026-01-31' -> { xp, n }
    streak: { count: 0, best: 0, last: null, freezes: 1, frozen: [] },
    hearts: { n: MAX_HEARTS, at: now },
    done: {}, // lesson id -> { n, best, at, skipped }
    srs: {}, // word id -> { box, due, seen, miss }
    counts: { perfect: 0, practice: 0, speak: 0, tones: 0, letters: 0, drive: 0, fixes: 0 },
    badges: {}, // badge id -> time earned
    corrections: [],
    letters: {}, // glyph -> times right
    open: {}, // lessons and practices that were started but not finished, see saved.js
  };
}

/** Fill in anything missing, so old saves and imported backups keep working. */
export function migrate(raw, now = Date.now()) {
  const base = freshState(now);
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  for (const k of ['settings', 'streak', 'hearts', 'counts']) s[k] = { ...base[k], ...(raw[k] || {}) };
  s.settings.drive = { ...base.settings.drive, ...(raw.settings?.drive || {}) };
  for (const k of ['days', 'done', 'srs', 'badges', 'letters', 'open']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  if (!Array.isArray(s.corrections)) s.corrections = [];
  s.open = Object.fromEntries(Object.entries(s.open).filter(([, o]) => Array.isArray(o?.queue) && o.at > 0));
  s.xp = Number(s.xp) || 0;
  s.v = base.v;
  return s;
}

// ---------- hearts ----------
export function settleHearts(s, now) {
  const h = s.hearts;
  if (h.at > now) h.at = now; // the phone's clock was moved back
  if (h.n >= MAX_HEARTS) { h.n = MAX_HEARTS; h.at = now; return h; }
  const gained = Math.floor((now - h.at) / HEART_MS);
  if (gained > 0) {
    h.n = Math.min(MAX_HEARTS, h.n + gained);
    h.at = h.n === MAX_HEARTS ? now : h.at + gained * HEART_MS;
  }
  return h;
}
export function loseHeart(s, now) {
  if (!s.settings.hearts) return s.hearts.n;
  settleHearts(s, now);
  if (s.hearts.n === MAX_HEARTS) s.hearts.at = now;
  s.hearts.n = Math.max(0, s.hearts.n - 1);
  return s.hearts.n;
}
export function gainHeart(s, now) {
  settleHearts(s, now);
  if (s.hearts.n >= MAX_HEARTS) return false;
  s.hearts.n++;
  return true;
}
export const nextHeartIn = (s, now) => (s.hearts.n >= MAX_HEARTS ? 0 : Math.max(0, s.hearts.at + HEART_MS - now));

// ---------- streak ----------
/** Bring the streak up to date when the app opens: spend freezes, or end the streak. */
export function settleStreak(s, now) {
  const k = s.streak;
  if (!k.last) return null;
  const today = dayNo(dayKey(now));
  const missed = today - dayNo(k.last) - 1;
  if (missed <= 0) return null;
  if (k.count > 0 && k.freezes >= missed) {
    for (let i = 1; i <= missed; i++) k.frozen.push(keyOf(dayNo(k.last) + i));
    k.frozen = k.frozen.slice(-60);
    k.freezes -= missed;
    k.last = keyOf(today - 1);
    return { type: 'frozen', days: missed };
  }
  const had = k.count;
  k.count = 0;
  k.last = null;
  return had > 1 ? { type: 'lost', days: had } : null;
}
function bumpStreak(s, now) {
  settleStreak(s, now);
  const k = s.streak;
  const today = dayKey(now);
  if (k.last === today) return null;
  if (k.last && dayNo(k.last) > dayNo(today)) return null; // clock moved back
  k.count += 1;
  k.last = today;
  k.best = Math.max(k.best, k.count);
  let freeze = false;
  if (k.count % 7 === 0 && k.freezes < MAX_FREEZES) { k.freezes++; freeze = true; }
  return { count: k.count, freeze };
}

// ---------- XP ----------
export function addXp(s, xp, now) {
  const before = levelOf(s.xp).level;
  const day = dayKey(now);
  const d = (s.days[day] ||= { xp: 0, n: 0 });
  const hadGoal = d.xp >= s.settings.goal;
  s.xp += xp;
  d.xp += xp;
  d.n += 1;
  const streak = bumpStreak(s, now);
  const after = levelOf(s.xp);
  return {
    xp, streak, today: d.xp,
    goalMet: !hadGoal && d.xp >= s.settings.goal,
    levelUp: after.level > before ? after : null,
  };
}
export const todayXp = (s, now) => s.days[dayKey(now)]?.xp || 0;

// ---------- spaced review ----------
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** Due dates fall at 4 am, so a word learnt late at night still comes back the next morning. */
const dueAfter = (now, days) => { const d = new Date(startOfDay(now)); d.setDate(d.getDate() + days); d.setHours(4); return days ? d.getTime() : now; };

export function meet(s, id, now) {
  if (!s.srs[id]) s.srs[id] = { box: 0, due: now, seen: 0, miss: 0 };
}
/** Record how a word went in one session. */
export function remember(s, id, ok, now) {
  meet(s, id, now);
  const w = s.srs[id];
  w.seen++;
  if (!ok) { w.miss++; w.box = 0; w.due = now; return; }
  if (w.box > 0 && w.due > now) return; // right, but early: leave the schedule alone
  w.box = Math.min(GAPS.length - 1, w.box + 1);
  w.due = dueAfter(now, GAPS[w.box]);
}
export const dueWords = (s, now) => Object.entries(s.srs).filter(([, w]) => w.due <= now)
  .sort((a, b) => a[1].box - b[1].box || a[1].due - b[1].due).map(([id]) => id);
export const strength = (w) => (!w ? 0 : w.box <= 1 ? 1 : w.box <= 3 ? 2 : 3); // 1 new, 2 growing, 3 strong

// ---------- the path ----------
export const isDone = (s, id) => !!s.done[id];
export function currentLesson(s, order) { return order.find((id) => !s.done[id]) || null; }
export function isOpen(s, order, id) {
  const i = order.indexOf(id);
  return i <= 0 || isDone(s, id) || isDone(s, order[i - 1]);
}
export function finishLesson(s, id, accuracy, now) {
  const d = (s.done[id] ||= { n: 0, best: 0, at: now });
  const first = d.n === 0;
  d.n++;
  d.best = Math.max(d.best || 0, accuracy);
  d.at = now;
  delete d.skipped;
  return first;
}
/** Passing a skip test opens a unit and queues the skipped words for gentle review. */
export function skipTo(s, course, unitId, now) {
  for (const u of course.units) {
    if (u.id >= unitId) break;
    for (const id of u.lessonIds) if (!s.done[id]) s.done[id] = { n: 0, best: 0, at: now, skipped: true };
    u.words.forEach((w, i) => {
      if (!s.srs[w.id]) s.srs[w.id] = { box: 2, due: dueAfter(now, 1 + ((i + u.id) % 14)), seen: 0, miss: 0 };
    });
  }
}

// ---------- badges ----------
export const BADGES = [
  { id: 'first', pic: 'waving-hand', name: 'First words', about: 'Finish your first lesson', test: (s) => lessonsDone(s) >= 1 },
  { id: 'unit1', pic: 'handshake', name: 'Good manners', about: 'Pass the unit 1 quiz', test: (s) => passed(s, '1-q') },
  { id: 'unit5', pic: 'steaming-bowl', name: 'Well fed', about: 'Pass the unit 5 quiz', test: (s) => passed(s, '5-q') },
  { id: 'unit10', pic: 'auto-rickshaw', name: 'Never lost', about: 'Pass the unit 10 quiz', test: (s) => passed(s, '10-q') },
  { id: 'all', pic: 'trophy', name: 'The whole river', about: 'Pass all 12 unit quizzes', test: (s) => Array.from({ length: 12 }, (_, i) => `${i + 1}-q`).every((q) => passed(s, q)) },
  { id: 'perfect', pic: 'sparkles', name: 'Flawless', about: 'Finish a lesson with no mistakes', test: (s) => s.counts.perfect >= 1 },
  { id: 'perfect10', pic: 'star-struck', name: 'Sharp ear', about: 'Finish 10 lessons with no mistakes', test: (s) => s.counts.perfect >= 10 },
  { id: 'streak3', pic: 'fire', name: 'Warming up', about: 'Reach a 3-day streak', test: (s) => s.streak.best >= 3 },
  { id: 'streak7', pic: 'calendar', name: 'A full week', about: 'Reach a 7-day streak', test: (s) => s.streak.best >= 7 },
  { id: 'streak30', pic: 'full-moon', name: 'Moon to moon', about: 'Reach a 30-day streak', test: (s) => s.streak.best >= 30 },
  { id: 'words50', pic: 'open-book', name: 'Fifty words', about: 'Meet 50 words', test: (s) => known(s) >= 50 },
  { id: 'words150', pic: 'books', name: 'Word collector', about: 'Meet 150 words', test: (s) => known(s) >= 150 },
  { id: 'words300', pic: 'gem-stone', name: 'Treasure chest', about: 'Meet 300 words', test: (s) => known(s) >= 300 },
  { id: 'strong25', pic: 'flexed-biceps', name: 'Long memory', about: 'Make 25 words strong in review', test: (s) => Object.values(s.srs).filter((w) => strength(w) === 3 && w.seen > 0).length >= 25 },
  { id: 'tones', pic: 'musical-notes', name: 'Tone tuner', about: 'Finish 5 tone practices', test: (s) => s.counts.tones >= 5 },
  { id: 'letters', pic: 'writing-hand', name: 'Sign reader', about: 'Get every consonant right once', test: (s) => Object.keys(s.letters).filter((k) => k.length === 1).length >= 27 },
  { id: 'speak', pic: 'microphone', name: 'Out loud', about: 'Record yourself 20 times', test: (s) => s.counts.speak >= 20 },
  { id: 'drive', pic: 'automobile', name: 'Road trip', about: 'Finish 5 drive mode sessions', test: (s) => s.counts.drive >= 5 },
];
const lessonsDone = (s) => Object.values(s.done).filter((d) => d.n > 0).length;
const passed = (s, q) => (s.done[q]?.n || 0) > 0;
const known = (s) => Object.values(s.srs).filter((w) => w.seen > 0).length;
export function newBadges(s, now) {
  const out = BADGES.filter((b) => !s.badges[b.id] && b.test(s));
  for (const b of out) s.badges[b.id] = now;
  return out;
}

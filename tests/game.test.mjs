// Moves a fake clock through hearts, streaks, review dates and levels.
import { Report } from './load.mjs';
import { load } from './load.mjs';
import * as G from '../app/js/game.js';

const t = new Report('game rules');
const eq = (a, b, m) => t.ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
const D = 86400000; const MIN = 60000;
const t0 = new Date(2026, 2, 2, 21, 0).getTime();

{ // hearts
  const s = G.freshState(t0);
  for (let i = 0; i < 5; i++) G.loseHeart(s, t0);
  eq(s.hearts.n, 0, 'five misses empty the hearts');
  eq(G.loseHeart(s, t0), 0, 'never below zero');
  G.settleHearts(s, t0 + 29 * MIN); eq(s.hearts.n, 0, 'no heart before 30 minutes');
  G.settleHearts(s, t0 + 61 * MIN); eq(s.hearts.n, 2, 'two hearts after an hour');
  eq(G.nextHeartIn(s, t0 + 61 * MIN), 29 * MIN, 'time to the next heart');
  eq(G.gainHeart(s, t0 + 61 * MIN), true, 'practice gives a heart');
  G.settleHearts(s, t0 + 10 * 60 * MIN); eq(s.hearts.n, 5, 'full again, never above five');
  eq(G.gainHeart(s, t0 + 10 * 60 * MIN), false, 'no extra heart when full');
  G.loseHeart(s, t0 + 20 * 60 * MIN);
  G.settleHearts(s, t0 + 20 * 60 * MIN + 29 * MIN); eq(s.hearts.n, 4, 'timer starts when a heart is lost');
  s.settings.hearts = false; G.loseHeart(s, t0 + 21 * 60 * MIN); eq(s.hearts.n, 4, 'hearts switched off cost nothing');
}
{ // streaks and freezes
  const s = G.freshState(t0);
  eq(G.addXp(s, 10, t0).streak.count, 1, 'first day');
  eq(G.addXp(s, 10, t0 + 60 * MIN).streak, null, 'same day counts once');
  eq(G.addXp(s, 10, t0 + D).streak.count, 2, 'next day');
  const f = G.settleStreak(s, t0 + 3 * D); eq(f, { type: 'frozen', days: 1 }, 'one missed day uses the freeze');
  eq(s.streak.freezes, 0, 'freeze spent'); eq(s.streak.count, 2, 'streak kept');
  eq(G.addXp(s, 10, t0 + 3 * D).streak.count, 3, 'streak goes on after a freeze');
  eq(G.settleStreak(s, t0 + 5 * D), { type: 'lost', days: 3 }, 'no freeze left, streak lost');
  eq(G.addXp(s, 10, t0 + 5 * D).streak.count, 1, 'starts again'); eq(s.streak.best, 3, 'best is remembered');
  for (let i = 6; i <= 11; i++) G.addXp(s, 10, t0 + i * D);
  eq(s.streak.count, 7, 'a week'); eq(s.streak.freezes, 1, 'a freeze for seven days');
}
{ // daylight saving and midnight
  const s = G.freshState(t0);
  const late = new Date(2026, 2, 7, 23, 59).getTime(); const early = new Date(2026, 2, 8, 0, 1).getTime();
  G.addXp(s, 5, late); eq(G.addXp(s, 5, early).streak.count, 2, 'two minutes apart, two days');
}
{ // goal and levels
  const s = G.freshState(t0);
  eq(G.addXp(s, 15, t0).goalMet, false, 'goal not met'); eq(G.addXp(s, 5, t0).goalMet, true, 'goal met once');
  eq(G.addXp(s, 5, t0).goalMet, false, 'only once a day');
  eq(G.levelOf(0).level, 1, 'level 1'); eq(G.levelOf(49).level, 1, '49 XP'); eq(G.levelOf(50).level, 2, '50 XP');
  eq(G.addXp(s, 30, t0).levelUp.level, 2, 'level up reported');
}
{ // review schedule
  const s = G.freshState(t0);
  G.remember(s, 'a', true, t0); eq(s.srs.a.box, 1, 'new word learnt');
  t.ok(s.srs.a.due > t0 && s.srs.a.due <= t0 + D, 'comes back the next day');
  G.remember(s, 'a', true, t0 + MIN); eq(s.srs.a.box, 1, 'right again too early does not count');
  let now = t0; for (const gap of G.GAPS.slice(1)) { now = s.srs.a.due; G.remember(s, 'a', true, now); t.ok(s.srs.a.due > now, `gap after ${gap}`); }
  eq(s.srs.a.box, 6, 'reaches the last box');
  G.remember(s, 'a', false, now); eq([s.srs.a.box, s.srs.a.due], [0, now], 'a miss is due straight away');
  eq(G.dueWords(s, now), ['a'], 'listed as due');
}
{ // path
  const c = await load(); const s = G.freshState(t0); const o = c.order;
  eq(G.currentLesson(s, o), '1-1', 'starts at 1-1'); eq(G.isOpen(s, o, '1-2'), false, '1-2 locked');
  G.finishLesson(s, '1-1', 1, t0); eq(G.isOpen(s, o, '1-2'), true, '1-2 opens'); eq(G.isOpen(s, o, '2-1'), false, '2-1 locked');
  G.skipTo(s, c, 4, t0); eq(G.currentLesson(s, o), '4-1', 'skip test opens unit 4');
  eq(Object.keys(s.srs).length, c.units.slice(0, 3).flatMap((u) => u.words).length, 'skipped words are queued');
  t.ok(G.dueWords(s, t0).length === 0, 'none due today'); eq(s.done['1-1'].n, 1, 'finished lessons stay finished');
  for (const id of o) G.finishLesson(s, id, 1, t0); eq(G.currentLesson(s, o), null, 'the end of the path');
  t.ok(G.newBadges(s, t0).some((b) => b.id === 'all'), 'badge for the whole river'); eq(G.newBadges(s, t0), [], 'badges are given once');
}
{ // old or broken saves
  for (const raw of [null, 5, {}, { settings: { goal: 50 } }, { srs: null, days: 'x', corrections: {} }]) {
    const s = G.migrate(raw, t0); G.addXp(s, 5, t0); G.settleHearts(s, t0); G.newBadges(s, t0); t.ok(s.xp === 5, 'survives a damaged save');
  }
}
t.end();

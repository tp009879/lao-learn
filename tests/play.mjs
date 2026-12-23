// Runs inside the page: plays one whole session with real clicks.
//   id         a lesson or quiz to start, or
//   start      one of startPractice, startSkip, startTones, startLetters, startSpeaking, with args
//   missEvery  answer every nth question wrong the first time (1 = always)
//   real       leave the hearts alone
//   calm       let each clip finish before going on
//   stopAt     stop with this many questions answered and leave the lesson open. 'left' stops on the next question,
//              'answered' stops before tapping Continue (stopHow)
//   carry      carry on with the saved lesson the app is offering
export async function playThrough({ id, start = 'startLesson', args = [id], missEvery = 0, real = false, stay = false, calm = false, stopAt = Infinity, stopHow = 'left', carry = false }) {
  id ||= start;
  const L = window.__lao; const { app } = L;
  const log = { id, types: {}, wrongTried: 0, problems: [] };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, what) => { for (let i = 0; i < 400; i++) { const v = f(); if (v) return v; await wait(5); } throw new Error(`${id}: waited for ${what}`); };
  const $ = (s) => document.querySelector(s); const $$ = (s) => [...document.querySelectorAll(s)];
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  if (!real) app.state.hearts = { n: 5, at: app.now() };
  if (carry) { const b = await until(() => $$('.sheet .btn').find((x) => x.textContent === 'Carry on'), 'the offer to carry on'); log.offer = $$('.sheet p').map((x) => x.textContent).join(' '); b.click(); } else L[start](...args);
  const quiz = id.endsWith('q') || start === 'startSkip';
  if (quiz && !carry) (await until(() => $('.sheet .btn'), 'quiz intro')).click();
  const s = await until(() => app.session, 'session');
  const go = () => $('.foot .btn.go');
  if ($('.tip-intro')) { log.tip = true; go().click(); }
  let n = 0; let steps = 0;
  const look = () => ({ queue: s.queue.length, solved: s.solved, wrong: s.wrong, first: s.first, combo: s.combo, total: s.total, words: s.words.size, ex: s.ex && [s.ex.type, s.ex.word, s.ex.sentence, s.ex.options?.map((o) => o.id || o.lo), s.ex.tiles], bar: $('.meter .bar-fill').style.width });
  log.begin = look();
  while (!s.finished && steps++ < 80) {
    for (let i = 0; calm && i < 300 && (i < 4 || L.app.audio.playing); i++) await wait(10);
    if (n >= stopAt && stopHow === 'left' && s.ex.type !== 'card') { log.stopped = look(); return log; }
    const ex = s.ex;
    log.types[ex.type] = (log.types[ex.type] || 0) + 1;
    if (!real) app.state.hearts = { n: 5, at: app.now() }; // hearts have their own tests
    for (const an of s.el.getAnimations({ subtree: true })) { try { an.finish(); } catch { an.cancel(); } } // skip the slide-in before measuring
    // every button on screen has a name, and nothing is wider than the phone
    for (const el of $$('.player button')) if (visible(el) && !(el.textContent.trim() || el.getAttribute('aria-label') || el.querySelector('[aria-label]'))) log.problems.push(`${ex.type}: button without a name`);
    if (document.documentElement.scrollWidth > innerWidth + 1) log.problems.push(`${ex.type}: page is wider than the screen`);
    for (const el of $$('.opt, .tile, .pair, .btn')) { const r = el.getBoundingClientRect(); if (visible(el) && (r.left < -1 || r.right > innerWidth + 1)) log.problems.push(`${ex.type}: something sticks out of the screen (${el.textContent.trim()})`); if (visible(el) && r.height < 43) log.problems.push(`${ex.type}: tap target only ${Math.round(r.height)}px high`); }
    if (ex.type === 'card') { if (!$('.newword-en').textContent) log.problems.push('card without meaning'); go().click(); await until(() => s.ex !== ex || s.finished, 'next after card'); continue; }
    n++;
    const right = L.solution();
    const miss = missEvery && !ex.again && n % missEvery === 0 && !['pairs', 'speak'].includes(ex.type);
    if (ex.type === 'pairs') {
      if (missEvery) { const x = $('.pair[data-side=lo]'); const y = $$('.pair[data-side=en]').find((p) => p.dataset.id !== x.dataset.id); x.click(); y.click(); if ($('.paired')) log.problems.push('wrong pair was accepted'); }
      for (const p of $$('.pair[data-side=lo]')) { p.click(); $(`.pair[data-side=en][data-id="${p.dataset.id}"]`).click(); }
    } else if (ex.type === 'speak') {
      $('.mic').click();
      // WebKit on Linux cannot record ("MediaRecorder is unsupported on this platform"). Then the app has to say so and let you rate yourself
      await until(() => $('.mic.live') || ($('.mic').disabled && $('.rate:not([hidden])')), 'recording');
      if ($('.mic.live')) { log.recorded = (log.recorded || 0) + 1; await wait(120); $('.mic').click(); } else { log.unrecorded = (log.unrecorded || 0) + 1; if (!/microphone is not available/.test($('.speak').textContent)) log.problems.push('speak: does not say that it cannot record'); }
      (await until(() => $('.rate:not([hidden]) [data-rate=good]'), 'self rating')).click();
      await until(() => s.ex !== ex || s.finished, 'next after speaking');
      continue;
    } else if (Array.isArray(right)) {
      const word = (t) => $$('.bank .tile').find((x) => x.dataset.t === t);
      if (miss) { const extra = $$('.bank .tile').find((x) => !right.includes(x.dataset.t)); (extra || $('.bank .tile')).click(); } else for (const t of right) { const el = word(t); if (!el) { log.problems.push(`${ex.type}: no tile for ${t}`); break; } el.click(); }
    } else {
      const opts = $$('.opt');
      if (opts.length !== ex.options.length) log.problems.push(`${ex.type}: ${opts.length} options shown, ${ex.options.length} expected`);
      if (!go().disabled) log.problems.push(`${ex.type}: Check is on before choosing`);
      opts[miss ? (right + 1) % opts.length : right].click();
    }
    if (ex.type !== 'pairs') { if (go().disabled) log.problems.push(`${ex.type}: Check stays off`); go().click(); }
    const res = await until(() => $('.foot.result'), 'result');
    const good = res.classList.contains('right');
    if (good === miss) log.problems.push(`${ex.type} ${ex.word || ex.sentence || ex.talk}: ${miss ? 'wrong answer marked right' : 'right answer marked wrong'}`);
    if (miss) { log.wrongTried++; if (!quiz && !s.queue.some((q) => q.again)) log.problems.push(`${ex.type}: missed question does not come back`); }
    if (ex.options && !$('.opt.yes')) log.problems.push(`${ex.type}: right answer is not shown`);
    if (n >= stopAt && stopHow === 'answered') { log.stopped = look(); return log; }
    go().click();
    await until(() => s.ex !== ex || s.finished, `next after ${ex.type}`);
  }
  if (!s.finished) log.problems.push('the lesson never ended');
  await until(() => $('.end-card h1'), 'end screen');
  log.title = $('.end-card h1').textContent; log.scored = s.total; log.done = !!app.state.done[id]; log.solved = s.solved; log.words = Object.fromEntries(s.words);
  log.failed = !$('.end-card .stats');
  if (stay || log.failed) return log;
  go().click();
  await until(() => !app.session && !$('.player'), 'back to the path');
  return log;
}

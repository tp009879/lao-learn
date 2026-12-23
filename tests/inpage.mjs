// Runs inside the page: what is wrong with the way a screen looks, which buttons do nothing, and playing a lesson.
export const helpers = () => {
  const L = window.__lao; const { app } = L;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]; const $ = (s) => document.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, what) => { for (let i = 0; i < 600; i++) { const v = f(); if (v) return v; await wait(5); } throw new Error(`waited for ${what}`); };
  let played = 0; const real = app.audio.playFile.bind(app.audio); app.audio.playFile = (...x) => { played++; return real(...x); };
  const settle = () => { for (const an of document.getAnimations()) { try { an.finish(); } catch { an.cancel(); } } };
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
  const text = (el) => (el.innerText || '').replace(/\s+/g, ' ').trim();
  /** Where the drawn letters of an element really start and end: Lao vowels hang lower, and tone marks stand higher, than its box suggests. */
  const pen = document.createElement('canvas').getContext('2d'); const inks = new Map();
  const ink = (el) => {
    const cs = getComputedStyle(el); const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const word = el.textContent; const key = font + word;
    let m = inks.get(key); if (!m) { pen.font = font; m = pen.measureText(word); inks.set(key, m); }
    const range = document.createRange(); range.selectNodeContents(el); const lines = [...range.getClientRects()];
    const at = (r) => r.top + m.fontBoundingBoxAscent * (r.height / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent));
    return { top: at(lines[0]) - m.actualBoundingBoxAscent, bottom: at(lines.at(-1)) + m.actualBoundingBoxDescent, left: lines[0].left, right: lines[0].right };
  };
  /** What is wrong with the way this screen looks? */
  const FIXED = '.foot, .player-top, #tabs, .statbar, #notice, .toast';
  const layout = () => {
    settle();
    const bad = []; const root = $('.sheet-wrap:not(.out) .sheet') || $('.player') || $('.welcome') || document.body;
    const wide = document.documentElement.clientWidth; // innerWidth grows along with a page that is too wide
    if (document.documentElement.scrollWidth > wide + 1) bad.push(`the page is ${document.documentElement.scrollWidth - wide}px wider than the screen`);
    for (const el of $$('.panel *, .mark *, .tile-stat *, .set *, .hero *, .row *, .word-row *, .goal *, .install *, .search-box *, .sheet *, .end-card *', root)) if (shown(el) && !el.closest('.table-scroll, svg') && !el.closest('.licenses')) {
      const c = el.closest('.panel, .mark, .tile-stat, .set, .hero, .row, .word-row, .goal, .install, .search-box, .sheet, .end-card'); const q = (c === el ? c.parentElement : c).getBoundingClientRect(); const r = el.getBoundingClientRect();
      if (r.right > q.right + 1 || r.left < q.left - 1) bad.push(`sticks out of its card by ${Math.round(Math.max(r.right - q.right, q.left - r.left))}px: ${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(' ')[0]} in .${c.className.split(' ')[0]}`);
    }
    if (document.documentElement.dataset.theme === 'dark') for (const el of $$('.pic.inky', root)) if (shown(el) && !el.closest('.unit, .got') && !getComputedStyle(el).filter.includes('invert')) bad.push('a black picture on a dark color');
    for (const el of $$('.guide .xang, .stop, .opt-pic, .xang.huge', root)) if (shown(el)) { const r = el.getBoundingClientRect(); if (r.left < -1 || r.right > wide + 1) bad.push(`a picture is cut off by the edge of the screen: ${el.className.baseVal ?? el.className}`); }
    for (const el of $$('.round, .mic, .drive-play, .stop:not(.quiz)', root)) if (shown(el)) { const r = el.getBoundingClientRect(); if (Math.abs(r.width - r.height) > 2) bad.push(`a round button is squashed (${Math.round(r.width)} x ${Math.round(r.height)}): ${el.className}`); }
    for (const el of $$('.switch', root)) if (shown(el)) { const t = el.nextElementSibling; const last = [...el.querySelectorAll('small, b')].at(-1); if (t?.matches('.switch') && last && t.querySelector('b, span').getBoundingClientRect().top - last.getBoundingClientRect().bottom < 6) bad.push(`no space under: ${text(el)}`); }
    const leaves = $$('*', root).filter((el) => shown(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    if (document.querySelector('.all-pics')) for (const u of $$('.pic use', root)) { // pictures have to be there at once, not a moment later
      const ref = u.getAttribute('href'); if (ref.startsWith('#') && shown(u.parentElement) && !u.getBBox().width) bad.push(`a picture is missing: ${ref}`);
    }
    const box = new Map();
    for (const el of leaves) {
      const cs = getComputedStyle(el); const range = document.createRange(); range.selectNodeContents(el); const r = range.getBoundingClientRect(); box.set(el, r);
      if (r.left < -1 || r.right > wide + 1) bad.push(`text sticks out of the screen: ${text(el).slice(0, 40)}`);
      if (cs.overflow !== 'visible' && el.scrollWidth > el.clientWidth + 1) bad.push(`text is cut off: ${text(el).slice(0, 40)}`);
      if (parseFloat(cs.fontSize) < 11.5 && !el.closest('svg')) bad.push(`tiny text (${cs.fontSize}): ${text(el).slice(0, 40)}`);
      if (el.matches('[lang=lo]') || el.closest('[lang=lo]')) if (parseFloat(cs.fontSize) < 17) bad.push(`tiny Lao text (${cs.fontSize}): ${text(el)}`);
      const p = el.closest('.opt, .tile, .pair, .btn, .bubble, .say, .letter, .cell, .read, .chip, .stat'); if (p) { const q = p.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 3 || r.bottom > q.bottom + 3) bad.push(`text spills out of its box: ${text(el).slice(0, 40)}`); }
    }
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
      const x = leaves[i]; const y = leaves[j]; const p = box.get(x); const q = box.get(y); const w = Math.min(p.right, q.right) - Math.max(p.left, q.left); const hh = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      // bars stay put while the page scrolls under them
      if (w > 3 && hh > 0.45 * Math.min(p.height, q.height) && !x.contains(y) && !y.contains(x) && x.closest(FIXED) === y.closest(FIXED)) // the lines of Lao are tall, so their edges may touch
        if (text(x) && text(y)) bad.push(`text on top of other text: ${text(x).slice(0, 24)} / ${text(y).slice(0, 24)} (${Math.round(hh)}px)`);
    }
    for (const el of $$('.lo + .rom, .glyph + .rom, .word-rom', root)) { // a low vowel may not touch the pronunciation under it
      const over = el.previousElementSibling; if (!over || !shown(el) || !shown(over) || !over.textContent.trim() || !el.textContent.trim()) continue;
      const x = ink(over); const y = ink(el);
      if (y.left < x.right && y.right > x.left && y.top - x.bottom < 1 && y.bottom > x.bottom) bad.push(`the pronunciation touches the Lao above it (${(y.top - x.bottom).toFixed(1)}px): ${text(over)}`);
    }
    for (const el of $$('.in-lao', root)) if (/^[.,:;!?)]/.test(el.nextSibling?.textContent || '') && !el.parentElement.matches('.keep')) bad.push(`a full stop or comma can land on the next line: ${text(el)}`);
    const leak = $$('.licenses', root).length ? null : text(root).match(/undefined|\bnull\b|\bNaN\b|\[object|\b(false|true)+\b/); if (leak) bad.push(`code in the text: ${leak[0]}`);
    for (const el of $$('button, a[href], input, select', root)) if (shown(el)) {
      const r = el.getBoundingClientRect(); const name = text(el) || el.getAttribute('aria-label') || (el.labels?.[0] && text(el.labels[0])) || el.textContent || ''; // rows far off the screen are not drawn yet, so they have no innerText
      if (!name && !el.querySelector('[aria-label]')) bad.push(`button without a name: ${el.className}`);
      if ((r.height < 40 || r.width < 32) && !el.closest('p, h2')) bad.push(`small button (${Math.round(r.width)} x ${Math.round(r.height)}): ${name}`);
    }
    const ex = $('.ex'); const foot = $('.foot');
    if (ex && foot && root === $('.player')) {
      const f = foot.getBoundingClientRect(); if (f.bottom > innerHeight + 1) bad.push('the bottom bar is off the screen');
      const last = $$('.opt, .tile, .pair, .btn', ex).filter(shown).at(-1); if (last) { ex.scrollTop = 1e6; const limit = f.left > ex.getBoundingClientRect().left + 100 ? innerHeight : f.top; if (last.getBoundingClientRect().bottom > limit + 1) bad.push('the last answer stays hidden behind the bottom bar'); ex.scrollTop = 0; }
      if (ex.clientHeight < 200) bad.push(`only ${ex.clientHeight}px left for the exercise`);
    }
    return [...new Set(bad)];
  };
  const describe = (ex) => {
    const c = app.course; const mark = (o, i) => `${i === ex.answer ? '*' : ' '}${o.en || ''}${o.lo && ex.type !== 'pic' ? ` [${o.lo}${o.rom ? ` ${o.rom}` : ''}]` : ''}${ex.type === 'pic' ? ` (${o.pic})` : ''}`;
    const w = ex.word && c.words.get(ex.word); const s = ex.sentence && c.sentences.get(ex.sentence);
    const head = `${ex.type}${ex.dir ? `-${ex.dir}` : ''} | ${text($('.ex h1') || $('.ex'))}`;
    const about = s ? `${s.en} [${s.lo}]` : ex.type === 'speak' ? `${ex.en} [${ex.lo}]` : ex.type === 'convo' ? c.talks.get(ex.talk).lines.slice(0, ex.at + 1).map((l, i) => (i === ex.at ? '...' : `${l.who}: ${l.en}`)).join(' / ') : w ? `${w.en} [${w.lo} ${w.rom}]` : ex.target || '';
    const rest = ex.type === 'pairs' ? ex.words.map((id) => `${c.words.get(id).lo}=${c.words.get(id).en}`).join(', ') : ex.tiles ? `tiles: ${ex.tiles.join(' | ')}` : ex.options ? ex.options.map(mark).join(' ;; ') : '';
    return `${head}\n      ${about}\n      ${rest}`;
  };
  /** Tap every button that is not an answer, and see whether something happens. */
  const deadButtons = async () => {
    const bad = []; const ses = app.session;
    for (const el of $$('.ex button:not(.opt):not(.tile):not(.pair):not(.mic), .foot .round')) {
      if (!shown(el) || el.disabled || !el.isConnected) continue;
      const n = played; const html = document.body.innerHTML; el.click(); await wait(25);
      if (played === n && document.body.innerHTML === html) bad.push(`dead button: ${text(el) || el.getAttribute('aria-label') || el.className}`);
      app.audio.stop();
      if ($('.sheet')) { bad.push(...layout().map((x) => `${x} (in the card of ${text(el)})`)); $('.sheet-wrap').click(); await until(() => !$('.sheet'), 'the card to close'); }
      if (app.session !== ses) { bad.push('a button closed the lesson'); break; }
    }
    return bad;
  };
  const go = () => $('.foot .btn.go');
  /** After a recording, the buttons to rate yourself have to be in sight without scrolling. */
  const ratingSeen = () => ($('.rate .btn').getBoundingClientRect().bottom > Math.max($('.foot').getBoundingClientRect().top, $('.ex').getBoundingClientRect().bottom) + 1 ? ['the rating buttons are below the edge of the screen'] : []);
  window.__audit = {
    layout, ratingSeen, deadButtons, text, played: () => played,
    async begin(id) { app.state.hearts = { n: 5, at: app.now() }; L.startLesson(id); if (id.endsWith('q')) (await until(() => $('.sheet .btn'), 'the quiz intro')).click(); await until(() => app.session, 'the lesson'); settle(); return { tip: !!$('.tip-intro'), title: app.session.title }; },
    tipText: () => $$('.tip').map(text), skipTip: () => go().click(),
    look() { const s = app.session; if (!s || s.finished) return { over: true, text: text($('.ex')), layout: layout(), xp: app.state.xp }; const ex = s.ex; settle(); const el = $('.ex'); return { ex: JSON.parse(JSON.stringify(ex, (k, v) => (k === 'n' || k === 'unit' ? undefined : v))), about: ex.type === 'card' ? `card | ${text(el)}` : describe(ex), scroll: el.scrollHeight - el.clientHeight, layout: layout() }; },
    async answer(wrongly) {
      const s = app.session; const ex = s.ex; app.state.hearts = { n: 5, at: app.now() };
      if (ex.type === 'card') { go().click(); await until(() => s.ex !== ex || s.finished, 'the next one'); return { problems: [] }; }
      const right = L.solution(); const problems = [];
      if (ex.type === 'pairs') { for (const p of $$('.pair[data-side=lo]')) { p.click(); $(`.pair[data-side=en][data-id="${p.dataset.id}"]`).click(); } } else if (ex.type === 'speak') {
        $('.mic').click(); await until(() => $('.mic.live'), 'recording'); await wait(100); $('.mic').click(); await until(() => $('.rate:not([hidden])'), 'the rating'); settle(); problems.push(...ratingSeen(), ...layout()); $('[data-rate=good]').click(); await until(() => s.ex !== ex || s.finished, 'the next one'); return { problems };
      } else if (Array.isArray(right)) { const tile = (x) => $$('.bank .tile').find((y) => y.dataset.t === x); if (wrongly) (tile(ex.tiles.find((x) => !right.includes(x))) || $('.bank .tile')).click(); else for (const x of right) tile(x).click(); problems.push(...layout()); go().click(); } else { const o = $$('.opt'); o[wrongly ? (right + 1) % o.length : right].click(); go().click(); }
      const res = await until(() => $('.foot.result'), 'the result'); if (res.classList.contains('right') === !!wrongly) problems.push(wrongly ? 'a wrong answer was accepted' : 'the right answer was refused');
      problems.push(...layout());
      return { problems, result: text(res) };
    },
    async next() { const s = app.session; const ex = s.ex; if ($('.foot.result')) { go().click(); await until(() => s.ex !== ex || s.finished, 'the next one'); } },
    /** Every question that can be asked about a unit, right and wrong answers included. */
    async every(u) {
      const { Generator } = await import(document.querySelector('script[type=module]').src.replace(/main\.js.*/, 'engine.js'));
      const c = app.course; const unit = c.unit(u); const quiz = `${u}-q`; const pool = c.taughtBy(quiz); const sp = c.sentencesBy(quiz); const g = new Generator(c, { audio: (x) => app.audio.has(x) });
      const list = [
        ...unit.words.flatMap((w) => [{ type: 'card', word: w.id, focus: [] }, g.pic(w, pool), g.listen(w, pool), g.pick(w, pool, 'en'), g.pick(w, pool, 'lo'), g.speak(w)]),
        ...unit.sentences.flatMap((s) => [g.toEnglish(s, sp), g.build(s, pool), g.blank(s, pool), g.listenS(s, sp), g.pickS(s, sp), g.speak(s, true)]),
        ...unit.talks.flatMap((k) => k.lines.flatMap((l, i) => (l.ask ? [g.convo(k, i), g.speakLine(k, i)] : []))),
      ].filter(Boolean);
      L.startLesson(`${u}-1`); await until(() => app.session, 'the lesson'); const s = app.session;
      const found = []; let scrolls = 0; let most = 0; let mostAt = '';
      for (const ex of list) {
        app.state.hearts = { n: 5, at: app.now() }; s.queue = [ex]; s.next(); app.audio.stop();
        const add = (when) => {
          const el = $('.ex'); const over = el.scrollHeight - el.clientHeight;
          if (over > 4 && !when) { scrolls++; if (over > most) { most = over; mostAt = describe(ex).split('\n').slice(0, 2).join(''); } }
          for (const x of layout()) found.push(`${ex.type}${when} ${ex.sentence || ex.word || ex.talk}: ${x}`);
        };
        add('');
        if (ex.type === 'card' || ex.type === 'speak') continue;
        s.queue = [ex, ex]; // so the lesson does not end
        if (ex.tiles) for (const x of $$('.bank .tile')) x.click(); else $$('.opt')[(ex.answer + 1) % ex.options.length].click();
        add(', all tiles used'); go().click(); await until(() => $('.foot.result'), 'the result'); add(', answered');
      }
      return { found: [...new Set(found)], n: list.length, scrolls, most, mostAt };
    },
    async end() { go().click(); await until(() => !$('.player'), 'the path'); settle(); return { path: layout() }; },
  };
};

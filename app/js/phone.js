// Living on the phone: the download bar, the Update button, the offline panel in Settings
// and the guide for adding the app to the Home Screen. The work itself is in offline.js.
import { h, $, icon, sheet, toast } from './dom.js';
import { app, save } from './store.js';
import { mb, supported, VERSION } from './offline.js';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isSafari = /Safari\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//.test(navigator.userAgent);
export const canInstall = () => isIOS && !standalone();

// ---------- what to say ----------
const percent = (o) => (o.total ? Math.floor((o.saved / o.total) * 100) : 0);
const amount = (o) => `${mb(o.saved)} of ${mb(o.total)}`;
const update = () => {
  if (app.session || !app.offline.update?.ready) return; // never during a lesson
  save();
  app.offline.applyUpdate();
};
/** The one thing worth telling right now, or null. */
function notice(o) {
  if (o.update?.ready) return { kind: 'update', icon: 'star', title: 'A new version is ready', text: 'It takes a second, and your progress stays.', button: 'Update', act: update };
  if (o.phase === 'saving') return { kind: 'saving', title: o.redo ? 'Downloading everything again' : 'Saving Lao Learn on your phone', text: `${amount(o)}. Keep the app open.`, meter: percent(o) };
  if (o.phase === 'paused' && o.why !== 'update') {
    const again = { button: 'Try again', act: () => o.sync() };
    if (o.why === 'full') return { kind: 'full', title: 'Not enough space on this phone', text: `Lao Learn needs ${mb(o.total - o.saved)} more. Free up some space, then try again.`, meter: percent(o), ...again };
    if (o.why === 'offline') return { kind: 'offline', title: o.saved ? `Download paused at ${percent(o)}%` : 'Not saved for offline use yet', text: 'It carries on by itself when you are back online.', meter: percent(o), ...again };
    return { kind: 'trouble', title: `Download stopped at ${percent(o)}%`, text: 'What arrived is kept. It will try again by itself.', meter: percent(o), ...again };
  }
  if (o.phase === 'ready' && o.announce) return { kind: 'ready', icon: 'check', title: 'Ready to use offline', text: `Every lesson${app.audio.any ? ', picture and recording' : ' and picture'} is saved on this phone.`, button: 'OK', act: () => { o.shown(); o.set(); } };
  return null;
}

/** Draw into a box now and whenever something changes, for as long as the box is on the page. */
function live(box, draw) {
  let due = false; let was = false;
  const run = () => { due = false; draw(app.offline); };
  const off = app.offline.on(() => {
    if (box.isConnected) was = true; else if (was) { off(); return; }
    if (!due) { due = true; requestAnimationFrame(run); }
  });
  run();
  return box;
}
function drawNotice(box, o, only) {
  let n = notice(o);
  if (n && only && !only.includes(n.kind)) n = null;
  box.hidden = !n;
  if (!n) { box.dataset.kind = ''; return; }
  if (box.dataset.kind !== n.kind || !box.firstChild) {
    box.dataset.kind = n.kind;
    box.replaceChildren(n.icon ? icon(n.icon) : '', h('div.notice-text', h('b', { role: 'status' }), h('p')),
      n.button ? h('button.btn.small', { onclick: () => n.act() }, n.button) : '',
      'meter' in n ? h('div.meter', { role: 'progressbar', 'aria-label': 'Download', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('div.bar-fill')) : '');
  }
  const put = (sel, text) => { const el = $(sel, box); if (el.textContent !== text) el.textContent = text; };
  put('b', n.title); put('p', n.text);
  if ('meter' in n) { $('.bar-fill', box).style.width = `${n.meter}%`; $('.meter', box).setAttribute('aria-valuenow', String(n.meter)); }
}

/** The bar above the tabs. Lessons and the welcome screen cover it, so nothing interrupts them. */
export function noticeBar() {
  const bar = h('aside.notice', { id: 'notice', 'aria-label': 'Notice', hidden: true });
  document.body.append(bar);
  let timer = null; let left = 12;
  live(bar, (o) => {
    drawNotice(bar, o);
    document.body.classList.toggle('has-notice', !bar.hidden);
    if (bar.dataset.kind === 'ready') {
      // long enough to be read, and only counted while it can be seen
      timer ||= setInterval(() => {
        if (bar.dataset.kind !== 'ready') { clearInterval(timer); timer = null; return; }
        if (app.session || $('.welcome') || $('.sheet') || document.visibilityState !== 'visible') return;
        if (--left <= 0) { clearInterval(timer); timer = null; o.shown(); o.set(); }
      }, 1000);
    }
  });
}
/** The same notices inside the welcome screen. */
export const noticeInline = () => { const box = h('div.notice.inline', { hidden: true }); return live(box, (o) => drawNotice(box, o, ['saving', 'offline', 'full', 'trouble', 'ready'])); };

// ---------- Settings ----------
export function offlinePanel() {
  const box = h('section.panel.offline', h('h2', 'Offline'));
  const status = h('p.offline-status', { role: 'status' }); const meter = h('div.meter', h('div.bar-fill'));
  const facts = h('dl.facts'); const fact = (name) => { const dd = h('dd', ''); facts.append(h('dt', name), dd); return dd; };
  const space = fact('Storage used'); const version = fact('App version'); const kept = fact('Protected from cleanup');
  const extra = h('p.hint'); const up = h('button.btn', { onclick: update }, 'Update');
  const again = h('button.btn.soft', { onclick: () => {
    if (!navigator.onLine) { toast('Connect to the internet first.'); return; }
    app.offline.downloadAgain();
  } }, 'Download again');
  box.append(status, meter, facts, extra, up, again, canInstall() ? h('button.btn.quiet', { onclick: installSheet }, 'Add to Home Screen') : '');
  let last = '';
  return live(box, (o) => {
    const busy = o.phase === 'saving'; const off = o.phase === 'off';
    const whole = o.total > 0 && o.saved >= o.total;
    status.replaceChildren(...{
      ready: [icon('check', 'jade'), h('b', 'Ready to use offline')],
      saving: [h('b', `Saving: ${percent(o)}%`), h('span', amount(o))],
      checking: [h('b', 'Checking what is saved')],
      off: [h('b', supported ? 'Offline use is off for this page' : "This browser can't save the app")],
      paused: [h('b', { offline: 'Waiting for the internet', full: 'Not enough space on this phone', update: 'Tap Update to finish' }[o.why] || 'The download stopped'), h('span', o.why === 'update' ? '' : `${percent(o)}% saved`)],
    }[o.phase].filter(Boolean));
    meter.hidden = !busy && !(o.phase === 'paused' && !whole);
    meter.firstChild.style.width = `${percent(o)}%`;
    const date = o.current?.version === VERSION && o.current.built ? new Date(`${o.current.built}T12:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    version.textContent = VERSION === 'dev' ? 'Not built yet' : `${VERSION.slice(0, 7)}${date ? `, ${date}` : ''}`;
    up.hidden = !o.update?.ready;
    extra.textContent = off && !supported ? 'Open it in Safari, and not in a private tab.' : o.update?.ready ? 'A new version is saved and ready.' : o.update ? `A new version is downloading: ${amount(o.update)}.` : '';
    extra.hidden = !extra.textContent;
    again.hidden = off; again.disabled = busy || !!(o.update && !o.update.ready) || o.phase === 'checking';
    // these two take a moment to look up, so only when something has really changed
    const now = `${o.phase}${o.update?.ready}${Math.floor(o.saved / 1048576)}`;
    if (now !== last) {
      last = now;
      o.used().then((n) => { space.textContent = mb(n); });
      o.kept().then((yes) => { kept.textContent = yes ? 'Yes' : 'Not yet'; });
    }
  });
}

// ---------- Home Screen ----------
export const installGuide = () => h('div.install', isSafari ? null : h('p', h('b', 'Open this page in Safari first.')),
  h('ol', h('li', 'Tap Share ', icon('share'), '. If you can\'t see it, tap the three dots first.'),
    h('li', 'Scroll down and tap "Add to Home Screen" ', icon('addbox'), '.'),
    h('li', 'Leave "Open as Web App" on if you see it, then tap Add.'),
    h('li', 'From now on, open Lao Learn from its icon.')));
export function installSheet() {
  const started = app.state.xp > 0;
  const s = sheet(h('div.ask', h('img.app-icon', { src: './icons/icon-192.png', alt: '', width: 72, height: 72 }), h('h2', 'Add Lao Learn to your Home Screen'),
    h('p', 'It opens full screen, and your iPhone keeps it for offline use.'), installGuide(),
    started && h('p.hint', 'The Home Screen app starts with its own empty progress. To take yours along, use Save backup in Settings here, then Open backup there.'),
    h('button.btn', { onclick: () => s.close() }, 'Got it')), { label: 'Add to Home Screen' });
}

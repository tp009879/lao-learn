// Progress is kept on this phone only, in the browser's storage.
import { freshState, migrate, settleHearts, newBadges } from './game.js';

const KEY = 'lao-learn';
export const app = { course: null, state: null, audio: null, go: null, now: () => Date.now() };

export function loadState() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged save: start fresh, keep a copy */
    try { localStorage.setItem(`${KEY}-damaged`, localStorage.getItem(KEY)); } catch { /* storage is off */ }
  }
  app.state = migrate(raw, app.now());
  settleHearts(app.state, app.now());
}

let warned = false;
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(app.state));
    return true;
  } catch {
    if (!warned) { warned = true; app.onSaveError?.(); }
    return false;
  }
}
export const checkBadges = () => newBadges(app.state, app.now());

export function resetState() {
  const { settings, corrections } = app.state; // fixes to the Lao are work, not progress
  app.state = freshState(app.now());
  Object.assign(app.state, { settings, corrections });
  app.state.onboarded = true;
  save();
}

// ---------- backup ----------
export const backupText = () => JSON.stringify({ app: 'lao-learn', saved: new Date(app.now()).toISOString(), state: app.state });
export function restore(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That is not a Lao Learn backup.'); }
  if (data?.app !== 'lao-learn' || !data.state || typeof data.state !== 'object') throw new Error('That is not a Lao Learn backup.');
  app.state = migrate(data.state, app.now());
  app.state.onboarded = true;
  save();
}

/** Hand a file to the person: the share sheet on iPhone, a download elsewhere. */
export async function giveFile(name, text, type) {
  const file = new File([text], name, { type });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}

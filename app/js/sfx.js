// Short sounds for right, wrong and finished, made in code so nothing has to load.
// The notes follow the bright five-note scale of a Lao khaen tune.
import { app } from './store.js';

let ctx = null;
function wake() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx ||= new AC();
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
  return ctx;
}
addEventListener('pointerdown', () => { if (app.state?.settings.sfx) wake(); }, { passive: true });

function note(freq, at, len, vol = 0.16, type = 'triangle') {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  const t = ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + len + 0.03);
}
const TUNES = {
  right: () => { note(587, 0, 0.16); note(880, 0.09, 0.28); note(1760, 0.09, 0.22, 0.04, 'sine'); },
  wrong: () => { note(247, 0, 0.18, 0.13); note(196, 0.13, 0.3, 0.13); },
  tap: () => note(660, 0, 0.05, 0.05, 'sine'),
  match: () => { note(784, 0, 0.12, 0.12); note(988, 0.06, 0.16, 0.12); },
  done: () => { [523, 587, 659, 784, 1046].forEach((f, i) => note(f, i * 0.11, i === 4 ? 0.7 : 0.2)); [523, 784, 1046].forEach((f) => note(f / 2, 0.46, 0.8, 0.07)); },
  fail: () => { [392, 330, 262].forEach((f, i) => note(f, i * 0.16, 0.32, 0.12)); },
  badge: () => { [784, 988, 1175, 1568].forEach((f, i) => note(f, i * 0.07, 0.3, 0.1)); },
};
export function sfx(name) {
  if (!app.state?.settings.sfx || !wake()) return;
  try { TUNES[name]?.(); } catch { /* never let a sound break a lesson */ }
}

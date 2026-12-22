// Just enough MP3 to join clips and gaps into one long track.
// One track keeps playing with the iPhone locked, where timers would stop.

export const FRAME_MS = 24; // 576 samples at 24 kHz
const FRAME = 144; // bytes in a 48 kbit/s frame

/** Silence, as whole MP3 frames matching the clips (24 kHz, 48 kbit/s, mono). */
export function silence(ms) {
  const n = Math.max(1, Math.round(ms / FRAME_MS));
  const b = new Uint8Array(n * FRAME);
  for (let i = 0; i < n; i++) b.set([0xff, 0xf3, 0x64, 0xc4], i * FRAME);
  return b;
}

const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const KBPS1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const KBPS2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

function header(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xe6) !== 0xe2) return null;
  const v = (b[i + 1] >> 3) & 3; const br = b[i + 2] >> 4; const sr = (b[i + 2] >> 2) & 3;
  if (v === 1 || br === 0 || br === 15 || sr === 3) return null;
  const kbps = (v === 3 ? KBPS1 : KBPS2)[br]; const hz = RATES[v][sr];
  const samples = v === 3 ? 1152 : 576;
  return { size: Math.floor((samples / 8 * kbps * 1000) / hz) + ((b[i + 2] >> 1) & 1), ms: (samples / hz) * 1000 };
}

/** Audio frames only (tags and index frames removed), and how long they last. */
export function frames(buf) {
  const b = new Uint8Array(buf);
  let i = 0;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  while (i < b.length - 4 && !header(b, i)) i++;
  let start = i; let ms = 0; let n = 0; let end = i;
  while (i < b.length - 4) {
    const f = header(b, i);
    if (!f) break;
    if (n === 0 && /Xing|Info|VBRI/.test(String.fromCharCode(...b.subarray(i, i + 60)))) { i += f.size; start = i; n++; continue; }
    if (i + f.size > b.length) break;
    i += f.size; ms += f.ms; n++; end = i;
  }
  return { bytes: b.subarray(start, end), ms };
}

export function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

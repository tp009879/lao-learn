// Decodes every sound clip and looks for silent, cut-off, distorted or wrongly long ones.
// Nobody can hear from here whether a word is said well. This finds clips that are broken.
//   npm run clips
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { Report } from './load.mjs';
import { serve } from './server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const { lo, en } = JSON.parse(await readFile(new URL('../app/audio/manifest.json', import.meta.url), 'utf8'));
const list = [
  ...Object.entries(lo).flatMap(([text, [f, m]]) => [{ text, file: f, kind: 'woman' }, { text, file: m, kind: 'man' }]),
  ...Object.entries(en).map(([text, file]) => ({ text, file, kind: 'English' })),
];
const t = new Report('sound clips');
const site = await serve({ sound: 'real' });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${site.url}?test&nosw`);
const measure = (items) => page.evaluate(async (part) => {
  const ctx = new OfflineAudioContext(1, 1, 24000);
  return Promise.all(part.map(async (c) => {
    try {
      const a = await ctx.decodeAudioData(await (await fetch(`audio/${c.file}`)).arrayBuffer());
      const x = a.getChannelData(0); const win = Math.round(a.sampleRate / 100); const loud = [];
      let peak = 0; let clipped = 0;
      for (let i = 0; i < x.length; i += win) {
        let sum = 0; const end = Math.min(x.length, i + win);
        for (let k = i; k < end; k++) { const v = Math.abs(x[k]); sum += v * v; if (v > peak) peak = v; if (v > 0.999) clipped++; }
        loud.push(Math.sqrt(sum / (end - i)));
      }
      const gate = Math.max(0.004, Math.max(...loud) * 0.04); const first = loud.findIndex((v) => v > gate); const last = loud.findLastIndex((v) => v > gate);
      const voiced = loud.filter((v) => v > gate);
      return { ...c, sec: a.duration, peak, clipped, lead: first / 100, tail: (loud.length - 1 - last) / 100, speech: (last - first + 1) / 100, level: voiced.reduce((p, v) => p + v, 0) / (voiced.length || 1) };
    } catch (e) { return { ...c, error: e.message }; }
  }));
}, items);

const all = [];
for (let i = 0; i < list.length; i += 100) all.push(...await measure(list.slice(i, i + 100)));
await browser.close(); await site.close();

const size = (c) => (c.kind === 'English' ? c.text.replace(/[^a-z]/gi, '').length / 3 : c.text.replace(/[^\u0e81-\u0eae]/g, '').length / 1.6); // roughly syllables
const median = (v) => v.slice().sort((p, q) => p - q)[v.length >> 1];
for (const kind of ['woman', 'man', 'English']) {
  const group = all.filter((c) => c.kind === kind && !c.error);
  const level = median(group.map((c) => c.level)); const pace = median(group.map((c) => c.speech / (size(c) + 1)));
  console.log(`  ${kind}: ${group.length} clips, ${(group.reduce((p, c) => p + c.sec, 0) / 60).toFixed(1)} minutes, ${Math.min(...group.map((c) => c.speech)).toFixed(2)} to ${Math.max(...group.map((c) => c.speech)).toFixed(2)} seconds of speech, silence before ${median(group.map((c) => c.lead)).toFixed(2)} s, after ${median(group.map((c) => c.tail)).toFixed(2)} s`);
  for (const c of group) {
    const name = `${c.kind}: ${c.text} (${c.file})`; const ratio = c.speech / (size(c) + 1) / pace;
    t.ok(c.peak > 0.05 && c.speech >= 0.1, `${name}: silent (peak ${c.peak.toFixed(3)}, ${c.speech} s)`);
    t.ok(c.clipped < 20, `${name}: distorted (${c.clipped} samples)`);
    t.ok(c.level > level / 4 && c.level < level * 4, `${name}: loudness ${(c.level / level).toFixed(2)} of the usual`);
    t.ok(c.tail > 0.02, `${name}: may be cut off at the end`);
    t.ok(c.lead < 0.6, `${name}: starts after ${c.lead} s`);
    // one syllable that stops on k, t or p is very short in Lao: ຫົກ, ຕັດ, ປິດ
    t.ok(ratio > (/^[^ ]{1,5}[ກດບ]$/.test(c.text) ? 0.2 : 0.4) && ratio < 2.6, `${name}: ${c.speech} s is ${ratio.toFixed(2)} times the usual length for this text`);
  }
}
for (const c of all.filter((x) => x.error)) t.ok(false, `${c.kind}: ${c.text} (${c.file}): ${c.error}`);
t.end();

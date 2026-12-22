// A tiny web server for the tests. Can pretend that sound clips exist.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { silence } from '../app/js/mp3.js';

const ROOT = fileURLToPath(new URL('../app/', import.meta.url));
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg' };

/** sound: null, or { lo: [...texts], en: [...texts] } to serve short silent clips for them. */
export async function serve({ sound = null } = {}) {
  const manifest = { lo: {}, en: {} };
  if (sound) {
    sound.lo.forEach((t, i) => { manifest.lo[t] = [`c/t${i}-f.mp3`, `c/t${i}-m.mp3`]; });
    sound.en.forEach((t, i) => { manifest.en[t] = `c/e${i}.mp3`; });
  }
  const clip = Buffer.from(silence(120));
  const server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
    if (p.endsWith('/')) p += 'index.html';
    let body;
    if (sound && p === 'audio/manifest.json') body = JSON.stringify(manifest);
    else if (sound && /^audio\/c\/.*\.mp3$/.test(p)) body = clip;
    else {
      const f = path.join(ROOT, p);
      body = f.startsWith(ROOT) ? await readFile(f).catch(() => null) : null;
    }
    if (body === null) { server.missing.push(p); res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  });
  server.missing = [];
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://localhost:${server.address().port}/`, missing: server.missing, close: () => server.close() };
}

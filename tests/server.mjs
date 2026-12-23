// A small web server for the tests that behaves like Cloudflare Pages:
//   /index.html redirects to /, unknown pages get 404.html, and requests for pieces of a file (Range)
//   are ignored and answered with the whole file.
// It serves the finished app, built by tools/build.py. It can also pretend that sound clips exist.
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { silence } from '../app/js/mp3.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };

/** Build a copy of the project in a temporary folder, after changing it. Returns the finished folder. */
export function buildCopy({ sound = null, change = () => {} } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'lao-build-'));
  for (const f of ['app', 'tools', 'LICENSES', 'icons']) if (existsSync(path.join(ROOT, f))) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true, filter: (p) => sound === 'real' || !/[\\/]audio[\\/]c[\\/]/.test(p) });
  if (!sound) writeFileSync(path.join(dir, 'app/audio/manifest.json'), '{"lo":{},"en":{}}\n');
  if (sound && sound !== 'real') {
    // short silent clips, each one different, so every file has its own fingerprint
    const manifest = { lo: {}, en: {} };
    const clips = path.join(dir, 'app/audio/c');
    rmSync(clips, { recursive: true, force: true }); mkdirSync(clips, { recursive: true });
    let n = 0;
    const clip = (name) => {
      const tag = Buffer.from(`TAG${String(n++).padStart(125, ' ')}`, 'latin1');
      writeFileSync(path.join(clips, name), Buffer.concat([Buffer.from(silence(sound.ms || 120)), tag]));
      return `c/${name}`;
    };
    sound.lo.forEach((t, i) => { manifest.lo[t] = [clip(`t${i}-f.mp3`), clip(`t${i}-m.mp3`)]; });
    sound.en.forEach((t, i) => { manifest.en[t] = clip(`e${i}.mp3`); });
    writeFileSync(path.join(dir, 'app/audio/manifest.json'), JSON.stringify(manifest));
  }
  change(dir, (file, f) => { const p = path.join(dir, file); writeFileSync(p, f(readFileSync(p, 'utf8'))); });
  execFileSync('python3', [path.join(dir, 'tools/build.py')], { stdio: ['ignore', 'pipe', 'pipe'] });
  return { dist: path.join(dir, 'dist'), dir, version: JSON.parse(readFileSync(path.join(dir, 'dist/precache.json'), 'utf8')).version, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/** sound: null for none, 'real' for the clips in the project, or { lo: [...texts], en: [...texts] } to serve short silent clips for them. dist: another finished folder. */
export async function serve({ sound = null, dist, port = 0 } = {}) {
  let copy = null;
  if (!dist) { copy = buildCopy({ sound }); dist = copy.dist; } // its own copy, so test runs can't get in each other's way
  const site = { missing: [], hits: [], dist, down: false, slow: 0, gate: null, sockets: new Set() };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname).slice(1);
    site.hits.push(p);
    if (site.gate && await site.gate(p, req) === false) { req.socket.destroy(); return; }
    if (site.slow) await new Promise((r) => setTimeout(r, site.slow));
    if (p === 'index.html') { res.writeHead(308, { Location: `/${url.search}` }); res.end(); return; }
    const f = path.join(site.dist, p || 'index.html');
    const body = f.startsWith(site.dist) && p !== '_headers' ? await readFile(f).catch(() => null) : null;
    if (body === null) { site.missing.push(p); res.writeHead(404, { 'Content-Type': TYPES['.html'] }); res.end(await readFile(path.join(site.dist, '404.html')).catch(() => '')); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' });
    res.end(body);
  });
  server.on('connection', (s) => { site.sockets.add(s); s.on('close', () => site.sockets.delete(s)); });
  const listen = (n) => new Promise((ok, no) => { server.once('error', no); server.listen(n, '127.0.0.1', ok); });
  await listen(port);
  site.port = server.address().port;
  site.url = `http://localhost:${site.port}/`;
  /** The network is gone: nobody answers any more. */
  site.stop = () => new Promise((r) => { server.close(r); for (const s of site.sockets) s.destroy(); });
  site.start = () => listen(site.port);
  site.close = async () => { if (server.listening) await site.stop(); copy?.remove(); };
  return site;
}

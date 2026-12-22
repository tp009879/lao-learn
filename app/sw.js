// Serves the copy of Lao Learn that is saved on this phone, so it works with no connection.
//
// js/offline.js does the downloading. It saves every file under its name and fingerprint
// ("./js/main.js?h=1a2b") and keeps the list of files for the version in use under "__current".
// This file only ever serves that version. A newer one can sit next to it, half or fully
// downloaded, and nothing changes until the person taps Update and "__current" is replaced.
const FILES = 'lao-files';
const APP = 'lao-app';
const SCOPE = new URL('./', self.location).href;
const CURRENT = `${SCOPE}__current`;

self.addEventListener('install', () => self.skipWaiting()); // safe: this never changes which version is served
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // left behind by the first design, which updated without asking
    for (const k of await caches.keys()) if (k.startsWith('lao-core-') || k === 'lao-audio') await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'reread') list = null; });

let list = null; // Map of file name -> fingerprint, for the version in use
async function current(fresh) {
  if (list && !fresh) return list;
  const r = await (await caches.open(APP)).match(CURRENT);
  list = r ? new Map((await r.json()).files.map(([path, hash]) => [path, hash])) : null;
  return list;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;
  const url = new URL(request.url);
  // the download itself must reach the internet
  if (url.searchParams.has('h') || url.pathname.endsWith('/precache.json')) return;
  e.respondWith(answer(request, decodeURI(url.origin + url.pathname).slice(SCOPE.length)));
});

async function answer(request, path) {
  const opening = request.mode === 'navigate';
  if (opening) path = 'index.html';
  const files = await current(opening).catch(() => null);
  const hash = files?.get(path);
  const saved = hash && await (await caches.open(FILES)).match(`${SCOPE}${path}?h=${hash}`);
  if (saved) return part(request, saved);
  if (!path.endsWith('.mp3')) return fetch(request);
  // a clip that is not saved yet: fetch all of it, because the web host does not send pieces
  const r = await fetch(request.url);
  return r.status === 200 ? part(request, r) : r;
}

/** iPhone plays sound by asking for pieces of the file ("bytes=0-1" first), and refuses a plain answer. */
async function part(request, response) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((request.headers.get('range') || '').trim());
  if (!m || (!m[1] && !m[2])) return response;
  const all = await response.arrayBuffer();
  const size = all.byteLength;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  const type = response.headers.get('Content-Type') || 'application/octet-stream';
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(all.slice(from, to + 1), { status: 206, statusText: 'Partial Content', headers: { 'Content-Type': type, 'Content-Length': String(to - from + 1), 'Content-Range': `bytes ${from}-${to}/${size}`, 'Accept-Ranges': 'bytes' } });
}

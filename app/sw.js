// Keeps the whole app on the phone so it works with no connection.
// tools/build.py updates VERSION and precache.json whenever a file changes.
const VERSION = '49549c519e16';
const CORE = `lao-core-${VERSION}`;
const AUDIO = 'lao-audio';
const here = new URL('./', self.location).href;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const list = await (await fetch('./precache.json', { cache: 'no-cache' })).json();
    const c = await caches.open(CORE);
    await Promise.all(list.files.map(async (f) => {
      const r = await fetch(f, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      await c.put(f, r);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('lao-core-') && k !== CORE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(here)) return;
  const path = request.url.slice(here.length).split(/[?#]/)[0];
  if (path === 'audio/manifest.json') e.respondWith(freshFirst(request));
  else if (path.startsWith('audio/')) e.respondWith(clip(request));
  else e.respondWith(core(request, path));
});

async function core(request, path) {
  const c = await caches.open(CORE);
  const key = request.mode === 'navigate' || path === '' ? './index.html' : `./${path}`;
  return (await c.match(key)) || fetch(request);
}
/** The list of clips: newest if online, saved copy if not. */
async function freshFirst(request) {
  const c = await caches.open(CORE);
  try {
    const r = await fetch(request);
    if (r.ok) await c.put('./audio/manifest.json', r.clone());
    return r;
  } catch {
    return (await c.match('./audio/manifest.json')) || new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  }
}
/** Clips never change under the same name, so a saved one is always right. */
async function clip(request) {
  const c = await caches.open(AUDIO);
  const url = request.url.split(/[?#]/)[0];
  let r = await c.match(url);
  if (!r) {
    r = await fetch(url);
    if (r.ok && r.status === 200) await c.put(url, r.clone());
  }
  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') || '');
  if (!range || r.status !== 200) return r;
  // Safari asks for sound in pieces
  const buf = await r.arrayBuffer();
  const from = Number(range[1]); const to = range[2] ? Math.min(Number(range[2]), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(from, to + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': `bytes ${from}-${to}/${buf.byteLength}`, 'Content-Length': String(to - from + 1), 'Accept-Ranges': 'bytes' } });
}

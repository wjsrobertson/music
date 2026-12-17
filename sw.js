// Service worker: lets the app install to the home screen and work offline. The design is
// learnthai's (its sw.js, 2026-12-03), without the audio store: notes are made by Web Audio.
//
// - The app's files (SHELL) are cache-first, so it opens at once whatever the connection.
// - Each launch, and each return to the foreground (a 'refresh' message), fetches version.json alone
//   (written by the commit hook: the version and each SHELL file's hash). For a new version, every
//   file is fetched and checked against its hash, and stored only once all match, so a page never
//   mixes two versions' files while GitHub Pages' CDN switches over. Open pages are then told
//   ('updated'), and show the Reload bar.
// - Anything else is network-first, falling back to the cache.

// Bump when SHELL changes, so stale entries are dropped.
const SHELL_CACHE = 'readmusic-shell-v4';  // v4 (2026-12-17): Home; v3: Keys, Intervals, Read and Symbols
const SHELL = [
  '',
  'styles.css',
  'version.js',
  'js/app.js',
  'js/audio.js',
  'js/backup.js',
  'js/decks.js',
  'js/glyphs.js',
  'js/home.js',
  'js/intervals.js',
  'js/keys.js',
  'js/notes.js',
  'js/practice.js',
  'js/progress.js',
  'js/read.js',
  'js/rhythm.js',
  'js/score.js',
  'js/srs.js',
  'js/staff.js',
  'js/store.js',
  'js/symbols.js',
  'app.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];

const base = self.registration.scope;
const url = (p) => new URL(p, base).href;

async function sha16(buf) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// Fetch every SHELL file fresh; store them all only if each matches `manifest` (when given).
async function fetchShell(manifest) {
  const got = [];
  for (const p of SHELL) {
    const res = await fetch(url(p), { cache: 'no-store' });
    if (!res.ok) throw new Error(`${p}: ${res.status}`);
    const buf = await res.clone().arrayBuffer();
    if (manifest && manifest.files[p] !== (await sha16(buf))) throw new Error(`${p}: not the version yet`);
    got.push([p, res]);
  }
  const cache = await caches.open(SHELL_CACHE);
  for (const [p, res] of got) await cache.put(url(p), res);
  if (manifest) await cache.put(url('version.json'), new Response(JSON.stringify(manifest)));
}

async function checkForUpdate() {
  let manifest;
  try {
    manifest = await (await fetch(url('version.json'), { cache: 'no-store' })).json();
  } catch { return; }  // offline
  const cache = await caches.open(SHELL_CACHE);
  const mine = await cache.match(url('version.json')).then((r) => r && r.json()).catch(() => null);
  if (mine && mine.version === manifest.version) return;
  try { await fetchShell(manifest); } catch { return; }  // try again next time
  if (!mine) return;  // the first install: nothing to tell
  for (const c of await self.clients.matchAll()) c.postMessage({ type: 'updated', version: manifest.version });
}

self.addEventListener('install', (e) => {
  e.waitUntil(fetchShell(null).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL_CACHE) await caches.delete(k);
    await self.clients.claim();
    await checkForUpdate();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'refresh') e.waitUntil(checkForUpdate());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(base)) return;
  const path = req.url.slice(base.length).split(/[?#]/)[0];
  const key = path === 'index.html' ? '' : path;
  if (SHELL.includes(key)) {
    e.respondWith(caches.open(SHELL_CACHE).then((c) => c.match(url(key))).then((hit) => hit || fetch(req)));
    return;
  }
  e.respondWith(fetch(req).then((res) => res).catch(() => caches.match(req)));
});

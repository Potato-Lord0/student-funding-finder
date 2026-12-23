/* Offline copy. The network always comes first, so award dates are never older than they need to be. */
const CACHE = 'funding-1';
const FILES = ['./', 'config.js', 'resume.js', 'voice.js', 'engine.js', 'tags.js', 'essays.js', 'app.js', 'data/awards.json', 'manifest.webmanifest', 'vendor/schibsted-grotesk.woff2', 'icons/192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = () => c.match(key, { ignoreSearch: true });
    const live = fetch(e.request).then(r => { if (r.ok && r.type === 'basic') e.waitUntil(c.put(key, r.clone())); return r; });
    const slow = new Promise(ok => setTimeout(async () => { const s = await saved(); if (s) ok(s); }, 5000));
    try { return await Promise.race([live, slow]); } catch { return (await saved()) || Response.error(); }
  })());
});

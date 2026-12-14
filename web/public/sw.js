// Missio service worker: makes the app installable and lets it open offline.
// - /api/… is never cached (always live data)
// - pages: network first, cached app shell when offline
// - /assets/… (hashed by Vite) and fonts: served from cache once fetched
const VERSION = 'missio-v1'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const put = (req, res) => {
  if (res.ok || res.type === 'opaque') {
    const copy = res.clone()
    caches.open(VERSION).then((c) => c.put(req, copy))
  }
  return res
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  if (url.origin === self.location.origin && url.pathname.startsWith('/api')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => put('/', res))
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    )
    return
  }

  const cacheFirst = url.origin === self.location.origin
    ? url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')
    : url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
  if (cacheFirst) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))))
  }
})

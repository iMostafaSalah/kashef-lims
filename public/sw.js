/* Kashef offline shell.
 *
 * Registered only in production builds (see src/main.jsx). The lab dataset
 * lives in IndexedDB, so this worker only needs to keep the app shell and
 * static assets available offline. Navigations are network-first so a new
 * build is picked up when online, with the cached shell as fallback.
 */
const CACHE = 'kashef-shell-v3'
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/kashif-logo.png',
  '/kashif-icon.png',
  '/favicon.ico',
  '/favicon-32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-192.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/fonts/fonts.css',
]

const FONTS = [
  '/fonts/ibm-plex-sans-arabic-300-arabic.woff2',
  '/fonts/ibm-plex-sans-arabic-300-latin.woff2',
  '/fonts/ibm-plex-sans-arabic-400-arabic.woff2',
  '/fonts/ibm-plex-sans-arabic-400-latin.woff2',
  '/fonts/ibm-plex-sans-arabic-500-arabic.woff2',
  '/fonts/ibm-plex-sans-arabic-500-latin.woff2',
  '/fonts/ibm-plex-sans-arabic-600-arabic.woff2',
  '/fonts/ibm-plex-sans-arabic-600-latin.woff2',
  '/fonts/ibm-plex-sans-arabic-700-arabic.woff2',
  '/fonts/ibm-plex-sans-arabic-700-latin.woff2',
  '/fonts/readex-pro-300-arabic.woff2',
  '/fonts/readex-pro-300-latin.woff2',
  '/fonts/readex-pro-400-arabic.woff2',
  '/fonts/readex-pro-400-latin.woff2',
  '/fonts/readex-pro-500-arabic.woff2',
  '/fonts/readex-pro-500-latin.woff2',
  '/fonts/readex-pro-600-arabic.woff2',
  '/fonts/readex-pro-600-latin.woff2',
  '/fonts/readex-pro-700-arabic.woff2',
  '/fonts/readex-pro-700-latin.woff2',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(
        [...SHELL, ...FONTS].map((url) => cache.add(url).catch(() => undefined)),
      ))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Never cache dev-server or API traffic.
  if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/@') || url.pathname.startsWith('/api/')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Cache only a real HTML shell. A proxy/offline 502 must never
          // replace the cached document, otherwise the app opens blank.
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => {})
            return res
          }
          return caches.match('/index.html').then((hit) => (hit && hit.ok ? hit : caches.match('/'))).then((hit) => hit || res)
        })
        .catch(async () => {
          const exact = await caches.match('/index.html')
          if (exact && exact.ok) return exact
          return (await caches.match('/')) || Response.error()
        }),
    )
    return
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone()
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {})
        }
        return res
      }).catch(() => hit)
    }),
  )
})

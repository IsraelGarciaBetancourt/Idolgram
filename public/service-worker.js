const CACHE_NAME = 'idolgram-offline-v2'
const offlineUrl = new URL('offline.html', self.registration.scope).href
const logoUrl = new URL('icons/idolgram-logo-96.png', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([offlineUrl, logoUrl])))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith('idolgram-offline-') && key !== CACHE_NAME)
        .map(key => caches.delete(key)),
    )),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method === 'GET' && event.request.url === logoUrl) {
    event.respondWith(caches.match(logoUrl).then(response => response ?? fetch(event.request)))
    return
  }
  if (event.request.mode !== 'navigate') return

  event.respondWith(
    fetch(event.request).catch(async () => {
      return await caches.match(offlineUrl) ?? Response.error()
    }),
  )
})

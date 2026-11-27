const CACHE_NAME = 'idolgram-offline-v2'
const offlineUrl = new URL('offline.html', self.registration.scope).href
const logoUrl = new URL('icons/idolgram-logo-96.png', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll([offlineUrl, logoUrl]))
    .then(() => self.skipWaiting()))
})

function photoPath(id) {
  return typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ? `p/${id}` : ''
}

self.addEventListener('push', (event) => {
  let photo
  try {
    photo = event.data?.json()
  } catch {
    // Conserva un aviso visible si el mensaje no se puede leer.
  }
  event.waitUntil(self.registration.showNotification('Nueva foto en Idolgram', {
    body: typeof photo?.body === 'string' ? photo.body : 'Hay novedades en Idolgram.',
    icon: logoUrl,
    tag: photoPath(photo?.id) || 'idolgram',
    data: { id: photo?.id },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(photoPath(event.notification.data?.id), self.registration.scope).href
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const openPhoto = clients.find(client => client.url === url)
    return openPhoto ? openPhoto.focus() : self.clients.openWindow(url)
  }))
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

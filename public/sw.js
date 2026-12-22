/* MelDrama — service worker des notifications push (nouvelles séries).
 * Ne met rien en cache : il sert uniquement à afficher les notifications et à ouvrir la bonne page. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch (e) { data = {} }
  const title = String(data.title || 'MelDrama').slice(0, 80)
  const options = {
    body: String(data.body || 'Une nouvelle série t’attend sur MelDrama.').slice(0, 180),
    icon: data.icon || '/icon-192.png',
    badge: data.badge || '/favicon-32.png',
    tag: data.tag || 'meldrama',
    renotify: false,
    data: { url: typeof data.url === 'string' ? data.url : '/' },
  }
  if (typeof data.image === 'string' && data.image.startsWith('https://')) options.image = data.image
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Seules les pages du site sont ouvertes (jamais une adresse extérieure).
  let target = new URL('/', self.location.origin)
  try {
    const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin)
    if (url.origin === self.location.origin) target = url
  } catch (e) { /* adresse invalide : page d'accueil */ }
  target.searchParams.set('utm_source', 'push')
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.focus()
        if ('navigate' in client) return client.navigate(target.href)
        return undefined
      }
    }
    return self.clients.openWindow(target.href)
  })())
})

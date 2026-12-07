/* Push notifications for DOH XII Telemed (Firebase Cloud Messaging).
 *
 * The backend sends data-only FCM messages ({ data: { id, type, title, body, link } }).
 * This worker shows each one as a system notification, even when no Telemed tab is
 * open, tells any open tab so it refreshes its lists and bell, and opens the
 * notification's page when it is clicked. No Firebase SDK is needed here: the page
 * gets the push token with this worker's registration.
 */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

const scopeUrl = path => new URL(String(path || '').replace(/^\//, ''), self.registration.scope).href

self.addEventListener('push', event => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  }
  catch {
    payload = {}
  }
  const data = payload.data || {}
  const title = data.title || 'DOH XII Telemedicine'

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })

    // Open tabs refresh their lists and the bell, and show an in-app toast; the
    // system pop-up below still shows too
    windows.forEach(client => client.postMessage({ type: 'telemed-push', data }))

    await self.registration.showNotification(title, {
      body: data.body || '',
      icon: scopeUrl('assets/telemed-logo.png'),
      badge: scopeUrl('assets/telemed-logo.png'),
      tag: data.id ? `telemed-${data.id}` : undefined,
      data: { link: data.link || '/homes', id: data.id },
    })
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const target = scopeUrl(event.notification.data?.link || '/homes')

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = windows.find(c => c.url.startsWith(self.registration.scope))
    if (existing) {
      await existing.focus()
      existing.postMessage({ type: 'telemed-open', link: event.notification.data?.link || '/homes', id: event.notification.data?.id })

      return
    }
    await self.clients.openWindow(target)
  })())
})

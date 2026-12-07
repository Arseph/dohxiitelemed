import { Capacitor } from '@capacitor/core'
import { getApp, getApps, initializeApp } from 'firebase/app'
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { router } from '@/plugins/1.router'
import { axiosJson } from '@/plugins/axios'
import { firebaseConfig, firebaseConfigured, firebaseVapidKey } from '@/utils/firebase'

// Notifications for the signed-in user, replacing Pusher:
// - the bell's list comes from the server (same on every device, read/unread kept)
// - Firebase push (web service worker, or the Android app) delivers them live, also
//   when the app is closed
// - where push can't work (plain-http LAN address, permission blocked) the list is
//   polled instead, so pages still refresh
// Any new notification re-broadcasts the window event `teleconsult-notification`,
// which the Home, Physicians and slot-picker views already listen to.

export interface AppNotification {
  id: number
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

const items = ref<AppNotification[]>([])
const unread = ref(0)
const pushActive = ref(false)

// Why push is (not) on, for the Home banner and the console
export type PushStatus = 'off' | 'unconfigured' | 'insecure' | 'unsupported' | 'needs-permission' | 'blocked' | 'error' | 'active'
const pushStatus = ref<PushStatus>('off')

const pushOff = (status: PushStatus, reason: string) => {
  pushStatus.value = status
  console.info(`[notifications] Push not active (${status}): ${reason}. The bell checks the server every 30 s instead.`)
}

let currentUserId: number | null = null
let pushToken: string | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let lastMaxId = 0
let loadedOnce = false // the first load is the baseline, not "new"
let listenersAdded = false

const POLL_MS_WITHOUT_PUSH = 30_000
const POLL_MS_WITH_PUSH = 180_000 // safety net only

const SW_PATH = `${import.meta.env.BASE_URL}firebase-messaging-sw.js`

export const fetchNotifications = async () => {
  if (!currentUserId)
    return
  try {
    const { data } = await axiosJson.get<{ notifications: AppNotification[]; unread: number }>('/api/notifications', { params: { limit: 30 } })
    const maxId = data.notifications[0]?.id ?? 0

    // Something new since the last look: let open pages refresh their lists
    if (loadedOnce && maxId > lastMaxId)
      window.dispatchEvent(new CustomEvent('teleconsult-notification', { detail: data.notifications[0] }))
    lastMaxId = Math.max(lastMaxId, maxId)
    loadedOnce = true
    items.value = data.notifications
    unread.value = data.unread
  }
  catch {
    // keep the last list; the next poll or push retries
  }
}

export const markNotifications = async (ids: number[], asUnread = false) => {
  items.value.forEach(n => {
    if (ids.includes(n.id))
      n.read_at = asUnread ? null : (n.read_at ?? new Date().toISOString())
  })
  unread.value = items.value.filter(n => !n.read_at).length
  try {
    await axiosJson.post('/api/notifications/read', { ids, unread: asUnread ? 1 : undefined })
  }
  catch {
    fetchNotifications()
  }
}

export const removeNotification = async (id: number) => {
  items.value = items.value.filter(n => n.id !== id)
  unread.value = items.value.filter(n => !n.read_at).length
  try {
    await axiosJson.delete(`/api/notifications/${id}`)
  }
  catch {
    fetchNotifications()
  }
}

const openLink = (link?: string | null) => {
  if (link)
    router.push(link).catch(() => {})
}

const schedulePolling = () => {
  if (pollTimer)
    clearInterval(pollTimer)
  pollTimer = setInterval(fetchNotifications, pushActive.value ? POLL_MS_WITH_PUSH : POLL_MS_WITHOUT_PUSH)
}

const onServiceWorkerMessage = (event: MessageEvent) => {
  if (event.data?.type === 'telemed-push') {
    window.dispatchEvent(new CustomEvent('teleconsult-notification', { detail: event.data.data }))
    fetchNotifications()
  }
  else if (event.data?.type === 'telemed-open') {
    fetchNotifications()
    openLink(event.data.link)
  }
}

const onVisible = () => {
  if (document.visibilityState === 'visible')
    fetchNotifications()
}

const registerToken = async (token: string, platform: 'web' | 'android') => {
  pushToken = token
  await axiosJson.post('/api/notifications/token', { token, platform })
  pushActive.value = true
}

/** Browser push: needs HTTPS or localhost, service workers and permission. */
const setupWebPush = async () => {
  if (!firebaseConfigured)
    return pushOff('unconfigured', 'VITE_FIREBASE_* values are missing from .env (restart the dev server after adding them)')
  if (!window.isSecureContext)
    return pushOff('insecure', `${location.origin} is not HTTPS or localhost (for LAN testing, add it to the browser flag "unsafely-treat-insecure-origin-as-secure")`)
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !(await isSupported()))
    return pushOff('unsupported', 'this browser does not support web push')

  // Browsers may ignore a permission prompt that doesn't come from a click; then
  // Home shows a "Turn on notifications" button that asks again (enablePush)
  let permission = Notification.permission
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission()
    }
    catch {}
  }
  if (permission === 'denied')
    return pushOff('blocked', 'notifications are blocked for this site in the browser\'s site settings')
  if (permission !== 'granted')
    return pushOff('needs-permission', 'notification permission has not been given yet')

  const registration = await navigator.serviceWorker.register(SW_PATH, { scope: import.meta.env.BASE_URL })
  const messaging = getMessaging(getApps().length ? getApp() : initializeApp(firebaseConfig))
  const token = await getToken(messaging, { vapidKey: firebaseVapidKey, serviceWorkerRegistration: registration })
  if (token) {
    await registerToken(token, 'web')
    pushStatus.value = 'active'
  }
}

/** Android app (Capacitor): system tray notifications via FCM. */
const setupNativePush = async () => {
  const { PushNotifications } = await import('@capacitor/push-notifications')

  let perm = await PushNotifications.checkPermissions()
  if (perm.receive === 'prompt')
    perm = await PushNotifications.requestPermissions()
  if (perm.receive !== 'granted')
    return

  await PushNotifications.createChannel({ id: 'teleconsult', name: 'Teleconsultations', importance: 5, visibility: 1 }).catch(() => {})
  await PushNotifications.removeAllListeners()
  await PushNotifications.addListener('registration', t => {
    registerToken(t.value, 'android').catch(() => {})
  })
  await PushNotifications.addListener('pushNotificationReceived', n => {
    window.dispatchEvent(new CustomEvent('teleconsult-notification', { detail: n.data }))
    fetchNotifications()
  })
  await PushNotifications.addListener('pushNotificationActionPerformed', action => {
    fetchNotifications()
    openLink(action.notification.data?.link)
  })
  await PushNotifications.register()
}

/** Start for the signed-in user: load the list, set up push, poll as a fallback. */
export const startNotifications = async (userId: number) => {
  if (currentUserId === userId)
    return
  currentUserId = userId
  lastMaxId = 0
  loadedOnce = false
  pushActive.value = false

  // Pre-Firebase notifications lived in this browser's localStorage
  try {
    localStorage.removeItem('notifications')
  }
  catch {}

  if (!listenersAdded) {
    listenersAdded = true
    document.addEventListener('visibilitychange', onVisible)
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.addEventListener('message', onServiceWorkerMessage)
  }

  await fetchNotifications()
  schedulePolling()

  try {
    if (Capacitor.isNativePlatform())
      await setupNativePush()
    else
      await setupWebPush()
  }
  catch (e) {
    pushOff('error', String(e))
  }
  schedulePolling()
}

/** "Turn on notifications" (from a click, so the browser shows its permission prompt). */
export const enablePush = async () => {
  if (!currentUserId)
    return
  try {
    if (Capacitor.isNativePlatform())
      await setupNativePush()
    else
      await setupWebPush()
  }
  catch (e) {
    pushOff('error', String(e))
  }
  schedulePolling()
}

/** On logout: stop pushing to this device for this user and clear the list. */
export const stopNotifications = async () => {
  if (pollTimer)
    clearInterval(pollTimer)
  pollTimer = null

  const token = pushToken

  pushToken = null
  if (token) {
    try {
      await axiosJson.delete('/api/notifications/token', { data: { token } })
    }
    catch {}
    if (!Capacitor.isNativePlatform()) {
      try {
        await deleteToken(getMessaging())
      }
      catch {}
    }
  }
  currentUserId = null
  items.value = []
  unread.value = 0
  pushActive.value = false
  pushStatus.value = 'off'
}

export const useNotifications = () => ({
  items,
  unread,
  pushActive,
  pushStatus,
  enablePush,
  fetchNotifications,
  markNotifications,
  removeNotification,
  openLink,
})

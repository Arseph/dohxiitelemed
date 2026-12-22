import { Capacitor } from '@capacitor/core'
import { getApp, getApps, initializeApp } from 'firebase/app'
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { type Socket, io } from 'socket.io-client'
import { globals } from '@/globals'
import { router } from '@/plugins/1.router'
import { axiosJson } from '@/plugins/axios'
import { firebaseConfig, firebaseConfigured, firebaseVapidKey } from '@/utils/firebase'

// Notifications for the signed-in user, replacing Pusher:
// - the bell's list comes from the server (same on every device, read/unread kept)
// - Firebase push (web service worker, or the Android app) delivers them live, also
//   when the app is closed
// - every open tab also listens on a private socket.io room (the video call server);
//   the backend sends a "check now" signal there, so the list updates at once even
//   where push can't work (plain-http LAN address, permission blocked)
// - polling is only the safety net: every 30 s with neither push nor the socket
// Any new notification re-broadcasts the window event `teleconsult-notification`,
// which the Home, Physicians and slot-picker views already listen to, and shows as
// an in-app toast (NotificationToasts.vue), so users who never turned on browser
// notifications still see it while Telemed is open.

export interface AppNotification {
  id: number
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

// Icon, colour and short label per notification type (bell and toasts).
// Outcomes keep the status colours (accepted, declined, re-confirm, schedule change);
// types that lead to a Home section use that section's colour (theme 'tele-*').
const STYLES: Record<string, { icon: string; color: string; label: string }> = {
  request: { icon: 'tabler-calendar-plus', color: 'tele-pending', label: 'New request' },
  accepted: { icon: 'tabler-calendar-check', color: 'success', label: 'Accepted' },
  declined: { icon: 'tabler-calendar-x', color: 'error', label: 'Declined' },
  reconfirm: { icon: 'tabler-alert-triangle', color: 'warning', label: 'Re-confirm' },
  unavailable: { icon: 'tabler-calendar-off', color: 'warning', label: 'Schedule change' },

  // To the physician: a request closed itself after going unanswered (nothing to do, so no chime)
  expired: { icon: 'tabler-clock-x', color: 'warning', label: 'Expired' },

  // An accepted consult not started on time (physician nudged), or cancelled before it started
  late: { icon: 'tabler-clock-exclamation', color: 'warning', label: 'Not started' },
  cancelled: { icon: 'tabler-calendar-cancel', color: 'error', label: 'Cancelled' },
  started: { icon: 'tabler-video', color: 'tele-join', label: 'Started' },
  finished: { icon: 'tabler-video-off', color: 'secondary', label: 'Finished' },
  reminder: { icon: 'tabler-bell-ringing', color: 'accent', label: 'Reminder' },

  // To the physician: a requester withdrew a request not answered yet (no chime)
  withdrawn: { icon: 'tabler-arrow-back-up', color: 'secondary', label: 'Withdrawn' },

  // Inside the call: the physician is waiting for the requester, or stepped away for now
  waiting: { icon: 'tabler-door-enter', color: 'warning', label: 'Waiting for you' },
  paused: { icon: 'tabler-player-pause', color: 'warning', label: 'Paused' },
  feedback: { icon: 'tabler-message-dots', color: 'primary', label: 'Feedback' },
  summary: { icon: 'tabler-stack-2', color: 'secondary', label: 'More' },
}

export const notificationStyle = (type: string) => STYLES[type] ?? { icon: 'tabler-bell', color: 'primary', label: 'Notification' }

// Types that need someone to act soon: their toast stays longer and plays a chime
// (accepted/declined included: the requesting facility has to act on the answer)
export const URGENT_TYPES = ['request', 'accepted', 'declined', 'reconfirm', 'unavailable', 'reminder', 'started', 'late', 'cancelled', 'waiting', 'paused']

const items = ref<AppNotification[]>([])
const toasts = ref<AppNotification[]>([])

// At most MAX_TOASTS on screen. Beyond that (e.g. after the computer slept) the
// last slot becomes one "N more" toast that points to the bell, so they never pile up.
const MAX_TOASTS = 3
let overflowCount = 0

const summaryToast = (count: number): AppNotification => ({
  id: -count, // negative: not a real notification; changes with the count
  type: 'summary',
  title: `${count} more notification${count === 1 ? '' : 's'}`,
  body: 'Open the bell to see them all.',
  link: null,
  read_at: null,
  created_at: new Date().toISOString(),
})

const showToasts = (fresh: AppNotification[]) => {
  const queue = [...fresh, ...toasts.value.filter(t => t.type !== 'summary' && !fresh.some(f => f.id === t.id))]
  const keep = queue.length > MAX_TOASTS || overflowCount ? MAX_TOASTS - 1 : MAX_TOASTS

  overflowCount += Math.max(0, queue.length - keep)
  toasts.value = [...queue.slice(0, keep), ...(overflowCount ? [summaryToast(overflowCount)] : [])]
}

const unread = ref(0)
const pushActive = ref(false)

// Why push is (not) on, for the Home banner and the console
export type PushStatus = 'off' | 'unconfigured' | 'insecure' | 'unsupported' | 'needs-permission' | 'blocked' | 'error' | 'active'
const pushStatus = ref<PushStatus>('off')

const pushOff = (status: PushStatus, reason: string) => {
  pushStatus.value = status
  console.info(`[notifications] Push not active (${status}): ${reason}. The bell still updates live through the socket server (or checks every 30 s without it).`)
}

let currentUserId: number | null = null
let pushToken: string | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let lastMaxId = 0
let loadedOnce = false // the first load is the baseline, not "new"
let listenersAdded = false
let socket: Socket | null = null
let socketChannel: string | null = null
const socketLive = ref(false)

const POLL_MS_WITHOUT_PUSH = 30_000
const POLL_MS_WITH_PUSH = 180_000 // safety net only

const SW_PATH = `${import.meta.env.BASE_URL}firebase-messaging-sw.js`

export const fetchNotifications = async () => {
  if (!currentUserId)
    return
  try {
    const { data } = await axiosJson.get<{ notifications: AppNotification[]; unread: number; channel?: string | null }>('/api/notifications', { params: { limit: 30 } })

    if (data.channel && data.channel !== socketChannel)
      connectSocket(data.channel)
    const maxId = data.notifications[0]?.id ?? 0

    // Something new since the last look: let open pages refresh their lists, and
    // show the unread ones as toasts (newest on top, at most MAX_TOASTS)
    if (loadedOnce && maxId > lastMaxId) {
      window.dispatchEvent(new CustomEvent('teleconsult-notification', { detail: data.notifications[0] }))

      const fresh = data.notifications.filter(n => n.id > lastMaxId && !n.read_at)
      if (fresh.length)
        showToasts(fresh)
    }
    lastMaxId = Math.max(lastMaxId, maxId)
    loadedOnce = true
    items.value = data.notifications
    unread.value = data.unread
  }
  catch {
    // keep the last list; the next poll or push retries
  }
}

export const dismissToast = (id: number) => {
  if (id < 0)
    overflowCount = 0
  toasts.value = toasts.value.filter(t => t.id !== id)
}

export const markNotifications = async (ids: number[], asUnread = false) => {
  if (!asUnread)
    toasts.value = toasts.value.filter(t => !ids.includes(t.id))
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
  if (!currentUserId)
    return
  pollTimer = setInterval(fetchNotifications, pushActive.value || socketLive.value ? POLL_MS_WITH_PUSH : POLL_MS_WITHOUT_PUSH)
}

/** Live "check now" signals from the backend, through the video call server. */
function connectSocket(channel: string) {
  disconnectSocket()
  socketChannel = channel
  socket = io(globals.socket, { transports: ['websocket', 'polling'], reconnectionDelayMax: 30_000 })
  socket.on('connect', () => {
    socket?.emit('watch-notifications', channel)
    socketLive.value = true
    schedulePolling()

    // Signals sent while disconnected were missed
    fetchNotifications()
  })
  socket.on('disconnect', () => {
    socketLive.value = false
    schedulePolling()
  })
  socket.on('notifications', () => fetchNotifications())
}

function disconnectSocket() {
  socket?.removeAllListeners()
  socket?.disconnect()
  socket = null
  socketChannel = null
  socketLive.value = false
}

const onServiceWorkerMessage = (event: MessageEvent) => {
  if (event.data?.type === 'telemed-push') {
    window.dispatchEvent(new CustomEvent('teleconsult-notification', { detail: event.data.data }))
    fetchNotifications()
  }
  else if (event.data?.type === 'telemed-open') {
    if (event.data.id)
      dismissToast(Number(event.data.id))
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
  disconnectSocket()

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
  toasts.value = []
  overflowCount = 0
  unread.value = 0
  pushActive.value = false
  pushStatus.value = 'off'
}

export const useNotifications = () => ({
  items,
  unread,
  toasts,
  dismissToast,
  pushActive,
  pushStatus,
  enablePush,
  fetchNotifications,
  markNotifications,
  removeNotification,
  openLink,
})

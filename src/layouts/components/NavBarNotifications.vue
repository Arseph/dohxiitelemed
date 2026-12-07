<script lang="ts" setup>
import type { Notification } from '@layouts/types'

// The bell: the signed-in user's notification history from the server, kept live
// by Firebase push (or polling where push isn't available). See useNotifications.
const { items, markNotifications, removeNotification, openLink } = useNotifications()

const ICONS: Record<string, { icon: string; color: string }> = {
  request: { icon: 'tabler-calendar-plus', color: 'info' },
  accepted: { icon: 'tabler-calendar-check', color: 'success' },
  declined: { icon: 'tabler-calendar-x', color: 'error' },
  reconfirm: { icon: 'tabler-alert-triangle', color: 'warning' },
  unavailable: { icon: 'tabler-calendar-off', color: 'warning' },
  started: { icon: 'tabler-video', color: 'success' },
  finished: { icon: 'tabler-video-off', color: 'secondary' },
  reminder: { icon: 'tabler-bell-ringing', color: 'primary' },
}

const timeAgo = (iso: string) => {
  const then = new Date(iso)
  const mins = Math.round((Date.now() - then.getTime()) / 60000)
  if (mins < 1)
    return 'Just now'
  if (mins < 60)
    return `${mins} min ago`
  if (mins < 24 * 60)
    return `${Math.round(mins / 60)} h ago`

  return then.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

const notifications = computed<Notification[]>(() => items.value.map(n => ({
  id: n.id,
  title: n.title,
  subtitle: n.body ?? '',
  time: timeAgo(n.created_at),
  isSeen: !!n.read_at,
  ...(ICONS[n.type] ?? { icon: 'tabler-bell', color: 'primary' }),
}) as Notification))

const handleNotificationClick = (notification: Notification) => {
  const n = items.value.find(x => x.id === notification.id)
  if (n && !n.read_at)
    markNotifications([n.id])
  openLink(n?.link)
}
</script>

<template>
  <Notifications
    :notifications="notifications"
    @remove="removeNotification"
    @read="ids => markNotifications(ids)"
    @unread="ids => markNotifications(ids, true)"
    @click:notification="handleNotificationClick"
  />
</template>

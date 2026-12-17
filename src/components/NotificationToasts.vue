<script setup lang="ts">
import type { AppNotification } from '@/composables/useNotifications'

// In-app toasts for new notifications, so they are seen while Telemed is open even
// when browser notifications were never turned on. Also puts the unread count in the
// tab title, and plays a short chime for types that need action.
//
// Look: an "alert slip" in the notification type's colour (edge, icon, tint and glow)
// so it stands apart from the cards behind it in light and dark mode. The bar at the
// bottom counts down to auto-dismiss; it pauses on hover or focus and while the tab
// is in the background, so nothing disappears unseen.
const { toasts, unread, pushActive, dismissToast, markNotifications, openLink } = useNotifications()
const route = useRoute()
const visibility = useDocumentVisibility()

// The video call tab (blank layout) and the login pages show none
const AUTH_ROUTES = ['home', 'login', 'forget_password', 'reset_password']
const enabled = computed(() => route.meta.layout !== 'blank' && !!route.name && !AUTH_ROUTES.includes(String(route.name)))

const TIMEOUT_MS = 10_000
const URGENT_TIMEOUT_MS = 20_000

const isUrgent = (t: AppNotification) => URGENT_TYPES.includes(t.type)

const toastStyle = (t: AppNotification) => ({
  '--toast-c': `var(--v-theme-${notificationStyle(t.type).color})`,
  '--toast-ms': `${isUrgent(t) ? URGENT_TIMEOUT_MS : TIMEOUT_MS}ms`,
})

const open = (t: AppNotification) => {
  dismissToast(t.id)
  markNotifications([t.id])
  openLink(t.link)
}

// Chime, made with Web Audio (no sound file). Browsers only allow sound after the
// user has interacted with the page, so the context is unlocked on the first click.
let audio: AudioContext | null = null

const unlockAudio = () => {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended')
      audio.resume()
  }
  catch {}
}

const chime = () => {
  if (!audio || audio.state !== 'running')
    return
  const now = audio.currentTime;

  [880, 1320].forEach((freq, i) => {
    const osc = audio!.createOscillator()
    const gain = audio!.createGain()
    const start = now + i * 0.16

    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.45, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6)
    osc.connect(gain).connect(audio!.destination)
    osc.start(start)
    osc.stop(start + 0.65)
  })
}

// Chime once for new urgent toasts. While Telemed is on screen it always chimes:
// with push on, the Windows pop-up's own sound is often muted or too quiet to notice.
// In a background tab it chimes only without push, since the pop-up covers that case.
watch(toasts, (now, before) => {
  const added = now.filter(t => !before?.some(b => b.id === t.id))
  const onScreen = document.visibilityState === 'visible'

  if (enabled.value && (onScreen || !pushActive.value) && added.some(isUrgent))
    chime()
})

// Unread count in the tab title, e.g. "(2) DOH CHD XII TELEMEDICINE"
const baseTitle = document.title.replace(/^\(\d+\+?\)\s*/, '')

watch(unread, n => {
  document.title = n > 0 ? `(${n > 99 ? '99+' : n}) ${baseTitle}` : baseTitle
}, { immediate: true })

onMounted(() => {
  window.addEventListener('pointerdown', unlockAudio)
  window.addEventListener('keydown', unlockAudio)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', unlockAudio)
  window.removeEventListener('keydown', unlockAudio)
  document.title = baseTitle
})
</script>

<template>
  <div
    v-if="enabled"
    class="notification-toasts"
    :class="{ 'is-paused': visibility !== 'visible' }"
    role="region"
    aria-label="New notifications"
    aria-live="polite"
  >
    <TransitionGroup name="toast">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="toast"
        :class="{ 'is-urgent': isUrgent(t) }"
        :style="toastStyle(t)"
        role="status"
      >
        <div class="d-flex align-start gap-3 pa-4 pe-2">
          <div class="toast-icon">
            <VAvatar
              :color="notificationStyle(t.type).color"
              variant="flat"
              size="38"
              rounded="lg"
            >
              <VIcon
                :icon="notificationStyle(t.type).icon"
                size="22"
              />
            </VAvatar>
          </div>

          <div class="flex-grow-1 toast-content">
            <div class="toast-label">
              {{ notificationStyle(t.type).label }}
            </div>
            <div class="toast-title">
              {{ t.title }}
            </div>
            <div
              v-if="t.body"
              class="toast-body"
            >
              {{ t.body }}
            </div>
            <VBtn
              v-if="t.link"
              size="small"
              variant="flat"
              :color="notificationStyle(t.type).color"
              class="mt-3"
              append-icon="tabler-arrow-right"
              @click="open(t)"
            >
              Open
            </VBtn>
          </div>

          <IconBtn
            size="small"
            aria-label="Dismiss notification"
            class="toast-close"
            @click="dismissToast(t.id)"
          >
            <VIcon
              icon="tabler-x"
              size="18"
            />
          </IconBtn>
        </div>

        <!-- Countdown to auto-dismiss -->
        <div
          class="toast-countdown"
          aria-hidden="true"
          @animationend="dismissToast(t.id)"
        />
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
/* Top right, below the navbar; full width on phones */
.notification-toasts {
  position: fixed;
  z-index: 2400;
  display: flex;
  flex-direction: column;
  gap: 12px;
  inline-size: min(384px, calc(100vw - 32px));
  inset-block-start: 72px;
  inset-inline-end: 16px;
  pointer-events: none;
}

/* The slip: type colour on the edge, a tint over the surface, and a coloured glow */
.toast {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(var(--toast-c), 0.4);
  border-radius: 12px;
  background:
    linear-gradient(110deg, rgba(var(--toast-c), 0.18) 0%, rgba(var(--toast-c), 0.07) 60%, rgba(var(--toast-c), 0.03) 100%),
    rgb(var(--v-theme-surface));
  border-inline-start: 5px solid rgb(var(--toast-c));
  box-shadow:
    0 18px 38px -14px rgba(var(--toast-c), 0.6),
    0 8px 18px -8px rgba(0, 0, 0, 0.35);
  color: rgb(var(--v-theme-on-surface));
  pointer-events: auto;
}

.toast-content {
  min-inline-size: 0;
}

/* Short type label: neutral text with a dot in the type colour (readable for every colour) */
.toast-label {
  display: flex;
  align-items: center;
  color: rgba(var(--v-theme-on-surface), 0.7);
  font-size: 0.6875rem;
  font-weight: 700;
  gap: 6px;
  letter-spacing: 0.09em;
  line-height: 1.2;
  margin-block-end: 4px;
  text-transform: uppercase;
}

.toast-label::before {
  border-radius: 50%;
  background: rgb(var(--toast-c));
  block-size: 7px;
  content: "";
  inline-size: 7px;
}

.toast-title {
  color: rgba(var(--v-theme-on-surface), var(--v-high-emphasis-opacity));
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.35;
}

.toast-body {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 0.8125rem;
  -webkit-line-clamp: 3;
  line-height: 1.45;
  margin-block-start: 2px;
}

.toast-close {
  margin-block-start: -4px;
}

/* Urgent types: one soft ring around the icon when the toast arrives */
.toast-icon {
  position: relative;
  border-radius: 10px;
}

.toast.is-urgent .toast-icon::after {
  position: absolute;
  border-radius: 12px;
  animation: toast-ring 1.4s ease-out 2;
  box-shadow: 0 0 0 0 rgba(var(--toast-c), 0.55);
  content: "";
  inset: 0;
}

@keyframes toast-ring {
  to {
    box-shadow: 0 0 0 10px rgba(var(--toast-c), 0);
  }
}

/* Countdown bar; its end dismisses the toast */
.toast-countdown {
  position: absolute;
  animation: toast-countdown var(--toast-ms) linear forwards;
  background: rgb(var(--toast-c));
  block-size: 3px;
  inset-block-end: 0;
  inset-inline: 0;
  opacity: 0.85;
  transform-origin: left center;
}

[dir="rtl"] .toast-countdown {
  transform-origin: right center;
}

.toast:hover .toast-countdown,
.toast:focus-within .toast-countdown,
.notification-toasts.is-paused .toast-countdown {
  animation-play-state: paused;
}

@keyframes toast-countdown {
  from {
    transform: scaleX(1);
  }

  to {
    transform: scaleX(0);
  }
}

/* Enter from the right; leave by fading and lifting */
.toast-enter-active {
  transition: opacity 0.28s ease, transform 0.36s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}

.toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.toast-move {
  transition: transform 0.3s ease;
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(32px);
}

.toast-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active,
  .toast-move {
    transition: opacity 0.15s linear;
  }

  .toast-enter-from,
  .toast-leave-to {
    transform: none;
  }

  .toast.is-urgent .toast-icon::after {
    animation: none;
  }
}
</style>

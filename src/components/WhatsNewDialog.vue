<script setup lang="ts">
import { useStore } from 'vuex'
import { useDisplay } from 'vuetify'
import { type ChangeKind, releasedChangelog, releasedVersion } from '@/changelog'

// "What's new": opened from the footer's version link, and once after each
// sign-in unless the user ticked "Don't show again" for the running version
// (a newer version shows again). Remembered per user in this browser.
// Only released versions are listed: entries dated later stay hidden until their date.
const changelog = releasedChangelog()
const version = releasedVersion()

/** Set by the auth store's login action; read once by the first layout that mounts this. */
const PENDING_KEY = 'telemed:whats-new-pending'
const hiddenKey = (userId: number) => `telemed:whats-new-hidden:${userId}`

const store = useStore()
const { smAndDown, xs } = useDisplay()

const isOpen = ref(false)
const dontShow = ref(false)

const current = changelog.find(e => e.version === version) ?? changelog[0]
const activeVersion = ref(current?.version)
const entry = computed(() => changelog.find(e => e.version === activeVersion.value) ?? current)

const KINDS: { kind: ChangeKind; label: string; icon: string; color: string }[] = [
  { kind: 'new', label: 'New', icon: 'tabler-sparkles', color: 'success' },
  { kind: 'improved', label: 'Improved', icon: 'tabler-trending-up', color: 'info' },
  { kind: 'fixed', label: 'Fixed', icon: 'tabler-tool', color: 'warning' },
]

// Changes of the selected version, grouped New / Improved / Fixed, numbered for the stagger
const groups = computed(() => {
  let order = 0

  return KINDS
    .map(k => ({ ...k, items: (entry.value?.changes ?? []).filter(c => c.kind === k.kind) }))
    .filter(g => g.items.length)
    .map(g => ({ ...g, items: g.items.map(c => ({ text: c.text, order: order++ })) }))
})

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const userId = computed<number | null>(() => store.getters['auth/user']?.id ?? null)
const isHidden = () => userId.value !== null && localStorage.getItem(hiddenKey(userId.value)) === version

const open = () => {
  activeVersion.value = current?.version
  dontShow.value = isHidden()
  isOpen.value = true
}

// Save the tick whenever the dialog closes (Got it, the X, Esc or outside click)
watch(isOpen, value => {
  if (value || userId.value === null)
    return
  if (dontShow.value)
    localStorage.setItem(hiddenKey(userId.value), version)
  else
    localStorage.removeItem(hiddenKey(userId.value))
})

// Right after sign-in: show once, as soon as the signed-in user is known
watch(userId, id => {
  if (id === null || sessionStorage.getItem(PENDING_KEY) !== '1')
    return
  sessionStorage.removeItem(PENDING_KEY)
  if (!isHidden())
    open()
}, { immediate: true })

defineExpose({ open })
</script>

<template>
  <VDialog
    v-model="isOpen"
    max-width="820"
    scrollable
    :fullscreen="xs"
  >
    <VCard
      v-if="entry"
      class="whats-new"
    >
      <!-- Header: the selected version's headline -->
      <div class="whats-new__hero">
        <VBtn
          icon="tabler-x"
          variant="text"
          size="small"
          class="whats-new__close"
          aria-label="Close"
          @click="isOpen = false"
        />
        <div class="whats-new__overline">
          <VIcon
            icon="tabler-gift"
            size="16"
          />
          What's new in Telemed
        </div>
        <div class="whats-new__title">
          {{ entry.title }}
        </div>
        <div class="whats-new__meta">
          <span class="whats-new__version">v{{ entry.version }}</span>
          <span>{{ formatDate(entry.date) }}</span>
          <VChip
            v-if="entry.version === version"
            size="x-small"
            color="primary"
            variant="flat"
            label
          >
            Your version
          </VChip>
        </div>
      </div>

      <VDivider />

      <VCardText class="pa-0 whats-new__body">
        <!-- Phones: versions as a swipeable chip row -->
        <VSlideGroup
          v-if="smAndDown"
          v-model="activeVersion"
          mandatory
          class="px-3 py-2 whats-new__chips"
        >
          <VSlideGroupItem
            v-for="e in changelog"
            :key="e.version"
            v-slot="{ isSelected, toggle }"
            :value="e.version"
          >
            <VChip
              class="ma-1"
              :color="isSelected ? 'primary' : undefined"
              :variant="isSelected ? 'flat' : 'tonal'"
              @click="toggle"
            >
              v{{ e.version }}
            </VChip>
          </VSlideGroupItem>
        </VSlideGroup>

        <div class="whats-new__layout">
          <!-- Desktop: version timeline -->
          <nav
            v-if="!smAndDown"
            class="whats-new__rail"
            aria-label="Versions"
          >
            <button
              v-for="e in changelog"
              :key="e.version"
              type="button"
              class="whats-new__rail-item"
              :class="{ 'is-active': e.version === activeVersion }"
              :aria-current="e.version === activeVersion ? 'true' : undefined"
              @click="activeVersion = e.version"
            >
              <span class="whats-new__dot" />
              <span class="d-flex flex-column align-start">
                <span class="whats-new__rail-version">
                  v{{ e.version }}
                  <span
                    v-if="e.version === version"
                    class="whats-new__rail-current"
                  >current</span>
                </span>
                <span class="whats-new__rail-date">{{ formatDate(e.date) }}</span>
              </span>
            </button>
          </nav>

          <!-- Changes, grouped -->
          <div
            :key="entry.version"
            class="whats-new__changes"
          >
            <section
              v-for="g in groups"
              :key="g.kind"
              class="mb-5"
            >
              <div class="d-flex align-center gap-2 mb-2">
                <VAvatar
                  :color="g.color"
                  variant="tonal"
                  size="26"
                  rounded
                >
                  <VIcon
                    :icon="g.icon"
                    size="16"
                  />
                </VAvatar>
                <span class="text-overline font-weight-bold">{{ g.label }}</span>
                <span class="text-caption text-disabled">{{ g.items.length }}</span>
              </div>
              <ul class="whats-new__list">
                <li
                  v-for="item in g.items"
                  :key="item.text"
                  class="whats-new__item"
                  :style="{ '--order': item.order, '--accent': `rgb(var(--v-theme-${g.color}))` }"
                >
                  {{ item.text }}
                </li>
              </ul>
            </section>
          </div>
        </div>
      </VCardText>

      <VDivider />

      <VCardActions class="px-5 py-3 flex-wrap gap-2">
        <VCheckbox
          v-model="dontShow"
          density="compact"
          hide-details
          label="Don't show after sign-in until the next update"
        />
        <VSpacer />
        <VBtn
          color="primary"
          variant="flat"
          @click="isOpen = false"
        >
          Got it
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<style lang="scss" scoped>
.whats-new__hero {
  position: relative;
  padding: 22px 56px 18px 24px;
  background:
    radial-gradient(120% 140% at 100% 0%, rgba(var(--v-theme-primary), 0.16) 0%, transparent 55%),
    linear-gradient(180deg, rgba(var(--v-theme-primary), 0.07) 0%, transparent 100%);
}

.whats-new__close {
  position: absolute;
  inset-block-start: 10px;
  inset-inline-end: 10px;
}

.whats-new__overline {
  display: flex;
  align-items: center;
  gap: 6px;
  color: rgb(var(--v-theme-primary));
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.whats-new__title {
  margin-block: 6px 8px;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.25;
}

.whats-new__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 0.875rem;
  gap: 10px;
}

.whats-new__version {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.whats-new__layout {
  display: flex;
  min-block-size: 0;
}

.whats-new__chips {
  border-block-end: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

/* Timeline rail */
.whats-new__rail {
  position: relative;
  flex: 0 0 190px;
  padding-block: 18px;
  padding-inline: 12px 8px;
  border-inline-end: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));

  &::before {
    position: absolute;
    background: rgba(var(--v-border-color), var(--v-border-opacity));
    content: "";
    inline-size: 2px;
    inset-block: 30px 30px;
    inset-inline-start: 23px;
  }
}

.whats-new__rail-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  padding: 8px;
  border-radius: 8px;
  color: inherit;
  cursor: pointer;
  gap: 12px;
  inline-size: 100%;
  text-align: start;
  transition: background-color 0.15s ease;

  &:hover {
    background: rgba(var(--v-theme-on-surface), 0.04);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 1px;
  }

  &.is-active {
    background: rgba(var(--v-theme-primary), 0.08);

    .whats-new__dot {
      border-color: rgb(var(--v-theme-primary));
      background: rgb(var(--v-theme-primary));
      box-shadow: 0 0 0 4px rgba(var(--v-theme-primary), 0.18);
    }

    .whats-new__rail-version {
      color: rgb(var(--v-theme-primary));
    }
  }
}

.whats-new__dot {
  position: relative;
  z-index: 1;
  flex: none;
  border: 2px solid rgba(var(--v-theme-on-surface), 0.3);
  border-radius: 50%;
  margin-block-start: 5px;
  background: rgb(var(--v-theme-surface));
  block-size: 10px;
  inline-size: 10px;
  transition: all 0.2s ease;
}

.whats-new__rail-version {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.whats-new__rail-current {
  margin-inline-start: 4px;
  color: rgb(var(--v-theme-primary));
  font-size: 0.7rem;
  font-weight: 500;
  text-transform: uppercase;
}

.whats-new__rail-date {
  color: rgba(var(--v-theme-on-surface), var(--v-disabled-opacity));
  font-size: 0.75rem;
}

/* Changes */
.whats-new__changes {
  flex: 1 1 auto;
  padding: 20px 24px 4px;
  min-inline-size: 0;
}

.whats-new__list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.whats-new__item {
  position: relative;
  padding-block: 6px;
  padding-inline-start: 18px;
  animation: whats-new-in 0.35s ease both;
  animation-delay: calc(var(--order) * 40ms);
  color: rgba(var(--v-theme-on-surface), var(--v-high-emphasis-opacity));
  line-height: 1.5;

  &::before {
    position: absolute;
    border-radius: 50%;
    background: var(--accent);
    block-size: 6px;
    content: "";
    inline-size: 6px;
    inset-block-start: 15px;
    inset-inline-start: 2px;
  }
}

@keyframes whats-new-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .whats-new__item {
    animation: none;
  }
}

@media (max-width: 599px) {
  .whats-new__hero {
    padding-inline: 18px 52px;
  }

  .whats-new__changes {
    padding-inline: 18px;
  }
}
</style>

<script setup lang="ts">
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useDisplay } from 'vuetify'
import { useStore } from 'vuex'
import { axiosIns } from '@/plugins/axios'
import { isFeedbackReviewer } from '@/utils/roles'

dayjs.extend(relativeTime)

type Status = 'new' | 'in_review' | 'resolved'

interface FeedbackItem {
  id: number
  subject: string
  message: string
  status: Status
  remarks: string | null
  created_at: string | null
  updated_at: string | null
  is_mine: boolean
  sender: { name: string; level: string | null; facility: string | null; contact: string | null; email: string | null } | null
}

// Status colours are real statuses here, so they use the theme's status palette
const STATUS: Record<Status, { label: string; color: string; icon: string }> = {
  new: { label: 'New', color: 'info', icon: 'tabler-circle-dot' },
  in_review: { label: 'In review', color: 'warning', icon: 'tabler-eye' },
  resolved: { label: 'Resolved', color: 'success', icon: 'tabler-circle-check' },
}

const REMARKS_MAX = 255

const store = useStore()
const { xs } = useDisplay()

// The server decides; the user's level only sets the first paint
const isReviewer = ref(isFeedbackReviewer(store.getters['auth/user']?.level))
const items = ref<FeedbackItem[]>([])
const hasLoaded = ref(false)
const loadError = ref(false)
const isRefreshing = ref(false)

const snackbar = reactive({ show: false, text: '', color: 'success' })

const notify = (text: string, color = 'success') => {
  Object.assign(snackbar, { show: true, text, color })
}

// Server faults (5xx) get the friendly fallback, never the raw error text
const errorText = (error: any, fallback: string) => {
  const data = error?.response?.data
  const firstFieldError = data?.errors ? Object.values(data.errors).flat()[0] : null

  return (firstFieldError as string) || (error?.response?.status < 500 && data?.message) || fallback
}

// 403/404: someone else answered or removed it meanwhile, so the list is out of date
const isStale = (error: any) => [403, 404].includes(error?.response?.status)

const fetchFeedback = async () => {
  isRefreshing.value = true
  try {
    const { data } = await axiosIns.get('/api/feedback')

    items.value = data.feedback ?? []
    isReviewer.value = !!data.is_reviewer
    loadError.value = false
  }
  catch {
    loadError.value = true
  }
  finally {
    isRefreshing.value = false
    hasLoaded.value = true
  }
}

/* ---------- Filters ---------- */
const statusFilter = ref<'all' | Status>('all')
const search = ref('')

const counts = computed(() => ({
  all: items.value.length,
  new: items.value.filter(i => i.status === 'new').length,
  in_review: items.value.filter(i => i.status === 'in_review').length,
  resolved: items.value.filter(i => i.status === 'resolved').length,
}))

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()

  return items.value.filter(i =>
    (statusFilter.value === 'all' || i.status === statusFilter.value)
    && (!term || [i.subject, i.message, i.remarks, i.sender?.name, i.sender?.facility]
      .some(text => text?.toLowerCase().includes(term))))
})

const formatDate = (iso: string | null) => (iso ? dayjs(iso).format('MMM D, YYYY · h:mm A') : '')
const fromNow = (iso: string | null) => (iso ? dayjs(iso).fromNow() : '')

/* ---------- Send: the shared form from the floating Feedback tab ---------- */
const openSend = () => window.dispatchEvent(new Event('open-feedback'))

const onSent = () => {
  statusFilter.value = 'all'
  fetchFeedback()
}

const maxLength = (max: number) => (v: string) => (v ?? '').length <= max || `At most ${max} characters`

/* ---------- Respond (reviewers) ---------- */
const responding = ref<FeedbackItem | null>(null)
const isSaving = ref(false)
const response = reactive<{ status: Status; remarks: string }>({ status: 'new', remarks: '' })

const openRespond = (item: FeedbackItem) => {
  responding.value = item
  Object.assign(response, { status: item.status === 'new' ? 'in_review' : item.status, remarks: item.remarks ?? '' })
}

const isRespondOpen = computed({
  get: () => !!responding.value,
  set: open => {
    if (!open)
      responding.value = null
  },
})

const saveResponse = async () => {
  if (!responding.value || response.remarks.length > REMARKS_MAX)
    return

  isSaving.value = true
  try {
    const { data } = await axiosIns.patch(`/api/feedback/${responding.value.id}`, response)

    items.value = items.value.map(i => (i.id === data.feedback.id ? { ...data.feedback, sender: i.sender } : i))
    responding.value = null
    window.dispatchEvent(new Event('feedback-changed')) // menu badge
    notify('Response saved. The sender was notified.')
  }
  catch (error: any) {
    notify(isStale(error) ? 'This feedback was removed meanwhile. The list is refreshed.' : errorText(error, 'The response could not be saved.'), 'error')
    if (isStale(error)) {
      responding.value = null
      fetchFeedback()
    }
  }
  finally {
    isSaving.value = false
  }
}

/* ---------- Withdraw / remove ---------- */
const removing = ref<FeedbackItem | null>(null)
const isRemoving = ref(false)

const isRemoveOpen = computed({
  get: () => !!removing.value,
  set: open => {
    if (!open)
      removing.value = null
  },
})

const canRemove = (item: FeedbackItem) => isReviewer.value || (item.is_mine && item.status === 'new')

const confirmRemove = async () => {
  if (!removing.value)
    return

  isRemoving.value = true
  try {
    await axiosIns.delete(`/api/feedback/${removing.value.id}`)
    items.value = items.value.filter(i => i.id !== removing.value!.id)
    window.dispatchEvent(new Event('feedback-changed')) // menu badge
    notify(removing.value.is_mine ? 'Feedback withdrawn.' : 'Feedback removed.')
    removing.value = null
  }
  catch (error: any) {
    notify(isStale(error) ? 'This feedback changed meanwhile (it was reviewed or removed). The list is refreshed.' : errorText(error, 'It could not be removed.'), 'error')
    if (isStale(error)) {
      removing.value = null
      fetchFeedback()
    }
  }
  finally {
    isRemoving.value = false
  }
}

// A reply arrives as a "feedback" notification: refresh so it shows here at once.
// The event carries only the newest notification, so any notification triggers it
// (one small request), or a reply that arrived with another would be missed.
const onNotification = () => {
  fetchFeedback()
}

// Back to this tab after a while (other admins may have answered): refresh
const onVisible = () => {
  if (document.visibilityState === 'visible')
    fetchFeedback()
}

onMounted(() => {
  fetchFeedback()
  window.addEventListener('teleconsult-notification', onNotification)
  window.addEventListener('feedback-sent', onSent)
  document.addEventListener('visibilitychange', onVisible)
})

onUnmounted(() => {
  window.removeEventListener('teleconsult-notification', onNotification)
  window.removeEventListener('feedback-sent', onSent)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <div class="feedback">
    <!-- Header -->
    <VCard class="mb-6">
      <VCardItem>
        <template #prepend>
          <VAvatar
            color="primary"
            variant="tonal"
            rounded
            size="44"
          >
            <VIcon
              icon="tabler-message-dots"
              size="26"
            />
          </VAvatar>
        </template>

        <VCardTitle class="text-wrap">
          Feedback
        </VCardTitle>
        <VCardSubtitle class="text-wrap">
          {{ isReviewer
            ? 'Problems, suggestions and questions from Telemed users. Set a status and reply; the sender is notified.'
            : 'Tell us about a problem, suggest an improvement or ask a question. You\'ll be notified when we reply.' }}
        </VCardSubtitle>

        <template #append>
          <VBtn
            prepend-icon="tabler-send"
            :size="xs ? 'small' : 'default'"
            @click="openSend"
          >
            Send<span class="d-none d-sm-inline">&nbsp;feedback</span>
          </VBtn>
        </template>
      </VCardItem>
    </VCard>

    <!-- Filters -->
    <div class="feedback-filters mb-4">
      <VChipGroup
        v-model="statusFilter"
        mandatory
        selected-class="text-primary"
        aria-label="Filter by status"
      >
        <VChip
          value="all"
          variant="outlined"
          filter
        >
          All · {{ counts.all }}
        </VChip>
        <VChip
          v-for="(meta, key) in STATUS"
          :key="key"
          :value="key"
          variant="outlined"
          filter
        >
          {{ meta.label }} · {{ counts[key] }}
        </VChip>
      </VChipGroup>

      <div class="feedback-filters__right">
        <AppTextField
          v-if="isReviewer"
          v-model="search"
          placeholder="Search feedback"
          prepend-inner-icon="tabler-search"
          density="compact"
          clearable
          class="feedback-filters__search"
        />
        <VBtn
          icon="tabler-refresh"
          variant="text"
          :loading="isRefreshing"
          aria-label="Refresh"
          @click="fetchFeedback"
        />
      </div>
    </div>

    <VAlert
      v-if="loadError"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-4"
    >
      Couldn't load feedback.
      <template #append>
        <VBtn
          size="small"
          variant="text"
          :loading="isRefreshing"
          @click="fetchFeedback"
        >
          Retry
        </VBtn>
      </template>
    </VAlert>

    <VSkeletonLoader
      v-if="!hasLoaded"
      type="card@2"
    />

    <!-- Empty states -->
    <VCard
      v-else-if="!filtered.length"
      class="text-center pa-8"
      variant="outlined"
    >
      <VIcon
        icon="tabler-message-off"
        size="40"
        class="text-disabled mb-2"
      />
      <p class="text-body-1 mb-1">
        {{ items.length ? 'No feedback matches this filter.' : (isReviewer ? 'No feedback yet.' : 'You haven\'t sent any feedback yet.') }}
      </p>
      <VBtn
        v-if="!items.length"
        variant="tonal"
        class="mt-3"
        prepend-icon="tabler-send"
        @click="openSend"
      >
        Send feedback
      </VBtn>
    </VCard>

    <!-- List -->
    <div
      v-else
      class="feedback-list"
    >
      <VCard
        v-for="item in filtered"
        :key="item.id"
        class="feedback-item"
        :style="{ '--status-c': `var(--v-theme-${STATUS[item.status].color})` }"
      >
        <VCardText>
          <div class="d-flex flex-wrap align-center gap-2 mb-1">
            <h3 class="text-h6 feedback-item__subject">
              {{ item.subject }}
            </h3>
            <VChip
              size="small"
              :color="STATUS[item.status].color"
              variant="tonal"
              :prepend-icon="STATUS[item.status].icon"
            >
              {{ STATUS[item.status].label }}
            </VChip>
            <VChip
              v-if="isReviewer && item.is_mine"
              size="small"
              variant="outlined"
            >
              Yours
            </VChip>
          </div>

          <p class="text-body-2 text-medium-emphasis mb-3">
            <span v-if="item.sender">
              {{ item.sender.name }}<template v-if="item.sender.facility"> · {{ item.sender.facility }}</template> ·
            </span>
            <span :title="formatDate(item.created_at)">{{ fromNow(item.created_at) }}</span>
          </p>

          <p class="feedback-item__message text-body-1 mb-0">
            {{ item.message }}
          </p>

          <p
            v-if="item.sender && (item.sender.contact || item.sender.email)"
            class="text-body-2 text-medium-emphasis mt-3 mb-0"
          >
            <VIcon
              icon="tabler-address-book"
              size="16"
              class="me-1"
            />
            {{ [item.sender.contact, item.sender.email].filter(Boolean).join(' · ') }}
          </p>

          <!-- Reply -->
          <div
            v-if="item.remarks"
            class="feedback-item__reply mt-4"
          >
            <p class="text-caption text-medium-emphasis mb-1">
              <VIcon
                icon="tabler-message-reply"
                size="14"
                class="me-1"
              />
              Reply from the Telemed team · {{ fromNow(item.updated_at) }}
            </p>
            <p class="text-body-2 mb-0">
              {{ item.remarks }}
            </p>
          </div>
        </VCardText>

        <VCardActions
          v-if="isReviewer || canRemove(item)"
          class="justify-end pt-0"
        >
          <VBtn
            v-if="canRemove(item)"
            variant="text"
            color="secondary"
            size="small"
            @click="removing = item"
          >
            {{ item.is_mine && !isReviewer ? 'Withdraw' : 'Remove' }}
          </VBtn>
          <VBtn
            v-if="isReviewer"
            variant="tonal"
            size="small"
            prepend-icon="tabler-message-reply"
            @click="openRespond(item)"
          >
            {{ item.remarks || item.status !== 'new' ? 'Update response' : 'Respond' }}
          </VBtn>
        </VCardActions>
      </VCard>
    </div>

    <!-- Respond dialog (reviewers) -->
    <VDialog
      v-model="isRespondOpen"
      max-width="560"
      :fullscreen="xs"
    >
      <DialogCloseBtn @click="isRespondOpen = false" />
      <VCard v-if="responding">
        <VCardTitle class="pt-5 px-6 text-wrap">
          Respond: {{ responding.subject }}
        </VCardTitle>
        <VCardText>
          <p
            id="respond-status-label"
            class="text-body-2 text-high-emphasis mb-2"
          >
            Status
          </p>
          <!-- Three equal tiles across the dialog: icon over label, so nothing overlaps on any width -->
          <div
            class="respond-status mb-5"
            role="radiogroup"
            aria-labelledby="respond-status-label"
          >
            <button
              v-for="(meta, key) in STATUS"
              :key="key"
              type="button"
              role="radio"
              class="respond-status__option"
              :class="{ 'respond-status__option--active': response.status === key }"
              :style="{ '--status-c': `var(--v-theme-${meta.color})` }"
              :aria-checked="response.status === key"
              @click="response.status = key"
            >
              <VIcon
                :icon="meta.icon"
                size="22"
              />
              <span>{{ meta.label }}</span>
            </button>
          </div>

          <AppTextarea
            v-model="response.remarks"
            label="Reply to the sender"
            placeholder="e.g. Fixed in today's update. Please reload Telemed."
            :counter="REMARKS_MAX"
            :rules="[maxLength(REMARKS_MAX)]"
            rows="3"
            auto-grow
          />
          <p class="text-caption text-medium-emphasis mt-2 mb-0">
            The sender gets a notification with your reply.
          </p>

          <div class="d-flex justify-end gap-3 mt-6">
            <VBtn
              variant="tonal"
              color="secondary"
              @click="isRespondOpen = false"
            >
              Cancel
            </VBtn>
            <VBtn
              :loading="isSaving"
              :disabled="response.remarks.length > REMARKS_MAX"
              @click="saveResponse"
            >
              Save
            </VBtn>
          </div>
        </VCardText>
      </VCard>
    </VDialog>

    <!-- Withdraw / remove confirmation -->
    <VDialog
      v-model="isRemoveOpen"
      max-width="420"
    >
      <VCard v-if="removing">
        <VCardTitle class="pt-5 px-6">
          {{ removing.is_mine && !isReviewer ? 'Withdraw this feedback?' : 'Remove this feedback?' }}
        </VCardTitle>
        <VCardText>
          "{{ removing.subject }}" will no longer be shown{{ removing.is_mine ? '' : ' to anyone' }}.
          <div class="d-flex justify-end gap-3 mt-6">
            <VBtn
              variant="tonal"
              color="secondary"
              @click="isRemoveOpen = false"
            >
              Cancel
            </VBtn>
            <VBtn
              color="error"
              :loading="isRemoving"
              @click="confirmRemove"
            >
              {{ removing.is_mine && !isReviewer ? 'Withdraw' : 'Remove' }}
            </VBtn>
          </div>
        </VCardText>
      </VCard>
    </VDialog>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="bottom end"
      :timeout="4000"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>

<style lang="scss" scoped>
/* Respond dialog: status tiles */
.respond-status {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(3, minmax(0, 1fr));

  &__option {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-radius: 10px;
    background: transparent;
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
    cursor: pointer;
    font-size: 0.875rem;
    font-weight: 500;
    gap: 0.25rem;
    min-block-size: 68px;
    padding-block: 0.625rem;
    padding-inline: 0.375rem;
    text-align: center;
    transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

    &:hover {
      border-color: rgba(var(--status-c), 0.6);
    }

    &:focus-visible {
      outline: 2px solid rgb(var(--status-c));
      outline-offset: 2px;
    }

    // Selected: the status colour on the border, icon and a light tint; the label
    // stays in text colour so it is readable for every status in both themes
    &--active {
      border-color: rgb(var(--status-c));
      background: rgba(var(--status-c), 0.12);
      box-shadow: inset 0 0 0 1px rgb(var(--status-c));
      color: rgba(var(--v-theme-on-surface), var(--v-high-emphasis-opacity));

      .v-icon {
        color: rgb(var(--status-c));
      }
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .respond-status__option {
    transition: none;
  }
}

.feedback-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;

  &__right {
    display: flex;
    flex: 0 1 320px;
    align-items: center;
    gap: 0.25rem;
  }

  &__search {
    flex: 1 1 auto;
  }
}

.feedback-list {
  display: grid;
  gap: 1rem;
}

// A status-coloured edge, so the state reads at a glance down a long list
.feedback-item {
  border-inline-start: 4px solid rgb(var(--status-c));

  &__subject {
    overflow-wrap: anywhere;
  }

  &__message {
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  &__reply {
    border-radius: 8px;
    background: rgba(var(--v-theme-primary), 0.06);
    border-inline-start: 3px solid rgb(var(--v-theme-accent));
    padding-block: 0.75rem;
    padding-inline: 1rem;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
}
</style>

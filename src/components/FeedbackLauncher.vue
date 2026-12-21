<script setup lang="ts">
import { useDisplay } from 'vuetify'
import { useStore } from 'vuex'
import { axiosIns } from '@/plugins/axios'

/**
 * Feedback from any page: a slim tab on the right edge opens a short form, so a user
 * who hits a problem can report it right there. The page they were on goes along
 * with it. The full history (and admin review) is on /feedback, in the profile menu.
 *
 * Placement: right edge, a little below the middle. Top right is taken by the
 * notification toasts and bottom right by scroll-to-top, and phone thumbs reach the
 * edge easily. Hidden when signed out and during a video call, whose controls sit
 * at the bottom.
 *
 * Other code opens the same form with window.dispatchEvent(new Event('open-feedback')).
 * After sending it fires 'feedback-sent', so an open /feedback page refreshes.
 */

type Kind = 'Problem' | 'Suggestion' | 'Question'

const KINDS: { value: Kind; icon: string; hint: string }[] = [
  { value: 'Problem', icon: 'tabler-bug', hint: 'Something is broken or not working as expected' },
  { value: 'Suggestion', icon: 'tabler-bulb', hint: 'An idea to make Telemed better' },
  { value: 'Question', icon: 'tabler-help-circle', hint: 'Something you are not sure how to do' },
]

const SUBJECT_MAX = 200 // leaves room for the "Problem: " prefix in the 255 column
const MESSAGE_MAX = 4500 // leaves room for the page details under the 5000 limit

const store = useStore()
const route = useRoute()
const router = useRouter()
const { xs } = useDisplay()

const isSignedIn = computed(() => !!store.getters['auth/user']?.id)
const isInCall = computed(() => String(route.name ?? '').endsWith('.consultation'))
const isVisible = computed(() => isSignedIn.value && !isInCall.value)

const isOpen = ref(false)
const isSending = ref(false)
const sent = ref(false)
const errorText = ref('')
const form = ref()

const draft = reactive({ kind: 'Problem' as Kind, subject: '', message: '', includePage: true })

// The page as it was when the form opened, not wherever the user goes next
const page = ref({ title: '', path: '' })

const pageDetails = computed(() => {
  const screen = `${window.innerWidth}×${window.innerHeight}`
  const app = (window as any).Capacitor?.isNativePlatform?.() ? 'Android app' : 'Browser'

  // Capped, so a long address or user agent can't push the message past the limit
  return [
    `Page: ${page.value.title || 'Telemed'} (${page.value.path.slice(0, 300)})`,
    `${app}: ${navigator.userAgent.slice(0, 250)}`,
    `Screen: ${screen}`,
  ].join('\n')
})

const required = (v: string) => !!v?.trim() || 'Required'
const maxLength = (max: number) => (v: string) => (v ?? '').length <= max || `At most ${max} characters`

const open = () => {
  if (!isSignedIn.value)
    return
  page.value = { title: document.title.replace(/^\(\d+\+?\)\s*/, ''), path: route.fullPath }
  sent.value = false
  errorText.value = ''
  isOpen.value = true
}

const reset = () => {
  Object.assign(draft, { kind: 'Problem', subject: '', message: '', includePage: true })
  form.value?.resetValidation()
}

const send = async () => {
  if (isSending.value) // Enter pressed again while sending
    return

  const { valid } = await form.value.validate()
  if (!valid)
    return

  isSending.value = true
  errorText.value = ''
  try {
    const message = draft.includePage
      ? `${draft.message.trim()}\n\n---\n${pageDetails.value}`
      : draft.message.trim()

    await axiosIns.post('/api/feedback', { subject: `${draft.kind}: ${draft.subject.trim()}`, message })
    sent.value = true
    reset()
    window.dispatchEvent(new Event('feedback-sent'))
  }
  catch (error: any) {
    const data = error?.response?.data
    const fieldError = data?.errors ? Object.values(data.errors).flat()[0] as string : ''

    errorText.value = error?.response?.status === 429
      ? 'You\'ve sent several in a row. Please wait a minute and try again.'
      : fieldError || (error?.response?.status < 500 && data?.message) || 'Your feedback could not be sent. Check your connection and try again.'
  }
  finally {
    isSending.value = false
  }
}

const viewMine = () => {
  isOpen.value = false
  router.push('/feedback')
}

// Signing out while the form is open: close it, and drop the draft
watch(isSignedIn, signedIn => {
  if (!signedIn) {
    isOpen.value = false
    reset()
  }
})

onMounted(() => window.addEventListener('open-feedback', open))
onUnmounted(() => window.removeEventListener('open-feedback', open))
</script>

<template>
  <Transition name="feedback-tab">
    <button
      v-if="isVisible && !isOpen"
      type="button"
      class="feedback-tab d-print-none"
      aria-label="Send feedback"
      title="Send feedback about this page"
      @click="open"
    >
      <VIcon
        icon="tabler-message-report"
        size="20"
        class="feedback-tab__icon"
      />
      <span class="feedback-tab__label">Feedback</span>
    </button>
  </Transition>

  <VDialog
    v-model="isOpen"
    max-width="540"
    :fullscreen="xs"
    scrollable
  >
    <VCard class="feedback-sheet">
      <DialogCloseBtn @click="isOpen = false" />

      <!-- Sent -->
      <VCardText
        v-if="sent"
        class="text-center py-10 px-6"
      >
        <VAvatar
          color="success"
          variant="tonal"
          size="64"
          class="mb-4"
        >
          <VIcon
            icon="tabler-circle-check"
            size="36"
          />
        </VAvatar>
        <h3 class="text-h5 mb-2">
          Thank you!
        </h3>
        <p class="text-body-1 text-medium-emphasis mb-6">
          Your feedback was sent to the Telemed team. You'll get a notification when they reply.
        </p>
        <div class="d-flex flex-wrap justify-center gap-3">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="viewMine"
          >
            View my feedback
          </VBtn>
          <VBtn @click="isOpen = false">
            Done
          </VBtn>
        </div>
      </VCardText>

      <!-- Form -->
      <template v-else>
        <VCardItem class="pb-2">
          <VCardTitle>Send feedback</VCardTitle>
          <VCardSubtitle class="text-wrap">
            Found a problem or have an idea? Tell us. It only takes a minute.
          </VCardSubtitle>
        </VCardItem>

        <VCardText>
          <VForm
            ref="form"
            @submit.prevent="send"
          >
            <p
              id="feedback-kind-label"
              class="text-body-2 text-high-emphasis mb-2"
            >
              What is it about?
            </p>
            <div
              class="feedback-kinds mb-5"
              role="radiogroup"
              aria-labelledby="feedback-kind-label"
            >
              <button
                v-for="kind in KINDS"
                :key="kind.value"
                type="button"
                role="radio"
                class="feedback-kind"
                :class="{ 'feedback-kind--active': draft.kind === kind.value }"
                :aria-checked="draft.kind === kind.value"
                :title="kind.hint"
                @click="draft.kind = kind.value"
              >
                <VIcon
                  :icon="kind.icon"
                  size="22"
                />
                <span>{{ kind.value }}</span>
              </button>
            </div>

            <AppTextField
              v-model="draft.subject"
              label="Subject"
              :placeholder="draft.kind === 'Problem' ? 'e.g. The Start button does nothing' : draft.kind === 'Suggestion' ? 'e.g. Show the patient\'s age in the list' : 'e.g. How do I change a schedule?'"
              :rules="[required, maxLength(SUBJECT_MAX)]"
              :counter="SUBJECT_MAX"
              class="mb-4"
            />
            <AppTextarea
              v-model="draft.message"
              label="Details"
              :placeholder="draft.kind === 'Problem' ? 'What did you do, what happened, and what did you expect?' : 'Tell us more.'"
              :rules="[required, maxLength(MESSAGE_MAX)]"
              rows="4"
              auto-grow
              max-rows="10"
            />

            <!-- Page details help reproduce problems; the user can see and drop them -->
            <div class="feedback-context mt-4">
              <VCheckbox
                v-model="draft.includePage"
                density="compact"
                hide-details
              >
                <template #label>
                  <span class="text-body-2">
                    Include this page: <strong>{{ page.title || 'Telemed' }}</strong>
                  </span>
                </template>
              </VCheckbox>
              <p class="text-caption text-medium-emphasis ms-8 mb-0">
                Adds the page address, browser and screen size, to help find problems.
              </p>
            </div>

            <VAlert
              v-if="errorText"
              type="error"
              variant="tonal"
              density="compact"
              class="mt-4"
            >
              {{ errorText }}
            </VAlert>

            <div class="feedback-actions mt-6">
              <VBtn
                variant="text"
                color="secondary"
                class="feedback-actions__link"
                @click="viewMine"
              >
                My feedback
              </VBtn>
              <VSpacer />
              <VBtn
                variant="tonal"
                color="secondary"
                @click="isOpen = false"
              >
                Cancel
              </VBtn>
              <VBtn
                type="submit"
                :loading="isSending"
                prepend-icon="tabler-send"
              >
                Send
              </VBtn>
            </div>
          </VForm>
        </VCardText>
      </template>
    </VCard>
  </VDialog>
</template>

<style lang="scss" scoped>
/* ---------- Edge tab ---------- */
.feedback-tab {
  position: fixed;
  z-index: 998; // under scroll-to-top (999), toasts and dialogs
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 0;
  border-end-start-radius: 10px;
  border-start-start-radius: 10px;
  background: rgb(var(--v-theme-primary));
  box-shadow: 0 4px 14px rgba(var(--v-shadow-key-umbra-color), 0.22);
  color: rgb(var(--v-theme-on-primary));
  cursor: pointer;
  gap: 0.5rem;
  inset-block-start: 58%;
  inset-inline-end: 0;
  padding-block: 0.875rem;
  padding-inline: 0.5rem;
  transform: translate(4px, -50%);
  transition: transform 0.18s ease, box-shadow 0.18s ease, padding 0.18s ease;

  &:hover,
  &:focus-visible {
    box-shadow: 0 6px 20px rgba(var(--v-shadow-key-umbra-color), 0.3);
    padding-inline-end: 0.75rem;
    transform: translate(0, -50%);
  }

  &:focus-visible {
    outline: 3px solid rgba(var(--v-theme-primary), 0.45);
    outline-offset: 2px;
  }

  // Reads bottom to top, like a tab on the side of a folder
  &__label {
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    transform: rotate(180deg);
    writing-mode: vertical-rl;
  }

  // Phones: icon only, still a 44px touch target, sitting a little lower where the
  // thumb rests, and further from the scrolling content in the middle
  @media (max-width: 599.98px) {
    inset-block-start: 66%;
    min-block-size: 48px;
    min-inline-size: 40px;
    padding-block: 0.75rem;
    padding-inline: 0.5rem 0.375rem;

    &__label {
      display: none;
    }
  }
}

.feedback-tab-enter-active,
.feedback-tab-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.feedback-tab-enter-from,
.feedback-tab-leave-to {
  opacity: 0;
  transform: translate(100%, -50%);
}

/* ---------- Form ---------- */
.feedback-kinds {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.feedback-kind {
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  gap: 0.25rem;
  min-block-size: 72px;
  padding: 0.75rem 0.5rem;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

  &:hover {
    border-color: rgba(var(--v-theme-primary), 0.5);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
  }

  &--active {
    border-color: rgb(var(--v-theme-accent));
    background: rgba(var(--v-theme-primary), 0.08);
    box-shadow: inset 0 0 0 1px rgb(var(--v-theme-accent));
    color: rgb(var(--v-theme-accent));
  }
}

.feedback-context {
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  padding-block: 0.5rem 0.625rem;
  padding-inline: 0.5rem 0.75rem;
}

.feedback-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;

  // Phones: the link takes its own row, so Cancel and Send stay together
  @media (max-width: 399.98px) {
    &__link {
      flex-basis: 100%;
      order: 1;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .feedback-tab,
  .feedback-tab-enter-active,
  .feedback-tab-leave-active,
  .feedback-kind {
    transition: none;
  }
}
</style>

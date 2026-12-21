import { axiosIns } from '@/plugins/axios'

// How many feedback entries are still New, for the reviewers' menu badge.
// One shared count: the layouts read it, the Feedback page and the quick form
// trigger a refresh through window events after they change something.
const newCount = ref(0)
let inFlight: Promise<void> | null = null

export const refreshFeedbackCount = () => {
  inFlight ??= axiosIns.get('/api/feedback/summary')
    .then(({ data }) => {
      newCount.value = Number(data?.new) || 0
    })
    .catch(() => {
      // keep the last count; the next navigation retries
    })
    .finally(() => {
      inFlight = null
    })

  return inFlight
}

// Events that change the count: a new one sent, or one answered or removed
export const FEEDBACK_CHANGE_EVENTS = ['feedback-sent', 'feedback-changed'] as const

export const useFeedbackCount = (isReviewer: Ref<boolean>) => {
  const route = useRoute()

  const refresh = () => {
    if (isReviewer.value)
      refreshFeedbackCount()
    else
      newCount.value = 0
  }

  // On sign-in as a reviewer, on every page change, and after a change elsewhere.
  // No timer: the count only needs to be current when the reviewer looks at the menu.
  watch([isReviewer, () => route.path], refresh, { immediate: true })

  onMounted(() => FEEDBACK_CHANGE_EVENTS.forEach(e => window.addEventListener(e, refresh)))
  onUnmounted(() => FEEDBACK_CHANGE_EVENTS.forEach(e => window.removeEventListener(e, refresh)))

  return { newCount }
}

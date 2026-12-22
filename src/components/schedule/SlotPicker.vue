<script setup lang="ts">
import type { ScheduleSlot } from '@/composables/usePhysicianSchedule'

// Pick one free slot of a physician: a month, a date in it that still has
// openings, then a time. Booking runs about three months ahead.
// v-model is { date, from, to } or null.
interface SlotValue {
  date: string
  from: string
  to: string
}

const props = defineProps<{
  doctorId: number

  // Leave this request out of the per-slot request counts (the physician's own view of it)
  ignorePendingId?: number | null

  // Start on this slot (e.g. picked in the schedule dialog); selected if still free
  initial?: { date: string; from: string } | null

  // The physician picking a time to accept a request at (changes the other-requests note)
  physicianView?: boolean
}>()

const model = defineModel<SlotValue | null>({ default: null })

const loading = ref(false)
const error = ref('')
const dates = ref<string[]>([])
const selectedDate = ref<string | null>(null)
const slots = ref<ScheduleSlot[]>([])
const horizonDays = ref(90)

// Dates with openings, grouped by month ('YYYY-MM')
const months = computed(() => {
  const byMonth = new Map<string, string[]>()
  for (const d of dates.value) {
    const key = d.slice(0, 7)

    byMonth.set(key, [...(byMonth.get(key) ?? []), d])
  }

  return [...byMonth].map(([key, days]) => {
    const [y, m] = key.split('-').map(Number)

    return { key, days, label: new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }
  })
})

const selectedMonth = ref<string | null>(null)
const monthDates = computed(() => months.value.find(m => m.key === selectedMonth.value)?.days ?? [])

// Ignores out-of-date responses when the doctor or date changes again quickly
let req = 0

const load = async (date?: string | null) => {
  const id = ++req

  loading.value = true
  error.value = ''
  try {
    const res = await fetchSlots(props.doctorId, date, props.ignorePendingId)
    if (id !== req)
      return
    dates.value = res.available_dates
    selectedDate.value = res.date
    slots.value = res.slots
    horizonDays.value = res.horizon_days
    selectedMonth.value = res.date ? res.date.slice(0, 7) : (res.available_dates[0]?.slice(0, 7) ?? null)

    // After a refresh (someone else booked), drop a pick that is no longer free
    const picked = model.value
    if (picked && picked.date === res.date && !res.slots.some(s => s.from === picked.from && s.available))
      model.value = null
  }
  catch (e) {
    if (id === req)
      error.value = apiErrorMessage(e, 'Could not load the physician\'s schedule.')
  }
  finally {
    if (id === req)
      loading.value = false
  }
}

watch(() => props.doctorId, async () => {
  model.value = null

  const initial = props.initial

  await load(initial?.date)

  const slot = initial && selectedDate.value === initial.date
    ? slots.value.find(s => s.from === initial.from && s.available)
    : null

  if (slot && initial)
    model.value = { date: initial.date, from: slot.from, to: slot.to }
}, { immediate: true })

const pickDate = (date: string) => {
  if (date === selectedDate.value)
    return
  model.value = null
  load(date)
}

// Switching month jumps to its first open date
const pickMonth = (key: string) => {
  if (key === selectedMonth.value)
    return
  selectedMonth.value = key

  const first = months.value.find(m => m.key === key)?.days[0]
  if (first)
    pickDate(first)
}

const pickSlot = (slot: ScheduleSlot) => {
  if (!slot.available || !selectedDate.value)
    return
  model.value = { date: selectedDate.value, from: slot.from, to: slot.to }
}

const isPicked = (slot: ScheduleSlot) =>
  model.value?.date === selectedDate.value && model.value?.from === slot.from

const freeCount = computed(() => slots.value.filter(s => s.available).length)

const slotTitle = (s: ScheduleSlot) => {
  if (s.reason === 'booked')
    return 'Already booked'
  if (s.reason === 'past')
    return 'Too soon to book'
  if (s.reason === 'unavailable')
    return 'Physician unavailable'
  if (s.requests)
    return `${s.requests} other ${s.requests === 1 ? 'request' : 'requests'} for this time. The physician accepts one; the others are asked to pick another time.`

  return 'Available'
}

// The picked time already has other requests waiting on it
const pickedRequests = computed(() => {
  const picked = model.value

  return picked && picked.date === selectedDate.value
    ? (slots.value.find(s => s.from === picked.from)?.requests ?? 0)
    : 0
})

// Refresh when someone else books or frees a slot (Pusher re-broadcast from App.vue)
const onNotification = () => load(selectedDate.value)

onMounted(() => window.addEventListener('teleconsult-notification', onNotification))
onBeforeUnmount(() => window.removeEventListener('teleconsult-notification', onNotification))

defineExpose({ reload: () => load(selectedDate.value) })
</script>

<template>
  <div class="slot-picker">
    <VAlert
      v-if="error"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ error }}
    </VAlert>

    <div
      v-if="loading && !dates.length"
      class="d-flex align-center gap-2 text-medium-emphasis py-2"
    >
      <VProgressCircular
        indeterminate
        size="18"
        width="2"
      />
      Loading available times…
    </div>

    <VAlert
      v-else-if="!dates.length && !error"
      type="info"
      variant="tonal"
      density="compact"
    >
      This physician has no open teleconsultation slots in the next {{ Math.round(horizonDays / 30) }} months.
    </VAlert>

    <template v-else-if="dates.length">
      <div class="text-body-2 text-medium-emphasis mb-1">
        Month
      </div>
      <div class="d-flex flex-wrap gap-2 mb-3">
        <VChip
          v-for="m in months"
          :key="m.key"
          :color="m.key === selectedMonth ? 'accent' : undefined"
          :variant="m.key === selectedMonth ? 'tonal' : 'outlined'"
          @click="pickMonth(m.key)"
        >
          {{ m.label }}
          <span class="ms-1 text-medium-emphasis">· {{ m.days.length }} {{ m.days.length === 1 ? 'day' : 'days' }}</span>
        </VChip>
      </div>

      <div class="text-body-2 text-medium-emphasis mb-1">
        Date
      </div>
      <VSlideGroup
        :model-value="selectedDate"
        show-arrows
        mandatory
        class="mb-3"
      >
        <VSlideGroupItem
          v-for="d in monthDates"
          :key="d"
          :value="d"
        >
          <VChip
            class="ma-1"
            :color="d === selectedDate ? 'primary' : undefined"
            :variant="d === selectedDate ? 'flat' : 'outlined'"
            @click="pickDate(d)"
          >
            {{ formatDateShort(d) }}
          </VChip>
        </VSlideGroupItem>
      </VSlideGroup>

      <div class="d-flex align-center justify-space-between text-body-2 text-medium-emphasis mb-1">
        <span>Time</span>
        <span v-if="selectedDate">{{ freeCount }} open</span>
      </div>
      <div
        v-if="loading"
        class="py-2"
      >
        <VProgressLinear indeterminate />
      </div>
      <div
        v-else
        class="d-flex flex-wrap gap-2"
      >
        <VChip
          v-for="s in slots"
          :key="s.from"
          :disabled="!s.available"
          :color="isPicked(s) ? 'success' : undefined"
          :variant="isPicked(s) ? 'flat' : 'tonal'"
          :title="slotTitle(s)"
          label
          @click="pickSlot(s)"
        >
          <VIcon
            v-if="isPicked(s)"
            start
            icon="tabler-check"
            size="16"
          />
          {{ formatTime(s.from) }}
          <span
            v-if="s.available && s.requests"
            class="slot-picker__requests"
            :aria-label="`${s.requests} other ${s.requests === 1 ? 'request' : 'requests'}`"
          >
            <VIcon
              icon="tabler-users"
              size="13"
            />{{ s.requests }}
          </span>
        </VChip>
      </div>

      <div
        v-if="model"
        class="text-body-2 mt-3"
      >
        <VIcon
          icon="tabler-calendar-check"
          size="18"
          class="me-1"
          color="success"
        />
        {{ formatDateLong(model.date) }}, {{ formatTime(model.from) }} – {{ formatTime(model.to) }}
      </div>
      <VAlert
        v-if="pickedRequests"
        type="info"
        variant="tonal"
        density="compact"
        icon="tabler-users"
        class="mt-2"
      >
        <template v-if="props.physicianView">
          Accepting at this time also declines the {{ pickedRequests }} other {{ pickedRequests === 1 ? 'request' : 'requests' }} for it, and {{ pickedRequests === 1 ? 'its requester is' : 'their requesters are' }} asked to choose another time.
        </template>
        <template v-else>
          This time already has {{ pickedRequests }} other {{ pickedRequests === 1 ? 'request' : 'requests' }}.
          The physician accepts one; if it isn't yours, you'll be notified to choose another time.
        </template>
      </VAlert>
    </template>
  </div>
</template>

<style scoped>
.slot-picker__requests {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  margin-inline-start: 6px;
  font-size: 0.75rem;
  opacity: 0.75;
}
</style>

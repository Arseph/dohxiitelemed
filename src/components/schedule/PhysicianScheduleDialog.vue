<script setup lang="ts">
import { useDisplay } from 'vuetify'
import type { Physician, PhysicianScheduleView } from '@/composables/usePhysicianSchedule'

// Read-only schedule of one physician: weekly hours, days off and open times.
// Picking a time and pressing Request hands that slot to the request form.

const props = defineProps<{
  physician: Physician | null
}>()

const emit = defineEmits<{
  (e: 'request', slot: { date: string; from: string } | null): void
}>()

const open = defineModel<boolean>({ default: false })

const { xs } = useDisplay()

const data = ref<PhysicianScheduleView | null>(null)
const loading = ref(false)
const error = ref('')
const picked = ref<{ date: string; from: string; to: string } | null>(null)

// Monday first, the way people read a work week
const dayOrder = [1, 2, 3, 4, 5, 6, 0]

const hoursFor = (day: number) => data.value?.availability.filter(b => b.day_of_week === day) ?? []

const hasHours = computed(() => !!data.value?.availability.length)
const canRequest = computed(() => !!props.physician?.next_available && !!props.physician.facility && !!props.physician.category)

// Ignores a response that arrives after the dialog moved on to another physician
let req = 0

const load = async () => {
  if (!props.physician)
    return
  const id = ++req

  loading.value = true
  error.value = ''
  data.value = null
  picked.value = null
  try {
    const res = await fetchPhysicianSchedule(props.physician.id)
    if (id === req)
      data.value = res
  }
  catch (e) {
    if (id === req)
      error.value = apiErrorMessage(e, 'Could not load this physician\'s schedule.')
  }
  finally {
    if (id === req)
      loading.value = false
  }
}

watch(open, isOpen => {
  if (isOpen)
    load()
})

const request = () => {
  emit('request', picked.value ? { date: picked.value.date, from: picked.value.from } : null)
}
</script>

<template>
  <VDialog
    v-model="open"
    max-width="720"
    :fullscreen="xs"
    scrollable
  >
    <DialogCloseBtn @click="open = false" />
    <VCard v-if="physician">
      <VCardItem class="pt-5 px-6">
        <VCardTitle class="text-wrap">
          Dr. {{ physician.name }}
        </VCardTitle>
        <VCardSubtitle class="text-wrap">
          {{ [physician.category?.name, physician.facility?.name].filter(Boolean).join(' · ') }}
        </VCardSubtitle>
      </VCardItem>

      <VCardText class="px-6">
        <VAlert
          v-if="error"
          type="error"
          variant="tonal"
          class="mb-4"
        >
          {{ error }}
        </VAlert>
        <VProgressLinear
          v-if="loading"
          indeterminate
          class="mb-4"
        />

        <template v-if="data">
          <!-- Weekly hours -->
          <div class="text-subtitle-1 font-weight-medium mb-2">
            Weekly hours
          </div>
          <VAlert
            v-if="!hasHours"
            type="info"
            variant="tonal"
            density="compact"
            class="mb-4"
          >
            This physician has not set teleconsultation hours yet.
          </VAlert>
          <div
            v-else
            class="mb-5"
          >
            <template
              v-for="(day, dayIndex) in dayOrder"
              :key="day"
            >
              <VDivider v-if="dayIndex > 0" />
              <VRow
                no-gutters
                class="py-2"
              >
                <VCol
                  cols="4"
                  sm="3"
                  class="font-weight-medium"
                >
                  {{ WEEKDAYS[day] }}
                </VCol>
                <VCol>
                  <span
                    v-if="!hoursFor(day).length"
                    class="text-disabled"
                  >Unavailable</span>
                  <div
                    v-for="(b, i) in hoursFor(day)"
                    :key="i"
                  >
                    {{ formatTime(b.start_time) }} – {{ formatTime(b.end_time) }}
                    <span class="text-medium-emphasis text-body-2 text-no-wrap">· {{ b.slot_minutes }}-min slots</span>
                  </div>
                </VCol>
              </VRow>
            </template>
          </div>

          <!-- Days off -->
          <template v-if="data.days_off.length">
            <div class="text-subtitle-1 font-weight-medium mb-2">
              Unavailable dates
            </div>
            <div class="d-flex flex-wrap gap-2 mb-5">
              <VChip
                v-for="d in data.days_off"
                :key="`${d.date}${d.start_time}`"
                size="small"
                prepend-icon="tabler-calendar-off"
              >
                {{ d.start_time ? `${formatDateShort(d.date)}, ${formatWindow(d)}` : formatDateShort(d.date) }}
              </VChip>
            </div>
          </template>

          <!-- Open times -->
          <template v-if="hasHours">
            <div class="text-subtitle-1 font-weight-medium mb-2">
              Open times
            </div>
            <SlotPicker
              v-model="picked"
              :doctor-id="physician.id"
            />
          </template>
        </template>
      </VCardText>

      <VDivider />
      <VCardActions class="px-6 py-4">
        <span
          v-if="canRequest && !picked"
          class="text-body-2 text-medium-emphasis d-none d-sm-inline"
        >Pick a time to request it</span>
        <VSpacer />
        <VBtn
          color="accent"
          variant="text"
          @click="open = false"
        >
          Close
        </VBtn>
        <VBtn
          color="primary"
          variant="flat"
          prepend-icon="tabler-calendar-plus"
          :disabled="!canRequest"
          @click="request"
        >
          {{ picked ? 'Request this time' : 'Request' }}
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

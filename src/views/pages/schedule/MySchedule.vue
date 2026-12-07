<script setup lang="ts">
import { useStore } from 'vuex'
import ErrorSnackbar from '@/components/snackbars/errors.vue'
import SuccessSnackbar from '@/components/snackbars/success.vue'
import { cStatus } from '@/components/snackbars/cStatus'
import type { Affected, AvailabilityBlock, DayOff, Physician } from '@/composables/usePhysicianSchedule'
import { isPhysician, isScheduleAdmin } from '@/utils/roles'

// A physician's weekly teleconsultation hours and days off. Requesters can only
// book slots inside these hours. Admins can pick any physician to edit.

const store = useStore()
const me = computed(() => store.getters['auth/user'])
const isManager = computed(() => isScheduleAdmin(me.value?.level))

const { isError, errorMessage, isSuccess, successMessage } = cStatus()

const physicians = ref<Physician[]>([])
const targetId = ref<number | null>(null)
const physician = ref<Physician | null>(null)
const slotLengths = ref<number[]>([15, 30, 45, 60])
const blocks = ref<AvailabilityBlock[]>([])
const daysOff = ref<DayOff[]>([])
const loading = ref(false)
const saving = ref(false)
const dirty = ref(false)

// Monday first, the way people read a work week
const dayOrder = [1, 2, 3, 4, 5, 6, 0]

const blocksFor = (day: number) => blocks.value.filter(b => b.day_of_week === day)

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)

  return h * 60 + m
}

const blockError = (b: AvailabilityBlock) => {
  if (!b.start_time || !b.end_time)
    return 'Set both times'
  const len = toMinutes(b.end_time) - toMinutes(b.start_time)
  if (len <= 0)
    return 'End must be after start'
  if (len < b.slot_minutes)
    return `Shorter than one ${b.slot_minutes}-min slot`

  const overlaps = blocksFor(b.day_of_week).some(o => o !== b
    && toMinutes(b.start_time) < toMinutes(o.end_time) && toMinutes(o.start_time) < toMinutes(b.end_time))

  return overlaps ? 'Overlaps other hours' : ''
}

const slotsIn = (b: AvailabilityBlock) =>
  blockError(b) ? 0 : Math.floor((toMinutes(b.end_time) - toMinutes(b.start_time)) / b.slot_minutes)

const weeklySlots = computed(() => blocks.value.reduce((n, b) => n + slotsIn(b), 0))
const hasErrors = computed(() => blocks.value.some(b => !!blockError(b)))

const addBlock = (day: number) => {
  const last = blocksFor(day).at(-1)

  // Continue after the last block: until 17:00, or one hour when it already ends late
  const plusHour = (t: string) => {
    const [h, m] = t.split(':').map(Number)

    return `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${h >= 23 ? '59' : String(m).padStart(2, '0')}`
  }

  blocks.value.push(last
    ? { day_of_week: day, start_time: last.end_time, end_time: last.end_time < '17:00' ? '17:00' : plusHour(last.end_time), slot_minutes: last.slot_minutes }
    : { day_of_week: day, start_time: '08:00', end_time: '12:00', slot_minutes: 30 })
  dirty.value = true
}

const removeBlock = (b: AvailabilityBlock) => {
  blocks.value = blocks.value.filter(x => x !== b)
  dirty.value = true
}

// Copy one day's hours to Monday-Friday
const copyToWeekdays = (day: number) => {
  const source = blocksFor(day)

  blocks.value = [
    ...blocks.value.filter(b => b.day_of_week === day || ![1, 2, 3, 4, 5].includes(b.day_of_week)),
    ...[1, 2, 3, 4, 5].filter(d => d !== day).flatMap(d => source.map(b => ({ ...b, id: undefined, day_of_week: d }))),
  ]
  dirty.value = true
}

const apply = (data: Awaited<ReturnType<typeof fetchMySchedule>>) => {
  physician.value = data.physician
  slotLengths.value = data.slot_lengths
  blocks.value = data.availability.map(b => ({ ...b }))
  daysOff.value = data.days_off
  dirty.value = false
}

// Ignores a response for a physician the admin has already switched away from,
// so Save can never write one physician's hours onto another
let loadReq = 0

const load = async () => {
  const id = ++loadReq

  loading.value = true
  try {
    const res = await fetchMySchedule(targetId.value)
    if (id === loadReq)
      apply(res)
  }
  catch (e) {
    if (id !== loadReq)
      return
    physician.value = null
    blocks.value = []
    daysOff.value = []
    errorMessage.value = apiErrorMessage(e, 'Could not load the schedule.')
    isError.value = true
  }
  finally {
    if (id === loadReq)
      loading.value = false
  }
}

const save = async () => {
  if (hasErrors.value)
    return
  saving.value = true
  try {
    apply(await saveAvailability(blocks.value, targetId.value))
    successMessage.value = 'Weekly hours saved.'
    isSuccess.value = true
  }
  catch (e) {
    errorMessage.value = apiErrorMessage(e, 'Could not save the hours.')
    isError.value = true
  }
  finally {
    saving.value = false
  }
}

// ---- unavailable / emergency ----
const newDayOff = ref<string | null>(null)
const wholeDay = ref(true)
const offFrom = ref('08:00')
const offTo = ref('17:00')
const newReason = ref('')
const addingDayOff = ref(false)

// Shown before saving when consults are already booked in the window
const confirmOpen = ref(false)
const affected = ref<Affected | null>(null)

const windowError = computed(() =>
  !wholeDay.value && (!offFrom.value || !offTo.value || offTo.value <= offFrom.value) ? 'End must be after start' : '')

const dayOffInput = () => ({
  date: newDayOff.value!,
  startTime: wholeDay.value ? null : offFrom.value,
  endTime: wholeDay.value ? null : offTo.value,
  reason: newReason.value.trim() || null,
})

const saveDayOff = async () => {
  const res = await addDayOff(dayOffInput(), targetId.value)
  const a = res.affected

  const parts = [
    a.accepted.length ? `${a.accepted.length} accepted teleconsultation(s) moved back to Pending` : '',
    a.pending.length ? `${a.pending.length} pending request(s) need a new time` : '',
  ].filter(Boolean)

  if (res.day_off)
    daysOff.value = [...daysOff.value, res.day_off].sort((x, y) => (x.date + (x.start_time ?? '')).localeCompare(y.date + (y.start_time ?? '')))
  successMessage.value = parts.length
    ? `Marked unavailable. ${parts.join('; ')}. Accept each at another time or reject it under Home → Pending.`
    : 'Marked unavailable.'
  isSuccess.value = true
  newDayOff.value = null
  newReason.value = ''
  wholeDay.value = true
}

// Check what the window touches first; ask before moving booked consults
const submitDayOff = async () => {
  if (!newDayOff.value || windowError.value)
    return
  addingDayOff.value = true
  try {
    const preview = await addDayOff({ ...dayOffInput(), dryRun: true }, targetId.value)

    if (preview.affected.accepted.length || preview.affected.pending.length) {
      affected.value = preview.affected
      confirmOpen.value = true
    }
    else {
      await saveDayOff()
    }
  }
  catch (e) {
    errorMessage.value = apiErrorMessage(e, 'Could not mark the time unavailable.')
    isError.value = true
  }
  finally {
    addingDayOff.value = false
  }
}

const confirmDayOff = async () => {
  addingDayOff.value = true
  try {
    await saveDayOff()
    confirmOpen.value = false
  }
  catch (e) {
    errorMessage.value = apiErrorMessage(e, 'Could not mark the time unavailable.')
    isError.value = true
  }
  finally {
    addingDayOff.value = false
  }
}

const deleteDayOff = async (d: DayOff) => {
  try {
    await removeDayOff(d.id)
    daysOff.value = daysOff.value.filter(x => x.id !== d.id)
  }
  catch (e) {
    errorMessage.value = apiErrorMessage(e, 'Could not remove the day off.')
    isError.value = true
  }
}

onMounted(async () => {
  if (isManager.value) {
    try {
      physicians.value = await fetchPhysicians({ all: true })
    }
    catch {
      physicians.value = []
    }

    // An admin who is not a physician starts with the first physician (the watch loads it)
    if (!isPhysician(me.value)) {
      targetId.value = physicians.value[0]?.id ?? null

      return
    }
  }
  await load()
})

// Switching physicians (admins); clearing goes back to the admin's own schedule
watch(targetId, () => load())
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-4 mb-6">
      <div>
        <h4 class="text-h4">
          {{ physician && physician.id !== me?.id ? 'Physician Schedule' : 'My Schedule' }}
        </h4>
        <div class="text-body-1 text-medium-emphasis">
          Requests can only be made during these hours.
        </div>
      </div>
      <VAutocomplete
        v-if="isManager"
        v-model="targetId"
        :items="physicians"
        item-title="name"
        item-value="id"
        label="Physician"
        density="compact"
        style="max-inline-size: 320px; min-inline-size: 240px;"
        :clearable="isPhysician(me)"
        placeholder="My schedule"
        hide-details
      >
        <template #item="{ props: itemProps, item }">
          <VListItem
            v-bind="itemProps"
            :subtitle="[item.raw.category?.name, item.raw.facility?.name].filter(Boolean).join(' · ')"
          />
        </template>
      </VAutocomplete>
    </div>

    <VAlert
      v-if="!loading && !physician"
      type="info"
      variant="tonal"
    >
      No physician selected.
    </VAlert>

    <VRow v-else>
      <!-- Weekly hours -->
      <VCol
        cols="12"
        lg="8"
      >
        <VCard :loading="loading">
          <VCardItem>
            <VCardTitle>Weekly hours</VCardTitle>
            <VCardSubtitle class="text-wrap">
              {{ physician?.name }}<template v-if="physician?.category">
                · {{ physician.category.name }}
              </template>
            </VCardSubtitle>
            <template #append>
              <VChip
                color="accent"
                variant="tonal"
                size="small"
              >
                {{ weeklySlots }} slots / week
              </VChip>
            </template>
          </VCardItem>

          <VDivider />

          <template
            v-for="(day, dayIndex) in dayOrder"
            :key="day"
          >
            <VDivider v-if="dayIndex > 0" />
            <div class="px-4 py-3">
              <div class="d-flex align-center justify-space-between flex-wrap gap-2">
                <div class="d-flex align-center gap-2">
                  <span class="font-weight-medium">{{ WEEKDAYS[day] }}</span>
                  <VChip
                    v-if="!blocksFor(day).length"
                    size="x-small"
                    variant="tonal"
                  >
                    Unavailable
                  </VChip>
                </div>
                <div class="d-flex gap-1">
                  <VBtn
                    v-if="blocksFor(day).length && day >= 1 && day <= 5"
                    size="small"
                    color="accent"
                    variant="text"
                    prepend-icon="tabler-copy"
                    @click="copyToWeekdays(day)"
                  >
                    Copy to Mon–Fri
                  </VBtn>
                  <VBtn
                    size="small"
                    color="accent"
                    variant="tonal"
                    prepend-icon="tabler-plus"
                    @click="addBlock(day)"
                  >
                    Add hours
                  </VBtn>
                </div>
              </div>

              <VRow
                v-for="(b, i) in blocksFor(day)"
                :key="`${day}-${i}`"
                class="mt-1"
                dense
              >
                <VCol
                  cols="6"
                  sm="3"
                >
                  <AppTextField
                    v-model="b.start_time"
                    type="time"
                    label="From"
                    @update:model-value="dirty = true"
                  />
                </VCol>
                <VCol
                  cols="6"
                  sm="3"
                >
                  <AppTextField
                    v-model="b.end_time"
                    type="time"
                    label="To"
                    @update:model-value="dirty = true"
                  />
                </VCol>
                <VCol
                  cols="6"
                  sm="3"
                >
                  <AppSelect
                    v-model="b.slot_minutes"
                    :items="slotLengths.map(n => ({ title: `${n} min`, value: n }))"
                    label="Each slot"
                    @update:model-value="dirty = true"
                  />
                </VCol>
                <VCol
                  cols="6"
                  sm="3"
                  class="d-flex align-end justify-space-between gap-2 pb-2"
                >
                  <span
                    v-if="blockError(b)"
                    class="text-error text-body-2"
                  >{{ blockError(b) }}</span>
                  <span
                    v-else
                    class="text-medium-emphasis text-body-2"
                  >{{ slotsIn(b) }} slots</span>
                  <IconBtn
                    aria-label="Remove hours"
                    @click="removeBlock(b)"
                  >
                    <VIcon icon="tabler-trash" />
                  </IconBtn>
                </VCol>
              </VRow>
            </div>
          </template>

          <VDivider />
          <VCardActions class="px-4 py-3">
            <span
              v-if="dirty"
              class="text-body-2 text-warning"
            >Unsaved changes</span>
            <VSpacer />
            <VBtn
              color="accent"
              variant="text"
              :disabled="!dirty || saving"
              @click="load"
            >
              Discard
            </VBtn>
            <VBtn
              color="primary"
              variant="flat"
              :loading="saving"
              :disabled="!dirty || hasErrors"
              @click="save"
            >
              Save hours
            </VBtn>
          </VCardActions>
        </VCard>
      </VCol>

      <!-- Unavailable / emergency -->
      <VCol
        cols="12"
        lg="4"
      >
        <VCard>
          <VCardItem>
            <VCardTitle>Unavailable / emergency</VCardTitle>
            <VCardSubtitle class="text-wrap">
              Leave, holidays or an emergency, for a whole day or part of it.
            </VCardSubtitle>
          </VCardItem>
          <VCardText>
            <AppDateTimePicker
              v-model="newDayOff"
              label="Date"
              placeholder="Select date"
              :config="{ minDate: 'today', dateFormat: 'Y-m-d' }"
              class="mb-2"
            />
            <VSwitch
              v-model="wholeDay"
              label="Whole day"
              hide-details
              density="compact"
              class="mb-2"
            />
            <div
              v-if="!wholeDay"
              class="d-flex gap-3 mb-1"
            >
              <AppTextField
                v-model="offFrom"
                type="time"
                label="From"
              />
              <AppTextField
                v-model="offTo"
                type="time"
                label="To"
              />
            </div>
            <div
              v-if="windowError"
              class="text-error text-body-2 mb-2"
            >
              {{ windowError }}
            </div>
            <AppTextField
              v-model="newReason"
              maxlength="230"
              counter="230"
              label="Reason (optional)"
              placeholder="e.g. Emergency, Leave"
              class="mb-3 mt-2"
            />
            <VBtn
              block
              variant="tonal"
              color="error"
              prepend-icon="tabler-calendar-off"
              :disabled="!newDayOff || !!windowError"
              :loading="addingDayOff"
              @click="submitDayOff"
            >
              Mark unavailable
            </VBtn>
          </VCardText>
          <VDivider />
          <VList
            v-if="daysOff.length"
            density="compact"
          >
            <VListItem
              v-for="d in daysOff"
              :key="d.id"
              :title="formatDateLong(String(d.date).slice(0, 10))"
              :subtitle="[formatWindow(d), d.reason].filter(Boolean).join(' · ')"
              prepend-icon="tabler-calendar-off"
            >
              <template #append>
                <IconBtn
                  aria-label="Remove"
                  @click="deleteDayOff(d)"
                >
                  <VIcon icon="tabler-x" />
                </IconBtn>
              </template>
            </VListItem>
          </VList>
          <VCardText
            v-else
            class="text-medium-emphasis"
          >
            No upcoming days off.
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VDialog
      v-model="confirmOpen"
      max-width="560"
      scrollable
    >
      <VCard title="Consultations are booked in this time">
        <VCardText>
          <p class="mb-4">
            Nothing is cancelled. Each consultation below goes to <strong>Home → Pending</strong>,
            where you accept it at another time or reject it with a reason. The requesters are notified.
          </p>
          <template v-if="affected?.accepted.length">
            <div class="text-subtitle-2 mb-1">
              Accepted teleconsultations (back to Pending)
            </div>
            <VList
              density="compact"
              class="mb-3"
            >
              <VListItem
                v-for="a in affected.accepted"
                :key="`a${a.id}`"
                :title="a.patient || a.title"
                :subtitle="`${formatTime(a.from)} – ${formatTime(a.to)} · ${a.title}`"
                prepend-icon="tabler-video"
              />
            </VList>
          </template>
          <template v-if="affected?.pending.length">
            <div class="text-subtitle-2 mb-1">
              Pending requests (need a new time)
            </div>
            <VList density="compact">
              <VListItem
                v-for="p in affected.pending"
                :key="`p${p.id}`"
                :title="p.patient || p.title"
                :subtitle="`${formatTime(p.from)} – ${formatTime(p.to)} · ${p.title}`"
                prepend-icon="tabler-clock"
              />
            </VList>
          </template>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn
            color="accent"
            variant="text"
            @click="confirmOpen = false"
          >
            Cancel
          </VBtn>
          <VBtn
            color="error"
            variant="flat"
            :loading="addingDayOff"
            @click="confirmDayOff"
          >
            Mark unavailable
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <ErrorSnackbar
      :message="errorMessage"
      :visible="isError"
      @update:visible="isError = $event"
    />
    <SuccessSnackbar
      :message="successMessage"
      :visible="isSuccess"
      @update:visible="isSuccess = $event"
    />
  </div>
</template>

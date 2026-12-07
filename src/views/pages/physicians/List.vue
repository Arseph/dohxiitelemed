<script setup lang="ts">
import { useDisplay } from 'vuetify'
import type { Physician } from '@/composables/usePhysicianSchedule'
import { axiosIns } from '@/plugins/axios'
import { RHU_CATEGORY } from '@/utils/roles'

// Receiving physicians and their next open teleconsultation slot. Request a
// teleconsultation straight from a physician's card.

const { xs } = useDisplay()

const physicians = ref<Physician[]>([])
const loading = ref(false)
const error = ref('')

const facilityId = ref<number | null>(null)
const categoryId = ref<number | null>(null)
const search = ref('')
const showAll = ref(false)

// Facilities, categories and patients for the filters and the request form
const facilities = ref<{ id: number; facilityname: string }[]>([])
const docCat = ref<{ id: number; category_name: string }[]>([])
const patients = ref<{ id: number; name: string }[]>([])

const categories = computed(() => docCat.value.filter(c => c.category_name !== RHU_CATEGORY))

const loadOptions = async () => {
  try {
    const { data } = await axiosIns.get('/api/teleconsultation')

    facilities.value = data.facilities ?? []
    docCat.value = data.telecat ?? []
    patients.value = (data.patients ?? []).map((pat: any) => ({
      id: pat.id,
      name: `${pat.pat_fname} ${pat.pat_mname ?? ''} ${pat.pat_lname}`.replace(/\s+/g, ' ').trim(),
    }))
  }
  catch {
    // Filters stay empty; the list itself still loads
  }
}

// YYYY-MM-DD in local time, refreshed with every load so a page left open overnight stays right
const today = ref(new Date().toLocaleDateString('en-CA'))

let req = 0

const load = async () => {
  const id = ++req

  today.value = new Date().toLocaleDateString('en-CA')
  loading.value = true
  error.value = ''
  try {
    const list = await fetchPhysicians({ facility_id: facilityId.value, cat_id: categoryId.value, all: showAll.value })
    if (id === req)
      physicians.value = list
  }
  catch (e) {
    if (id === req)
      error.value = apiErrorMessage(e, 'Could not load physicians.')
  }
  finally {
    if (id === req)
      loading.value = false
  }
}

watch([facilityId, categoryId, showAll], load)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q)
    return physicians.value

  return physicians.value.filter(p =>
    [p.name, p.category?.name, p.facility?.name].some(v => v?.toLowerCase().includes(q)))
})

const availableToday = computed(() => physicians.value.filter(p => p.next_available?.date === today.value).length)

const nextLabel = (p: Physician) => {
  const n = p.next_available
  if (!n)
    return 'No openings in the next 3 months'
  const day = n.date === today.value ? 'Today' : formatDateShort(n.date)

  return `${day}, ${formatTime(n.from)}`
}

const initials = (name: string) =>
  name.split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase()

// ---- request dialog ----
const requestFor = ref<Physician | null>(null)

// A time picked in the schedule dialog, handed to the request form
const requestSlot = ref<{ date: string; from: string } | null>(null)

const isRequestOpen = computed({
  get: () => !!requestFor.value,
  set: v => {
    if (!v)
      requestFor.value = null
  },
})

const openRequest = (p: Physician, slot: { date: string; from: string } | null = null) => {
  if (p.next_available && p.facility && p.category) {
    requestSlot.value = slot
    requestFor.value = p
  }
}

// ---- schedule dialog ----
const scheduleFor = ref<Physician | null>(null)
const isScheduleOpen = ref(false)

const openSchedule = (p: Physician) => {
  scheduleFor.value = p
  isScheduleOpen.value = true
}

const requestFromSchedule = (slot: { date: string; from: string } | null) => {
  isScheduleOpen.value = false
  if (scheduleFor.value)
    openRequest(scheduleFor.value, slot)
}

const onRequestCreated = () => {
  requestFor.value = null
  load()
}

// Someone booked or freed a slot: next-available times may have moved
const onNotification = () => load()

onMounted(() => {
  load()
  loadOptions()
  window.addEventListener('teleconsult-notification', onNotification)
})
onBeforeUnmount(() => window.removeEventListener('teleconsult-notification', onNotification))
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-4 mb-6">
      <div>
        <h4 class="text-h4">
          Available Physicians
        </h4>
        <div class="text-body-1 text-medium-emphasis">
          Physicians with open teleconsultation slots, soonest first.
        </div>
      </div>
      <VChip
        v-if="!loading && !showAll"
        color="success"
        variant="tonal"
        prepend-icon="tabler-circle-check"
      >
        {{ availableToday }} available today
      </VChip>
    </div>

    <VCard class="mb-6">
      <VCardText>
        <VRow>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppAutocomplete
              v-model="facilityId"
              :items="facilities"
              item-title="facilityname"
              item-value="id"
              label="Facility"
              placeholder="All facilities"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppAutocomplete
              v-model="categoryId"
              :items="categories"
              item-title="category_name"
              item-value="id"
              label="Specialty"
              placeholder="All specialties"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="4"
          >
            <AppTextField
              v-model="search"
              label="Search"
              placeholder="Name, specialty or facility"
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="2"
            class="d-flex align-end"
          >
            <VSwitch
              v-model="showAll"
              label="Show all"
              hide-details
              density="compact"
            />
          </VCol>
        </VRow>
      </VCardText>
    </VCard>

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

    <VCard
      v-if="!loading && !error && !filtered.length"
      class="text-center pa-8"
    >
      <VIcon
        icon="tabler-calendar-off"
        size="40"
        class="mb-2 text-medium-emphasis"
      />
      <div class="text-h6">
        No available physicians
      </div>
      <div class="text-body-2 text-medium-emphasis">
        {{ showAll ? 'No physicians match these filters.' : 'No physician matching these filters has open slots in the next 3 months.' }}
      </div>
    </VCard>

    <VRow>
      <VCol
        v-for="p in filtered"
        :key="p.id"
        cols="12"
        sm="6"
        lg="4"
      >
        <VCard class="h-100 d-flex flex-column">
          <VCardItem>
            <template #prepend>
              <VAvatar
                color="accent"
                variant="tonal"
                size="44"
              >
                {{ initials(p.name) }}
              </VAvatar>
            </template>
            <VCardTitle class="text-wrap">
              Dr. {{ p.name }}
            </VCardTitle>
            <VCardSubtitle class="text-wrap">
              {{ p.category?.name }}
            </VCardSubtitle>
          </VCardItem>
          <VCardText class="flex-grow-1">
            <div class="d-flex align-center gap-2 mb-2 text-body-2">
              <VIcon
                icon="tabler-building-hospital"
                size="18"
              />
              <span>{{ p.facility?.name ?? '—' }}</span>
            </div>
            <div class="d-flex align-center gap-2 text-body-2">
              <VIcon
                :icon="p.next_available ? 'tabler-clock-check' : 'tabler-clock-off'"
                size="18"
                :color="p.next_available ? 'success' : undefined"
              />
              <span :class="p.next_available ? 'font-weight-medium' : 'text-medium-emphasis'">
                <template v-if="p.next_available">Next available: </template>{{ nextLabel(p) }}
              </span>
            </div>
          </VCardText>
          <VCardActions class="px-4 pb-4 flex-wrap gap-2">
            <VBtn
              class="flex-grow-1 ma-0"
              color="accent"
              variant="outlined"
              prepend-icon="tabler-calendar-week"
              @click="openSchedule(p)"
            >
              View schedule
            </VBtn>
            <VBtn
              class="flex-grow-1 ma-0"
              color="accent"
              variant="tonal"
              prepend-icon="tabler-calendar-plus"
              :disabled="!p.next_available"
              @click="openRequest(p)"
            >
              Request
            </VBtn>
          </VCardActions>
        </VCard>
      </VCol>
    </VRow>

    <VDialog
      v-model="isRequestOpen"
      max-width="600"
      :fullscreen="xs"
    >
      <DialogCloseBtn @click="isRequestOpen = false" />
      <VCard>
        <VCardTitle class="pt-5 px-6">
          Request Teleconsultation
        </VCardTitle>
        <VCardText>
          <Request
            v-if="requestFor"
            :facilities="facilities"
            :doc-cat="docCat"
            :patient="patients"
            :preset="{ facilityId: requestFor.facility!.id, categoryId: requestFor.category!.id, doctorId: requestFor.id, slot: requestSlot }"
            @close="onRequestCreated"
          />
        </VCardText>
      </VCard>
    </VDialog>

    <PhysicianScheduleDialog
      v-model="isScheduleOpen"
      :physician="scheduleFor"
      @request="requestFromSchedule"
    />
  </div>
</template>

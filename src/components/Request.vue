<script setup lang="ts">
import { cStatus } from "@/components/snackbars/cStatus";
import ErrorSnackbar from '@/components/snackbars/errors.vue';
import SuccessSnackbar from '@/components/snackbars/success.vue';
import type { Physician } from '@/composables/usePhysicianSchedule';
import { axiosIns } from '@/plugins/axios';
import { RHU_CATEGORY } from '@/utils/roles';
interface Facility {
  id: number
  facilityname: string
}
interface DocCat {
  id: number
  category_name: string
}
interface Patient {
  id: number
  name: string
}
const props = defineProps<{
  facility?: Facility
  facilities?: Facility[]
  docCat?: DocCat[]
  patient?: Patient[]
  // Opened from the Physicians page: start with this physician selected
  // From "Request again" under My Requests: the same patient and complaint as well
  preset?: {
    facilityId: number
    categoryId: number
    doctorId: number
    slot?: { date: string; from: string } | null
    patientId?: number | null
    title?: string | null
  } | null
}>()
const { isError, errorMessage, isSuccess, successMessage } = cStatus()

// Referring RHU users are not consulted, so their category is not offered
const categories = computed(() => (props.docCat ?? []).filter(c => c.category_name !== RHU_CATEGORY))

// Only physicians with at least one open slot are listed
const doctors = ref<Physician[]>([])
const loadingDoctors = ref(false)

const selectedFacility = ref<number | null>(props.preset?.facilityId ?? null)
const selectedCategory = ref<number | null>(props.preset?.categoryId ?? null)
const selectedDoctor = ref<number | null>(null)
const selectedSlot = ref<{ date: string; from: string; to: string } | null>(null)
const selectedPatient = ref<number | null>(props.preset?.patientId ?? null)
const chiefComplaint = ref<string>(props.preset?.title ?? '')

// Selected once the doctors for the preset facility/category have loaded
let presetDoctorId = props.preset?.doctorId ?? null

// Ignores out-of-date responses if the selection changes again before they arrive
let doctorReq = 0

const fetchDoctors = async () => {
  const req = ++doctorReq
  doctors.value = []
  selectedDoctor.value = null

  // The backend filters by both, so wait until both are picked
  if (!selectedFacility.value || !selectedCategory.value)
    return

  loadingDoctors.value = true
  try {
    const list = await fetchPhysicians({ facility_id: selectedFacility.value, cat_id: selectedCategory.value })
    if (req !== doctorReq)
      return

    doctors.value = list
    if (presetDoctorId && list.some(d => d.id === presetDoctorId))
      selectedDoctor.value = presetDoctorId
    presetDoctorId = null
  } catch (error) {
    if (req === doctorReq) {
      errorMessage.value = apiErrorMessage(error, 'Could not load physicians.')
      isError.value = true
    }
  } finally {
    if (req === doctorReq)
      loadingDoctors.value = false
  }
}

// Reload doctors whenever the facility or the category changes
watch([selectedFacility, selectedCategory], fetchDoctors, { immediate: true })

// A new doctor means a new schedule: the slot picker resets itself
watch(selectedDoctor, () => { selectedSlot.value = null })

const doctorSubtitle = (d: Physician) => {
  const n = d.next_available

  return n ? `Next available: ${formatDateShort(n.date)}, ${formatTime(n.from)}` : ''
}

const noDoctors = computed(() =>
  !!selectedFacility.value && !!selectedCategory.value && !loadingDoctors.value && !doctors.value.length)

const canSubmit = computed(() =>
  !!selectedDoctor.value && !!selectedSlot.value && !!selectedPatient.value && !!chiefComplaint.value.trim())

const resetForm = () => {
  selectedFacility.value = null
  selectedCategory.value = null
  selectedPatient.value = null
  chiefComplaint.value = ''
  // the watch then clears doctors, selected doctor and slot
}

const emit = defineEmits<{
  (e: 'close'): void
}>()

const isSubmitting = ref(false)
const isAccepted = ref(false)
const slotPicker = ref<{ reload: () => void } | null>(null)

const handleSubmit = async () => {

  if (isSubmitting.value || isAccepted.value || !canSubmit.value) return

  try {
    isSubmitting.value = true

    const payload = {
      facility_id: selectedFacility.value,
      tele_cate_id: selectedCategory.value,
      doctor_id: selectedDoctor.value,
      patient_id: selectedPatient.value,
      title: chiefComplaint.value.trim(),
      sched_date: selectedSlot.value!.date,
      sched_from: selectedSlot.value!.from,
    };
    await axiosIns.post(`/api/sched-pending`, payload)
    successMessage.value = "Successfully Request Teleconsultation.";
    isSuccess.value = true;
    isAccepted.value = true
    setTimeout(() => emit('close'), 800)
  } catch (error: any) {
    errorMessage.value = apiErrorMessage(error)
    isError.value = true;
    // The slot may have been booked in the meantime
    if (error?.response?.status === 422) {
      selectedSlot.value = null
      slotPicker.value?.reload()
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <VForm @submit.prevent="handleSubmit">
    <VRow>
      <!-- Facility -->
      <VCol cols="12">
        <VAutocomplete v-model="selectedFacility" :items="props.facilities" item-title="facilityname" item-value="id"
          label="Facility" placeholder="Select Facility" />

      </VCol>

      <!-- Doctor Category -->
      <VCol cols="12" v-if="selectedFacility">
        <VAutocomplete v-model="selectedCategory" :items="categories" item-title="category_name" item-value="id"
          label="Doctor Category" placeholder="Select Category" />
      </VCol>

      <VCol cols="12" v-if="loadingDoctors">
        <VProgressLinear indeterminate />
      </VCol>

      <VCol cols="12" v-if="noDoctors">
        <VAlert type="info" variant="tonal" density="compact">
          No physician in this facility and category has open teleconsultation slots in the next 3 months.
        </VAlert>
      </VCol>

      <!-- Doctor: only physicians with open slots -->
      <VCol cols="12" v-if="doctors.length > 0">
        <VAutocomplete v-model="selectedDoctor" :items="doctors" item-title="name" item-value="id" label="Available Physician"
          placeholder="Select Physician">
          <template #item="{ props: itemProps, item }">
            <VListItem v-bind="itemProps" :subtitle="doctorSubtitle(item.raw)" />
          </template>
        </VAutocomplete>
      </VCol>

      <!-- Date and time from the physician's availability -->
      <VCol cols="12" v-if="selectedDoctor">
        <SlotPicker ref="slotPicker" v-model="selectedSlot" :doctor-id="selectedDoctor"
          :initial="selectedDoctor === props.preset?.doctorId ? props.preset?.slot : null" />
      </VCol>

      <!-- Patient -->
      <VCol cols="12" v-if="selectedSlot">
        <VAutocomplete v-model="selectedPatient" :items="props.patient" item-title="name" item-value="id" label="Patient"
          placeholder="Select Patient" />
      </VCol>

      <!-- Chief Complaint -->
      <VCol cols="12" v-if="selectedPatient">
        <AppTextField v-model="chiefComplaint" label="Chief Complaint" placeholder="Enter complaint" maxlength="255" counter="255" />
      </VCol>

      <VCol cols="12" class="d-flex justify-end gap-4">
        <VCardActions>
          <VBtn color="secondary" variant="tonal" @click="resetForm">
            Reset
          </VBtn>
          <VBtn type="submit" color="success" variant="tonal" :loading="isSubmitting"
            :disabled="!canSubmit || isSubmitting || isAccepted">
            Submit
          </VBtn>
        </VCardActions>
      </VCol>
    </VRow>
  </VForm>
  <ErrorSnackbar :message="errorMessage" :visible="isError" @update:visible="isError = $event" />
  <SuccessSnackbar :message="successMessage" :visible="isSuccess" @update:visible="isSuccess = $event" />
</template>

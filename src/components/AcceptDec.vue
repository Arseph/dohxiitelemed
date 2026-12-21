<script setup lang="ts">
import { cStatus } from "@/components/snackbars/cStatus";
import ErrorSnackbar from '@/components/snackbars/errors.vue';
import SuccessSnackbar from '@/components/snackbars/success.vue';
import { axiosIns } from '@/plugins/axios';
const props = defineProps<{
  data: any
}>()
const { isError, errorMessage, isSuccess, successMessage } = cStatus()
const patient = [props.data.patFname, props.data.patLname].filter(Boolean).join(' ')
const chiefComplaint = props.data.title

// The slot the requester picked from this physician's availability.
// Older requests (made before scheduling existed) have none.
const requestedSlot = computed(() => props.data.sched_date && props.data.sched_from
  ? { date: String(props.data.sched_date).slice(0, 10), from: String(props.data.sched_from).slice(0, 5), to: String(props.data.sched_to ?? '').slice(0, 5) }
  : null)

// An accepted teleconsult put back here by the physician's emergency/unavailability
const isReconfirm = computed(() => !!props.data.meet_id)

// Unanswered re-confirmations close RECONFIRM_HOURS after being put on hold
// (RequestOutcomeService::RECONFIRM_HOURS on the backend)
const RECONFIRM_HOURS = 24

const reconfirmClosesAt = computed(() => {
  if (!isReconfirm.value || !props.data.updated_at)
    return ''
  const at = new Date(new Date(props.data.updated_at).getTime() + RECONFIRM_HOURS * 3_600_000)

  return Number.isNaN(at.getTime()) ? '' : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(at)
})

// Is the requested time still possible (not inside a day off / emergency, not taken)?
const requestedOk = ref<boolean | null>(null)

// Other requests waiting on the requested time: accepting this one declines them
const otherRequests = ref(0)

// 'requested' | 'slot' (another open slot) | 'custom' (any time)
const mode = ref<'requested' | 'slot' | 'custom'>(requestedSlot.value ? 'requested' : 'slot')

onMounted(async () => {
  if (!requestedSlot.value)
    return
  try {
    const res = await fetchSlots(props.data.doctor_id, requestedSlot.value.date, props.data.id)
    const slot = res.date === requestedSlot.value.date
      ? res.slots.find(s => s.from === requestedSlot.value!.from)
      : null

    // Missing from the list (whole day off, hours changed, too soon) means it can't be kept
    requestedOk.value = slot ? slot.available : false
    otherRequests.value = slot?.requests ?? 0
  }
  catch {
    requestedOk.value = true
  }
  if (requestedOk.value === false)
    mode.value = 'slot'
})

// Another time from the physician's own open slots
const pickedSlot = ref<{ date: string; from: string; to: string } | null>(null)

// Any time (fallback, e.g. when no hours are set)
const teleDate = ref<string | null>(null)
const duration = ref('30 Minutes')
const time = ref<string | null>(null)
const durations = ['15 Minutes', '30 Minutes', '45 Minutes', '60 Minutes']

const minutesBetween = (from: string, to: string) => {
  const [fh, fm] = from.split(':').map(Number)
  const [th, tm] = to.split(':').map(Number)

  return th * 60 + tm - (fh * 60 + fm)
}

const emit = defineEmits<{
  (e: 'close'): void
}>()

const isSubmitting = ref(false)
const isDone = ref(false)

const canAccept = computed(() => {
  if (mode.value === 'requested')
    return requestedOk.value !== false
  if (mode.value === 'slot')
    return !!pickedSlot.value

  return !!teleDate.value && !!time.value
})

// Already closed (expired without a reply, or lost to another accepted request):
// nothing left to do here, so close and let the list refresh
const closeIfGone = (error: any) => {
  if (error?.response?.status === 409 || error?.response?.status === 404) {
    isDone.value = true
    setTimeout(() => emit('close'), 2500)
  }
}

const handleAccept = async () => {

  if (isSubmitting.value || isDone.value || !canAccept.value) return

  try {
    isSubmitting.value = true

    const body: Record<string, string | number> = { action: 'Accept' }
    if (mode.value === 'slot' && pickedSlot.value) {
      body.date_from = pickedSlot.value.date
      body.time = pickedSlot.value.from
      body.duration = minutesBetween(pickedSlot.value.from, pickedSlot.value.to)
    }
    else if (mode.value === 'custom') {
      body.date_from = teleDate.value!
      body.time = time.value!
      body.duration = duration.value.replace(' Minutes', '').trim()
    }

    await axiosIns.post(`/api/accept-decline-meeting/${props.data.id}`, body)
    successMessage.value = "Successfully Accepted Teleconsultation."
    isSuccess.value = true
    isDone.value = true

    setTimeout(() => emit('close'), 800)
  } catch (error) {
    errorMessage.value = apiErrorMessage(error)
    isError.value = true
    closeIfGone(error)
  } finally {
    isSubmitting.value = false
  }
}

// Rejecting needs a reason: the requester sees it under My Requests.
const declineDialog = ref(false)
const declineReason = ref('')

const handleDecline = async () => {
  if (isSubmitting.value || isDone.value || !declineReason.value.trim()) return

  try {
    isSubmitting.value = true
    await axiosIns.post(`/api/accept-decline-meeting/${props.data.id}`, {
      action: 'Declined',
      remarks: declineReason.value.trim(),
    })
    declineDialog.value = false
    successMessage.value = 'Request rejected. The requester has been notified.'
    isSuccess.value = true
    isDone.value = true
    setTimeout(() => emit('close'), 800)
  } catch (error) {
    errorMessage.value = apiErrorMessage(error)
    isError.value = true
    declineDialog.value = false
    closeIfGone(error)
  } finally {
    isSubmitting.value = false
  }
}

const formatDate = (date: Date | string | null) => {
  if (!date) return ''
  const d = new Date(date)
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    weekday: 'long',
    hour: 'numeric',
    minute: 'numeric',
    hour12: true,
  }).format(d)
}
</script>

<template>
  <VAlert v-if="isReconfirm" type="warning" variant="tonal" icon="tabler-alert-triangle" class="mb-4">
    <div class="font-weight-medium">Needs re-confirmation</div>
    This teleconsultation was accepted before you marked yourself unavailable
    <template v-if="props.data.remarks">({{ props.data.remarks }})</template>.
    Accept it at another time or reject it.
    <template v-if="reconfirmClosesAt">
      If no new time is chosen by <strong>{{ reconfirmClosesAt }}</strong>, it closes and the requester is asked to request another time.
    </template>
  </VAlert>

  <VCardText class="px-0 pt-0">
    <div><strong>Facility:</strong> {{ props.data.facility?.facilityname }}</div>
    <div><strong>Requested on:</strong> {{ formatDate(props.data.reqDate) }}</div>
  </VCardText>

  <VForm @submit.prevent="handleAccept">
    <VRow>
      <VCol cols="12">
        <AppTextField :model-value="patient" label="Patient" readonly />
      </VCol>
      <VCol cols="12">
        <AppTextField :model-value="chiefComplaint" label="Chief Complaint" readonly />
      </VCol>

      <VCol v-if="requestedSlot" cols="12">
        <VAlert :type="requestedOk === false ? 'error' : 'info'" variant="tonal" icon="tabler-calendar-time">
          <div class="font-weight-medium">
            {{ isReconfirm ? 'Scheduled time' : 'Requested schedule' }}
          </div>
          <span :class="{ 'text-decoration-line-through': requestedOk === false }">
            {{ formatDateLong(requestedSlot.date) }}, {{ formatTime(requestedSlot.from) }}<template v-if="requestedSlot.to"> – {{ formatTime(requestedSlot.to) }}</template>
          </span>
          <div v-if="requestedOk === false" class="mt-1">
            You are no longer available at this time. Pick another time or reject the request.
          </div>
          <div v-else-if="otherRequests && !isReconfirm" class="mt-1">
            {{ otherRequests }} other {{ otherRequests === 1 ? 'request is' : 'requests are' }} waiting on this time.
            Accepting this one declines {{ otherRequests === 1 ? 'it' : 'them' }}, and {{ otherRequests === 1 ? 'its requester is' : 'their requesters are' }} asked to choose another time.
          </div>
        </VAlert>
      </VCol>

      <VCol cols="12">
        <VRadioGroup v-model="mode" hide-details>
          <VRadio v-if="requestedSlot" value="requested" :disabled="requestedOk === false"
            :label="isReconfirm ? 'Keep the scheduled time' : 'Accept the requested time'" />
          <VRadio value="slot" label="Pick another of my open times" />
          <VRadio value="custom" label="Enter a custom date and time" />
        </VRadioGroup>
      </VCol>

      <VCol v-if="mode === 'slot'" cols="12">
        <SlotPicker v-model="pickedSlot" :doctor-id="props.data.doctor_id" :ignore-pending-id="props.data.id" physician-view />
      </VCol>

      <template v-if="mode === 'custom'">
        <VCol cols="12" md="4">
          <AppDateTimePicker v-model="teleDate" label="Date of teleconsultation" placeholder="Select Date"
            :config="{ minDate: 'today' }" />
        </VCol>
        <VCol cols="12" md="4">
          <AppSelect v-model="duration" :items="durations" label="Duration" />
        </VCol>
        <VCol cols="12" md="4">
          <AppDateTimePicker v-model="time" label="Time" placeholder="Select Time"
            :config="{ enableTime: true, noCalendar: true, dateFormat: 'H:i' }" />
        </VCol>
      </template>
    </VRow>

    <VRow>
      <VCol cols="12" class="d-flex justify-end gap-4">
        <VBtn color="error" variant="tonal" :disabled="isSubmitting || isDone" @click="declineDialog = true">Reject</VBtn>
        <VBtn type="submit" color="success" :loading="isSubmitting" :disabled="!canAccept || isSubmitting || isDone">Accept</VBtn>
      </VCol>
    </VRow>
  </VForm>

  <VDialog v-model="declineDialog" max-width="460">
    <VCard title="Reject request?">
      <VCardText>
        <p class="mb-4">The requester is notified with your reason.</p>
        <AppTextarea v-model="declineReason" label="Reason for rejecting *" rows="3" auto-grow maxlength="255" counter="255"
          placeholder="e.g. Not within my specialty; please refer to Internal Medicine"
          :rules="[(v: string) => !!v?.trim() || 'A reason is required']" />
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn variant="text" @click="declineDialog = false">Cancel</VBtn>
        <VBtn color="error" :loading="isSubmitting" :disabled="!declineReason.trim()" @click="handleDecline">Reject</VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
  <ErrorSnackbar :message="errorMessage" :visible="isError" @update:visible="isError = $event" />
  <SuccessSnackbar :message="successMessage" :visible="isSuccess" @update:visible="isSuccess = $event" />
</template>

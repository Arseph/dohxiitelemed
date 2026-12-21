<script setup lang="ts">
import { axiosIns } from '@/plugins/axios'

/**
 * "Can't start" (physician) / "Cancel" (requester) for an accepted teleconsultation
 * that has not started. A reason is required: the other side is notified with it.
 * The physician may instead move it back to their Pending requests to choose
 * another time; the requester can only cancel (and request again). With
 * `request`, the requester withdraws a request the physician hasn't answered.
 */
const props = defineProps<{
  modelValue: boolean
  item: any | null
  role: 'physician' | 'requester'

  // Withdraw a Pending request (item.id is the request's id) instead of
  // cancelling an accepted teleconsultation (item.id is the teleconsult's id)
  request?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'done', message: string): void
}>()

const OTHER = 'Other'

const REASONS = {
  physician: ['Medical emergency', 'Attending to an urgent case', 'Connection or power problem', OTHER],
  requester: ['Patient is no longer available', 'Patient was referred elsewhere', 'Connection or power problem', OTHER],
}

const WITHDRAW_REASONS = ['Patient is no longer available', 'Patient was referred elsewhere', 'Sent by mistake', OTHER]

const reasons = computed(() => (props.request ? WITHDRAW_REASONS : REASONS[props.role]))
const choice = ref<string>(REASONS[props.role][0])
const otherText = ref('')
const mode = ref<'cancel' | 'reschedule'>('cancel')
const saving = ref(false)
const error = ref('')

// Fresh form each time it opens
watch(() => props.modelValue, open => {
  if (!open)
    return
  choice.value = reasons.value[0]
  otherText.value = ''
  mode.value = 'cancel'
  error.value = ''
})

const reason = computed(() => (choice.value === OTHER ? otherText.value : choice.value).trim())
const forPhysician = computed(() => props.role === 'physician')

const close = () => emit('update:modelValue', false)

const submit = async () => {
  if (!props.item || saving.value)
    return
  if (!reason.value) {
    error.value = 'Please give a reason.'

    return
  }

  saving.value = true
  error.value = ''
  try {
    const url = props.request ? `/api/requests/${props.item.id}/withdraw` : `/api/teleconsultation/${props.item.id}/cancel`

    const { data } = await axiosIns.post(url, {
      reason: reason.value,
      reschedule: forPhysician.value && mode.value === 'reschedule',
    })

    close()
    emit('done', data?.message ?? 'Done.')
  }
  catch (e: any) {
    const status = e?.response?.status
    const message = e?.response?.data?.errors?.reason?.[0] ?? e?.response?.data?.message ?? 'Something went wrong. Please try again.'

    // Started, finished or already cancelled meanwhile: the list is out of date
    if (status === 409 || status === 404) {
      close()
      emit('done', message)
    }
    else {
      error.value = message
    }
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <VDialog
    :model-value="modelValue"
    max-width="520"
    :persistent="saving"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <VCard v-if="item">
      <VCardItem class="pb-2">
        <template #prepend>
          <VAvatar
            color="error"
            variant="tonal"
            rounded
          >
            <VIcon icon="tabler-alert-octagon" />
          </VAvatar>
        </template>
        <VCardTitle>{{ request ? 'Withdraw this request?' : forPhysician ? 'Can\'t start this teleconsultation?' : 'Cancel this teleconsultation?' }}</VCardTitle>
        <VCardSubtitle class="text-wrap">
          {{ item.title }}
        </VCardSubtitle>
      </VCardItem>

      <VCardText>
        <div class="text-body-2 mb-2">
          Reason <span class="text-medium-emphasis">({{ forPhysician ? 'the requester' : 'the physician' }} sees this)</span>
        </div>
        <VChipGroup
          v-model="choice"
          column
          mandatory
          selected-class="text-error"
        >
          <VChip
            v-for="r in reasons"
            :key="r"
            :value="r"
            filter
            variant="outlined"
          >
            {{ r }}
          </VChip>
        </VChipGroup>
        <VTextField
          v-if="choice === OTHER"
          v-model="otherText"
          label="Reason"
          maxlength="200"
          counter
          autofocus
          class="mt-2"
        />

        <template v-if="forPhysician">
          <div class="text-body-2 mt-4 mb-1">
            What happens next
          </div>
          <VRadioGroup
            v-model="mode"
            hide-details
          >
            <VRadio value="cancel">
              <template #label>
                <div>
                  <div>Cancel the teleconsultation</div>
                  <div class="text-caption text-medium-emphasis">
                    The requester is asked to request another time, with you or another physician.
                  </div>
                </div>
              </template>
            </VRadio>
            <VRadio
              value="reschedule"
              class="mt-2"
            >
              <template #label>
                <div>
                  <div>Move it to another time</div>
                  <div class="text-caption text-medium-emphasis">
                    It goes back to your Pending requests, where you choose a new time or reject it.
                  </div>
                </div>
              </template>
            </VRadio>
          </VRadioGroup>
        </template>
        <p
          v-else
          class="text-body-2 text-medium-emphasis mt-3 mb-0"
        >
          The physician is notified. You can {{ request ? 'send a new request' : 'request again' }} from My Requests.
        </p>

        <VAlert
          v-if="error"
          type="error"
          variant="tonal"
          density="compact"
          class="mt-4"
        >
          {{ error }}
        </VAlert>
      </VCardText>

      <VCardActions class="px-6 pb-5">
        <VSpacer />
        <VBtn
          variant="text"
          :disabled="saving"
          @click="close"
        >
          Keep it
        </VBtn>
        <VBtn
          color="error"
          variant="elevated"
          :loading="saving"
          @click="submit"
        >
          {{ request ? 'Withdraw request' : forPhysician && mode === 'reschedule' ? 'Move to Pending' : 'Cancel teleconsultation' }}
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

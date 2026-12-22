<script setup lang="ts">
import { axiosIns } from '@/plugins/axios'

/**
 * "Leave for now" (physician, in the call): step away and come back today with
 * Resume, or continue another day (back to Pending to re-confirm a time; the
 * forms are kept). A reason is required: the requester is notified with it.
 * Emits `done` with the server's message and the outcome (paused | on_hold).
 */
const props = defineProps<{
  modelValue: boolean
  consultId: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'done', message: string, outcome: string): void
}>()

const OTHER = 'Other'
const REASONS = ['Medical emergency', 'Called to another patient', 'Connection or power problem', OTHER]

const choice = ref(REASONS[0])
const otherText = ref('')
const mode = ref<'pause' | 'later'>('pause')
const saving = ref(false)
const error = ref('')

// Fresh form each time it opens
watch(() => props.modelValue, open => {
  if (!open)
    return
  choice.value = REASONS[0]
  otherText.value = ''
  mode.value = 'pause'
  error.value = ''
})

const reason = computed(() => (choice.value === OTHER ? otherText.value : choice.value).trim())

const close = () => emit('update:modelValue', false)

const submit = async () => {
  if (saving.value)
    return
  if (!reason.value) {
    error.value = 'Please give a reason.'

    return
  }

  saving.value = true
  error.value = ''
  try {
    const { data } = await axiosIns.post(`/api/teleconsultation/${props.consultId}/leave`, {
      reason: reason.value,
      continue_later: mode.value === 'later',
    })

    close()
    emit('done', data?.message ?? 'Done.', data?.outcome ?? 'paused')
  }
  catch (e: any) {
    error.value = e?.response?.data?.errors?.reason?.[0] ?? e?.response?.data?.message ?? 'Something went wrong. Please try again.'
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
    <VCard>
      <VCardItem class="pb-2">
        <template #prepend>
          <VAvatar
            color="warning"
            variant="tonal"
            rounded
          >
            <VIcon icon="tabler-player-pause" />
          </VAvatar>
        </template>
        <VCardTitle>Leave the call for now?</VCardTitle>
        <VCardSubtitle class="text-wrap">
          The requester is told why, and the teleconsultation is not ended.
        </VCardSubtitle>
      </VCardItem>

      <VCardText>
        <div class="text-body-2 mb-2">
          Reason <span class="text-medium-emphasis">(the requester sees this)</span>
        </div>
        <VChipGroup
          v-model="choice"
          column
          mandatory
          selected-class="text-warning"
        >
          <VChip
            v-for="r in REASONS"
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

        <div class="text-body-2 mt-4 mb-1">
          When you'll continue
        </div>
        <VRadioGroup
          v-model="mode"
          hide-details
        >
          <VRadio value="pause">
            <template #label>
              <div>
                <div>Later today</div>
                <div class="text-caption text-medium-emphasis">
                  Use Resume under Start when you're back. If you don't resume today, it is closed.
                </div>
              </div>
            </template>
          </VRadio>
          <VRadio
            value="later"
            class="mt-2"
          >
            <template #label>
              <div>
                <div>Another day</div>
                <div class="text-caption text-medium-emphasis">
                  It goes back to your Pending requests to choose a new time. The forms are kept.
                </div>
              </div>
            </template>
          </VRadio>
        </VRadioGroup>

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
          Stay in the call
        </VBtn>
        <VBtn
          color="warning"
          variant="elevated"
          :loading="saving"
          @click="submit"
        >
          {{ mode === 'later' ? 'Continue another day' : 'Leave for now' }}
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<script setup lang="ts">
import CryptoJS from 'crypto-js'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useRouter } from 'vue-router'
import CancelConsultDialog from '@/components/home/CancelConsultDialog.vue'
import { formatClock, useConsultState } from '@/composables/useConsultState'
import { axiosIns } from '@/plugins/axios'

const props = defineProps<{
  data: any
  activeId: number
}>()

const emit = defineEmits<{
  (e: 'refresh'): void
  (e: 'requests'): void
}>()

dayjs.extend(relativeTime)

const router = useRouter()
const { now, startsAt, deadline, stateOf, wasMissed, endLabel } = useConsultState()

// Consultations this user requested
const data = computed(() => props.data.filter((item: any) => item.Creator === props.activeId))

const canJoin = (item: any) => !['cancelled', 'finished', 'paused', 'upcoming'].includes(stateOf(item))
const canCancel = (item: any) => ['upcoming', 'due', 'late', 'busy'].includes(stateOf(item))

// Past the cutoff on this screen: ask the server (it has cancelled it, or a call
// that ran over moved the cutoff). Fires once per change in the set.
watch(() => data.value.filter((item: any) => stateOf(item) === 'missed').map((item: any) => item.id).join(','), ids => {
  if (ids)
    emit('refresh')
})

const message = ref('')
const showMessage = ref(false)

const notify = (text: string) => {
  message.value = text
  showMessage.value = true
}

const cancelItem = ref<any>(null)
const isCancelOpen = ref(false)

const openCancel = (item: any) => {
  cancelItem.value = item
  isCancelOpen.value = true
}

const onCancelled = (text: string) => {
  notify(text)
  emit('refresh')
}

const joinConsult = async (item: any) => {
  try {
    const response = await axiosIns.get('/api/enter-consult', { params: { consult_id: item.id } })

    if (Number(response.data.is_finished)) {
      notify('This teleconsultation has finished.')
      emit('refresh')
    }
    else if (!Number(response.data.is_started)) {
      notify('The physician has not started this teleconsultation yet. You will be notified when they do.')
    }
    else {
      sessionStorage.setItem('consultationData', JSON.stringify(item))

      const encryptedId = CryptoJS.AES.encrypt(item.id.toString(), 'SecretKey').toString()
      const routeData = router.resolve({ name: 'tele.consultation', params: { id: encryptedId } })

      window.open(routeData.href, '_blank')
    }
  }
  catch (error: any) {
    // Cancelled, missed or put on hold since the list was loaded
    notify(error?.response?.data?.message || 'This teleconsultation is not available.')
    emit('refresh')
  }
}
</script>

<template>
  <div
    v-if="data.length === 0"
    class="text-center py-4 text-medium-emphasis"
  >
    No teleconsultation found
  </div>
  <VList
    v-else
    lines="two"
    border
    style="overflow-x: hidden;"
  >
    <template
      v-for="(item, index) of data"
      :key="item.id"
    >
      <VListItem>
        <VListItemTitle class="pa-3">
          <h2 :class="{ 'text-disabled': ['finished', 'cancelled'].includes(stateOf(item)) }">
            {{ item.title }}
          </h2>
          <VChip
            v-if="stateOf(item) === 'finished'"
            size="small"
            :color="endLabel(item) ? 'secondary' : 'success'"
            variant="tonal"
            class="mt-1"
          >
            <VIcon
              start
              :icon="item.outcome === 'no_show' ? 'tabler-user-x' : item.outcome === 'interrupted' ? 'tabler-player-stop' : 'tabler-circle-check'"
              size="16"
            />
            {{ item.outcome === 'no_show' ? 'Closed · you did not join' : endLabel(item) ?? (item.auto_closed_at ? 'Closed automatically' : 'Finished') }}
          </VChip>
          <VChip
            v-else-if="stateOf(item) === 'paused'"
            size="small"
            color="warning"
            variant="tonal"
            class="mt-1"
          >
            <VIcon
              start
              icon="tabler-player-pause"
              size="16"
            />
            Physician stepped away · you'll be notified
          </VChip>
          <VChip
            v-else-if="stateOf(item) === 'started'"
            size="small"
            color="primary"
            variant="tonal"
            class="mt-1"
          >
            <VIcon
              start
              icon="tabler-player-play"
              size="16"
            />
            In progress
          </VChip>
          <VChip
            v-else-if="stateOf(item) === 'cancelled'"
            size="small"
            color="error"
            variant="tonal"
            class="mt-1"
          >
            <VIcon
              start
              icon="tabler-calendar-cancel"
              size="16"
            />
            {{ wasMissed(item) ? 'Not started by the physician' : 'Cancelled' }}
          </VChip>
          <VChip
            v-else-if="stateOf(item) === 'busy'"
            size="small"
            color="info"
            variant="tonal"
            class="mt-1"
          >
            <VIcon
              start
              icon="tabler-hourglass"
              size="16"
            />
            Physician is in another consultation
          </VChip>
          <VChip
            v-else-if="['late', 'missed'].includes(stateOf(item))"
            size="small"
            color="warning"
            variant="tonal"
            class="mt-1"
          >
            <VIcon
              start
              icon="tabler-hourglass"
              size="16"
            />
            Waiting for the physician · cancels at {{ deadline(item).format('h:mm A') }}
          </VChip>
        </VListItemTitle>
        <VListItemSubtitle class="mt-1">
          <VBadge
            dot
            location="start center"
            offset-x="2"
            color="primary"
            class="me-3"
          >
            <span class="ms-4">{{ item.encoded?.facility?.facilityname }}</span>
          </VBadge>
          <div
            v-if="stateOf(item) === 'cancelled'"
            class="text-body-2 text-medium-emphasis text-wrap mt-2"
          >
            {{ item.cancel_reason }}
            <a
              href="#"
              class="text-primary text-no-wrap"
              @click.prevent="emit('requests')"
            >Request again in My Requests</a>
          </div>
          <div
            v-else-if="stateOf(item) === 'paused'"
            class="text-body-2 text-medium-emphasis text-wrap mt-2"
          >
            {{ item.pause_reason }}. Join again when they are back.
          </div>
          <div
            v-else-if="endLabel(item)"
            class="text-body-2 text-medium-emphasis text-wrap mt-2"
          >
            <a
              href="#"
              class="text-primary text-no-wrap"
              @click.prevent="emit('requests')"
            >Request again in My Requests</a>
          </div>
          <VChip
            v-else
            pill
            :label="false"
            class="mt-3"
          >
            <VIcon
              start
              icon="tabler-clock"
              color="warning"
            />
            <span>{{ formatClock(item.from_time) }} - {{ formatClock(item.to_time) }}</span>
            <span class="text-sm text-disabled ms-3">Starts {{ startsAt(item).from(now) }}</span>
          </VChip>
        </VListItemSubtitle>

        <template #append>
          <div class="d-flex flex-column align-end gap-2">
            <VBtn
              size="small"
              :disabled="!canJoin(item)"
              @click="joinConsult(item)"
            >
              {{ stateOf(item) === 'finished' ? 'Finished' : 'Join' }}
            </VBtn>
            <VBtn
              v-if="canCancel(item)"
              size="small"
              variant="text"
              color="error"
              @click="openCancel(item)"
            >
              Cancel
            </VBtn>
          </div>
        </template>
      </VListItem>
      <VDivider v-if="index < data.length - 1" />
    </template>
  </VList>

  <CancelConsultDialog
    v-model="isCancelOpen"
    :item="cancelItem"
    role="requester"
    @done="onCancelled"
  />

  <VSnackbar
    v-model="showMessage"
    :timeout="5000"
    location="bottom"
  >
    {{ message }}
  </VSnackbar>
</template>

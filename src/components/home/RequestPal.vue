<template>
  <!-- Show message if no data -->
  <div v-if="props.data.length === 0" class="text-center py-4 text-medium-emphasis">
    No Pending Teleconsultation Found
  </div>

  <!-- Data Table -->
  <div v-else class="mt-3">
    <!-- Search Box -->
    <VTextField
      v-model="search"
      label="Search Teleconsultation"
      prepend-inner-icon="tabler-search"
      variant="outlined"
      density="compact"
      class="mb-4"
    />

    <VDataTable
      :headers="headers"
      :items="filteredData"
      :items-per-page="5"
      class="elevation-1"
    >
      <template #item.facility="{ item }">
        <VBadge
          dot
          location="start center"
          offset-x="2"
          color="primary"
          class="me-3"
        >
          <span class="ms-4">{{ item.facility.facilityname }}</span>
        </VBadge>
      </template>

      <template #item.schedule="{ item }">
        <span v-if="item.sched_date" class="text-no-wrap">
          {{ formatDateShort(String(item.sched_date).slice(0, 10)) }}, {{ formatTime(item.sched_from) }}
        </span>
        <span v-else class="text-medium-emphasis">Not set</span>
      </template>

      <template #item.status="{ item }">
        <div class="py-2">
        <VChip
            :color="resolveStatusVariant(item).color"
            class="font-weight-medium"
            size="small"
        >
            {{ resolveStatusVariant(item).text }}
        </VChip>
        <!-- Why it was rejected, or why it needs re-confirming -->
        <div
          v-if="item.remarks && (item.status === 'Declined' || isReconfirm(item))"
          class="text-body-2 text-medium-emphasis text-wrap mt-1"
        >
          {{ item.remarks }}
        </div>
        </div>
      </template>

      <template #item.actions="{ item }">
        <!-- Declined, expired or lost to another request: same physician, patient and complaint, new time -->
        <VBtn
          v-if="item.status === 'Declined' && item.doctor_id"
          size="small"
          variant="tonal"
          color="primary"
          prepend-icon="tabler-calendar-repeat"
          class="text-no-wrap"
          @click="emit('again', item)"
        >
          Request again
        </VBtn>
        <!-- Not answered yet, or waiting for the physician to choose another time: the requester may withdraw it -->
        <VBtn
          v-else-if="item.status === 'Pending'"
          size="small"
          variant="text"
          color="error"
          class="text-no-wrap"
          @click="openWithdraw(item)"
        >
          Withdraw
        </VBtn>
      </template>
    </VDataTable>
  </div>

  <CancelConsultDialog
    v-model="isWithdrawOpen"
    :item="withdrawItem"
    role="requester"
    :request="withdrawAsRequest"
    @done="onWithdrawn"
  />

  <VSnackbar
    v-model="showMessage"
    :timeout="5000"
    location="bottom"
  >
    {{ message }}
  </VSnackbar>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import CancelConsultDialog from '@/components/home/CancelConsultDialog.vue'

const props = defineProps<{
  data: any[]
}>()

const emit = defineEmits<{
  (e: 'again', item: any): void
  (e: 'refresh'): void
}>()

// A re-confirmation is withdrawn by cancelling its on-hold teleconsult (meet_id);
// a request not answered yet is withdrawn as a request
const withdrawItem = ref<any>(null)
const isWithdrawOpen = ref(false)
const withdrawAsRequest = ref(false)
const message = ref('')
const showMessage = ref(false)

const openWithdraw = (item: any) => {
  // Not a re-confirmation (no teleconsult behind it yet)
  withdrawAsRequest.value = !item.meet_id
  withdrawItem.value = { id: withdrawAsRequest.value ? item.id : item.meet_id, title: item.title }
  isWithdrawOpen.value = true
}

const onWithdrawn = (text: string) => {
  message.value = text
  showMessage.value = true
  emit('refresh')
}

const search = ref("")
const headers = [
  { title: "Chief Complaint", key: "title" },
  { title: "Facility", key: "facility" },
  { title: "Schedule", key: "schedule", sortable: false },
  { title: "Status", key: "status", sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' as const },
]

const filteredData = computed(() => {
  if (!search.value) return props.data
  return props.data.filter(item =>
    item.title.toLowerCase().includes(search.value.toLowerCase()) ||
    item.facility.facilityname.toLowerCase().includes(search.value.toLowerCase())
  )
})
// Accepted, then put back on hold by the physician's emergency/unavailability
const isReconfirm = (item: any) => item.status === 'Pending' && !!item.meet_id

// Accepted first, then cancelled or missed: the request keeps its teleconsult's id
const isCancelledAfterAccept = (item: any) => item.status === 'Declined' && !!item.meet_id

// Started, then closed without a full consultation (TeleconsultOutcomeService remarks)
const closedAs = (item: any, remark: string) => item.status === 'Declined' && String(item.remarks ?? '').startsWith(remark)

const isWithdrawn = (item: any) => item.status === 'Declined' && String(item.remarks ?? '').startsWith('Withdrawn by the requester')

const resolveStatusVariant = (item: any) => {
  const status = item.status
  if (status === 'Accept')
    return { color: 'success', text: 'Accepted' }
  else if (isReconfirm(item))
    return { color: 'warning', text: 'Needs re-confirmation' }
  else if (status === 'Pending')
    return { color: 'warning', text: 'Pending' }
  else if (isWithdrawn(item))
    return { color: 'secondary', text: 'Withdrawn' }
  else if (closedAs(item, 'The requester did not join'))
    return { color: 'secondary', text: 'Not joined' }
  else if (closedAs(item, 'The physician left the teleconsultation'))
    return { color: 'secondary', text: 'Interrupted' }
  else if (isCancelledAfterAccept(item))
    return { color: 'error', text: 'Cancelled' }
  else if (status === 'Declined')
    return { color: 'error', text: 'Declined' }
  else
    return { color: 'info', text: 'N/A' }
}
</script>


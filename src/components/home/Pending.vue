<template>
  <!-- Show message if no data -->
  <div v-if="props.data.length === 0" class="text-center py-4 text-medium-emphasis">
    No Pending Teleconsultation Found
  </div>

  <!-- Data Table -->
  <div v-else>
    <!-- Search Box -->
    <VTextField v-model="search" label="Search Teleconsultation" prepend-inner-icon="tabler-search" variant="outlined"
      density="compact" class="mb-4" />
    <VDataTable :headers="headers" :items="filteredData" :items-per-page="5" class="elevation-1">
      <template #item.facility="{ item }">
        <VBadge dot location="start center" offset-x="2" color="primary" class="me-3">
          <span class="ms-4">{{ item.facility.facilityname }}</span>
        </VBadge>
      </template>

      <template #item.schedule="{ item }">
        <span v-if="item.sched_date" class="text-no-wrap">
          {{ formatDateShort(String(item.sched_date).slice(0, 10)) }}, {{ formatTime(item.sched_from) }}
        </span>
        <span v-else class="text-medium-emphasis">Not set</span>
        <VChip
          v-if="item.meet_id"
          size="x-small"
          color="warning"
          class="ms-2"
        >
          Re-confirm
        </VChip>
      </template>

      <template #item.actions="{ item }">
        <VBtn size="small" color="primary" @click="openSetSchedule(item)">
          Set Schedule
        </VBtn>
      </template>
    </VDataTable>
  </div>
  <VDialog v-model="setModal" persistent max-width="600">
    <DialogCloseBtn @click=" setModal = !setModal" />
    <VCard>
      <VCardTitle>
        Set Schedule
      </VCardTitle>

      <VCardText>
        <AcceptDec :data="selectedItem" @close="onScheduled" />
      </VCardText>
    </VCard>
  </VDialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

const props = defineProps<{
  data: any[]
  // Open this request's Set Schedule dialog (from a notification link)
  openId?: number | null
}>()

// Setting a schedule turns a pending request into a real teleconsultation, so the
// lists on the parent page are stale the moment this dialog closes.
const emit = defineEmits<{
  (e: 'refresh'): void
  (e: 'opened'): void
}>()

const search = ref("")
const setModal = ref(false)
const selectedItem = ref([])
const headers = [
  { title: "Chief Complaint", key: "title" },
  { title: "Facility", key: "facility" },
  { title: "Requested Schedule", key: "schedule", sortable: false },
  { title: "", key: "actions", sortable: false },
]

const filteredData = computed(() => {
  if (!search.value) return props.data
  return props.data.filter(item =>
    item.title.toLowerCase().includes(search.value.toLowerCase()) ||
    item.facility.facilityname.toLowerCase().includes(search.value.toLowerCase())
  )
})
const openSetSchedule = (item: any) => {
  selectedItem.value = item
  setModal.value = !setModal.value
}

watch([() => props.openId, () => props.data], () => {
  if (!props.openId)
    return
  const item = props.data.find((i: any) => Number(i.id) === Number(props.openId))
  if (!item)
    return
  selectedItem.value = item
  setModal.value = true
  emit('opened')
}, { immediate: true })

const onScheduled = () => {
  setModal.value = false
  emit('refresh')
}
</script>

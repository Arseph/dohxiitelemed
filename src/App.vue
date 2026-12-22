<script setup lang="ts">
import { authStorage } from '@/utils/authStorage'
import NotificationToasts from '@/components/NotificationToasts.vue'
import FeedbackLauncher from '@/components/FeedbackLauncher.vue'
import ScrollToTop from '@core/components/ScrollToTop.vue'
import initCore from '@core/initCore'
import { initConfigStore, useConfigStore } from '@core/stores/config'
import { hexToRgb } from '@layouts/utils'
import { useStore } from 'vuex'
import { useTheme } from 'vuetify'
import { useOnlineStatus } from './composables/useOnlineStatus'
import ComingSoon from './pages/coming-soon.vue'
const { global } = useTheme()
initCore()
initConfigStore()
const store = useStore()

const cachedUserId = () => {
  try {
    return JSON.parse(authStorage.get('auth_user') || '{}')?.id ?? null
  }
  catch {
    return null
  }
}

// Notifications follow whoever is logged in: the bell's list from the server and
// Firebase push for this device (see composables/useNotifications). Login moves to
// /homes without a reload, so this watches the user rather than running on mount.
watch(() => store.getters['auth/user']?.id ?? cachedUserId(), id => {
  if (id)
    startNotifications(id)
}, { immediate: true })
const configStore = useConfigStore()
const isUnderMain = false

const { isOnline } = useOnlineStatus()

watch(isOnline, (status) => {
  if (status) {
    console.log('📶 You are back online!')
  } else {
    console.log('📴 You are offline!')
  }
}, { immediate: true })
</script>

<template>
  <VLocaleProvider :rtl="configStore.isAppRTL">
    <!-- ℹ️ This is required to set the background color of active nav link based on currently active global theme's primary -->
    <VApp :style="`--v-global-theme-primary: ${hexToRgb(global.current.value.colors.primary)}`">
      <div v-if="isUnderMain" class="maintenance">
        <ComingSoon />
      </div>
      <div v-else>
        <RouterView />
        <Offline />
        <NotificationToasts />
        <FeedbackLauncher />
        <ScrollToTop />
      </div>
    </VApp>
  </VLocaleProvider>
</template>

<style scoped>

</style>

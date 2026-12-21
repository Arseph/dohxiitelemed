<script lang="ts" setup>
import { useStore } from 'vuex'
import QrCodeScanner from './QrCodeScanner.vue'
import baseNavItems, { dashboardNavItems, feedbackNavItem, scheduleNavItems } from '@/navigation/vertical'
import { useFeedbackCount } from '@/composables/useFeedbackCount'
import { canManageSchedule, isFeedbackReviewer, showDashboardTab } from '@/utils/roles'
import { themeConfig } from '@themeConfig'

// Components
import Footer from '@/layouts/components/Footer.vue'
import NavBarNotifications from '@/layouts/components/NavBarNotifications.vue'
import NavbarThemeSwitcher from '@/layouts/components/NavbarThemeSwitcher.vue'
import UserProfile from '@/layouts/components/UserProfile.vue'
import NavBarI18n from '@core/components/I18n.vue'

// @layouts plugin
import { VerticalNavLayout } from '@layouts'

// Statistics Dashboard tab when showDashboardTab allows it (hidden for now), and
// My Schedule for physicians and admins
const store = useStore()

// Feedback for reviewers, with the number still New as a badge
const isReviewer = computed(() => isFeedbackReviewer(store.getters['auth/user']?.level))
const { newCount } = useFeedbackCount(isReviewer)

const feedbackItem = computed(() => ({
  ...feedbackNavItem,
  ...(newCount.value > 0 ? { badgeContent: String(newCount.value > 99 ? '99+' : newCount.value), badgeClass: 'bg-info' } : {}),
}))

const navItems = computed(() => {
  const user = store.getters['auth/user']

  return [
    ...(showDashboardTab(user?.level) ? dashboardNavItems : []),
    ...baseNavItems,
    ...(canManageSchedule(user) ? scheduleNavItems : []),
    ...(isReviewer.value ? [feedbackItem.value] : []),
  ]
})

// SECTION: Loading Indicator
const isFallbackStateActive = ref(false)
const refLoadingIndicator = ref<any>(null)

// watching if the fallback state is active and the refLoadingIndicator component is available
watch([isFallbackStateActive, refLoadingIndicator], () => {
  if (isFallbackStateActive.value && refLoadingIndicator.value)
    refLoadingIndicator.value.fallbackHandle()

  if (!isFallbackStateActive.value && refLoadingIndicator.value)
    refLoadingIndicator.value.resolveHandle()
}, { immediate: true })
// !SECTION
</script>

<template>
  <VerticalNavLayout :nav-items="navItems">
    <!-- 👉 navbar -->
    <template #navbar="{ toggleVerticalOverlayNavActive }">
      <div class="d-flex h-100 align-center">
        <IconBtn
          id="vertical-nav-toggle-btn"
          class="ms-n3 d-lg-none"
          @click="toggleVerticalOverlayNavActive(true)"
        >
          <VIcon
            size="26"
            icon="tabler-menu-2"
          />
        </IconBtn>
        <QrCodeScanner />
        <NavbarThemeSwitcher />

        <VSpacer />

        <NavBarI18n
          v-if="themeConfig.app.i18n.enable && themeConfig.app.i18n.langConfig?.length"
          :languages="themeConfig.app.i18n.langConfig"
        />
        <NavBarNotifications class="me-1" />
        <UserProfile />
      </div>
    </template>

    <AppLoadingIndicator ref="refLoadingIndicator" />

    <!-- 👉 Pages -->
    <RouterView v-slot="{ Component }">
      <Suspense
        :timeout="0"
        @fallback="isFallbackStateActive = true"
        @resolve="isFallbackStateActive = false"
      >
        <Component :is="Component" />
      </Suspense>
    </RouterView>

    <!-- 👉 Footer -->
    <template #footer>
      <Footer />
    </template>

    <!-- 👉 Customizer -->
    <!-- <TheCustomizer /> -->
  </VerticalNavLayout>
</template>

<script lang="ts" setup>
import { useDisplay } from 'vuetify'
import { useStore } from 'vuex'
import { useFeedbackCount } from '@/composables/useFeedbackCount'
import baseNavItems, { dashboardNavItems, feedbackNavItem, scheduleNavItems } from '@/navigation/horizontal'
import { canManageSchedule, isFeedbackReviewer, showDashboardTab } from '@/utils/roles'

import { themeConfig } from '@themeConfig'

// Components
import Footer from '@/layouts/components/Footer.vue'
import MobileNavDrawer from '@/layouts/components/MobileNavDrawer.vue'
import NavBarNotifications from '@/layouts/components/NavBarNotifications.vue'
import NavbarThemeSwitcher from '@/layouts/components/NavbarThemeSwitcher.vue'
import UserProfile from '@/layouts/components/UserProfile.vue'
import NavBarI18n from '@core/components/I18n.vue'
import { HorizontalNavLayout } from '@layouts'
import { VNodeRenderer } from '@layouts/components/VNodeRenderer'

// Statistics Dashboard tab when showDashboardTab allows it (hidden for now), and
// My Schedule for physicians and admins
const store = useStore()

// Feedback for reviewers; the count of new ones shows as a badge in the phone drawer
// (the desktop top bar has no room for badges)
const isReviewer = computed(() => isFeedbackReviewer(store.getters['auth/user']?.level))
const { newCount } = useFeedbackCount(isReviewer)

const navItems = computed(() => {
  const user = store.getters['auth/user']

  return [
    ...(showDashboardTab(user?.level) ? dashboardNavItems : []),
    ...baseNavItems,
    ...(canManageSchedule(user) ? scheduleNavItems : []),
    ...(isReviewer.value ? [feedbackNavItem] : []),
  ]
})

// Phones and small tablets: the links move into a drawer opened from the header,
// instead of wrapping into rows of buttons under it
const { smAndDown } = useDisplay()
const isDrawerOpen = ref(false)

watch(smAndDown, compact => {
  if (!compact)
    isDrawerOpen.value = false
})

const drawerItems = computed(() => navItems.value.map(item =>
  item === feedbackNavItem && newCount.value > 0
    ? { ...item, badgeContent: newCount.value > 99 ? '99+' : String(newCount.value) }
    : item))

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
  <HorizontalNavLayout
    :nav-items="navItems"
    :class="{ 'is-compact-nav': smAndDown }"
  >
    <!-- 👉 navbar -->
    <template #navbar>
      <IconBtn
        v-if="smAndDown"
        class="ms-n2 me-1"
        aria-label="Open menu"
        @click="isDrawerOpen = true"
      >
        <VIcon
          size="26"
          icon="tabler-menu-2"
        />
      </IconBtn>
      <RouterLink
        to="/"
        class="app-logo d-flex align-center gap-x-3"
      >
        <VNodeRenderer :nodes="themeConfig.app.logo" />

        <h1 class="app-title font-weight-bold leading-normal text-xl text-capitalize">
          {{ themeConfig.app.title }}
        </h1>
      </RouterLink>
      <VSpacer />

      <NavBarI18n
        v-if="themeConfig.app.i18n.enable && themeConfig.app.i18n.langConfig?.length"
        :languages="themeConfig.app.i18n.langConfig"
      />
      <NavbarThemeSwitcher class="me-2" />
      <NavBarNotifications class="me-1" />
      <UserProfile />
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
  </HorizontalNavLayout>

  <MobileNavDrawer
    v-if="smAndDown"
    v-model="isDrawerOpen"
    :nav-items="drawerItems"
  />
</template>

<style lang="scss">
// Phones: the links live in MobileNavDrawer, so the row under the header goes
.is-compact-nav .layout-horizontal-nav {
  display: none !important;
}

// Narrow phones: the header keeps the logo; the title would crowd the icons
@media (max-width: 399.98px) {
  .is-compact-nav .app-title {
    display: none;
  }
}
</style>

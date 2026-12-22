<script setup lang="ts">
import { useStore } from 'vuex'
import { themeConfig } from '@themeConfig'
import { VNodeRenderer } from '@layouts/components/VNodeRenderer'

/**
 * Phone menu for the top-bar layout: the row of links would wrap into a block of
 * buttons on a narrow screen, so below 960px they move into this drawer, opened
 * from the ☰ button in the header. Closes itself on navigation.
 */

interface NavItem {
  title: string
  to: any
  icon?: { icon: string }
  badgeContent?: string
}

defineProps<{ navItems: NavItem[] }>()

const isOpen = defineModel<boolean>({ default: false })

const store = useStore()
const route = useRoute()

const user = computed(() => store.getters['auth/user'])

const userName = computed(() => {
  const u = user.value
  const name = [u?.fname, u?.lname].filter(Boolean).join(' ')

  return name || u?.username || ''
})

const userSub = computed(() => user.value?.facility?.facilityname || user.value?.doccat?.category_name || '')

watch(() => route.fullPath, () => {
  isOpen.value = false
})
</script>

<template>
  <VNavigationDrawer
    v-model="isOpen"
    temporary
    location="start"
    width="296"
    class="mobile-nav"
    aria-label="Main menu"
  >
    <!-- Brand -->
    <div class="mobile-nav__head">
      <RouterLink
        to="/"
        class="d-flex align-center gap-x-3"
      >
        <VNodeRenderer :nodes="themeConfig.app.logo" />
        <span class="mobile-nav__title text-capitalize">{{ themeConfig.app.title }}</span>
      </RouterLink>
      <IconBtn
        aria-label="Close menu"
        @click="isOpen = false"
      >
        <VIcon icon="tabler-x" />
      </IconBtn>
    </div>

    <!-- Who is signed in -->
    <div
      v-if="userName"
      class="mobile-nav__user"
    >
      <VAvatar
        color="primary"
        variant="tonal"
        size="36"
      >
        <span class="text-sm font-weight-medium">{{ userName.charAt(0).toUpperCase() }}</span>
      </VAvatar>
      <div class="mobile-nav__user-text">
        <p class="text-body-1 font-weight-medium mb-0 text-truncate">
          {{ userName }}
        </p>
        <p
          v-if="userSub"
          class="text-caption text-medium-emphasis mb-0 text-truncate"
        >
          {{ userSub }}
        </p>
      </div>
    </div>

    <VList
      nav
      class="mobile-nav__list"
    >
      <VListItem
        v-for="item in navItems"
        :key="item.title"
        :to="item.to"
        :prepend-icon="item.icon?.icon"
        :title="item.title"
        color="accent"
        rounded="lg"
        min-height="48"
      >
        <template
          v-if="item.badgeContent"
          #append
        >
          <VBadge
            :content="item.badgeContent"
            color="info"
            inline
          />
        </template>
      </VListItem>
    </VList>
  </VNavigationDrawer>
</template>

<style lang="scss" scoped>
.mobile-nav {
  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-block: 1rem 0.75rem;
    padding-inline: 1.25rem 0.75rem;
  }

  &__title {
    color: rgba(var(--v-theme-on-surface), var(--v-high-emphasis-opacity));
    font-size: 1.25rem;
    font-weight: 700;
  }

  &__user {
    display: flex;
    align-items: center;
    border-radius: 10px;
    background: rgba(var(--v-theme-on-surface), 0.04);
    gap: 0.75rem;
    margin-block: 0 0.5rem;
    margin-inline: 1rem;
    padding: 0.625rem 0.75rem;
  }

  &__user-text {
    min-inline-size: 0;
  }

  &__list {
    padding-inline: 0.75rem;

    :deep(.v-list-item-title) {
      font-size: 0.975rem;
      font-weight: 500;
    }
  }
}
</style>

import type { NavigationGuardNext } from 'vue-router'
import type { Store } from 'vuex'
import { canManageSchedule } from '@/utils/roles'

interface MiddlewareContext {
  next: NavigationGuardNext
  store: Store<any>
}

// Run after `authenticated`: only physicians (and admins) have a schedule to edit.
export default function scheduleManager({ next, store }: MiddlewareContext): void | boolean {
  if (!canManageSchedule(store.getters['auth/user'])) {
    next({ name: 'homes.index' })

    return false
  }
}

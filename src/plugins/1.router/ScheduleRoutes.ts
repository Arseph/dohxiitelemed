import type { RouteRecordRaw } from 'vue-router'
import authenticated from '@/plugins/1.router/middlewares/authenticated'
import ensureCsrfTokenSet from '@/plugins/1.router/middlewares/ensureCsrfTokenSet'
import scheduleManager from '@/plugins/1.router/middlewares/scheduleManager'

const ScheduleRoutes: RouteRecordRaw[] = [
  {
    // Physicians set their weekly teleconsultation hours and days off
    path: '/schedule',
    name: 'schedule.index',
    meta: {
      middleware: [ensureCsrfTokenSet, authenticated, scheduleManager],
      resource: 'schedule',
    },
    component: () => import('../../views/pages/schedule/MySchedule.vue'),
  },
  {
    // Physicians with open slots; request a teleconsultation from here
    path: '/physicians',
    name: 'physicians.index',
    meta: {
      middleware: [ensureCsrfTokenSet, authenticated],
      resource: 'physicians',
    },
    component: () => import('../../views/pages/physicians/List.vue'),
  },
]

export default ScheduleRoutes

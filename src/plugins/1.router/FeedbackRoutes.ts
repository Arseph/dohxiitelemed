import type { RouteRecordRaw } from 'vue-router'
import authenticated from '@/plugins/1.router/middlewares/authenticated'
import ensureCsrfTokenSet from '@/plugins/1.router/middlewares/ensureCsrfTokenSet'

const FeedbackRoutes: RouteRecordRaw[] = [
  {
    // Everyone sends app feedback and sees their own; reviewers see and answer all
    path: '/feedback',
    name: 'feedback.index',
    meta: {
      middleware: [ensureCsrfTokenSet, authenticated],
      resource: 'feedback',
    },
    component: () => import('../../views/pages/feedback/List.vue'),
  },
]

export default FeedbackRoutes

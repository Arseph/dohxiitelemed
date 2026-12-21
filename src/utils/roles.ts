// users.level values that see admin-only pages such as the statistics Dashboard.
// Keep in sync with VIEWER_LEVELS in the backend's Tele\DashboardController.
export const ADMIN_LEVELS = ['superadmin']

export const isAdminLevel = (level?: string | null): boolean =>
  !!level && ADMIN_LEVELS.includes(level)

// For now every signed-in user sees the Dashboard. Set to false to limit it to
// ADMIN_LEVELS again, together with OPEN_TO_EVERYONE in the backend controller.
export const DASHBOARD_FOR_EVERYONE = true

export const canSeeDashboard = (level?: string | null): boolean =>
  DASHBOARD_FOR_EVERYONE || isAdminLevel(level)

// The Dashboard tab is hidden from the menu for now. The page still works at
// /dashboard for the users canSeeDashboard allows. Set to true to show the tab.
export const DASHBOARD_TAB_VISIBLE = false

export const showDashboardTab = (level?: string | null): boolean =>
  DASHBOARD_TAB_VISIBLE && canSeeDashboard(level)

// ---- Medical history ----

// Patient medical history (history, problem list, snapshots) is doctors only.
// Keep in sync with the backend's EnsureDoctor middleware.
export const isDoctor = (level?: string | null): boolean => level === 'doctor'

// ---- Feedback ----

// users.level values that see everyone's feedback and can respond to it.
// Keep in sync with REVIEWER_LEVELS in the backend's Feedback\FeedbackController.
export const FEEDBACK_REVIEWER_LEVELS = ['superadmin', 'admin']

export const isFeedbackReviewer = (level?: string | null): boolean =>
  !!level && FEEDBACK_REVIEWER_LEVELS.includes(level)

// ---- Physician scheduling ----

// doctor_categories.category_name of referring RHU users. Every other doctor
// category is a receiving physician who can publish teleconsultation hours.
// Keep in sync with Teleconsult::RHU_CATEGORY in the backend.
export const RHU_CATEGORY = 'RHU Referring'

interface ScheduleUser {
  level?: string | null
  doccat?: { category_name?: string | null } | null
}

export const isPhysician = (user?: ScheduleUser | null): boolean =>
  user?.level === 'doctor'
  && !!user.doccat?.category_name
  && user.doccat.category_name !== RHU_CATEGORY

// users.level values that can open My Schedule and edit any physician's hours.
// Keep in sync with MANAGER_LEVELS in the backend's Tele\ScheduleController.
export const SCHEDULE_ADMIN_LEVELS = ['superadmin', 'admin']

export const isScheduleAdmin = (level?: string | null): boolean =>
  !!level && SCHEDULE_ADMIN_LEVELS.includes(level)

// My Schedule is for doctors (receiving physicians, their own hours) and admins (anyone's)
export const canManageSchedule = (user?: ScheduleUser | null): boolean =>
  isPhysician(user) || isScheduleAdmin(user?.level)

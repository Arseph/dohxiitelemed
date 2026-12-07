export default [
  {
    title: 'Home',
    to: { name: 'homes.index' },
    icon: { icon: 'tabler-home' },
  },
  {
    title: 'Teleconsultation',
    to: { name: 'tele.index' },
    icon: { icon: 'tabler-video' },
  },
  {
    title: 'Patients',
    to: { name: 'patients.index' },
    icon: { icon: 'tabler-users' },
  },
  {
    title: 'Physicians',
    to: { name: 'physicians.index' },
    icon: { icon: 'tabler-stethoscope' },
  },
]

// Added in front of the items above for the users canSeeDashboard allows
export const dashboardNavItems = [
  {
    title: 'Dashboard',
    to: { name: 'dashboard.index' },
    icon: { icon: 'tabler-chart-bar' },
  },
]

// Added after the items above for users canManageSchedule allows (doctors, admins)
export const scheduleNavItems = [
  {
    title: 'My Schedule',
    to: { name: 'schedule.index' },
    icon: { icon: 'tabler-calendar-time' },
  },
]

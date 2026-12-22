import { axiosIns, axiosJson } from '@/plugins/axios'

// Shapes returned by the backend's Tele\ScheduleController (/api/schedule/*).

export interface ScheduleSlot {
  from: string // 'HH:mm'
  to: string
  available: boolean
  reason: 'past' | 'booked' | 'unavailable' | null

  // Pending requests already waiting on this time (they don't hold it: the
  // physician accepts one and the others are declined)
  requests?: number
}

export interface NextAvailable extends ScheduleSlot {
  date: string // 'YYYY-MM-DD'
}

export interface Physician {
  id: number
  name: string
  title: string | null
  designation: string | null
  picture: string | null
  facility: { id: number; name: string } | null
  category: { id: number; name: string } | null
  next_available?: NextAvailable | null
}

export interface AvailabilityBlock {
  id?: number
  day_of_week: number // 0 = Sunday ... 6 = Saturday
  start_time: string // 'HH:mm'
  end_time: string
  slot_minutes: number
}

// A day off or emergency: the whole date, or start_time-end_time on it
export interface DayOff {
  id: number
  date: string
  start_time: string | null
  end_time: string | null
  reason: string | null
}

// What marking a window unavailable touches
export interface AffectedItem {
  id: number
  title: string
  patient: string | null
  date: string
  from: string
  to: string
}

export interface Affected {
  accepted: AffectedItem[] // back to Pending for re-confirmation
  pending: AffectedItem[] // must be accepted at another time or rejected
}

export interface MySchedule {
  physician: Physician
  slot_lengths: number[]
  availability: AvailabilityBlock[]
  days_off: DayOff[]
}

export interface SlotsResponse {
  doctor_id: number
  available_dates: string[]
  date: string | null
  slots: ScheduleSlot[]
  horizon_days: number
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const fetchPhysicians = async (params: { facility_id?: number | null; cat_id?: number | null; all?: boolean } = {}) => {
  const { data } = await axiosIns.get<Physician[]>('/api/schedule/physicians', {
    params: {
      facility_id: params.facility_id || undefined,
      cat_id: params.cat_id || undefined,
      all: params.all ? 1 : undefined,
    },
  })

  return data
}

export interface PhysicianScheduleView {
  physician: Physician
  availability: AvailabilityBlock[]
  days_off: { date: string; start_time: string | null; end_time: string | null }[]
  horizon_days: number
}

/** Any physician's weekly hours and days off, read-only (Physicians page). */
export const fetchPhysicianSchedule = async (id: number) => {
  const { data } = await axiosIns.get<PhysicianScheduleView>(`/api/schedule/physicians/${id}`)

  return data
}

export const fetchSlots = async (doctorId: number, date?: string | null, ignorePendingId?: number | null) => {
  const { data } = await axiosIns.get<SlotsResponse>('/api/schedule/slots', {
    params: { doctor_id: doctorId, date: date || undefined, ignore_pending_id: ignorePendingId || undefined },
  })

  return data
}

export const fetchMySchedule = async (userId?: number | null) => {
  const { data } = await axiosIns.get<MySchedule>('/api/schedule', { params: { user_id: userId || undefined } })

  return data
}

export const saveAvailability = async (blocks: AvailabilityBlock[], userId?: number | null) => {
  const { data } = await axiosJson.put<MySchedule>('/api/schedule/availability', {
    user_id: userId || undefined,

    // Only the editable fields; drop ids so the backend replaces the whole week
    blocks: blocks.map(b => ({
      day_of_week: b.day_of_week,
      start_time: b.start_time,
      end_time: b.end_time,
      slot_minutes: b.slot_minutes,
    })),
  })

  return data
}

/**
 * Mark a whole date (no times) or a time range unavailable. With dryRun nothing
 * is saved and only `affected` comes back, so the physician can confirm first.
 */
export const addDayOff = async (
  input: { date: string; startTime?: string | null; endTime?: string | null; reason?: string | null; dryRun?: boolean },
  userId?: number | null,
) => {
  const { data } = await axiosJson.post<{ day_off?: DayOff; affected: Affected; dry_run?: boolean }>('/api/schedule/days-off', {
    user_id: userId || undefined,
    date: input.date,
    start_time: input.startTime || undefined,
    end_time: input.endTime || undefined,
    reason: input.reason || null,
    dry_run: input.dryRun ? 1 : undefined,
  })

  return data
}

export const removeDayOff = (id: number) => axiosJson.delete(`/api/schedule/days-off/${id}`)

// ---- formatting helpers ----

/** '2026-12-03' -> 'Thu, Dec 3' (parsed as a local date, not UTC). */
export const formatDateShort = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)

  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** '2026-12-03' -> 'Thursday, December 3, 2026' */
export const formatDateLong = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)

  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

/** '13:30' or '13:30:00' -> '1:30 PM' */
export const formatTime = (time: string) => {
  const [h, m] = time.split(':').map(Number)

  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** The first validation message of a Laravel 422, or its message. */
export const apiErrorMessage = (error: any, fallback = 'Something went wrong. Please try again.') => {
  const errors = error?.response?.data?.errors
  if (errors) {
    const first = Object.values(errors)[0] as string[] | string

    return Array.isArray(first) ? first[0] : first
  }

  return error?.response?.data?.message || fallback
}

/** 'All day' or '1:00 PM – 5:00 PM' */
export const formatWindow = (d: { start_time: string | null; end_time: string | null }) =>
  d.start_time && d.end_time ? `${formatTime(d.start_time)} – ${formatTime(d.end_time)}` : 'All day'

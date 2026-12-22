import dayjs, { type Dayjs } from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'

dayjs.extend(customParseFormat)

// Mirror TeleconsultOutcomeService on the backend: the physician is nudged when a
// consult is LATE_MINUTES overdue, and it is cancelled when MISSED_HOURS overdue.
export const LATE_MINUTES = 15
export const MISSED_HOURS = 2

// Inside the call: the requester is reminded after WAITING_NUDGE_MINUTES, the physician
// may close it as "Requester didn't join" after NO_SHOW_MINUTES, and it closes so by
// itself after NO_SHOW_AUTO_MINUTES (from the start, or the last Resume).
export const WAITING_NUDGE_MINUTES = 5
export const NO_SHOW_MINUTES = 10
export const NO_SHOW_AUTO_MINUTES = 30

const FORMATS = ['YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DD HH:mm', 'YYYY-MM-DD H:mm:ss', 'YYYY-MM-DD H:mm']

export type ConsultState = 'cancelled' | 'finished' | 'paused' | 'started' | 'busy' | 'missed' | 'late' | 'due' | 'upcoming'

/**
 * Where an accepted teleconsultation stands, from one row of /api/teleconsultation.
 * is_started / is_finished are int columns that older rows leave null, so they are
 * read as truthy numbers.
 */
export const useConsultState = () => {
  // Ticks so "late" and the buttons change on time without a reload
  const now = useNow({ interval: 30_000 })

  const startsAt = (item: any): Dayjs => dayjs(`${String(item.date_meeting).slice(0, 10)} ${item.from_time}`, FORMATS)

  // The server sends cancels_at: later than MISSED_HOURS after the time when one of
  // the physician's calls ran past it
  const deadline = (item: any): Dayjs => (item?.cancels_at ? dayjs(item.cancels_at, FORMATS) : startsAt(item).add(MISSED_HOURS, 'hour'))

  const isCancelled = (item: any) => !!item?.cancelled_at
  const isFinished = (item: any) => Boolean(Number(item?.is_finished))
  const isStarted = (item: any) => Boolean(Number(item?.is_started))

  const stateOf = (item: any): ConsultState => {
    if (isCancelled(item))
      return 'cancelled'
    if (isFinished(item))
      return 'finished'

    // The physician stepped away (Leave for now) and will Resume today
    if (isStarted(item) && item.paused_at)
      return 'paused'
    if (isStarted(item))
      return 'started'

    const start = startsAt(item)
    const at = dayjs(now.value)

    if (!start.isValid() || at.isBefore(start))
      return 'upcoming'

    // The physician is in another call: it waits, and is not cancelled meanwhile
    if (item.doctor_in_call)
      return 'busy'
    if (!at.isBefore(deadline(item)))
      return 'missed' // the server cancels it within a minute
    if (at.diff(start, 'minute') >= LATE_MINUTES)
      return 'late'

    return 'due'
  }

  // Cancelled by nobody (the scheduler): it was missed, not cancelled by a person
  const wasMissed = (item: any) => isCancelled(item) && !item.cancelled_by

  // How a finished one ended, when it was not a held consultation (null: it was)
  const endLabel = (item: any): string | null => ({
    no_show: 'Requester didn\'t join',
    interrupted: 'Interrupted',
  } as Record<string, string>)[item?.outcome] ?? null

  return { now, startsAt, deadline, stateOf, isCancelled, isFinished, isStarted, wasMissed, endLabel }
}

export const formatClock = (time?: string) => {
  const d = dayjs((time ?? '').trim(), ['HH:mm:ss', 'HH:mm', 'H:mm:ss', 'H:mm'], true)

  return d.isValid() ? d.format('h:mm A') : ''
}

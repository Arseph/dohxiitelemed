// Shown in the "What's new" dialog (footer version link, and once after sign-in),
// newest first. When you bump the version in package.json, add a matching entry
// at the top: a date, a one-line headline and the changes, each tagged
// new (a feature), improved (a change to something that existed) or fixed.
//
// Release plan: two sprints a month in 2026, one sprint a week from 2027. Work
// done ahead is listed under the sprint it belongs to, dated the sprint's last
// working day, and stays hidden (dialog and footer) until that date.
export type ChangeKind = 'new' | 'improved' | 'fixed'

export interface Change {
  kind: ChangeKind
  text: string
}

export interface ChangelogEntry {
  version: string
  date: string // 'YYYY-MM-DD'
  title: string
  changes: Change[]
}

const n = (text: string): Change => ({ kind: 'new', text })
const i = (text: string): Change => ({ kind: 'improved', text })
const f = (text: string): Change => ({ kind: 'fixed', text })

export const changelog: ChangelogEntry[] = [
  // ---- January 2027, sprint 4 (Jan 25-29)
  {
    version: '1.12.0',
    date: '2027-01-29',
    title: 'See what changed',
    changes: [
      n('"What\'s new" opens once after you sign in, so you see each update.'),
      n('Tick "Don\'t show after sign-in until the next update" to skip it; the next update shows again.'),
      i('Redesigned "What\'s new": a timeline of versions, and changes grouped into New, Improved and Fixed.'),
    ],
  },

  // ---- January 2027, sprint 3 (Jan 18-22)
  {
    version: '1.11.0',
    date: '2027-01-22',
    title: 'Fairer requests for the same time',
    changes: [
      n('Several facilities can now request the same doctor at the same time. The time stays open until the doctor accepts one request.'),
      n('When the doctor accepts a request, the other requests for that time are declined and their requesters are notified to choose another time.'),
      n('Requests with no reply after 2 hours, or whose time has passed, close automatically. The requester and the doctor are both notified.'),
      n('"Request again" under My Requests reopens a declined request with the same doctor, patient and complaint, so you only pick a new time.'),
      i('The time picker shows how many requests a time already has, and the accept dialog says when accepting will decline others.'),
      i('You can\'t send two requests to the same doctor for the same time.'),
    ],
  },

  // ---- January 2027, sprint 2 (Jan 11-15)
  {
    version: '1.10.0',
    date: '2027-01-15',
    title: 'Send us feedback',
    changes: [
      n('Send feedback from any page with the Feedback tab on the right edge, or from your profile menu. You can include the page you were on.'),
      n('My Feedback lists what you sent and the replies.'),
      n('Admins review all feedback from the side menu, which shows how many are new, and reply with a status.'),
      n('On phones, the top menu opens as a side drawer.'),
      f('Notes with special characters (like ₱) no longer fail to save in feedback.'),
    ],
  },

  // ---- January 2027, sprint 1 (Jan 4-8)
  {
    version: '1.9.0',
    date: '2027-01-08',
    title: 'A friendlier Home page',
    changes: [
      i('Home greets you, shows how many consultations you have today and what\'s next.'),
      i('On desktop, the clock and date sit on the right of the banner.'),
      i('"Request Teleconsultation" on Home is now "My Requests". The camera check runs only when you click it.'),
      i('Home tiles and notifications use matching colours for Start, Join, Pending and My Requests.'),
    ],
  },

  // ---- December 2026, sprint 2 (Dec 16-31)
  {
    version: '1.8.2',
    date: '2026-12-21',
    title: 'Notifications, scheduling and medical history',
    changes: [
      n('Doctors: "Can\'t start" on a teleconsultation, for an emergency. Cancel it with a reason, or move it back to your Pending requests to choose another time.'),
      n('Requesters can withdraw a request the doctor hasn\'t answered yet, cancel an accepted teleconsultation before it starts, or withdraw one waiting for the doctor to choose a new time. The doctor is told why.'),
      n('A teleconsultation waiting for the doctor to choose a new time closes after 24 hours without one. The requester is asked to request another time.'),
      n('15 minutes after its time, a teleconsultation that hasn\'t started reminds the doctor, and the requester is told the doctor was reminded.'),
      n('A teleconsultation not started within 2 hours of its time is cancelled. The requester is asked to request another time, and Request again works for it.'),
      n('If the doctor is still in another teleconsultation, the next one waits: it isn\'t cancelled, the doctor isn\'t interrupted by a chime, and the requester is told why. The 2 hours count from when that call ends.'),
      n('A teleconsultation started but never ended (for example, the browser was closed without End) is closed automatically 4 hours after it started, and both sides are told.'),
      n('Doctors can leave a call for now with a reason ("Leave for now"), then pick it up with Resume under Start. The requester is told and the call reconnects when they return. If it isn\'t resumed that day, it is closed as interrupted.'),
      n('Or continue another day: the teleconsultation goes back to your Pending requests to choose a new time, and what was written in its forms is kept.'),
      n('If the requester hasn\'t joined 5 minutes after the doctor starts, they are reminded that the doctor is waiting. After 10 minutes the doctor can close it with "Requester didn\'t join", and after 30 minutes it closes by itself. The requester can request again, and the doctor can still write notes.'),
      i('The dashboard counts only teleconsultations that took place as finished. Ones nobody joined or that were interrupted are shown apart.'),
      i('Start and Join show when a teleconsultation is late, waiting, in progress, paused, cancelled or missed, with the reason.'),
      i('Home loads and refreshes faster.'),
      i('A cancelled teleconsultation frees its time for new requests.'),
      i('Medical history is visible to doctors only.'),
      i('Patients belong to the facility that added them, and stay with it when a staff account is moved or removed.'),
      i('You see the patients your facility added and the ones in your teleconsultations. Access ends when a request is declined, withdrawn or expires.'),
      i('Only the facility that added a patient can change their details. Everyone else sees them as view only.'),
      i('Consultation forms can be opened by the two people in the teleconsultation, and by doctors who can see the patient.'),
      i('Only the doctor and the requester of a teleconsultation can join its call.'),
      i('The patient list and the app itself load faster, and searching covers all your patients.'),
      i('A patient\'s Teleconsultations tab marks the cancelled ones.'),
      i('The notification chime is louder and longer, and also plays for accepted and declined requests.'),
      f('The chime plays while Telemed is open, even when browser notifications are on.'),
      f('Only the teleconsultation\'s own doctor can start it.'),
      f('A short connection loss during a call no longer loses saved forms or the end of the call for the other person.'),
      f('Double-clicking Add Patient no longer adds the patient twice, and "Show more" on phones no longer skips patients after a failed load.'),
      f('Searching for a patient by the name as listed, with the middle initial, finds them.'),
      f('Changing or resetting a password also stops notifications on your other devices.'),
      f('COVID-19 screening: a "store" question left blank stays blank instead of showing as answered.'),
    ],
  },

  // ---- December 2026, sprint 1 (Dec 1-15)
  {
    version: '1.8.1',
    date: '2026-12-07',
    title: 'Notifications you won\'t miss',
    changes: [
      n('New notifications pop up inside Telemed straight away, even if browser notifications are off.'),
      i('Pop-ups are colour-coded by type, with an Open button and a countdown that pauses while you hover or are in another tab.'),
      i('At most three pop-ups at a time; extra ones are grouped into "N more notifications".'),
      n('A short chime for new requests and reminders when browser notifications are off.'),
      n('The browser tab shows how many notifications are unread.'),
      i('Old notifications are cleared automatically: read ones after 30 days, all after 90 days.'),
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-07',
    title: 'Doctor schedules',
    changes: [
      n('Doctors set their weekly teleconsultation hours and days off under My Schedule (doctors and admins only).'),
      n('Requests are made by picking an open time from the doctor\'s schedule, up to 3 months ahead.'),
      n('New Physicians page: see who is available and their weekly hours, and request a time directly.'),
      n('Doctors can mark an emergency or leave for a whole day or a time range; affected consultations come back to Pending to re-confirm or reject.'),
      i('Rejecting a request now needs a reason, which the requester sees under My Requests.'),
      i('Notifications moved to Firebase: pop-ups even when Telemed is closed, the same notification list on every device, and a reminder 15 minutes before each consultation.'),
      i('Clicking a new-request notification opens its Set Schedule dialog.'),
      i('Easier-to-read scheduling screens in dark mode.'),
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-23',
    title: 'Works on phones',
    changes: [
      n('Works on phones: Home, Calendar, Patients, the patient profile, its tabs and all consultation forms now fit small screens.'),
      i('Video call fills the screen, with bigger buttons and full-width form drawers on phones.'),
      f('Video call no longer restarts when the window is resized or a tablet is rotated.'),
      i('Consultation forms become read only once the consultation has finished.'),
      f('"Remember me" works: ticked keeps you signed in after closing the browser, unticked signs you out when it closes.'),
      i('Redesigned login page.'),
      i('Calendar: phones open on an agenda of the week, tapping a day opens it, and the hours shown fit your meetings.'),
    ],
  },
  {
    version: '1.6.1',
    date: '2026-10-16',
    title: 'Profile fixes',
    changes: [
      i('Profile page now shows your telemed details: name, role, designation, facility, license number and contacts.'),
      f('Edit Profile saves again: personal details, profile photo, username and password.'),
      i('Activity timeline and signature tab hidden for now.'),
      f('User management is now reachable from the office network at the server\'s local address, and its login works.'),
      n('Version in the footer opens this changelog.'),
    ],
  },
  {
    version: '1.6.0',
    date: '2026-10-16',
    title: 'User management and calls',
    changes: [
      i('Call recording disabled for now to avoid filling up system storage. Calls are not recorded.'),
      f('Ending a call now ends it for the other participant too, and releases the camera and mic.'),
      f('Request form: changing the facility reloads the doctor list; Reset clears everything.'),
      i('Login page wording changed from "HRMIS" to "TELEMED".'),
      n('New user management for superadmins: add, edit, deactivate and delete accounts, reset passwords, and upload photos.'),
      i('User management only works from the office network, for superadmin accounts.'),
      n('New admin dashboard with account totals and users by role.'),
      i('Admin login rebranded as Telemed Management System.'),
      f('User emails are no longer stored encrypted, fixing garbled emails and email lookups.'),
    ],
  },
]

const today = () => {
  const d = new Date()

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Versions whose release date has come (newest first); later ones stay hidden. */
export const releasedChangelog = (): ChangelogEntry[] => changelog.filter(e => e.date <= today())

/** The version users see: the newest released entry (package.json may already be ahead). */
export const releasedVersion = (): string => releasedChangelog()[0]?.version ?? __APP_VERSION__

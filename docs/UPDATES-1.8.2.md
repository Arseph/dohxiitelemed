# Telemed 1.8.2: doctor-only medical history, a better chime, and teleconsultations that can't start

December 2026, sprint 2 (Dec 16–31). Shown in the app from **Dec 21, 2026**. Follows [1.8.1](UPDATES-1.8.1.md); see [RELEASES.md](RELEASES.md) for the sprint plan.

Sprint task: **TELEMED: Real-Time Notifications, Physician Scheduling on Requests, and Doctor-Only Medical History Access.**

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | `ced-formsback` |
| Commits | `52f1187` (medical history), `2f3cbc0` (chime), "Teleconsultations that can't start" (section 6), "Inside the call" (section 7) | `e6d98dd` (medical history), "Teleconsultations that can't start" (section 6), "Inside the call" (section 7) |
| Version | 1.8.2 in the changelog | n/a |

---

## 1. What changed for users

### Medical history is for doctors only
- A patient's **medical history**, **problem list** and **history snapshots** can only be opened by users whose role is **doctor**.
- Other users don't see the Medical History tab on the patient profile.
- The API refuses these requests for everyone else, so hiding the tab isn't the only protection.

### Notification chime
- The chime is **louder and a little longer**.
- It also plays for **accepted** and **declined** requests, because the requesting facility has to act on the answer.
- It plays whenever Telemed is open and visible, **even if browser notifications are on**. Before, it played only when they were off, so users with notifications on heard nothing while looking at the app.

---

## 2. How it works

### Medical history
- Backend: new `EnsureDoctor` middleware (`app/Http/Middleware/EnsureDoctor.php`, alias registered in `bootstrap/app.php`). It returns **403 "Only doctors can access medical history."** unless `users.level` is `doctor`.
- These routes in `routes/api.php` run behind `auth:sanctum` and then this middleware (`Route::middleware('doctor')`):
  - `GET /api/medical-history/{patient_id}`, `POST /api/medical-history`
  - `GET /api/patient-problems/{patient_id}`, `POST /api/patient-problems`, `DELETE /api/patient-problems/{id}`
  - `GET /api/medical-history-snapshots/{patient_id}`, `GET /api/medical-history-snapshot/{id}`
- Frontend: `isDoctor()` in `src/utils/roles.ts` hides the tab in `PatientProfile.vue` and guards `MedicalHistory.vue`. Keep it in sync with the middleware.

### Chime
- Generated with the Web Audio API in `src/components/NotificationToasts.vue`; there's no sound file. Gain 0.45, fade out over 0.6 s, stop at 0.65 s.
- Urgent types that show longer and chime: `request`, `accepted`, `declined`, `reconfirm`, `unavailable`, `reminder`, `started`, and from section 6 `late` and `cancelled` (`URGENT_TYPES` in `src/composables/useNotifications.ts`).
- Browsers only allow sound after the user has interacted with the page once (a click or key press).

---

## 3. Changed files

| Repo | Files |
|---|---|
| Frontend | `src/utils/roles.ts`, `src/views/components/MedicalHistory.vue`, `src/views/components/PatientProfile.vue`, `src/components/NotificationToasts.vue`, `src/composables/useNotifications.ts` |
| Backend | `app/Http/Middleware/EnsureDoctor.php` (new), `bootstrap/app.php`, `routes/api.php` |

No database migrations.

---

## 4. Deploying

1. Backend: deploy the code, then run `php artisan route:clear` and `php artisan config:cache`.
2. Frontend: `pnpm run build`.

---

## 5. Testing

1. **Medical history:**
   - As a doctor, open a patient: the Medical History tab is there and loads.
   - As a midwife or RHU user, the tab isn't shown. Calling `GET /api/medical-history/{patient_id}` directly returns 403.
2. **Chime:**
   - With browser notifications **on**, keep Telemed open and visible, and accept a request from the doctor account. The requester's tab chimes.
   - Decline one: it chimes too.

---

## 6. Teleconsultations that can't start

Also part of this sprint's scheduling task. Before this, an accepted teleconsultation that never started stayed "accepted" forever: its Start button stayed on all day, its time stayed booked, and the requester was never told.

### What changed for users

**The doctor is late**
- **15 minutes** after the start time, if the doctor hasn't started, the doctor gets **"Teleconsultation not started"** (with the chime), saying when it will be cancelled. The requester gets **"Physician has not started yet"**.
- Start shows **"Not started · cancels at 3:38 PM"**; Join shows **"Waiting for the physician · cancels at 3:38 PM"**.

**The doctor is still in another teleconsultation** (it started late, or is running over)
- The waiting teleconsultation is **not cancelled**, and the doctor gets **no chime** while in the call.
- The requester gets **"Physician is in another consultation"** once.
- Start shows **"Waiting · you're in another consultation"**; Join shows **"Physician is in another consultation"**.
- When the call ends, the doctor gets the "not started" nudge, and the **2 hours count from the end of that call**.
- Busy means the doctor is in a call on either side: as the doctor, or as the requester referring their own patient.

**The doctor never starts it**
- **2 hours** after the start time (or after the end of the call that delayed it), a teleconsultation that hasn't started is **cancelled**.
- Under My Requests it shows **Cancelled**, with *"The physician did not start the teleconsultation within 2 hours of its time. Please request another time."* and **Request again**.
- The doctor gets **"Missed teleconsultation cancelled"**; the requester gets **"Teleconsultation cancelled: not started"**.
- Start shows **Missed**; Join shows **"Not started by the physician"**, with a link to My Requests.

**Emergency: "Can't start" (doctor)**
- Every teleconsultation on Start that hasn't started has a red **Can't start** button. It works before the start time too.
- Quick reasons: **Medical emergency** (preselected), *Attending to an urgent case*, *Connection or power problem*, or Other with a text field.
- Two choices:
  - **Cancel the teleconsultation** (default). The requester is notified with the reason and can Request again, with this doctor or another one.
  - **Move it to another time.** It goes back to the doctor's **Pending** requests as a re-confirmation, the same way a day off does. The requester is told to expect a new time.
- In an emergency it takes two clicks: **Can't start**, then **Cancel teleconsultation**.

**Requesters**
- Under My Requests, a request the doctor **hasn't answered yet** has a **Withdraw** button (*Patient is no longer available*, *Patient was referred elsewhere*, *Sent by mistake*, Other). It shows **Withdrawn** with the reason and Request again. The doctor gets **"Request withdrawn"** (no chime), and it leaves their Pending tab. If the doctor accepts at the same moment, only one wins: the requester is told it was just accepted (cancel it from Join), or the doctor is told *"The requester withdrew this request."*
- On Join, a teleconsultation that hasn't started has a **Cancel** button (*Patient is no longer available*, *Patient was referred elsewhere*, *Connection or power problem*, Other). The doctor is notified with the reason.
- A teleconsultation the doctor moved shows **Needs re-confirmation** under My Requests, with a **Withdraw** button, so the requester never waits on it forever.
- If the doctor doesn't choose a new time within **24 hours** of moving it (by "Can't start" or a day off), it **closes**: the request shows Cancelled with *"The physician did not choose a new time within 24 hours. Please request another time."* and Request again. The requester gets **"Re-confirmation expired"**, and the doctor gets **"Re-confirmation closed: no reply in 24 hours"** (amber, no chime). The accept dialog shows the doctor when it will close.

**Other effects**
- A cancelled or missed teleconsultation **frees its time** for new requests.
- It stays on today's Start and Join lists, greyed out, with the reason.
- A teleconsultation that has started can't be cancelled; it is ended from the call as before. Start shows **Rejoin** while one is in progress.
- Clicking Start or Join (or Start inside the call page) on one that was cancelled in the meantime shows why, for example *"This teleconsultation was cancelled: Medical emergency."*, and refreshes the list.
**Started but never ended**
- A call that was started but never ended (the browser was closed without End) is **closed automatically 4 hours after it started**. If it was scheduled to run longer, that waits until 1 hour after its scheduled end.
- Both sides get **"Teleconsultation closed automatically"** (no chime). Its forms become read-only, as after End. Start and Join show **Closed automatically**.
- Pressing End later still works and replaces the automatic close.
- Only calls started in the last 48 hours are closed. The 41 older stuck calls on the dev database are left as they are.

**Also**
- Only the teleconsultation's **own doctor** can start it. Before, any user except its requester could start it by id, and one a doctor booked for themselves could never start.

### How it works

**Data: new nullable columns on `teleconsults`**

| Column | Meaning |
|---|---|
| `late_notified_at` | The doctor's 15-minute nudge went out (sent once). |
| `busy_notified_at` | The requester was told the doctor is in another consultation (sent once). |
| `cancelled_at` | Cancelled before it started. |
| `cancelled_by` | Who cancelled; **null** means missed (cancelled by the system). |
| `cancel_reason` | Shown on Start and Join, and in the 409 message. |
| `auto_closed_at` | A started call that was never ended was closed by the system. `finish_time` stays empty because the real end is unknown, so it never pushes back another consult's cutoff. |

- Migrations: `2026_12_21_120000_add_cancellation_to_teleconsults`, `2026_12_21_130000_add_busy_notified_at_to_teleconsults`, `2026_12_21_140000_add_auto_closed_at_to_teleconsults`.
- A new global scope `notCancelled` on `Teleconsult`, next to `notOnHold`, hides cancelled consults from every Eloquent query: slot checks, reminders, calendars, start/join and forms. Only Home's today list uses `withoutGlobalScope('notCancelled')` to show them. The admin dashboard's raw counts exclude them explicitly.

**`TeleconsultOutcomeService` (new)**
- `nudgeLate()`: consults 15+ minutes past their start (within the last 24 hours). If the doctor is in a call, only the requester's notice goes out and the doctor's nudge waits.
- `closeMissed()`: consults past `deadlineFor()`, when the doctor isn't in a call. It sets `cancelled_at` and turns the `Accept` request into `Declined`.
  - Only consults from the **last 48 hours** are ever closed. Older not-started rows are history from before this feature (older flows didn't always set `is_started` / `is_finished`) and are left as they are.
  - Those missed 24–48 hours ago close without notifications.
- `callInProgress()`: the doctor's other call that is started, not ended, and began within the last **4 hours**. An unended call older than that counts as abandoned (a browser closed without End), not as busy.
- `deadlineFor()`: 2 hours after the start time, or after the end of the doctor's last call that finished after this consult's start, whichever is later.
- `cancel()`: either participant, before the start, with a reason. It locks the doctor's row (the same lock as accept, booking and day off).
  - Refused with 409 if the consult has started, finished or been cancelled.
  - On-hold consults can only be withdrawn by the requester.
  - `reschedule` is for the doctor only (403 otherwise).
- `closeAbandoned()`: started, not ended, started 4+ hours ago (the same point where a call stops counting as busy) and within the last 48 hours, and at least 1 hour past its scheduled end. Sets `is_finished` and `auto_closed_at`. Notifies both sides only if it started within the last 24 hours. `stopConsult` clears `auto_closed_at`.
- `RequestOutcomeService::expireReconfirmations()` (run inside `expireStale()`, so on the scheduler, Home loads and before an accept): Pending rows with `meet_id` whose `updated_at` (when they were put on hold) is 24+ hours old (`RECONFIRM_HOURS`). It declines the request and cancels the on-hold consult, with notifications only if it expired within the last 24 hours. A doctor accepting one that just closed gets a 409 explaining why.
- `putOnHold()`: the day-off code moved here, so day offs and "Move it to another time" share it. Re-confirming at a new time resets the reminder and nudge markers.
- Every change is a conditional update on a not-started row, so a Start, a cancel, the scheduler and Home loads can't both win, and no notice is sent twice. The live test saw a Home load and the scheduler send the two nudges a second apart, with no duplicates.

**When it runs**
- Every minute: `php artisan teleconsult:follow-up`, scheduled in `routes/console.php`.
- On every Home load (`GET /api/teleconsultation`), for the signed-in user's consults.
- Before a Start (`GET /api/start-consult`).

**API**

| Endpoint | Change |
|---|---|
| `POST /api/teleconsultation/{id}/cancel` (new) | Body: `reason` (required, max 200) and `reschedule` (boolean, doctor only). Returns `outcome`: `cancelled` or `on_hold`. 404 for non-participants; 409 if it has started, finished or been cancelled; 403 if a requester sends `reschedule`. |
| `POST /api/requests/{id}/withdraw` (new) | The requester withdraws their own Pending request. Body: `reason` (required, max 200). It becomes `Declined` with remarks *"Withdrawn by the requester: …"*. 404 for anyone else; 409 if it was already answered or closed, or is a re-confirmation (those use the cancel endpoint). |
| `GET /api/start-consult` | Starts the consult only when called by its `doctor_id`. **409** `{ message, cancelled: true }` for a cancelled one. |
| `GET /api/enter-consult` | **409** for a cancelled one; on-hold ones still return 404. |
| `GET /api/teleconsultation` | Today's `data` includes cancelled consults. Not-started rows add `doctor_in_call` and `cancels_at`. |

**Notification types**
- `late` (new): amber, chime. Used for "not started", "has not started yet" and "in another consultation".
- `cancelled` (new): red, chime.
- `withdrawn` (new): grey, no chime. To the doctor when a request is withdrawn.
- `reconfirm`: also sent when the doctor moves a consult with "Can't start".

**Frontend**
- `useConsultState()` (new) gives each consult a state: `upcoming`, `due`, `late`, `busy`, `missed`, `started`, `finished` or `cancelled`. It uses the server's `cancels_at` and `doctor_in_call`, and ticks every 30 seconds.
- When a consult passes its cutoff on screen, the list refetches and the server decides. Start stays clickable, because a call that ran over may have moved the cutoff.
- `CancelConsultDialog.vue` (new) is used by Start, Join and My Requests (Withdraw).
- `Start.vue` and `Join.vue` were rewritten for the new states. Messages use a snackbar instead of `alert()`.

### Changed files

| Repo | Files |
|---|---|
| Frontend | `src/components/home/CancelConsultDialog.vue` (new), `src/components/AcceptDec.vue`, `src/composables/useConsultState.ts` (new), `src/components/home/Start.vue`, `src/components/home/Join.vue`, `src/components/home/RequestPal.vue`, `src/components/VideoConference.vue`, `src/views/pages/homes/List.vue`, `src/composables/useNotifications.ts`, `src/changelog.ts` |
| Backend | `app/Services/TeleconsultOutcomeService.php` (new), `app/Console/Commands/FollowUpTeleconsults.php` (new), the three migrations above (new), `app/Services/RequestOutcomeService.php`, `app/Console/Commands/ExpireTeleconsultRequests.php`, `app/Models/Teleconsult.php`, `app/Http/Controllers/Tele/TeleController.php`, `app/Http/Controllers/Tele/ScheduleController.php`, `app/Http/Controllers/Tele/DashboardController.php`, `routes/api.php`, `routes/console.php` |

### Deploying

1. Run **only these three migrations** (the server may have unrelated pending ones):
   ```
   php artisan migrate --path=database/migrations/2026_12_21_120000_add_cancellation_to_teleconsults.php
   php artisan migrate --path=database/migrations/2026_12_21_130000_add_busy_notified_at_to_teleconsults.php
   php artisan migrate --path=database/migrations/2026_12_21_140000_add_auto_closed_at_to_teleconsults.php
   ```
2. `php artisan config:cache`, and check that `php artisan schedule:list` shows `teleconsult:follow-up` (cron `* * * * * php artisan schedule:run`, already needed for reminders).
3. Frontend: `pnpm run build`.

> All three migrations have already been run on the shared dev database (`telemed_db_dev`). They only add nullable columns.

> The first run cancels only consults missed in the last 48 hours; older history is untouched.

### Testing

Use one requester (`testrhu`) and one doctor (`testdoctor`).

1. **Can't start, cancel:** accept a request for later today, then **Can't start → Cancel teleconsultation**. The requester is notified with the reason, the request shows Cancelled with Request again, and the slot is free again.
2. **Can't start, move:** choose **Move it to another time**. It shows in the doctor's Pending tab; accept it at a new time. Or, as the requester, **Withdraw** it from My Requests.
3. **Requester cancel:** on Join, **Cancel**. The doctor is notified.
4. **Late:** don't start a consult. 15 minutes after its time, both sides are notified.
5. **In another call:** start one consult and leave it running past the next one's time. The next one shows "in another consultation", and the doctor gets no chime. End the call: the doctor is nudged, and "cancels at" is 2 hours from then.
6. **Missed:** on a test database, set a consult's `from_time` back more than 2 hours and run `php artisan teleconsult:follow-up`.
7. **Never ended:** start a consult and close the tab without End. On a test database, set its `start_time` back more than 4 hours and run `php artisan teleconsult:follow-up`. It shows Closed automatically and both sides are told.
8. **Re-confirmation expiry:** move a consult with "Can't start → Move it to another time". On a test database, set its request's `updated_at` back 25 hours and run `php artisan teleconsult:expire-requests`. Both sides are told, and My Requests shows Cancelled.
9. **Withdraw a request:** as the requester, send a request, then **Withdraw** it under My Requests. The doctor is notified, and it leaves their Pending tab.

Run on 2026-12-21:
- **92 automated checks**, all passed, in a rolled-back transaction. They covered late, busy and overrun, missed, history left alone, the silent window, cancel by each side, withdraw, the 403/404/409 cases, the freed slot, start/enter, start permissions, the today list, re-confirm resets, day offs, the auto-close of calls never ended, re-confirmation expiry, and withdrawing requests (all three added after the live run).
- **A live 8-step run** with test accounts and real notifications, all as expected. Its rows were deleted afterwards.
- An independent code review. Its six findings were fixed before the live run.

---

## 7. Inside the call: the requester never joins, or the doctor has to leave

Also part of this sprint's scheduling task. Section 6 covers teleconsultations that never start; this covers the ones that start but don't run their course. Before this, a doctor who had to leave mid-call could only End it (as if it had taken place) or close the tab, and a doctor whose requester never came had no way to close it except End.

### What changed for users

**The requester doesn't join**
- While the doctor is in the call alone, the call page shows **"Waiting for the requester · 00:04:12"**.
- **5 minutes** after the doctor starts, the requester gets **"The physician is waiting for you"** (chime). It says when the call closes if they don't join.
- After **10 minutes**, the doctor gets a **Requester didn't join** button on the call page. A second click confirms it. The teleconsultation closes as **not joined**:
  - The requester gets **"Teleconsultation closed: you did not join"** (chime). My Requests shows **Not joined** with *"The requester did not join the teleconsultation. Please request another time."* and **Request again**.
  - The doctor can **still write notes** in its forms, from the patient's profile (Teleconsultations tab). The requester's forms are read-only.
  - Start shows **Requester didn't join**; Join shows **Closed · you did not join**, with a link to My Requests.
- After **30 minutes** it closes the same way by itself. The doctor is told too (no chime), and reminded they can still write notes.
- If the requester joined and then dropped, the page shows **"Waiting for the requester to come back"**, timed from when they left, and offers no button: it isn't a no-show.

**The doctor has to leave**
- The call page has a new **Leave for now** button (amber pause icon), for the doctor only. Quick reasons: **Medical emergency** (preselected), *Called to another patient*, *Connection or power problem*, or Other.
- Two choices:
  - **Later today** (default). The call is **paused**. The requester gets **"Physician stepped away"** with the reason (chime). If their call page is open, it shows the reason and **reconnects by itself** when the doctor comes back.
    - Start shows **Paused · Resume today, or it closes** and a **Resume** button. Join shows **Physician stepped away**, with Join disabled.
    - On Resume, the requester gets **"The physician is back"** (chime).
    - A paused call doesn't count as the doctor being in another consultation, so their next one isn't held up by it.
    - While it is paused, End on the requester's page only leaves the page; it doesn't finish the teleconsultation.
    - If it isn't resumed **by the end of that day**, it closes as **interrupted**. Both sides are told (no chime), and the requester can Request again.
  - **Another day.** The teleconsultation goes back to the doctor's **Pending** requests as a re-confirmation, the same way "Can't start → Move it to another time" does. The requester gets **"Teleconsultation to continue another day"**. **What was written in its forms is kept**, because it stays the same teleconsultation. The 24-hour re-confirmation expiry and the requester's Withdraw apply as usual.

**Dashboard**
- **Finished** counts only teleconsultations that took place. Ones nobody joined or that were interrupted are shown under it as *"Not counted: 2 not joined, 1 interrupted"*.

### How it works

**Data: new nullable columns on `teleconsults`** (migration `2026_12_22_120000_add_call_outcomes_to_teleconsults`)

| Column | Meaning |
|---|---|
| `outcome` | How it ended: `completed` (End), `no_show`, `interrupted`, `missed`, `cancelled` or `auto_closed`. Null on rows from before this column. |
| `joined_at` | The requester entered the call (`start-consult` called by anyone but the doctor, after the start). |
| `waiting_notified_at` | The "physician is waiting for you" reminder went out (sent once; reset on Resume if still nobody joined). |
| `paused_at`, `pause_reason` | The doctor left for now. |
| `resumed_at` | The doctor came back. "In another consultation", "never ended" and the no-show clock count from here instead of `start_time`. |

The migration marks every call already started as joined, so no call in progress at deploy time is closed as a no-show.

**`TeleconsultOutcomeService`**
- `leave()`: doctor only (403 for the requester, 404 for anyone else), started, not finished, cancelled or on hold (409). Either sets `paused_at`, or resets the start (`is_started`, `start_time`, `joined_at`, the pause and all notice markers), sets `on_hold` and turns the request back to Pending with *"Physician had to leave the call: …"*.
- `resume()`: called by `start-consult` when the doctor reopens a paused call.
- `markNoShow()`: doctor only, started, nobody joined, and 10+ minutes since the start or the last Resume (409 says until when). Sets `is_finished`, `finish_time` and `outcome = no_show`, and declines the request with the remark.
- `nudgeWaiting()`, `closeNoShows()`: the 5-minute reminder and the 30-minute close. They skip paused calls and ones the doctor booked for themselves (no one else to wait for).
- `closePaused()`: paused before today and not resumed. Sets `outcome = interrupted` and `finish_time = paused_at`, and declines the request.
- `callInProgress()` and `closeAbandoned()` skip paused calls and count from `resumed_at` when set.
- The existing paths now record `outcome`: End → `completed`, missed → `missed`, cancel and re-confirmation expiry → `cancelled`, never ended → `auto_closed`.
- `Teleconsult::accessFor()`: the doctor's forms stay editable when `outcome` is `no_show` (`NOTES_AFTER`). Everything else finished stays read-only.
- `followUpFor($userId)`: all of the follow-ups for one user, on either side, for Home loads. One query, and nothing more when they have nothing open.
- `stopConsult` returns **409** `{ paused: true }` to the requester while the call is paused.
- `stopConsult` doesn't turn a no-show or interrupted call into `completed` (End from a stale call page).

**When it runs**: the same as section 6. The scheduler's `teleconsult:follow-up` and every Home load now also run `closeNoShows`, `nudgeWaiting` and `closePaused`.

**API**

| Endpoint | Change |
|---|---|
| `POST /api/teleconsultation/{id}/leave` (new) | Body: `reason` (required, max 200) and `continue_later` (boolean). Returns `outcome`: `paused` or `on_hold`. |
| `POST /api/teleconsultation/{id}/no-show` (new) | No body. Returns `outcome: no_show`. |
| `GET /api/start-consult` | For the doctor: resumes a paused call. For anyone else: records `joined_at`; **409** `{ paused: true }` while paused; **409** `{ finished: true }` after a no-show or interruption. |
| `GET /api/teleconsultation` | Smaller and faster (see below). `facilities` carry only `id` and `facilityname`; `patients` only `id` and names. Removed, because nothing read them: `data_up`, `pastmeetings`, `search_past`, `labreq`, `imaging`, `docorder`, `doc_type`. |
| `GET /api/dashboard/stats` | `finished` counts only `completed`, `auto_closed` and older (null) outcomes. Adds `no_show` and `interrupted`. |

**Home loads faster**

Home refetches on every notification and every return to the tab. Measured on the dev database for `testdoctor`:

| | Before | After |
|---|---|---|
| Response | 1,097 KB | 94 KB |
| Queries | 31 | 10 |
| SQL time | 436 ms | 192 ms |

It also no longer sends every patient's full record to every signed-in user.

**Notification types**
- `waiting` (new): amber, chime. "The physician is waiting for you".
- `paused` (new): amber, chime. "Physician stepped away".
- `started` is also sent on Resume ("The physician is back"); `reconfirm` for "Continue another day"; `cancelled` for a no-show; `finished` for the automatic closes.

**Frontend**
- `useConsultState()` adds the `paused` state, `endLabel()` for no-show and interrupted, and the 5/10/30-minute constants.
- `LeaveCallDialog.vue` (new): the Leave for now dialog.
- `VideoConference.vue`:
  - the doctor's waiting banner and the Requester didn't join button;
  - the Leave for now button;
  - on the requester's side, when the doctor drops out, it asks the server why: paused shows the reason and keeps the page in the room, another day or closed ends the page with an explanation, anything else is still "User Disconnected".
- `Start.vue`, `Join.vue`, `RequestPal.vue`: the paused, not joined and interrupted states.
- `Dashboard.vue`: the note under Finished.

### Changed files

| Repo | Files |
|---|---|
| Frontend | `src/components/LeaveCallDialog.vue` (new), `src/components/VideoConference.vue`, `src/composables/useConsultState.ts`, `src/composables/useNotifications.ts`, `src/components/home/Start.vue`, `src/components/home/Join.vue`, `src/components/home/RequestPal.vue`, `src/views/pages/dashboard/Dashboard.vue`, `src/changelog.ts` |
| Backend | `database/migrations/2026_12_22_120000_add_call_outcomes_to_teleconsults.php` (new), `app/Services/TeleconsultOutcomeService.php`, `app/Services/RequestOutcomeService.php`, `app/Models/Teleconsult.php`, `app/Http/Controllers/Tele/TeleController.php`, `app/Http/Controllers/Tele/DashboardController.php`, `app/Console/Commands/FollowUpTeleconsults.php`, `routes/api.php` |

### Deploying

1. Run **only this migration**, after the three in section 6:
   ```
   php artisan migrate --path=database/migrations/2026_12_22_120000_add_call_outcomes_to_teleconsults.php
   ```
2. Frontend: `pnpm run build`. No signaling-server change is needed.

> Already run on the shared dev database (`telemed_db_dev`): it added the columns and marked all 95 started calls as joined. A follow-up run afterwards changed nothing.

### Testing

Use two browsers: the doctor (`testdoctor`) and the requester (`testrhu`).

1. **No-show, by the doctor:** start a consult and don't join as the requester. At 5 minutes the requester gets "The physician is waiting for you". At 10 minutes click **Requester didn't join** twice. My Requests shows Not joined with Request again, and the doctor can still edit the forms from the patient's profile.
2. **No-show, automatic:** on a test database, set a started, not-joined consult's `start_time` back 31 minutes and run `php artisan teleconsult:follow-up`.
3. **Leave for now:** in a call with both sides, the doctor clicks **Leave for now → Later today**. The requester's page shows the reason. The doctor clicks **Resume** under Start: the requester gets "The physician is back" and the call reconnects.
4. **Never resumed:** on a test database, set a paused consult's `paused_at` to yesterday and run `php artisan teleconsult:follow-up`. Both sides are told, and it shows Interrupted.
5. **Another day:** in a call, **Leave for now → Another day**. The requester's page ends with an explanation, and the doctor's Pending tab shows it. Accept it at a new time, start it, and the forms still have what was written.
6. **Dashboard:** after 1 and 4, Finished doesn't count them, and the note under it does.

Run on 2026-12-22:
- **50 browser checks**, all passed: two Chrome windows in one call, with the real call page, signaling server and video, and a mocked API. They covered no-show, pause and resume, the requester dropping and rejoining, another day, and End while paused.
- **171 automated checks**, all passed, in a rolled-back transaction: the 92 from section 6 plus 79 for this section. They covered:
  - outcomes on every path and join tracking;
  - the 5-minute reminder (once, not for self-booked or joined calls);
  - the no-show button's 10-minute rule and its 403/404/409 cases, and the 30-minute auto close (not for paused, self-booked or too-recent calls);
  - notes after a no-show;
  - pause, Resume (busy again, reminder and no-show clock reset), resumed calls not closed as never ended, and interrupted at the end of the day;
  - continue another day and re-confirming it at a new time;
  - both endpoints and the dashboard counts.

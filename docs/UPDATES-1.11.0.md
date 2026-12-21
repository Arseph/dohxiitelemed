# Telemed 1.11.0: fairer requests for the same time

January 2027, week 3 (Jan 18–22). Shown in the app from **Jan 22, 2027**; built in December 2026. Follows [1.10.0](UPDATES-1.10.0.md); see [RELEASES.md](RELEASES.md).

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | `ced-formsback` |
| Commits | `808d6c9` | `279aef6` |
| Version | 1.11.0 in the changelog | n/a |

> **Changes a 1.8.0 rule.** In [1.8.0](UPDATES-1.8.0.md) a Pending request held its slot, so nobody else could request that time. Now it doesn't: a time is taken only when the doctor **accepts** a request for it.

---

## 1. What changed for users

### Requesting
- Several facilities can request the **same doctor at the same time**. The time stays open until the doctor accepts one.
- In the time picker, a time that already has requests shows a small people icon with the count. Picking it shows: *"This time already has N other requests. The physician accepts one; if it isn't yours, you'll be notified to choose another time."*
- A user can't send **two Pending requests to the same doctor for the same time**.
- A time is unavailable only when it's **booked** (accepted), in the past, or inside the doctor's day off.

### The doctor accepts one
- The new-request notification says how many others are waiting: *"… · 1 other request for this time"*.
- The accept dialog warns: *"1 other request is waiting on this time. Accepting this one declines it, and its requester is asked to choose another time."* The same warning appears when the doctor accepts at a different time that overlaps other requests.
- On accept, every other Pending request **overlapping the accepted time** is set to **Declined** with:
  *"The physician accepted another request for this time. Please request another time."*
- Those requesters are notified: **"Requested time is no longer available"** (with the chime).

### Unanswered requests close themselves
- A request with **no answer for 2 hours** is declined:
  *"No reply from the physician within 2 hours. Please request another time."*
- A request whose **requested time has passed** is declined right away, even within the 2 hours:
  *"The requested time passed without a reply. Please request another time."*
- The requester is notified (**"Teleconsultation request expired"** or **"Requested time has passed"**, with the chime).
- The doctor is notified too (**"Request closed: no reply in 2 hours"**, amber, no chime), so a request doesn't silently disappear from Pending.
- If the doctor opens one that has just closed, the dialog explains why and closes itself.
- **Re-confirmations** (accepted consultations put back by the doctor's day off) don't follow the 2-hour rule. They close after **24 hours** without a new time, and the requester can withdraw them (see [1.8.2, section 6](UPDATES-1.8.2.md#6-teleconsultations-that-cant-start)).

### Request again
- Declined rows under **My Requests** have a **Request again** button. It opens the request form with the same doctor, patient and chief complaint, so the user only picks a new time.

---

## 2. How it works

### Slots (`PhysicianScheduleService`)
- Busy times are **scheduled teleconsults only**. Pending requests no longer count as busy.
- Every slot has `requests`: the number of Pending requests overlapping it. Re-confirmations aren't counted. `ignore_pending_id` leaves one request out of the count, for the doctor's own view.
- `GET /api/schedule/slots` returns `requests` on each slot.

### Closing requests (`RequestOutcomeService`, new)
- `declineOverlapping()` runs **inside the accept transaction**, after the doctor's row is locked. It locks and declines the doctor's other Pending requests that overlap the accepted time. Notifications go out after the commit (`notifyLost()`).
- `expireStale()` declines Pending requests, re-confirmations excluded, where:
  - `updated_at` is 2+ hours ago (`REPLY_HOURS = 2`; editing a request restarts the clock), or
  - the requested start time has passed.
- Each row is claimed with `WHERE status = 'Pending'`, so a request the doctor accepts at the same moment is never declined.
- Requests that went unanswered for more than **24 hours** are closed **without notifications**, so the first run doesn't flood users with old requests.

### When expiry runs
- Every minute: `php artisan teleconsult:expire-requests`, scheduled in `routes/console.php`.
- Also on every Home load (`GET /api/teleconsultation`) for the signed-in user's sent and received requests, so it works even without the scheduler.
- Before an accept, for that doctor's requests.

### API changes

| Endpoint | Change |
|---|---|
| `POST /api/sched-pending` | No longer refused because of another facility's Pending request. 422 *"You already have a pending request with this physician at that time."* for a duplicate. |
| `POST /api/accept-decline-meeting/{id}` | Response adds `declined_others` (number declined). 409 with a reason if the request expired or was already taken by another accept. |
| `GET /api/schedule/slots` | Each slot adds `requests`. |

### Notification types
- `declined`: also used for "no longer available", "expired" and "time passed" (to the requester).
- `expired` (new): to the doctor. Amber, clock icon, not urgent.

---

## 3. Changed files

| Repo | Files |
|---|---|
| Frontend | `src/components/schedule/SlotPicker.vue`, `src/components/AcceptDec.vue`, `src/components/home/RequestPal.vue`, `src/components/Request.vue`, `src/views/pages/homes/List.vue`, `src/composables/usePhysicianSchedule.ts`, `src/composables/useNotifications.ts` |
| Backend | `app/Services/RequestOutcomeService.php` (new), `app/Console/Commands/ExpireTeleconsultRequests.php` (new), `app/Services/PhysicianScheduleService.php`, `app/Http/Controllers/Tele/TeleController.php`, `routes/console.php` |

No database migrations. `pending_meetings` already has an index on `(doctor_id, sched_date)`.

---

## 4. Deploying

1. Backend: deploy the code, then `php artisan config:cache`.
2. **Scheduler:** the server needs cron `* * * * * php artisan schedule:run` (already required for reminders). Check with `php artisan schedule:list`; `teleconsult:expire-requests` should be listed.
3. Frontend: `pnpm run build`.

> **First run closes old requests.** Every Pending request older than 2 hours, or whose time has passed, is declined on the first run. Those older than 24 hours close quietly, with no notifications. On the shared dev database this closed 24 old test requests.

> The new request rules apply as soon as this is deployed; only the release notes wait for Jan 22 (see [RELEASES.md](RELEASES.md#3-hidden-releases)).

---

## 5. Testing

Use two requester accounts (e.g. `testrhu`, `adminrhu`) and one doctor (`testdoctor`) with weekly hours set.

1. **Same time:** both requesters pick the same slot. Both are accepted; the second sees the "other requests" note, and the doctor's notification says "1 other request for this time".
2. **Duplicate:** the first requester tries the same slot again → refused.
3. **Accept one:** the doctor accepts one. The other requester gets "Requested time is no longer available" and the row shows Declined with **Request again**. That slot is now greyed out (booked).
4. **Moved time:** the doctor accepts a request at another time that overlaps a third request → that one is declined too.
5. **2 hours:** request a slot, wait 2 hours, or on a test database set its `updated_at` back and run `php artisan teleconsult:expire-requests`. The requester gets "expired", and the doctor gets "Request closed".
6. **Time passed:** a request whose start time passes is closed by the next run.
7. **Late accept:** the doctor opens a request that has just expired → a 409 message, and the dialog closes.
8. **Request again:** the form opens with the same doctor, patient and complaint.

Steps 1–7 were run on 2026-12-21 against the code (15 service checks and 11 controller checks, all passed) and live with test accounts; the test rows were deleted afterwards.

# Telemed 1.8.0: physician scheduling, emergencies and Firebase notifications

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | `ced-formsback` |
| Commit | `289fed1` | `93a4a8a` |
| Version | 1.8.0 (`package.json`) | n/a |

> **Follow-up:** [1.8.1](UPDATES-1.8.1.md) adds in-app toasts, instant updates without browser notifications, a daily cleanup, and the Firebase key in `.env`. Deploying today means deploying 1.8.1 too, so follow its extra deploy steps as well.

---

## 1. What changed for users

### Physician availability (My Schedule)
- New **My Schedule** page (`/schedule`). Only **doctors**, **admins** and **superadmins** can open it.
- Doctors set **weekly teleconsultation hours** as blocks per weekday. Each block has its own slot length.
- Doctors add **days off**. Admins can manage any doctor's schedule.
- **Emergencies and leave:** a doctor can mark a **whole day** or a **time range** as unavailable, with an optional reason.
  - Before saving, the doctor sees which consultations would be affected and confirms.
  - Affected requests and accepted consultations go back to **Pending** with a **Re-confirm** badge. They don't start until the doctor **accepts or rejects** each one, even if the doctor is free at the new time.

### Requesting a consultation
- Requests are made only by **picking an open slot** from the doctor's schedule. Requesters can't type a free-form time anymore.
- Slots can be booked from **5 minutes from now** up to **3 months ahead**. A month picker makes later months easy to reach.
- A slot is held while the request is Pending, so two people can't book the same time.
- Users can't request a consultation with themselves. The target must be a doctor, and the patient must exist.
- The chief complaint is limited to 255 characters.

### Physicians page
- New **Physicians** page (`/physicians`), open to every logged-in user.
- It shows each doctor's **next available time**.
- **View schedule** opens a doctor's weekly hours and days off. Day-off reasons stay private.
- **Request** opens the request form with that doctor and slot already filled in.

### Accepting and rejecting (doctor side)
- **Set Schedule** has three choices:
  - the requested time
  - another open slot
  - a custom time, which is still checked for clashes and unavailability
- **Rejecting needs a reason** (max 255 characters). The requester sees it under **My Requests**.
- My Requests also shows **"needs re-confirmation"** for requests sent back by an emergency.

### Notifications (Firebase replaces Pusher)
- **Pop-up notifications even when Telemed is closed:** web push on desktop browsers. Android push is prepared but not live yet (see section 7).
- **Saved notification history:** the bell shows the same list on every device, with mark read, mark all read and delete.
- **Reminder 15 minutes before** each consultation.
- Notifications are sent for:
  - new requests (to the doctor)
  - accepted and rejected requests (to the requester)
  - an emergency that affects a request or consultation (to the requester)
  - a consultation starting or finishing
  - the 15-minute reminder (to both the doctor and the requester)
- **Clicking a new-request notification** opens Home → Pending with that request's **Set Schedule** dialog already open.
- If push is off in a browser, Home shows a banner:
  - **Turn on**, which asks the browser for permission
  - or instructions when notifications are blocked
- Without push, the bell checks the server every 30 seconds instead.

### Other
- Dark mode: scheduling screens are easier to read, using the new theme colour `accent`.
- Login: "Invalid username or password" now appears only for real credential errors. Other failures, such as a VPN or server outage, show the error code.
- Joining or starting a consultation that is missing or on hold shows a clear message instead of failing.
- The "What's new" dialog in the footer has a 1.8.0 entry.

---

## 2. Database changes

Run **each migration on its own** with `--path`. The shared database has unrelated pending migrations, so a plain `php artisan migrate` is not safe.

```bash
php artisan migrate --path=database/migrations/2026_12_01_090000_create_physician_schedule_tables.php
php artisan migrate --path=database/migrations/2026_12_01_120000_add_unavailability_windows_and_on_hold.php
php artisan migrate --path=database/migrations/2026_12_07_120000_create_notification_tables.php
```

| Migration | Adds |
|---|---|
| `create_physician_schedule_tables` | `physician_availabilities` (weekly blocks with slot length), `physician_days_off` |
| `add_unavailability_windows_and_on_hold` | start/end time on days off (a time range, or empty for a whole day); `teleconsults.on_hold` |
| `create_notification_tables` | `device_tokens`, `user_notifications`, `teleconsults.reminded_at` |

All three have already been run on the shared dev database (`telemed_db_dev`).

---

## 3. API (backend)

All routes are under `/api` and use the existing Sanctum auth.

**Scheduling** (`ScheduleController`)

| Method | Route | Purpose |
|---|---|---|
| GET | `schedule` | A doctor's availability and days off (yours, or any doctor's for admins) |
| PUT | `schedule/availability` | Save weekly hours |
| POST | `schedule/days-off` | Add a day off or emergency. `dry_run` returns the affected consultations without saving |
| DELETE | `schedule/days-off/{id}` | Remove a day off |
| GET | `schedule/slots` | Free slots for a doctor and month |
| GET | `schedule/physicians` | Doctors with their next available time |
| GET | `schedule/physicians/{id}` | Read-only weekly schedule (no day-off reasons) |

**Notifications** (`UserNotificationController`)

| Method | Route | Purpose |
|---|---|---|
| POST / DELETE | `notifications/token` | Register or remove this device's push token |
| GET | `notifications` | Notification history |
| POST | `notifications/read` | Mark some as read |
| POST | `notifications/read-all` | Mark all as read |
| DELETE | `notifications/{id}` | Delete one |

**Changed behaviour in `TeleController`**
- `schedTeleStore`:
  - the target must be a doctor, and not yourself
  - the patient must exist
  - the slot is booked under a per-doctor lock
  - a request that is already linked to a meeting returns 409
- `acceptDeclineMeeting` runs in one locked transaction:
  - checks for clashes and unavailability
  - a reason is required for a decline
  - rejects times that cross midnight
- `enterConsult` and `startConsult` return 404 for missing or on-hold consultations.
- `declineTele` checks the owner, status and reason.

**New backend pieces**
- `PhysicianScheduleService`: slot calculation, next available time and conflict checks.
- `FcmClient`: Firebase Cloud Messaging HTTP v1, written by hand with no SDK. The OAuth token is cached.
- `NotificationService`: saves the notification and pushes it to the user's devices. Invalid tokens are deleted. It never throws.
- `teleconsult:remind` command, scheduled every minute in `routes/console.php`.
- Global scope `notOnHold` on `Teleconsult` and `Meeting`.
- `PusherHelper` and the Pusher secret were removed.

---

## 4. Frontend pieces

| Area | Files |
|---|---|
| Scheduling | `src/composables/usePhysicianSchedule.ts`, `src/components/schedule/SlotPicker.vue`, `src/components/schedule/PhysicianScheduleDialog.vue`, `src/views/pages/schedule/MySchedule.vue`, `src/views/pages/physicians/List.vue` |
| Requests | `src/components/Request.vue`, `src/components/AcceptDec.vue`, `src/components/home/Pending.vue`, `src/components/home/RequestPal.vue` |
| Notifications | `src/composables/useNotifications.ts`, `src/utils/firebase.ts`, `public/firebase-messaging-sw.js`, `src/layouts/components/NavBarNotifications.vue`, `src/App.vue` |
| Access and routes | `src/utils/roles.ts`, `src/plugins/1.router/ScheduleRoutes.ts`, `src/plugins/1.router/middlewares/scheduleManager.ts`, navigation menus |
| Removed | `src/store/pusher.ts`, the `pusher-js` and `laravel-echo` packages |
| Added packages | `firebase`, `@capacitor/push-notifications` |

---

## 5. Configuration

Secrets are **not** in git. Each environment needs its own values.

**Frontend `.env`** (copy `.env.example`; the values come from the Firebase console under Project settings → General → Web app, and Cloud Messaging → Web Push certificates):

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_VAPID_KEY=
```

Restart `pnpm run dev`, or rebuild, after changing them.

**Backend `.env`**

```
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
...
-----END PRIVATE KEY-----
"
```

Copy these from the Firebase **service account JSON** (Project settings → Service accounts → Generate new private key): `project_id`, `client_email` and `private_key`. Keep the private key on one line in double quotes, with its `
` exactly as in the JSON. These are secrets: never commit them or paste them into chats, tickets or documents. After copying them, the JSON file itself isn't needed.

---

## 6. Deploying to live (`https://telemed.doh12.com`)

1. Pull `ced-forms` (frontend) and `ced-formsback` (backend), or merge them into the live branch.
2. **Frontend:** create `.env` with the Firebase values, then run `pnpm install` and `pnpm run build`.
3. **Backend:**
   1. Add the three `FIREBASE_*` values from section 5 to `.env`.
   2. Run the three migrations from section 2.
   3. Run `php artisan route:cache`.
4. **Reminders:** add a cron entry so the scheduler runs every minute:
   ```
   * * * * * cd /path/to/telemed-backend && php artisan schedule:run >> /dev/null 2>&1
   ```
5. **Pusher:** delete the Pusher app or rotate its secret, since it is no longer used. Optionally set `BROADCAST_CONNECTION=null`.

The committed code already uses the live endpoints:
- `src/globals.ts`
- `signaling-server/server.js`
- `config/cors.php`
- `config/sanctum.php`

**Also apply the [1.8.1 deploy steps](UPDATES-1.8.1.md#6-deploying):** the shared `REALTIME_SECRET` in the backend `.env` and `signaling-server/.env`, then restart the signaling server.

---

## 7. Testing

### Local and LAN QA
- Run `php artisan schedule:work` locally so reminders are sent.
- Web push only works on **HTTPS or localhost**. To test from the LAN address, turn on the browser flag in each tester's browser:
  1. Open `chrome://flags` (or `edge://flags`).
  2. Find **Insecure origins treated as secure**.
  3. Add `http://10.10.124.140:5173`.
  4. Enable it and relaunch the browser.
- **Incognito/InPrivate windows don't support push.**
- A browser profile holds **one push token**, which belongs to the **last user who logged in**. To test a doctor and a requester at the same time, use two browsers or two profiles.
- Click **Turn on** on Home if the browser didn't show its permission prompt.

### Test accounts (shared dev database)
- `testdoctor`: a doctor. Set its hours under My Schedule first, or it won't have any open slots.
- `testrhu`: a non-doctor requester.
- Ask the team lead for the password.

### Suggested walkthrough
1. Log in as `testdoctor` and set weekly hours in **My Schedule**.
2. As `testrhu`, open **Physicians**, use **View schedule**, then **Request** a slot. The doctor gets a pop-up.
3. As `testdoctor`, click the notification. The **Set Schedule** dialog opens. Accept: the requester is notified.
4. Request again and reject with a reason. The reason shows under the requester's **My Requests**.
5. Add an emergency over an accepted consultation. It returns to Pending with **Re-confirm**.
6. Book a slot about 20 minutes ahead and accept it. The reminder arrives 15 minutes before the start.

The backend scheduling test script (run inside a rolled-back transaction) passed 80 of 80 checks. Real Firebase push was confirmed on Edge over the LAN address.

---

## 8. Not done yet
- **Android push:**
  1. Choose the app's package name. It is currently `com.employee.dohsox`; `com.doh12.telemed` is suggested.
  2. Register the Android app in Firebase.
  3. Add `google-services.json` to `android/app/`.
  4. Rebuild the app.
- **Pusher secret:** rotate or delete it (see section 6).
- **Test accounts:** delete `testdoctor` and `testrhu` from the shared database when they're no longer needed.

# Telemed 1.8.1: instant in-app notifications

This release follows [1.8.0](UPDATES-1.8.0.md). It makes notifications reach users inside the app straight away, even when browser notifications are off, and moves the Firebase key into `.env`.

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | `ced-formsback` |
| Version | 1.8.1 (`package.json`) | n/a |

---

## 1. What changed for users

### In-app toasts
- A new notification pops up as a **toast** in the top right while Telemed is open, full width on phones. Browser permission isn't needed.
- Each toast is coloured by type, with a solid edge, a filled icon, a tinted background and a glow. It also has a short label (NEW REQUEST, REMINDER, DECLINED, …) and an **Open →** button that goes to the same page as clicking the notification.
- A **countdown bar** shows how long the toast stays: 10 s, or 20 s for types that need action (new request, re-confirm, schedule change, reminder, started).
  - It pauses while the pointer is over the toast or it has keyboard focus.
  - It pauses while the tab is in the background, so nothing disappears unseen.
- **At most 3** toasts show at once. Beyond that, the last one becomes **"N more notifications – open the bell"**.
- A short **chime** plays for urgent types when browser notifications are off. When they're on, the system pop-up makes its own sound.
- The **tab title shows the unread count**, e.g. "(2) DOH CHD XII TELEMEDICINE".
- Toasts don't appear on the login pages or in the video call tab, so **Open** can never take someone out of a call.
- Browser pop-ups still appear as before. Users with notifications allowed get both the pop-up and the toast.
- Toasts aren't shown again after a reload. The bell and the tab title still show unread notifications.

### Instant updates
- Before, users without browser notifications waited **up to 30 seconds** for a new notification. Now it arrives in **under a second**.
- Reminders now use the theme's accent colour, which is easier to see in dark mode.

---

## 2. How it works

When a notification is saved, the backend:
1. Sends a **"check now" signal** to the socket.io server (`signaling-server`, the video call server), in that user's private room.
2. Sends the Firebase push, as before.

Every open tab for that user receives the signal and fetches the bell list right away, which shows the toast.

- **No content travels through the socket.** The signal is empty; the tab fetches the details from the API with its normal login.
- **Each user's room name is derived from a shared secret** (`REALTIME_SECRET`), so nobody can listen to someone else's room.
- The route the backend calls (`POST /internal/notify`) needs the same secret; anything else gets 403. On live only `/socket.io/` is reverse-proxied, so this route isn't reachable from outside.
- **Fallbacks:**
  - If the socket server is down, tabs check every 30 s, and they reconnect on their own.
  - On reconnect, a tab checks right away, so nothing is missed.
  - With the socket or push connected, the safety check runs every 3 min.

**Load:** an open tab now makes about 20 API requests per hour, down from 120. The socket keeps one idle connection per tab.

---

## 3. Housekeeping: nothing grows forever

A daily cleanup at **02:00** (`model:prune`, run by the scheduler):
- read notifications are deleted after **30 days**, and all notifications after **90 days**
- devices not seen for **90 days** are removed from the push list. Devices Firebase rejects were already deleted immediately.

---

## 4. Firebase key in `.env`

The service account no longer needs a JSON file. The backend reads it from `.env`:

```
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

- Copy `project_id`, `client_email` and `private_key` from the service account JSON.
- Keep the private key on one line, in double quotes, with its `\n` as they are.
- `FIREBASE_CREDENTIALS` (a path to the JSON file) still works as a fallback, but isn't needed.
- The service account key was **replaced**, and the old key (`093bea46…`) should be deleted in Google Cloud → IAM & Admin → Service Accounts → `firebase-adminsdk-fbsvc` → Keys.

---

## 5. Changed files

| Repo | Files |
|---|---|
| Frontend | `src/components/NotificationToasts.vue` (new), `src/composables/useNotifications.ts`, `src/App.vue`, `src/layouts/components/NavBarNotifications.vue`, `public/firebase-messaging-sw.js`, `signaling-server/server.js` |
| Backend | `app/Services/NotificationService.php`, `app/Services/FcmClient.php`, `app/Http/Controllers/Notification/UserNotificationController.php`, `app/Models/UserNotification.php`, `app/Models/DeviceToken.php`, `config/services.php`, `routes/console.php`, `.env.example` |

No database migrations are needed.

---

## 6. Deploying

On top of the [1.8.0 steps](UPDATES-1.8.0.md#6-deploying-to-live-httpstelemeddoh12com):

1. **Make one long random secret**, for example by running `php -r "echo bin2hex(random_bytes(32));"`.
2. **Backend `.env`:**
   ```
   REALTIME_URL=http://127.0.0.1:3000
   REALTIME_SECRET=<the secret>
   FIREBASE_PROJECT_ID=...
   FIREBASE_CLIENT_EMAIL=...
   FIREBASE_PRIVATE_KEY="..."
   ```
   Remove `FIREBASE_CREDENTIALS` if it's there, and delete the old JSON file from the server.
3. **`signaling-server/.env`** (new, git-ignored):
   ```
   REALTIME_SECRET=<the same secret>
   ```
   Optionally add `PORT=3000`.
4. **Restart the signaling server** so it loads the new code and the secret.
5. **Frontend:** `pnpm run build`.
6. The **scheduler** must already be running for reminders (cron `schedule:run`). It now runs the daily cleanup too.

If `REALTIME_SECRET` is left empty, the instant updates are simply off: toasts still appear, but after up to 30 s.

---

## 7. Testing

1. **Instant updates:**
   1. Start the signaling server locally (`node server.js` in `signaling-server/`).
   2. Log in as a doctor with browser notifications **blocked**.
   3. Request a consultation from another account. The toast appears within about a second.
2. **Overflow:** trigger 5 notifications quickly. You should see 2 toasts plus "3 more notifications".
3. **Countdown pauses:**
   - Hover over a toast: the countdown stops.
   - Switch to another tab, wait 30 s, come back: the toast is still there.
4. **Video call:** in the call tab, no toasts appear.
5. **Dark mode:** each type's colour is clearly distinct from the page.

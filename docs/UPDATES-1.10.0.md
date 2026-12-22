# Telemed 1.10.0: feedback and a phone menu

January 2027, week 2 (Jan 11–15). Shown in the app from **Jan 15, 2027**; built in December 2026. Follows [1.9.0](UPDATES-1.9.0.md); see [RELEASES.md](RELEASES.md).

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | `ced-formsback` |
| Commits | `fc6aa1e` | `0c6ceeb` |
| Version | 1.10.0 in the changelog | n/a |

---

## 1. What changed for users

### Sending feedback
- A **Feedback** tab sits on the right edge of every page, so users can report a problem where it happens. It's also in the **profile menu**.
  - Hidden when signed out and inside a consultation (video call).
- The form asks for a kind (**Problem**, **Suggestion**, **Question**), a subject and a message.
- **Include this page** (ticked by default) attaches the page address, the browser and the screen size, which helps reproduce a problem.

### My Feedback (`/feedback`)
- Lists what the user sent, with its status (**New**, **In review**, **Resolved**) and the admin's reply.
- A user can **withdraw** their own feedback while it's still New.
- The user is notified when the status or reply changes.

### Reviewing (superadmin and admin)
- **Feedback** in the side menu shows how many are **New**.
- The same page lists everyone's feedback, with filters by status and a search.
- **Respond** sets the status (three tiles: New / In review / Resolved) and an optional reply. Reviewers can also remove feedback.

### Phone menu
- Below 960 px wide, the top menu turns into a **side drawer** opened from a menu button, instead of wrapping into several cluttered rows.

---

## 2. How it works

### API

| Method | Route | Who | Notes |
|---|---|---|---|
| GET | `/api/feedback` | everyone | Your own; reviewers get all |
| GET | `/api/feedback/summary` | reviewers | Count of New, for the menu badge |
| POST | `/api/feedback` | everyone | `subject` (max 255), `message` (max 5000); at most 10 per minute |
| PATCH | `/api/feedback/{id}` | reviewers | `status` (`new`, `in_review`, `resolved`), optional `remarks` (max 255) |
| DELETE | `/api/feedback/{id}` | sender while New, or reviewers | Soft delete (`void = 1`) |

Reviewers are `users.level` **superadmin** or **admin** (`FEEDBACK_REVIEWER_LEVELS` in `src/utils/roles.ts`, `isReviewer()` in the controller).

### Data
- Uses the existing **`feedback`** table; no migration.
  - `action` holds the status (`NULL` = New).
  - `remarks` holds the reply.
  - `void` is the soft delete.
  - `tel_no` is unused and saved as 0.
- The table is **latin1**, so it can't store emoji and some symbols. The controller saves once; if MySQL rejects a character (error 1366), it saves again without the characters latin1 can't hold, and **₱ becomes "PHP "**. Users no longer get a 500 error.
- A status-only update keeps the existing reply. Only a request that sends `remarks` changes it.

### Frontend
- Window events: `open-feedback` (open the dialog from anywhere), `feedback-sent`, `feedback-changed` (refresh lists and the badge).
- The page also refreshes on a feedback notification and when the tab becomes visible.
- Errors: a stale 403 or 404 refreshes the list; a 5xx shows a friendly message; a second click while sending is ignored.

---

## 3. Changed files

| Repo | Files |
|---|---|
| Frontend | `src/components/FeedbackLauncher.vue` (new), `src/views/pages/feedback/List.vue` (new), `src/composables/useFeedbackCount.ts` (new), `src/layouts/components/MobileNavDrawer.vue` (new), `src/plugins/1.router/FeedbackRoutes.ts` (new), `src/plugins/1.router/index.ts`, `src/layouts/components/DefaultLayoutWithHorizontalNav.vue`, `src/layouts/components/DefaultLayoutWithVerticalNav.vue`, `src/layouts/components/UserProfile.vue`, `src/navigation/horizontal/index.ts`, `src/navigation/vertical/index.ts`, `src/utils/roles.ts`, `src/composables/useNotifications.ts`, `src/App.vue` |
| Backend | `app/Http/Controllers/Feedback/FeedbackController.php` (new), `routes/api.php` |

No database migrations.

---

## 4. Deploying

1. Backend: deploy the code, then `php artisan route:clear`.
2. Frontend: `pnpm run build`.

> The Feedback tab appears for users as soon as this is deployed. Only the release notes wait for Jan 15 (see [RELEASES.md](RELEASES.md#3-hidden-releases)).

There are currently **no admin-level accounts**, only superadmins, so superadmins are the reviewers for now.

---

## 5. Testing

1. As any user, send feedback with **Include this page** ticked. It appears under My Feedback as New.
2. Put **₱** and an emoji in the message: it saves; ₱ becomes "PHP " and the emoji is dropped.
3. Withdraw it while New. Send another one.
4. As a superadmin, the side menu badge shows 1. **Respond** → In review with a reply. The sender gets a notification, and **Withdraw** is no longer offered to them.
5. Change only the status to Resolved: the reply stays.
6. At 390 px wide, the top menu is a drawer, and the Feedback tab doesn't cover page buttons.

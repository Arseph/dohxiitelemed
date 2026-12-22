# Telemed 1.9.0: a friendlier Home page

January 2027, week 1 (Jan 4–8). Shown in the app from **Jan 8, 2027**; built in December 2026. Follows [1.8.2](UPDATES-1.8.2.md); see [RELEASES.md](RELEASES.md).

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | n/a |
| Commits | `2f3cbc0`, `c9058c8` | none |
| Version | 1.9.0 in the changelog | n/a |

Frontend only.

---

## 1. What changed for users

### Banner
- **Greeting** by time of day and first name ("Good morning, Maria").
- A one-line summary of **today's consultations**, with a **Next** pill for the next one.
- **Desktop:** greeting, summary and **Refresh** on the left; the clock (smaller AM/PM) and date on the right, with a divider between them. **Phones** keep the stacked layout.
- The **Request** button was removed from the banner. New requests start from **My Requests → New request**.

### Sections
- "Request Teleconsultation" is renamed **My Requests**.
- The **camera check** runs only when the user clicks it; it no longer asks for camera access on every visit.
- Each tile has its own colour, used by its notifications too:

  | Section | Theme colour | Light | Dark |
  |---|---|---|---|
  | Start | `tele-start` | `#23845F` | `#38A97C` |
  | Join | `tele-join` | `#2C6CC4` | `#5A8FE0` |
  | Pending | `tele-pending` | `#B03A8A` | `#C65AB0` |
  | My Requests | `tele-requests` | `#8A6D1E` | `#B08D38` |

  New-request notifications use `tele-pending`; "started" uses `tele-join`. The palette was checked for colour-blind separation and contrast in both modes.

### Fixes
- The clock ticks every second but redraws once a minute, so the page does less work.
- Consultations that run past midnight are counted correctly.

---

## 2. Changed files

| Repo | Files |
|---|---|
| Frontend | `src/views/pages/homes/List.vue`, `src/plugins/vuetify/theme.ts`, `src/composables/useNotifications.ts`, `src/components/NotificationToasts.vue` |

---

## 3. Deploying

`pnpm run build`. Nothing on the backend.

> The Home changes are live as soon as this build is deployed. Only the release notes wait for Jan 8 (see [RELEASES.md](RELEASES.md#3-hidden-releases)).

---

## 4. Testing

1. Open Home at 1440 px wide: greeting and Refresh on the left, the time and date on the right.
2. At 390 px wide (a phone): everything stacks; nothing overflows.
3. Switch to dark mode: tile colours stay distinct and readable.
4. With a consultation later today, the summary shows the count and a **Next** pill.

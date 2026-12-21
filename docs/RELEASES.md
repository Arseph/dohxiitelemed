# Telemed releases and sprints

How versions, sprints and the in-app "What's new" dialog fit together.

---

## 1. Sprint schedule

| Period | Sprints | Release date |
|---|---|---|
| 2026 | Two per month: the 1st–15th and the 16th–end of month | Inside the sprint, when the work ships |
| From January 2027 | One per week, Monday–Friday | The sprint's Friday |

Each sprint gets one version. Work done ahead of its sprint is still listed under that sprint, so release notes follow the sprint plan rather than the order the code was written.

## 2. Release plan

| Sprint | Version | Date shown | Headline | Notes |
|---|---|---|---|---|
| Dec 2026, sprint 1 (Dec 1–15) | 1.8.0 | Dec 7 | Doctor schedules | [UPDATES-1.8.0](UPDATES-1.8.0.md) |
| Dec 2026, sprint 1 (Dec 1–15) | 1.8.1 | Dec 7 | Notifications you won't miss | [UPDATES-1.8.1](UPDATES-1.8.1.md) |
| Dec 2026, sprint 2 (Dec 16–31) | 1.8.2 | Dec 21 | Notifications, scheduling and medical history (includes teleconsultations that can't start) | [UPDATES-1.8.2](UPDATES-1.8.2.md) |
| Jan 2027, week 1 (Jan 4–8) | 1.9.0 | Jan 8 | A friendlier Home page | [UPDATES-1.9.0](UPDATES-1.9.0.md) |
| Jan 2027, week 2 (Jan 11–15) | 1.10.0 | Jan 15 | Send us feedback | [UPDATES-1.10.0](UPDATES-1.10.0.md) |
| Jan 2027, week 3 (Jan 18–22) | 1.11.0 | Jan 22 | Fairer requests for the same time | [UPDATES-1.11.0](UPDATES-1.11.0.md) |
| Jan 2027, week 4 (Jan 25–29) | 1.12.0 | Jan 29 | See what changed | [UPDATES-1.12.0](UPDATES-1.12.0.md) |

All of 1.8.2–1.12.0 is already in the code on `ced-forms` / `ced-formsback` (December 2026). The January versions are dated ahead and stay hidden from users until their date (section 3).

## 3. Hidden releases

`src/changelog.ts` holds every version with a `date`. The app only shows versions whose date has come:

- **What's new dialog:** lists released versions only.
- **Footer:** shows the newest released version (`releasedVersion()`), not `package.json`.
- **After sign-in:** the dialog opens once for the newest released version (see [1.12.0](UPDATES-1.12.0.md)). So each Friday's release is shown to everyone once, even to users who ticked "Don't show again" the week before.

| On | Footer shows | Hidden |
|---|---|---|
| Dec 21 2026 – Jan 7 2027 | 1.8.2 | 1.9.0 to 1.12.0 |
| Jan 8–14 | 1.9.0 | 1.10.0, 1.11.0, 1.12.0 |
| Jan 15–21 | 1.10.0 | 1.11.0, 1.12.0 |
| Jan 22–28 | 1.11.0 | 1.12.0 |
| Jan 29 onward | 1.12.0 | none |

Things to know:

- The date is checked against the **user's computer clock**. Nothing needs deploying on release day.
- Hidden means **not shown in the app**. The entries are still in the JavaScript sent to the browser, so don't put anything confidential in a future entry.
- Only the release notes are hidden. **The features themselves are live as soon as the code is deployed.** For example, the Feedback tab (1.10.0) appears for users as soon as this code reaches live, even though its notes appear on Jan 15. To keep a feature off until its sprint, hold back the deploy, or ask for a date switch on that feature.
- `package.json` is at 1.12.1: the newest planned version (1.12.0) plus a patch bump for later work folded into an already-released entry (1.8.2). It is ahead of what users see; the footer and dialog go by `src/changelog.ts`.
- Work for a sprint that has already been released can be added to that sprint's entry, as the "can't start" changes were added to 1.8.2. Users who already ticked "Don't show again" for that version are not shown it again.

## 4. Adding a release

1. Bump `version` in `package.json` (patch for fixes, minor for features).
2. Add an entry at the top of `changelog` in `src/changelog.ts`:
   ```ts
   // ---- February 2027, sprint 1 (Feb 1-5)
   {
     version: '1.13.0',
     date: '2027-02-05', // the sprint's Friday
     title: 'One-line headline',
     changes: [
       n('A new feature.'),
       i('A change to something that already existed.'),
       f('A bug that was fixed.'),
     ],
   },
   ```
   Write changes for users: what they can do now, not how it was built.
3. Add `docs/UPDATES-<version>.md` for the team: what changed, how it works, changed files, deploy steps and how to test.
4. Add the row to the tables in sections 2 and 3 of this file.

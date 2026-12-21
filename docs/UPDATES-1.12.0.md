# Telemed 1.12.0: see what changed

January 2027, week 4 (Jan 25–29). Shown in the app from **Jan 29, 2027**; built in December 2026. Follows [1.11.0](UPDATES-1.11.0.md); see [RELEASES.md](RELEASES.md).

| | Frontend (`dohxiitelemed`) | Backend (`telemed-backend`) |
|---|---|---|
| Branch | `ced-forms` | n/a |
| Commits | `621887b` | none |
| Version | 1.12.0 (`package.json` and changelog) | n/a |

Frontend only.

---

## 1. What changed for users

### What's new after sign-in
- **What's new** opens once after each sign-in, on the newest released version.
- **Don't show after sign-in until the next update:** ticking it skips the dialog at sign-in until a newer version is released, and then it shows once again. It's remembered per user in that browser.
- The **Version** link in the footer always opens it.

### Redesigned dialog
- A header with the version's **headline**, version number, **release date** and a **Your version** badge.
- **Desktop:** a timeline of versions on the left. **Phones:** a swipeable row of version chips, and the dialog fills the screen.
- Changes are grouped into **New** (green), **Improved** (blue) and **Fixed** (amber), with counts, and fade in one after another. The fade is off for users who ask for reduced motion.
- Works in dark mode; it uses the theme colours only.

### Release dates
- Every version has a release date by sprint (see [RELEASES.md](RELEASES.md)). Versions dated in the future are hidden, and the footer shows the newest released version.

---

## 2. How it works

- `src/changelog.ts`: each entry has `version`, `date`, `title` and `changes` (`{ kind: 'new' | 'improved' | 'fixed', text }`, written with the `n()`, `i()` and `f()` helpers).
  - `releasedChangelog()` returns the entries dated today or earlier on the user's clock.
  - `releasedVersion()` returns the newest of those.
- `src/components/WhatsNewDialog.vue` (new): the dialog, mounted once in the footer, with `open()` exposed.
- Showing it after sign-in:
  1. The auth store's `login` action sets `sessionStorage['telemed:whats-new-pending'] = '1'`.
  2. The dialog reads and clears it once the user is loaded, and opens unless hidden.
- **Don't show again** stores `localStorage['telemed:whats-new-hidden:<userId>'] = <released version>`. A newer released version doesn't match, so it shows again.
- `src/layouts/components/Footer.vue` shows `releasedVersion()` instead of `__APP_VERSION__`.

---

## 3. Changed files

| Repo | Files |
|---|---|
| Frontend | `src/components/WhatsNewDialog.vue` (new), `src/changelog.ts`, `src/layouts/components/Footer.vue`, `src/store/auth.store.ts`, `package.json` |

---

## 4. Deploying

`pnpm run build`. Nothing on the backend.

> After deploying, everyone sees What's new once at their next sign-in, showing the newest released version (1.8.2 until Jan 8).

**Local dev:** if the footer still opens the old dialog (changes showing as raw `{ "kind": … }` text), the dev server missed the file change. Restart `pnpm run dev` and hard-refresh (Ctrl+Shift+R).

---

## 5. Testing

1. Sign out and sign in: What's new opens on the newest released version.
2. Tick **Don't show…**, close, sign out and in: it doesn't open. The footer link still opens it, with the box ticked.
3. Untick it and close: it opens again at the next sign-in.
4. Move the computer's date to Jan 15, 2027 and reload: the footer shows 1.10.0, and the dialog opens at the next sign-in even though it was ticked before.
5. At 390 px wide, the dialog is full screen, and the version chips swipe.

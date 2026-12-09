# Telemed dev site on the live VM

A separate test copy of Telemed runs on the same VM as live. It has its own code, database, PHP workers and signaling server, so testing on it can't affect live users or data.

| | |
|---|---|
| Address | **https://192.168.1.75:8443** (office network only) |
| Branch | `main` (live runs `LIVE`) |
| Database | `telemed_db_dev` on `192.168.1.198` |
| Set up | 2026-12-09 |

---

## 1. Using it

1. Be on the office network. The VM is on `192.168.1.x`; laptops on `10.10.x` reach it too.
2. Open **https://192.168.1.75:8443**.
3. The first time, the browser warns about the certificate, because it was issued for `telemed.doh12.com`, not the IP. Click **Advanced → Proceed to 192.168.1.75 (unsafe)**. You only need to do this once per browser.
4. Log in with an account from `telemed_db_dev`, for example `testdoctor` or `testrhu` (ask the team lead for the password). Live accounts and passwords aren't on dev.

**What works:** login, every page, the API, live toasts and the bell (through the dev signaling server), and video calls.

**What doesn't:** browser push pop-ups. Browsers refuse push on a site with a certificate warning. Test push on a laptop dev setup (see `UPDATES-1.8.0.md`, section 7) or on live.

---

## 2. How it's set up

| Part | Live | Dev |
|---|---|---|
| Frontend code | `/var/www/dohxiitelemed` | `/var/www/dohxiitelemed-dev` |
| Backend code | `/var/www/telemed-backend` | `/var/www/telemed-backend-dev` |
| Branch | `LIVE` | `main` |
| Database | `telemed_db` | `telemed_db_dev` |
| nginx site | `telemed` (port 443) | `telemed-dev-8443` (port 8443) |
| PHP-FPM pool | `www`, up to 10 workers | `dev`, up to 2 workers (`/run/php/php8.3-fpm-dev.sock`) |
| Signaling server (pm2) | `telemed-socket`, `127.0.0.1:3000` | `telemed-socket-dev`, `127.0.0.1:3001` |
| `REALTIME_SECRET` | live's own | dev's own (live rejects it) |
| Scheduler (cron) | `schedule:run` in the live backend | `schedule:run` in the dev backend |

**Why dev has its own PHP pool:** dev can use at most 2 PHP workers, so even heavy testing can't take workers from live (see `SERVER-PHP-FPM.md`).

**Files outside the repos**

| File | Purpose |
|---|---|
| `/etc/nginx/sites-available/telemed-dev-8443` | nginx site on 8443, linked in `sites-enabled` |
| `/etc/php/8.3/fpm/pool.d/dev.conf` | the `[dev]` PHP-FPM pool |
| `/var/www/telemed-backend-dev/.env` | copy of live's `.env`, with the changes below |
| `/var/www/dohxiitelemed-dev/.env` | `VITE_SERVER_URL=https://192.168.1.75:8443` |
| `/var/www/dohxiitelemed-dev/signaling-server/.env` | dev `REALTIME_SECRET`, `PORT=3001` |
| `~/update-telemed-dev.sh` (user `dbms-employeeportal`) | update script (section 3) |
| ufw rules | allow 8443/tcp from `10.0.0.0/8` and `192.168.0.0/16` only |

**Dev backend `.env`: differences from live**

```
APP_NAME="Telemed DEV"
APP_URL=https://192.168.1.75:8443
DB_DATABASE=telemed_db_dev
REALTIME_URL=http://127.0.0.1:3001
REALTIME_SECRET=<its own value>
```

Everything else, including the Firebase service account, is the same as live. Never copy the dev `.env` back to live.

**How the frontend finds the server:** `src/globals.ts` uses `VITE_SERVER_URL` from `.env` when it's set, and the live address otherwise. Live and the Android app leave it empty.

---

## 3. Updating dev to the latest `main`

As user `dbms-employeeportal`, no sudo needed:

```bash
~/update-telemed-dev.sh
```

It takes about 2 minutes. It:
1. Pulls `main` into the dev backend, runs `composer install` and clears the config cache.
2. Lists any **new migrations** from this update, with a command for each. It does **not** run them.
3. Pulls `main` into the dev frontend, installs packages and builds.
4. Restarts `telemed-socket-dev`.

**Migrations:** run each one listed, one at a time, from `/var/www/telemed-backend-dev`:

```bash
php artisan migrate --path=database/migrations/<file>.php
```

Never run a plain `php artisan migrate` on dev. `telemed_db_dev` has unrelated pending migrations that would run too.

**Workflow:** merge into `main` → run `~/update-telemed-dev.sh` → test on dev → merge into `LIVE` and deploy to live.

Both dev copies are set to `pull.rebase = true`, so local commits in them don't block a pull.

---

## 4. Useful commands

```bash
pm2 status                                   # both signaling servers
pm2 logs telemed-socket-dev --lines 50       # dev signaling log
tail -f /var/www/telemed-backend-dev/storage/logs/laravel.log   # dev backend log
cd /var/www/telemed-backend-dev && php artisan config:clear      # after editing the dev .env
```

After editing the dev frontend `.env`, rebuild it: run `~/update-telemed-dev.sh`, or `npx -y pnpm@8.6.2 run build` in `/var/www/dohxiitelemed-dev`.

---

## 5. Reaching it from outside the office

It isn't reachable from outside today. To open it up:

1. The network team forwards TCP **8443** from the public IP `180.193.207.212` to `192.168.1.75`.
2. Allow it in ufw: `sudo ufw allow 8443/tcp`.
3. Set `VITE_SERVER_URL` and the backend `APP_URL` to `https://180.193.207.212:8443`, then rebuild.

Anyone on the internet could then open the dev login page. Using `telemed.doh12.com:8443` would also need the forward; that domain goes through Cloudflare, which gives error 522 until 8443 is forwarded.

---

## 6. Troubleshooting

| Symptom | Likely cause |
|---|---|
| `ERR_CONNECTION_TIMED_OUT` | Not on the office network, or the ufw rule is missing: `sudo ufw status \| grep 8443` |
| Certificate warning | Expected; see section 1 |
| Page loads, every API call fails with 401 | Logged in with a live account, or the token is from before a database switch. Log out and log in with a dev account. |
| 500 on API calls | See the dev backend log; also check `ls -ld storage/logs` is group-writable |
| No live toasts | `pm2 status` should show `telemed-socket-dev` as online |
| Build failed | `/tmp/telemed-dev-build.log` |

---

## 7. Removing the dev site

```bash
pm2 delete telemed-socket-dev && pm2 save
crontab -e        # delete the telemed-backend-dev line
sudo rm /etc/nginx/sites-enabled/telemed-dev-8443 /etc/nginx/sites-available/telemed-dev-8443
sudo nginx -t && sudo systemctl reload nginx
sudo rm /etc/php/8.3/fpm/pool.d/dev.conf
sudo php-fpm8.3 -t && sudo systemctl reload php8.3-fpm
sudo ufw delete allow from 10.0.0.0/8 to any port 8443 proto tcp
sudo ufw delete allow from 192.168.0.0/16 to any port 8443 proto tcp
sudo rm -rf /var/www/dohxiitelemed-dev /var/www/telemed-backend-dev
```

None of these touch live or `telemed_db`.

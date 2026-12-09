# Live server: PHP worker limit raised from 5 to 10

| | |
|---|---|
| Date | 2026-12-09 |
| Server | live Telemed VM (`telemed.doh12.com`, public IP `180.193.207.212`) |
| File | `/etc/php/8.3/fpm/pool.d/www.conf` |
| Backup | `/etc/php/8.3/fpm/pool.d/www.conf.bak-2026-12-09` |
| Downtime | none (`reload`, not `restart`) |

---

## 1. What changed

Every API request (loading lists, saving forms, logging in, notifications) is handled by a PHP-FPM **worker**. Each worker handles one request at a time. When all workers are busy, new requests wait in line: they don't fail, they just get slower.

| Setting | Before | After | Meaning |
|---|---|---|---|
| `pm.max_children` | 5 | **10** | Most workers that can run at once |
| `pm.start_servers` | 2 | 3 | Workers started when PHP starts |
| `pm.min_spare_servers` | 1 | 2 | Idle workers kept ready |
| `pm.max_spare_servers` | 3 | 5 | Most idle workers kept before extras are stopped |

`pm = dynamic` and `request_terminate_timeout = 300` were not changed.

---

## 2. Why

- **5 workers is a small ceiling.** A few slow requests at once, such as exports, PDFs or a request stuck on the database, could make everyone else wait.
- **Every PHP site on this VM shares this one pool.** All of them run the same Telemed backend:

  | nginx site | Address | Notes |
  |---|---|---|
  | `telemed` | `telemed.doh12.com` | live |
  | `telemed-ip` | `180.193.207.212` | live by IP |
  | `telemed-admin-lan` | `192.168.1.75` | admin on the LAN |
  | `dbms` | `telemed-backend.dohsox.com` | old, expired domain |
  | `telemed-dev` | `telemed-dev.doh12.com` | old, serves the live build and backend; not a separate dev site |

- **There is memory to spare.** A worker uses about 30–60 MB, so 10 workers use at most about 300–600 MB. The VM has 3.8 GB RAM, with about 2.1 GB available before the change.

---

## 3. Checks after the change

- `php-fpm8.3 -t`: config valid.
- PHP-FPM is active, and started 3 workers as configured.
- 20 API requests sent at the same moment: all 20 answered, each within 0.7 s.
- The live site loads normally.

---

## 4. Undo

```bash
sudo cp /etc/php/8.3/fpm/pool.d/www.conf.bak-2026-12-09 /etc/php/8.3/fpm/pool.d/www.conf
sudo php-fpm8.3 -t
sudo systemctl reload php8.3-fpm
```

---

## 5. Capacity at the time of the change

Measured on 2026-12-09, for reference.

| Item | Value |
|---|---|
| CPU / RAM / disk | 4 cores / 3.8 GB / 76 GB free |
| API request time | about 0.2 s |
| Database round trip (`192.168.1.198`) | about 3 ms |
| opcache | on |
| Busiest minute today | 113 requests (about 2 per second) |
| Internet, measured to Cloudflare | 31 ms latency, 324–450 Mbps down, 171–308 Mbps up, no sign of a cap |

**Video calls.** Calls are 1-to-1 WebRTC.
- **Direct calls:** the video goes straight between the two browsers and doesn't load the server.
- **Relayed calls:** when a direct connection isn't possible, video goes through the TURN server on this VM (`180.193.207.212:3478`). Each relayed call uses about 3 Mbps in and 3 Mbps out. The measured upload allows roughly **40–50 relayed calls at once**.

The speed test used HTTPS, so it doesn't show whether the network team limits UDP port 3478 or the relay port range separately. No call problems have been reported.

---

## 6. If a dev site is added on this VM later

Give the dev site **its own PHP-FPM pool** (for example `pool.d/dev.conf` with its own socket and `pm.max_children = 2`), and point the dev nginx site at that socket. Dev testing can then never take workers from live.

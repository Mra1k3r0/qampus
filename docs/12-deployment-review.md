# Deployment review

Scope: CCIT 106 group lab, deploy Qampus to a custom domain. Checked on 2026-11-25 against the live site, the repository, and `docs/08-deployment.md`, `docs/08a-pterodactyl-tunnel.md`. Read-only review. This file does not replace the submitted PDF.

## 1. Verified on the live site

| Check | Result | Evidence |
| --- | --- | --- |
| Public URL | Works | `https://qampus.dpdns.org/` returns 200 |
| Health | OK | `/health` returns `{"status":"ok","db":"ok"}` |
| Display API | OK | `/api/display` returns JSON with 4 services |
| HTTPS certificate | Valid | CN `qampus.dpdns.org`, Let's Encrypt YE1, expires 2027-01-23 |
| HTTP to HTTPS | Works | `http://` returns 301 to `https://qampus.dpdns.org/` |
| HSTS | Present | `max-age=63072000; includeSubDomains; preload` |
| Canonical and Open Graph | Correct domain | Both use `https://qampus.dpdns.org/` |
| Login | Works | Staff login returns 303 to `/staff/queue` |
| Auth page cache | Fixed | `/login` returns `Cache-Control: no-store` |
| www host | Fixed | `https://www.qampus.dpdns.org/health` returns 301 to the apex, which returns 200 |

The www name is a proxied record that resolves to Cloudflare proxy addresses, and `/health` returns the same JSON as the apex. It was DNS-only at first, which is why 443 failed with no data of the requested type.

A redirect rule sends HTTPS requests for www to the apex with the path and query string kept, so there is one canonical host. The apex is what serves pages, and HSTS with `includeSubDomains` upgrades www for browsers that have seen the apex.

Term check: the setup is a **Cloudflare Tunnel** (cloudflared), an outbound tunnel. Cloudflare's edge is the reverse proxy in front of the app. "Reverse proxy tunnel" is not the product term.

## 2. Part 1 code changes

| Required change | Status | Where |
| --- | --- | --- |
| Read `process.env.PORT` | Done | `src/config.js:44`, also `SERVER_PORT` fallback |
| `trust proxy` and secure cookie in production | Done | `src/app.js:84`, `src/config.js:28`, `src/config.js:40` rejects `COOKIE_SECURE=false` in production |
| Database-backed session store | Done | `src/core/session-store.js` (`SQLiteStore`), cleanup in `src/server.js:32` |
| Secrets in env, `.env` ignored | Done | `src/config.js`, `.gitignore` ignores `.env` and `.env.*` |
| MySQL TLS and `connectionLimit: 5` | Not applicable | The app uses SQLite through `better-sqlite3`, single connection, WAL |
| Start script runs `node` | Done | `package.json:25` is `node src/server.js` and `main` is `src/server.js`. The panel egg runs that file itself, so `npm start` never runs and `prestart` never fires. `npm run build` (same script as `build:assets`) must be run after clone and after any CSS or JS change before uploading to the panel |

The MySQL item is the one place the lab sheet and this project do not match. Do not pretend the app has a MySQL pool. State the stack, why SQLite was chosen, and how the production concerns the item was guarding (transport security, bounded connections, one writer) are handled instead: HTTPS at the edge, one process, WAL, `busy_timeout`.

## 3. Part 3 document readiness

| Required section | Status |
| --- | --- |
| 1. Cover with live URL and member names | Done, three members with roles |
| 2. Services and costs | Done, host on the free tier at 512 MB RAM and 1 GB storage, every service PHP 0 |
| 3. Procedure with captioned screenshots | Ten steps written, eight screenshot slots marked |
| 4. DNS table (type, name, value, TTL, purpose) | Done, NS pair, Tunnel record for the apex, Tunnel record for www, both proxied |
| 5. Environment variable names, no values | Done, 18 names, no values |
| 6. Three problems with real errors | Done, www 443 failure, the A record dialog, the redirect loop |
| 7. Redeploy and rollback | Done, Git pull, panel restart, tag rollback, database backup |
| 8. Contribution log | Done, work per member, typed names and date |

Two items are written without a number: the group number is not on the cover, and the host cost points at the billing receipt. Both come from the group, not from the repository or the live site.

## 4. Risks before submission

1. **Demo accounts are live with a public password.** `staff@my.cspc.edu.ph` with `QueueDemo2026!` signed in on the public site during this review. The seed runs whenever the service table is empty, production included (`src/server.js:100`). Anyone who reads the README can take the staff or office head account. Rotate the staff and admin passwords, or disable the demo seed for production, before the link is graded. Keep one student account for the checker.
2. **Session secret fallback.** `src/config.js:26` falls back to a public constant and the guard only checks length. Confirm `SESSION_SECRET` is set in the panel. If it is not, set it and restart; everyone gets logged out once.
3. **Tunnel token in argv.** `src/tunnel.js` passes `--token` on the command line, readable in `/proc` by the same user. Low risk on a single-tenant panel, but do not put the token in the submitted PDF or a screenshot.
4. **JSON-LD injection is latent.** `views/layouts/app.ejs:65` writes `JSON.stringify` with a raw tag. A live probe with `</script>` was normalized by Cloudflare or Express and stayed inert, so this is not confirmed exploitable, but escaping `<`, `>`, `&` is a three-line fix.
5. **Costs and receipt.** The sheet asks for the registrar, plan, and price, and says keep the receipt. A free `dpdns.org` subdomain may not count as a registered domain. Have an answer ready, or register a cheap paid domain and point the tunnel at it.

## 5. Small docs drift

- `docs/08-deployment.md` targets Railway or Render (`/data/app.db`), while `docs/08a-pterodactyl-tunnel.md` matches the real host. The submission follows 08a.
- The README demo password is the same one live. If the credential is rotated, update the README or the checker will fail.
- `.nvmrc` was removed; `engines` allows 22.12 or newer, and the panel egg version is unknown. Confirm what the panel runs. `better-sqlite3` is native, so a version mismatch is the most likely rebuild failure.
- Commit `79bd115` briefly set `sameSite=none` on HTTPS and allowed Google origins in `frame-ancestors` with `frameguard` off. It was restored to `sameSite=lax`, `frame-ancestors 'none'`, and `X-Frame-Options: DENY` before this review, matching NFR-02 and `11a`. The commit also added `npm run build` and deleted `.nvmrc`; `08b-local-lan-fallback.md` is the LAN runbook.

## 6. Verdict

The deployment works end to end: bare domain, www, HTTPS, HTTP redirect, health, sessions, and login all pass from the public internet. The code meets five of the six Part 1 changes, with MySQL being not applicable. The Part 3 document is written and ready to export once the screenshots are dropped in. The demo-account exposure is the one issue I would fix before sharing the link.

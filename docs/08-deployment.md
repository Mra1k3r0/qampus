# Deployment: Student Queueing System

Stack: Express 4, EJS, better-sqlite3, express-session, bcryptjs, zod. Node 22. Target: public URL for a one-day showcase with data that must survive the demo window.

## 1. Recommendation

- Primary: Pterodactyl with Cloudflare Tunnel. One process, a persistent `data` volume, and a dashboard-managed hostname. Setup: `docs/08a-pterodactyl-tunnel.md`.
- Hosted fallback: Railway trial with a persistent volume, or Render plus Turso when a disk is unavailable. Region list: https://docs.railway.com/reference/regions. Render limits: https://render.com/docs/free.
- Tradeoff: Railway with a volume gives file-backed SQLite persistence with almost no code change, while Render free survives only if data lives in Turso, which requires a small data-layer change and network dependency.

## 2. Environment variables

| Variable | Production value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables secure cookie defaults. |
| `PORT` | injected by host | Do not hardcode in production. |
| `DATABASE_PATH` | `/data/app.db` | Must be on the mounted volume. |
| `SESSION_SECRET` | 32+ random bytes | Generate once, store in host secrets. |
| `PUBLIC_BASE_URL` | `https://<host>` | Used for canonical links, sitemap, and redirects. |
| `COOKIE_SECURE` | `true` | Requires HTTPS; see https://expressjs.com/en/advanced/best-practice-security/. |
| `TZ` | `Asia/Manila` | Keeps displayed times and logs consistent. |
| `TURSO_DATABASE_URL` | unset by default | Fallback only, `libsql://...`. |
| `TURSO_AUTH_TOKEN` | unset by default | Fallback only, keep secret. |
| `MAIL_DRIVER` | `brevo` | Production refuses anything else; `ethereal` only outside production. |
| `MAIL_FROM` | `Qampus <no-reply@mail.your-domain>` | Must be a sender the Brevo account verified. |
| `MAIL_REPLY_TO` | unset by default | Optional reply address. |
| `BREVO_API_KEY` | host secret | Brevo HTTPS API key; required in production. |
| `MAIL_ENCRYPTION_KEY` | 32-byte base64 | Seals queued payloads at rest; required in production. |
| `AUTH_PEPPER` | 32+ character secret | Keys challenge and throttle hashes; required in production. |
| `OTP_TTL_MINUTES` | `10` | Verification and reset code lifetime. |
| `OTP_MAX_ATTEMPTS` | `5` | Wrong codes before the challenge is superseded. |
| `OTP_RESEND_COOLDOWN_SECONDS` | `60` | Wait before a new code can be requested. |
| `SEED_PASSWORD` | 16+ character secret | Password for every seeded account. Required before the first production seed; the demo password is refused. |
| `ADMIN_TEMP_LOGIN` | `false` | Temporary admin bootstrap. Set `true` with `ADMIN_TEMP_PASSWORD` only while rotating the admin password. |
| `ADMIN_TEMP_PASSWORD` | unset by default | Accepted only for the admin whose password has never been changed, and retires after the first change. |
| `HONEYPOT_ENABLED` | `true` in production | Hidden bot field on login and register. Set `false` to disable it without a code change; set `true` outside production to test it. |
| `TURNSTILE_ENABLED` | `false` | Turns the login and register bot check on. |
| `TURNSTILE_SITE_KEY` | widget site key | Public key rendered in the widget; required when enabled. |
| `TURNSTILE_SECRET_KEY` | host secret | Server key for siteverify; required when enabled. |

```dotenv
NODE_ENV=production
PORT=8080
DATABASE_PATH=/data/app.db
SESSION_SECRET=replace-with-32-plus-random-bytes
PUBLIC_BASE_URL=https://your-app.up.railway.app
COOKIE_SECURE=true
TZ=Asia/Manila
# Account mail
MAIL_DRIVER=brevo
MAIL_FROM=Qampus <no-reply@mail.your-domain>
BREVO_API_KEY=replace-with-brevo-api-key
MAIL_ENCRYPTION_KEY=replace-with-32-byte-base64-key
AUTH_PEPPER=replace-with-32-plus-character-pepper
# Seeded accounts and temporary admin bootstrap
SEED_PASSWORD=replace-with-seed-password
ADMIN_TEMP_LOGIN=false
ADMIN_TEMP_PASSWORD=
# Turso fallback only
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=
# Cloudflare Turnstile and the hidden bot field on login and register
TURNSTILE_ENABLED=false
TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
HONEYPOT_ENABLED=true
```

## 3. Build and start

Railway (Nixpacks) reads `engines.node` in `package.json`; pin Node 22. There is no `.nvmrc`, so the `engines` field is the only version source.

```text
Build:      npm ci && npm run build
Pre-deploy: npm run db:migrate
Start:      npm start
```

`npm start` also runs `prestart`, which rebuilds the asset bundles. Keep `npm run build` in the build step so a failed asset build fails the deploy before promotion.

Render free uses the same commands. Set build to `npm ci`, start to `npm start`, health check path to `/health`.

The server must bind explicitly, since hosts route only to the provided port:

```js
const port = Number(process.env.PORT) || 8080;
app.listen(port, "0.0.0.0", () => console.log(`listening on ${port}`));
```

## 4. SQLite pragmas and path rules

```js
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");
db.pragma("busy_timeout = 5000");
db.pragma("foreign_keys = ON");
```

- Open the database once at process start and reuse the connection. `better-sqlite3` is synchronous, so one connection serializes writes.
- WAL, `busy_timeout`, and `foreign_keys` behavior: https://sqlite.org/wal.html and https://sqlite.org/pragma.html.
- `journal_mode = WAL` creates `app.db-wal` and `app.db-shm`. They must sit beside `app.db` on the same volume, so never point `DATABASE_PATH` at a temp or read-only path.
- Run exactly one replica. A second process writing the same volume risks lock errors and duplicate seed work.
- Apply migrations as a single writer before traffic, not from every request.

## 5. Migration, seed, and demo reset

```text
npm run db:migrate  # creates tables if absent, records applied versions
npm run db:seed     # idempotent baseline rows, safe to rerun
npm run demo:reset  # clears queue rows and reseeds demo accounts; DEMO_SEED_TICKETS=true adds the 6 demo tickets
```

- Set `SEED_PASSWORD` before the first seed on a production database. Seeding refuses to run in production without it, and refuses the demo password. Outside production it falls back to the demo password.
- To rotate the admin password on a running server without shell access, set `ADMIN_TEMP_LOGIN=true` and `ADMIN_TEMP_PASSWORD`, sign in as the admin with that password, and the app redirects to `/admin/password`. Saving a new password bumps `session_version`, signs out other sessions, stamps `password_changed_at`, and leaves the demo password dead. The temp password stops working after that first change even if the toggle is still on; clear `ADMIN_TEMP_PASSWORD` and set `ADMIN_TEMP_LOGIN=false` anyway.
- Guard every seed write with `INSERT ... ON CONFLICT DO NOTHING` or a version check.
- `demo:reset` is destructive. Require `--confirm`, take a backup first, and refuse when `NODE_ENV=production` unless `ALLOW_DEMO_RESET=1`.
- Backup before reset: `sqlite3 "$DATABASE_PATH" ".backup '/data/app.db.bak'"`.

## 6. Health check and smoke test

`GET /health` returns `200` with JSON only when the process is serving, `SELECT 1` succeeds, and the schema version is current. It does not write on every poll. Return `503` with `{"status":"degraded","db":"unavailable"}` otherwise.

```text
curl.exe -fsS https://HOST/health
curl.exe -fsS https://HOST/api/display
```

`/api/display` must return valid JSON with the waiting count. Check it with the actual public URL, not localhost, before announcing the link.

## 7. Pre-demo checklist

| When | Checks |
|---|---|
| T-24h | Deploy the release tag; volume mounted; public `/health` is 200; `/api/display` returns JSON; staff login works; two test tickets survive a redeploy; free trial expiry and quota checked at https://docs.railway.com/pricing/free-trial. |
| T-3h | Restart the service and confirm data persists; run seed check; verify `TZ` output; confirm `SESSION_SECRET` unchanged; test on mobile data; download a database backup. |
| T-30m | Hit `/health` and `/api/display`; log in once; create and call one ticket; open `https://HOST` on the demo device; keep the local fallback ready. |

## 8. Rollback

1. Tag each release, for example `demo-2026-10-21`.
2. Before changes, snapshot the database: `sqlite3 /data/app.db ".backup '/data/app.db.bak'"`. Use the platform volume backup if available (https://docs.railway.com/volumes).
3. Redeploy the previous tag and keep the volume mounted; do not recreate it.
4. If data is corrupted, stop the service, restore `app.db.bak` to `/data/app.db`, delete stale `app.db-wal` and `app.db-shm` only after the process is stopped, then start.
5. Recheck `/health`, `/api/display`, and one login before reopening the URL.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Ephemeral disk on Render free (https://render.com/docs/free) | Data lost on redeploy or restart | Use Turso, or use Railway primary. |
| Cold starts and idle spin-down on Render free (https://render.com/docs/free) | Slow first request during demo | Warm up at T-30m; keep Railway primary. |
| `better-sqlite3` native build failure | Deploy fails on host | Pin Node 22, use prebuilt binaries, run `npm ci` in the host build. |
| Trial expiry or quota | Service stops mid-demo | Confirm expiry at https://docs.railway.com/pricing/free-trial; keep Render plus Turso ready. |
| Timezone mismatch | Wrong times on display | Set `TZ=Asia/Manila` and store UTC timestamps. |
| In-memory session store | Logout on restart or second instance | Use a SQLite or database-backed session store; one replica. |
| Single volume | Disk loss stops the app | Back up before the demo; keep a copy off the host. |
| Turso migration effort | Fallback is not instant | Accept `@libsql/client` differences; test the fallback path at T-24h. |

## 10. Local fallback runbook

If both hosted options fail, the laptop becomes the server on the venue LAN. The environment, start commands, and the development-mode exception are in `08b-local-lan-fallback.md`.

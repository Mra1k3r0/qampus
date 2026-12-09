# Qampus

Server-rendered queueing system for the CSPC CCIT 106 ~~midterm~~ final project. Node.js 22.12 or newer, Express 4, EJS, and SQLite through better-sqlite3.

[![Node.js](https://img.shields.io/badge/node-22.12%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![CI](https://github.com/freedomsociety/qampus/actions/workflows/ci.yml/badge.svg)](https://github.com/freedomsociety/qampus/actions/workflows/ci.yml)

Live site: <https://qampus.site>

## Requirements

- Node.js 22.12 or newer. [`package.json`](package.json) declares `engines.node`.
- npm 10 or newer

## Setup

```bash
npm ci
npm start
```

On the first start the app creates `data/cspc_queue.sqlite`, applies the schema, and seeds the demo data, because the server seeds whenever the services table is empty. It listens on `http://localhost:3000`, and `/health` returns `{"status":"ok","db":"ok"}`.

A `.env` file is optional in development. Copy [`.env.example`](.env.example) to `.env` when you need a different port, a real `SESSION_SECRET`, mail settings, or the hours flag below.

Account mail uses Ethereal in development and Brevo in production. Registration sends an 8-digit code, and the server log prints an Ethereal preview URL you can open to read it. Production requires the mail keys and a verified sender domain; see [the deployment guide](docs/08-deployment.md).

## Environment

| Variable | Default | Notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` enforces a strong secret and secure cookie |
| `PORT` | `3000` | HTTP port |
| `DATABASE_PATH` | `data/cspc_queue.sqlite` | SQLite file, created on first run |
| `SESSION_SECRET` | development fallback | At least 32 characters in production |
| `COOKIE_NAME` | `cspc_queue.sid` | Session cookie name |
| `SESSION_MAX_AGE_MS` | `28800000` | 8 hours |
| `COOKIE_SECURE` | `false` | Forced on in production |
| `QUEUE_ENFORCE_HOURS` | `true` | Joining respects Mon to Fri and 08:00 to 17:00 Manila. Set `false` for demos outside office hours |
| `LOG_LEVEL` | `info` | pino level, `silent` in tests |
| `MAIL_DRIVER` | `ethereal` | `brevo` is required in production; tests use `memory` |
| `MAIL_FROM` | Qampus sender | Must be on the verified Brevo domain in production |
| `BREVO_API_KEY` | empty | Required when `MAIL_DRIVER=brevo` |
| `MAIL_ENCRYPTION_KEY` | dev fallback | 32-byte base64 key; required in production |
| `AUTH_PEPPER` | dev fallback | 32+ character HMAC key; required in production |
| `OTP_TTL_MINUTES` | `10` | Verification and reset code lifetime |
| `OTP_MAX_ATTEMPTS` | `5` | Wrong-code tries before the code is replaced |
| `OTP_RESEND_COOLDOWN_SECONDS` | `60` | Minimum wait before another code |
| `SEED_PASSWORD` | demo password outside production | Password for every seeded account; required before the first production seed, and refused if it equals the demo password |
| `ADMIN_TEMP_LOGIN` | `false` | Temporary admin bootstrap; set `true` with `ADMIN_TEMP_PASSWORD` only while rotating the admin password |
| `ADMIN_TEMP_PASSWORD` | empty | Accepted for the admin only until the first password change |

## Scripts

| Command | Purpose |
| --- | --- |
| `npm start` | Build the CSS and JS bundles, then start the server |
| `npm run build` | Rebuild the hashed CSS bundle and page bundles |
| `npm run dev` | Rebuild assets, then start with `node --watch` |
| `npm test` | Full Vitest and Supertest run |
| `npm run test:watch` | Vitest in watch mode |
| `npm run lint` | ESLint over the app source, tests, and scripts |
| `npm run demo:reset` | Rebuild the deterministic demo database |
| `npm run demo:verify` | Check the demo counts and password hash |
| `npm run db:migrate` | Apply schema migrations |
| `npm run db:seed` | Seed an existing database |
| `npm run db:reset` | Delete the database file, migrate, and seed |
| `npm run load` | Fetch `/health` repeatedly with Node 22 fetch |

## Demo accounts

Every demo account uses the password `QueueDemo2026!` when `SEED_PASSWORD` is unset, and is seeded as verified.

| Role | Email |
| --- | --- |
| Staff | `staff@my.cspc.edu.ph` |
| Office head | `admin@my.cspc.edu.ph` |
| Student | `student1@my.cspc.edu.ph` to `student6@my.cspc.edu.ph` |

The seed creates 4 services (REG 8 min, CSH 5 min, SCH 10 min, LIB 4 min), one counter per service, 1 staff, 1 office head, 6 students, and an empty queue. Set `DEMO_SEED_TICKETS=true` on a fresh database or `demo:reset` to add the 6 demo tickets. In production, seeding refuses to run without `SEED_PASSWORD`, so the demo constant is only the development fallback. The admin password can be rotated without shell access with `ADMIN_TEMP_LOGIN` plus `ADMIN_TEMP_PASSWORD`; see [the deployment guide](docs/08-deployment.md).

## Demo walkthrough

1. Run `npm run demo:reset` on demo day. The queue starts empty; tickets you join carry the current Manila service date, so the board only shows today's rows. Set `DEMO_SEED_TICKETS=true` before the reset to add the 6 demo tickets.
2. Outside Mon to Fri 08:00 to 17:00 Manila, start with `QUEUE_ENFORCE_HOURS=false npm start` in bash, or `$env:QUEUE_ENFORCE_HOURS='false'; npm start` in PowerShell, or the join buttons refuse.
3. Sign in as `student1@my.cspc.edu.ph` and open `/queue`. Join Registrar to create ticket `REG-001`, then open it; joining Registrar again reports that you already hold one. With `DEMO_SEED_TICKETS=true` the seed already creates `REG-001`, so open it instead.
4. In a private window or another browser, sign in as `staff@my.cspc.edu.ph`, open `/staff/queue`, and press Call next for that window.
5. The student ticket page updates within 10 seconds, shows "Your turn", and plays the two chime call alert. Tap the page once before the call, because browsers block audio until a gesture; the `Sound on` toggle above the ticket shows and saves the choice, and turns into `Turn on sound` if the browser blocks playback.
6. Sign in as `admin@my.cspc.edu.ph` to manage windows and staff accounts at `/admin/services` and `/admin/staff`.

## Tests

```bash
npm test
npm run lint
npm run demo:verify
```

Unit tests pin the pure rules (codes, position, ETA, transitions, schemas, time). Integration tests run Supertest against a real SQLite file per worker and cover routing, sessions, CSRF, authorization, rate limits, and database constraints. There is no browser end-to-end suite; the call alert sound needs a real browser and a listener, which is manual test M04 in the project test plan.

## Continuous integration

Every pull request and push to `master` runs [the CI workflow](.github/workflows/ci.yml) on Node 22 and Node 24. Each job checks lint, tests, generated asset drift, and the demo reset and verify path. It does not deploy.

## Troubleshooting

- The board is empty: that is expected after a reset. Join a ticket as a student and reload.
- Joining is refused: the window is closed by day or time. Start with `QUEUE_ENFORCE_HOURS=false` for a demo.
- No alert sound: browsers block audio until the visitor interacts. Tap the page or the `Sound on` toggle, and check the tab is not muted.
- The port is taken: `PORT=3001 npm start`.
- You want a clean database: `npm run demo:reset`, or delete `data/cspc_queue.sqlite*` and restart.

## Layout

```text
src/
  app.js          createApp({ db, config })
  server.js       migrate, seed when empty, listen, cleanup, shutdown
  routes.js       home, health, feature routers
  config.js       env parsing and production guards
  core/           db, schema, errors, logger, security, sessions, validation, audit, context, time, seed
  modules/auth/   register, verification, password reset, login, logout
  modules/queue/  student queue routes, dashboard, join and leave
  modules/tickets/ ownership, position, ETA, transitions, audit
  modules/staff/  call, recall, start, serve, no-show
  modules/admin/  service windows and staff accounts
  modules/display/ public board and JSON
public/           css, js, icons, images, audio
views/            layouts, pages, partials
scripts/          db, demo, load
tests/            unit, integration, helpers, fixtures
```

The full design, test plan, and traceability documents live in the repository [docs](docs/) folder and are not part of this test bundle.

## Data model

The entity diagram, the key constraints, and the ticket expiry sweep live in [the schema and expiry notes](docs/02b-schema-and-expiry.md). The column list is in [the architecture doc](docs/02-architecture.md), section 4.

## Security notes

- Every POST requires a `_csrf` field that matches the session token with a timing-safe compare.
- Helmet sets a self-only CSP, `X-Frame-Options: DENY`, and `nosniff`.
- Login is limited to 10 attempts per 15 minutes per IP; register to 5 per hour per IP. Verification and reset POSTs are limited per IP and per account.
- New accounts stay unverified until the emailed 8-digit code is entered. Codes are hashed, expire in 10 minutes, and are stored as ciphertext in the mail outbox. A reset ends every old session.
- Sessions live in SQLite. The cookie is HttpOnly, SameSite=Lax, and Secure in production. Login regenerates the session and logout destroys it.
- Role checks and ticket ownership run on the server. Another student's ticket returns 404, not 403.
- Every state change writes an audit row. Time is Asia/Manila for service dates, stored as UTC ISO strings.

## Authors

| | Name | GitHub |
| :---: | --- | --- |
| [<img src="https://github.com/EC0brero03.png?size=80" width="40" height="40" alt="Emmanuelle Christian Obrero" />](https://github.com/EC0brero03) | Emmanuelle Christian Obrero | [@EC0brero03](https://github.com/EC0brero03) |
| [<img src="https://github.com/JGBalbuena21.png?size=80" width="40" height="40" alt="John Gilbert Balbuena" />](https://github.com/JGBalbuena21) | John Gilbert Balbuena | [@JGBalbuena21](https://github.com/JGBalbuena21) |
| [<img src="https://github.com/Mra1k3r0.png?size=80" width="40" height="40" alt="John Paul Caigas" />](https://github.com/Mra1k3r0) | John Paul Caigas | [@Mra1k3r0](https://github.com/Mra1k3r0) |

> [!NOTE]
> This is a student project for CSPC CCIT 106. It is not an official CSPC system and is not operated or endorsed by Camarines Sur Polytechnic Colleges.

## License

MIT. See [LICENSE](LICENSE).

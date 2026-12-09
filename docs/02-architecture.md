# 02 Architecture: Student Queueing System

Status: implemented for Round 1, including stale-ticket expiry. Scope: one Node process, one SQLite file, server-rendered EJS, public display board.

## 1. Decision summary

| Decision | Choice | Reason |
| --- | --- | --- |
| Runtime | Node.js 22 LTS | Course target, stable, broad host support |
| Web framework | Express 4.21 | Course stack, explicit middleware order |
| View layer | EJS 3 with head/nav/foot partials | Course stack, escaped output by default |
| Database | SQLite via better-sqlite3 | No MySQL on the demo machine, file backup is simple, transactions are synchronous |
| Session store | Custom SQLite store in the same file | No MemoryStore in production, no second service |
| Validation | zod schemas at the route boundary | One source of truth for parsing and messages |
| Passwords | bcryptjs cost 12 | Meets course NFR, no native build on the host |
| Tests | Vitest + Supertest, Playwright for viewport checks | Course stack plus responsive proof |
| Deployment | Railway with a volume, local LAN fallback | Persistent SQLite without a driver change |

SQLite is a documented fallback for MySQL. The repository keeps SQL portable: no SQLite-only syntax in the domain layer beyond the partial unique index and `ON CONFLICT`, both isolated in migrations. Rejected for Round 1: MySQL, React or an SPA, Bootstrap or Tailwind, Prisma, MemoryStore sessions, Turso as primary, and microservices. Each adds a service, a build step, or a dependency the demo does not need.

## 2. Module layout

Round 1 uses the lean feature-first tree below. The full target tree for a later iteration is in `02a-code-tree-full.md` as a reference, not as the scaffold.

```text
src/
  app.js  server.js  routes.js  config.js
  core/  db.js schema.sql errors.js logger.js security.js session-store.js
         validation.js audit.js context.js time.js csv.js privacy.js webpush.js honeypot.js
         mailer/ index.js brevo.js ethereal.js memory.js crypto.js outbox.js render.js worker.js
  modules/auth/     routes register.routes.js verification.routes.js reset.routes.js
                    service verification.service.js reset.service.js repository schemas
                    challenges.* auth.session.js auth.cleanup.js
  modules/tickets/  rules service repository schemas
  modules/queue/ staff/  queue.routes.js staff.routes.js
  modules/notifications/ routes service repository schemas
  modules/display/  display.routes.js display.service.js
  modules/admin/    routes service repository schemas
views/  layouts/ partials/ pages/
public/ css/ js/ icons/
tests/  unit/ integration/ helpers/ fixtures/
scripts/ db.js demo.js load.js
```

Routes own the HTTP handlers. Split a controller out only when a route file passes about 120 lines. `tickets` is the only module that changes ticket state; `queue` and `staff` are thin HTTP adapters over `tickets.service`. `notifications` owns push subscriptions and sends a call to the ticket owner after the call transaction commits; it never changes ticket state. `core` may import the database and other infrastructure, but never a feature module. Feature modules may import `core` and each other's public service, never another module's repository.

## 3. Request lifecycle

1. `helmet`, `pino-http`, `express.urlencoded({ extended: false, limit: '16kb' })`, and static files from `public/`. `npm run build` (alias `build:assets`) runs `scripts/build-assets.js` to build the route-specific `page-*.min.css` bundles and minified JS before the server starts; `npm start` triggers it through `prestart`.
2. Session middleware reads `cspc_queue.sid`; `loadUser` sets `req.user`, and `locals` exposes `user`, `csrfToken`, `flash`, `currentPath`, and `appName`.
3. Route guard checks authentication and role. Validation parses params, query, and body into typed data.
4. Service layer runs one transaction for each state change.
5. Route renders EJS, redirects with 303 after a successful POST, or streams a CSV or JSON attachment. The daily log export uses the same queue read model; `core/csv.js` escapes each CSV cell and the JSON route serialises the same report.
6. 404 renders the not-found page. Errors log with a request id and render a safe 500 page.

## 4. Data model

```sql
users(id, full_name, student_no UNIQUE, email UNIQUE, password_hash, role,
      email_verified_at, session_version, created_at)
services(id, code UNIQUE, name, description, avg_minutes, open_days, opens_at, closes_at, is_open, created_at)
counters(id, service_id, name, is_active)
tickets(id, code, service_id, user_id, counter_id, called_by, status, note, service_date,
        sequence, call_count, called_at, started_at, ended_at, created_at, updated_at,
        UNIQUE(service_id, service_date, sequence), UNIQUE(code, service_date))
auth_challenges(id, user_id, purpose, code_hash, attempts, max_attempts, expires_at, verified_at, consumed_at, superseded_at, created_at)
auth_throttle(key PRIMARY KEY, count, window_started_at, blocked_until)
mail_outbox(id, to_email, template, subject, payload_ciphertext, payload_iv, payload_tag, status, attempts, next_attempt_at, last_error, provider_message_id, sent_at, created_at)
audit_log(id, actor_user_id, action, entity_type, entity_id, before_json, after_json, request_id, created_at)
sessions(sid PRIMARY KEY, sess, expires_at)
schema_migrations(version PRIMARY KEY, applied_at)
```

`users.role` is CHECKed to `student`, `staff`, or `admin`. `tickets.status` is CHECKed to `waiting`, `called`, `serving`, `served`, `left`, `no_show`, or `expired`. The entity diagram, including `push_subscriptions`, the uniqueness constraints, and the expiry sweep are in `02b-schema-and-expiry.md`.

The partial unique index below enforces one active ticket per student per service per day. It is the last line of defence when two requests race.

```sql
CREATE UNIQUE INDEX one_active_ticket
ON tickets(user_id, service_id, service_date)
WHERE status IN ('waiting','called','serving');
```

## 5. Ticket lifecycle

```text
waiting --staff call--> called --staff start--> serving --staff serve--> served
   |                       |                        |
   |                       +--staff no-show--> no_show
   |                       +--staff recall--> called (call_count + 1)
   +--student leave--> left
```

Rules: only the owner can leave a waiting ticket. Called and serving tickets cannot be left. Only staff or admin can call, start, serve, no-show, or recall. A no-show frees the active slot, so the same student can rejoin that day. Every transition writes an audit row. Join policy is pure in `tickets.rules.js`, evaluated as service open, window, no-show block, active cap, cooldown, then insert. The window closes `JOIN_CUTOFF_MINUTES` (30) before `closes_at` in Asia/Manila. One ticket per service and at most `MAX_ACTIVE_TICKETS` (2) across services per day. Two joins inside `JOIN_COOLDOWN_SECONDS` (60) return 429. `NO_SHOW_LIMIT` (2) blocks the rest of the day. `QUEUE_ENFORCE_HOURS=false` is a demo-only override: it skips the window check and shows every enabled window as open, while the cap, cooldown, and no-show rule stay on. Never set it in production. With hours enforced, the visible open or closed state uses the same schedule check without the 30-minute join cutoff, so a manual `is_open` flag alone cannot show a window as open after `closes_at`. A waiting, called, or serving ticket from an earlier Manila service date is shown as `expired`, cannot transition, and is expired by the sweep. The rules are published at `GET /rules`.

## 6. Concurrency and numbering

- `better-sqlite3` is synchronous. Wrap each transition in `db.transaction(...)` and use `BEGIN IMMEDIATE` for call-next and join.
- Join computes `MAX(sequence) + 1` inside the transaction, inserts, and handles two conflicts separately: an active-ticket conflict returns the existing ticket, and a sequence collision recomputes once.
- Call-next selects the oldest waiting ticket with `ORDER BY sequence ASC LIMIT 1`, updates it, and returns it. If the window already has a called or serving ticket, return busy and flash a notice; if no row is waiting, return empty and show the empty state.
- The partial unique index prevents a double join even if the service check is bypassed. A startup sweep and the first request of a new Manila day expire earlier active tickets, each with an audit row in the same transaction; `node scripts/db.js expire` is the manual fallback.
- WAL mode, `busy_timeout=5000`, and one process keep lock contention low.

## 7. Authentication and sessions

Registration, email verification, password reset, session validity, CSRF, cookies, and mail delivery are in `02c-auth-schema.md`. The short version: an unverified account or stale `session_version` is treated as a guest, and the portal radio only picks copy, never authorization.

## 8. Authorization

| Route | Student | Staff | Admin |
| --- | --- | --- | --- |
| `GET /` | public | public | public |
| `GET /display`, `GET /api/display` | public | public | public |
| `/register`, `/login`, `/register/check-email`, `/verify-email`, `/verify-email/resend`, `/forgot-password`, `/forgot-password/sent`, `/reset-password`, `/reset-password/new` | guest | guest | guest |
| `GET /queue`, `GET /queue/:serviceId`, `POST /queue/:serviceId/join`, `GET /queue/tickets/:id`, `POST /queue/tickets/:id/leave`, `POST /notifications/subscribe`, `POST /notifications/unsubscribe` | own | no | no |
| `GET /staff/queue`, `GET /staff/queue/export.csv`, `GET /staff/queue/export.json`, `POST /staff/queue/:serviceId/call-next`, `GET /staff/tickets/:id`, `POST /staff/tickets/:id/start`, `POST /staff/tickets/:id/serve`, `POST /staff/tickets/:id/no-show`, `POST /staff/tickets/:id/recall` | no | yes | yes |
| `GET /admin/services`, `POST /admin/services/:id` | no | no | yes |
| `GET /admin/staff`, `POST /admin/staff`, `POST /admin/staff/:id`, `POST /admin/staff/:id/password`, `POST /admin/staff/:id/status` | no | no | yes |
| `GET /admin/password`, `POST /admin/password` | no | no | yes |

Student ticket reads use `WHERE id = ? AND user_id = ?`. A miss returns 404, not 403, so ticket ids are not enumerable. Staff routes use `requireRole('staff','admin')`.

## 9. Validation, errors, and logging

- Every body is parsed with a zod schema. Unknown keys are stripped. Strings are trimmed and length-limited.
- Validation failure re-renders the form with 400, preserves old values, and focuses the error summary.
- `createError(status, safeMessage, extra)` from `http-errors` carries a safe public message. Unexpected errors render 500 with a request id and no stack trace. Async route errors are caught by `express-async-errors`.
- `pino-http` logs method, path, status, duration, and request id. It redacts cookies, authorization, password, and CSRF values.
- Audit actions: login, logout, register, email verified, verification requested, reset requested, password reset, join, leave, call, recall, start, serve, no-show, ticket expire, service update, staff create, staff update, staff password reset, staff activate, staff deactivate.

## 10. Security posture

Headers, escaping, rate limits, body limits, cookies, and static exposure are in `02d-security-posture.md`.

## 11. Time and display

- Store timestamps as ISO 8601 UTC strings. Compute the Manila service date with `dayjs` plus the `utc` and `timezone` plugins.
- Ticket codes use the service prefix plus a three digit daily sequence, for example `REG-014`. Prefixes are 2 to 4 uppercase letters and are validated at seed and admin time.
- ETA uses the waiting tickets ahead multiplied by the service average minutes, plus the remaining average for the ticket at the desk (called or serving). A serving ticket's remainder is its average minus elapsed time since `started_at`, floored at zero. The page shows a clock time and a relative minute range, not a fake precise promise.
- Display polling: 5 seconds for `/api/display`, 10 seconds for a student ticket. Both pause when `document.hidden` is true. The call watcher is the exception: once notification permission is granted it keeps a 20 second poll while hidden, so a call can raise a system notification. Announce a changed ticket once with `aria-live="polite"`. Web Push is the closed-tab path: the server sends a VAPID push to the stored subscriptions, the service worker shows it only when no page is visible, and no open page is required. The device must have granted permission; iOS also requires the site added to the Home Screen.
- `/api/display` returns every service. `GET /api/display?service=<id>` returns one service and a 404 JSON error when the id is unknown. The public board uses the all-services payload.

## 12. Testing seams

- `createApp({ db, config, enableSweep, mailer })` accepts an injected database and mailer so tests use a temporary file and the memory driver instead of the demo file or a real inbox; `enableSweep` can turn off the lazy sweep. Pure rules for code, position, ETA, stale display, and transitions are tested without HTTP.
- Integration tests use a Supertest agent to keep cookies, parse the CSRF token from a rendered form, and assert status codes and database rows.
- Playwright runs the responsive matrix in `03b-responsive.md` and axe checks on the main pages.

## 13. Decisions to defend

Server-rendered HTML shows the HTTP cycle and works without JavaScript. SQLite with WAL handles one office without a second service. The partial index prevents duplicate active tickets. Sessions and CSRF are server-side, so editing a cookie cannot grant a role. Every state change is audited.

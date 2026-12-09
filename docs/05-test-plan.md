# Test and Verification Plan: Student Queueing System

Stack: Express 4, EJS, better-sqlite3, express-session, bcryptjs, zod, Vitest, Supertest. Scope: FR-01 to FR-17, auth and reset routes, queue, staff, admin, /api/display, plus SQLite constraints. Test IDs: U unit, I integration, M manual, D failure drill.
## 1. Test Strategy

Pyramid: 60 percent unit, 30 percent integration, 10 percent manual. Unit tests pin pure rules (codes, position, ETA, transitions, schemas) in milliseconds. Integration tests prove routing, sessions, CSRF, authorization, and database constraints through Supertest against the real app and a real SQLite file. Manual tests cover keyboard, screen reader, zoom, mobile width, projector, and judgment calls a DOM assertion cannot make. No browser E2E suite in this phase; Supertest plus manual covers the demo risk.
## 2. Test Environment

- `vitest.config.js`: `environment: "node"`, `setupFiles: ["tests/helpers/env.js"]`, `globalSetup: ["tests/helpers/global.js"]`, `pool: "forks"`.
- Database: `tests/helpers/db.js` creates `tests/.tmp/test-<pid>-<worker>.sqlite` per worker, calls `migrate()` from `src/core/db.js`, then `tests/fixtures/seed.js`. `afterAll` closes and unlinks the file; `tests/helpers/global.js` removes `tests/.tmp`.
- Per-test isolation: `beforeEach` runs migrations on a fresh file or truncates in FK order (`tickets`, `push_subscriptions`, `services`, `users`, `sessions`), reseeds 2 services and 3 students, and resets sequences.
- SQLite pragmas in test: `foreign_keys = ON`, `busy_timeout = 5000`, `journal_mode = DELETE`. Production uses WAL; WAL is disabled in tests for deterministic cleanup.
- Sessions: `supertest.agent(app)` holds `cspc_queue.sid`. One agent per role. Tests use the real SQLite session store so the production path is exercised; the test database is truncated between tests.
- CSRF: helper `getCsrf(agent, path)` parses the hidden `_csrf` input from the rendered EJS form and the helper attaches the session token.
- Fake timers: `vi.useFakeTimers({ now: new Date("2026-10-20T08:00:00+08:00") })`; restore in `afterEach`. Used for ETA, day boundary, ticket age, and rate-limit windows.
- Commands: `npm ci`; `npm test`; `npx vitest run tests/unit`; `npx vitest run tests/integration`; `npx vitest run --coverage`; `npm run test:watch`.
- Coverage gate lives in `vitest.config.js`, not in CI-only flags, so local and demo runs match.
## 3. Unit Test Matrix

| ID | Target | Case | Assertion |
|----|--------|------|-----------|
| U01 | `src/modules/tickets/tickets.service.js` | Format for service REG, sequence 7 | `ticketCode('REG', 7)` returns `REG-007`; three digit padding holds at 120 |
| U02 | `tickets.rules.js` | Predicates matrix | `canViewTicket` true for staff and admin on any ticket, false for another student or null; `canJoin` true only for students; `isActiveStatus` true for waiting, called, serving, false for served, left, no_show, expired |
| U04 | `src/modules/tickets/tickets.rules.js` | Three waiting tickets ahead | Position is 4 |
| U05 | `tickets.rules.js` | Served, no_show, left tickets ahead | Excluded; position counts only waiting and called |
| U06 | `tickets.rules.js` | Equal `created_at` | Tie broken by ascending `id`, stable result |
| U07 | `src/modules/tickets/tickets.rules.js` | Avg 5 min, position 4, empty window | ETA is 15 minutes |
| U08 | `tickets.rules.js` | Tickets from another service and prior day | Excluded from average and position |
| U09 | `tickets.rules.js` | Position 1, then a called or serving ticket at the desk | ETA is 0 with an empty window, the full average for a called ticket, and the remaining average for a serving ticket |
| U10 | `src/modules/tickets/tickets.rules.js` | Allowed matrix | waiting to called, called to serving, serving to served, called to no_show, waiting to left, and called to called on recall are allowed |
| U11 | `tickets.rules.js` | Forbidden matrix | served to serving, left to called, no_show to served all return false |
| U12 | `src/modules/tickets/tickets.rules.js`, `src/core/security.js` | Predicates | `isStaff({role:"staff"})` true, student false; `canLeave` true only for owner with status waiting |
| U13 | `tickets.rules.js` | Student joins, staff joins, non-owner leaves | `canJoin` false for staff; `canLeave` false for another student's ticket |
| U14 | `src/modules/auth/auth.schemas.js` | Register schema | Bad email and 7-char password rejected; valid payload passes with trimmed name |
| U15 | `src/modules/auth/auth.schemas.js`, `src/modules/tickets/tickets.schemas.js` | Join and params schemas | `serviceId: "abc"` rejected; negative ticket id rejected |
| U16 | `src/modules/auth/auth.service.js` | Hash and verify | Hash starts `$2`, cost 12, verify true for match, false for wrong, plaintext absent |
| U17 | `src/core/security.js` | Open redirect guard | Accepts local paths; rejects absolute, protocol-relative, backslash, and control-character paths |
| U18 | `src/core/time.js` | Day boundary | `2026-10-20T16:30:00Z` is `2026-10-21` in Asia/Manila; `15:59Z` is `2026-10-20` |
| U19 | `src/core/csv.js` | CSV cell escaping | A comma, quote, or newline forces quotes; a cell that opens with `=`, `+`, `-`, or `@` gains a leading quote; null renders empty; rows end with CRLF |
| U20 | `src/core/privacy.js` | Name masking | `Steve Jobs` becomes `S... J...`; extra whitespace collapses; a single name keeps one initial; a missing name is empty |
| U21 | `src/modules/auth/challenges.service.js` | Issue a challenge | Code is 8 digits, only a bcrypt hash is stored, one sealed outbox row and one audit row are written, and the previous active challenge is superseded |
| U22 | `challenges.service.js` | Verify and throttle | The right code consumes the challenge; a wrong code increments attempts and the fifth supersedes; an expired code fails; resend inside the cooldown and past the per-account limit return distinct reasons |
| U23 | `src/core/mailer/crypto.js`, `memory.js` | Seal and capture mail | AES-256-GCM round trips and rejects a bad tag or a key that is not 32 bytes; the memory driver records the rendered template and payload |
| U24 | `src/core/schema.sql` migrations | Auth migration | Migration 005 applies twice with the same result, marks existing users verified with `session_version` 1, leaves later users unverified, and seeds every demo account verified |
| U25 | `tests/unit/seed.test.js` | Demo seed times | Every seeded ticket is dated before the reset moment and carries the current Manila service date |
| U26 | `tests/unit/turnstile.test.js` | Siteverify contract | A missing token is rejected without a call; the secret and token are posted with no `remoteip` even when a client IP is available; success, error codes, a non-2xx reply, a timeout, and the disabled flag all return the expected result |
| U27 | `tests/unit/email.test.js`, `auth-schema.test.js` | Campus email rule and canonical migration | Case is canonicalized and dots stay significant; `+`, `_`, `-`, edge dots, double dots, a non-campus domain, and a lookalike domain are rejected with the right copy; migration 006 backfills and refuses two case variants on one canonical |
| U28 | `tests/unit/trusted-types.test.js` | Trusted Types script URL policy | `/sw.js` becomes a trusted script URL; a cross-origin URL is refused with the blocked message; the raw value passes through when Trusted Types is unavailable |
| U29 | `tests/unit/seed.test.js` | Seed password source | Outside production the demo password is the fallback; a supplied password is trimmed and used for every seeded account; production throws without `SEED_PASSWORD` and throws when it equals the demo password |
## 4. Integration Test Matrix

I01 to I72 are in `05b-integration-tests.md`.

## 5. Manual Test Matrix
| ID | Case | Pass condition |
|----|------|----------------|
| M01 | Keyboard-only register and join | Tab reaches every field and button in order; Enter submits; no mouse needed |
| M02 | Visible focus | Focus ring visible on all controls against both light surfaces |
| M03 | Screen reader labels | Join, Leave, Call next, Serve, No-show announce name, service, and state |
| M04 | Live updates | Position and ETA changes announced politely via `aria-live`, not on every poll; a signed-in student on `/` or `/queue/tickets/:id` sees the global dialog when staff calls the ticket, with the page blurred and the chime repeating every 4 seconds; `Got it` dismisses it and it does not reopen for the same count; a recall reopens it; the chime starts after the first pointer or key press and no enable prompt appears; the footer theme toggle reveals the sticky header with the same radial wipe, and the wordmark never goes blank; five rapid clicks still reveal midnight while the wipe is running; with notification permission granted, a hidden tab shows a system notification on a call and on a recall, the recall replaces the same notification, and clicking it opens the ticket; close the browser after subscribing on a student page, call the ticket from staff, and the Web Push still raises the notification; signing in as another student on the same browser moves the subscription to that account |
| M05 | Validation focus | Submit invalid register form; focus lands on error summary, errors linked by `aria-describedby`; a password without a letter or number is blocked in the browser and on the server; login and register show only the top-left brand mark, with no header bar or footer |
| M06 | Contrast | Body text at least 4.5:1, large display text at least 3:1, focus indicator 3:1 |
| M07 | 200 percent zoom | No clipped controls or horizontal scroll at 1280px with 200 percent zoom |
| M08 | Mobile 360px | Join flow completes without horizontal scroll; tap targets at least 44px |
| M09 | Reduced motion | With `prefers-reduced-motion: reduce`, no pulsing or sliding; state still updates |
| M10 | Empty queue | Student and staff empty states explain what happens next, no blank table |
| M11 | Projector readability | 1920x1080 display board: ticket code at least 72px, readable at 5 meters |
| M12 | Display polling | Board refreshes within 5 seconds, no flicker, stale data marked after 15 seconds |
| M13 | Session expiry | Expired session on join redirects to login with return path and clear message; Keep me signed in unchecked ends with the browser, checked lasts 30 days |
| M14 | Staff filters | Filter by service and status combines correctly and survives refresh |
| M15 | Error recovery | 500 page offers safe back link; no raw SQL or stack visible |
| M16 | Double click join | Rapid double click creates one ticket and one confirmation |
| M17 | Daily log download | The CSV opens in a spreadsheet and the JSON parses in a viewer with one entry per finished ticket, Manila or ISO 8601 times, and human status labels; a student has no link and gets 403 |
| M18 | History and log at 320 px | Recent tickets and today's log stack as lists with no horizontal scroll, and the CSV and JSON links keep 44 px targets |
| M19 | Email verification and reset | Register sends an 8-digit code to the Ethereal preview; the code verifies the account and lands on `/login?verified=1` with "Email confirmed"; forgot password shows the same generic sent page for a known address; the reset code opens the new-password form, the change lands on `/login?reset=1`, the old password fails with the generic error, the new password signs in, and every screen stays a single narrow column at 320 px |
| M20 | Admin password bootstrap | With `ADMIN_TEMP_LOGIN=true` and `ADMIN_TEMP_PASSWORD` set, sign in as the admin: the app lands on `/admin/password` with the notice and every other page redirects there; save a new password and it lands on `/admin/services`; the demo password and the temp password both fail afterwards and the new password signs in; the profile shows `Account ID`, not a student number; the form stays one column at 320, 768, and 1440 |
## 6. Defect Log Template
| ID | Severity | Steps | Expected | Actual | Evidence | Owner | Status |
|----|----------|-------|----------|--------|----------|-------|--------|
| BUG-001 | S1 to S4 | 1. Route 2. Action 3. Observe | Contract from this plan | Observed behavior | Screenshot, trace, test ID | Name | Open |
Severity: S1 demo blocker or data loss, S2 major flow broken, S3 minor with workaround, S4 cosmetic. A defect is closed only with a passing automated test or a signed manual retest referencing its ID.
## 7. Coverage Targets and Exclusions
- `src/modules/tickets/tickets.rules.js`, `src/modules/*/*.schemas.js`, `src/core/security.js`, `src/core/time.js`: 95 percent lines and branches.
- `src/modules/**/*.routes.js`: 90 percent lines; every route has at least one success and one failure test.
- `src/modules/**/*.service.js` and `src/core/audit.js`: 90 percent lines.
- Status transition matrix: 100 percent of allowed and forbidden pairs.
- Overall statements: 85 percent. Views and `src/core/schema.sql` excluded from the gate but exercised by integration setup.
- Deliberately not covered: real SMTP or SMS delivery, multi-node session replication, load and soak testing, SQLite backup and restore, non-Chromium browser matrix, screen reader vendor matrix beyond one NVDA pass, i18n, TLS and reverse proxy config, penetration testing beyond I30 to I34.
## 8. Release Gate, No Loophole

All commands run from the repo root on a clean clone. Any failure blocks the demo.

1. `npm ci`, `npm run build`, and `npm run lint` exit 0.
2. `npx vitest run --coverage` exits 0 with zero failed, zero skipped, and thresholds from section 7 enforced.
3. `grep -rn "\.only(\|test\.skip\|it\.skip\|describe\.skip" tests src` returns nothing.
4. Fresh DB: `npm run demo:reset` exits 0; `npm run demo:verify` confirms 4 services, 1 staff, 1 admin, 6 students, and an empty queue by default (`DEMO_SEED_TICKETS=true` adds the 6 demo tickets).
5. `npm start` with `NODE_ENV=production`, then `curl -i localhost:3000/health` returns 200, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and a `Set-Cookie` with `HttpOnly` and `SameSite=Lax` after login.
6. `curl -s localhost:3000/api/display` returns valid JSON matching the display contract.
7. Manual M01 to M16 signed off in the defect log; no open S1 or S2 defects; every S3 has an owner and workaround.
8. `git status` clean except the tagged release commit; demo database and `.env` not committed.
## 9. Failure Drills

| ID | Drill | Expected behavior | Proof |
|----|-------|-------------------|-------|
| D01 | Database locked: hold a write transaction 6 seconds, then join | Request waits up to `busy_timeout`, then returns 503 JSON or error page; no partial ticket | `drills.test.js` (planned), manual log |
| D02 | Session store down: swap store methods to throw | Login returns 503 with retry message; no cookie issued; app stays up | Drill test plus `/health` check |
| D03 | Invalid status: POST serve on a `left` ticket | 409 `invalid_transition`, DB unchanged; CHECK constraint as backstop | U10, U11, I19, I33 |
| D04 | Duplicate submit: double POST join with same session and token | First 302, second 409 or idempotent redirect; one active ticket | I14, M16 |
| D05 | Unauthorized ticket access: student B leaves student A ticket | 404, no mutation, attempt logged with user id and ticket id | I18, audit log line |

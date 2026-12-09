# 05b Integration Test Matrix

Parent: `docs/05-test-plan.md`. Scope: I01 to I72, the HTTP and database cases behind each route and constraint.

## 4. Integration Test Matrix

Rows marked `planned` name a test file that is not written yet. Do not cite them
as passing evidence until the file exists and the run is recorded.

| ID | File | Case | Assertion |
|----|------|------|-----------|
| I01 | `tests/integration/verification.test.js` | `POST /register` valid | 303 to `/register/check-email`; users row role `student` and unverified; one challenge and one sealed `verify-code` outbox row; stored hash is not plaintext |
| I02 | `verification.test.js` | `POST /register` duplicate email | Same 303; no second user; a verified address gets one `account-exists` mail and no challenge; an unverified duplicate replaces the pending name, student number, and password, then gets a code or the cooldown flash |
| I03 | `auth.test.js` | `POST /register` and `POST /login` invalid payload | 400; auth summary is short and label-free; inline field errors remain; no user row |
| I04 | `auth.test.js` | `POST /login` valid | 302 to `/queue`; `Set-Cookie` contains `cspc_queue.sid` |
| I05 | `auth.test.js` | `POST /login` wrong password, unknown email, unverified, or inactive account | 401; same generic message and timing shape; no `req.session.user` |
| I06 | `auth.test.js` | `POST /login` unknown email | 401; same message and timing shape as I05 |
| I07 | `auth.test.js` | `POST /logout` | 302 `/login`; next `GET /queue` redirects to login |
| I08 | `auth.test.js` | Session persistence | Agent keeps session; `GET /queue` 200 contains student name |
| I09 | `auth.test.js` | Student `GET /staff/queue` | 403; no queue rows rendered |
| I10 | `auth.test.js` | Anonymous `GET /staff/queue` | 302 to `/login?next=/staff/queue` |
| I11 | `tests/integration/queue.test.js` | Join without CSRF token | 403; no ticket created |
| I12 | `queue.test.js` | Join with mismatched token | 403; error page; no ticket created |
| I13 | `queue.test.js` | `POST /queue/1/join` | 302 `/queue/1`; active ticket with code, position 1 |
| I14 | `queue.test.js` | Duplicate active join same service and day | 303 to the existing ticket with a flash; exactly one active ticket remains |
| I15 | `queue.test.js` | Join unknown service `POST /queue/999/join` | 404; no ticket |
| I16 | `queue.test.js` | Join inactive service | 409 `service_closed`; no ticket |
| I17 | `queue.test.js` | Leave own waiting ticket | 302; status `left`; position list shrinks |
| I18 | `queue.test.js` | Leave another student's ticket | 404; status unchanged; no ticket id leak |
| I19 | `queue.test.js` | Leave called ticket | 409 `invalid_transition`; status remains `called` |
| I20 | `tests/integration/staff.test.js` | `POST /staff/queue/1/call-next` | 303 to `/staff/queue`; oldest waiting becomes `called`; ticket page shows the code and student name |
| I21 | `staff.test.js` | Call next while the window has a ticket at the desk | 303 with flash "That window already has a ticket at the desk. Start or serve it first."; only one called ticket |
| I22 | `staff.test.js` | Call next after the desk ticket is served and no one waits | 303 with the empty-queue message; no ticket mutated |
| I23 | `staff.test.js` | Start then serve a called ticket | 303 each; status `served`; redirect lands on `/staff/queue` |
| I24 | `staff.test.js` | Mark no-show | 303; status `no_show` |
| I25 | `staff.test.js` | Recall called ticket | 303 to the ticket page; `call_count` becomes 2 (call plus recall) |
| I26 | `tests/integration/display.test.js` | `GET /display` and `GET /api/display` | 200 with `Cache-Control: no-store`; board shows service names; neither HTML nor JSON contains a student name, email, or student number |
| I27 | `display.test.js` | Display unknown service | 404 JSON `{error:"service_not_found"}` |
| I28 | `errors.test.js` (planned) | `GET /nope` | 404 renders `views/pages/404.ejs`; no stack trace |
| I29 | `errors.test.js` (planned) | Forced handler failure | 500; generic message; stack logged server-side only |
| I30 | `tests/integration/security.test.js` | 11 rapid `POST /login` | 429 with `Retry-After`; no credential check on 11th |
| I30a | `security.test.js` | 10 failed logins for one email, then one for another email from the same IP | first email gets 429; second email still gets 400 |
| I30b | `security.test.js` | Two successful logins for the same email from one IP | 303 both times; `RateLimit-Remaining` unchanged, so success does not spend the budget |
| I30c | `security.test.js` | 10 failed logins with no email, then one for a real account | real account still gets 400, not 429 |
| I31 | `security.test.js` | `GET /` headers | CSP present, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, no `X-Powered-By` |
| I32 | `security.test.js` | Direct second active insert | Throws `SQLITE_CONSTRAINT_UNIQUE` |
| I33 | `security.test.js` | Direct bogus status update | Throws `SQLITE_CONSTRAINT_CHECK` |
| I34 | `security.test.js` | Ticket with unknown service id | Throws `SQLITE_CONSTRAINT_FOREIGNKEY` |
| I35 | `staff.test.js` | Filter by service and status | 200; every row matches both filters; filter values persist in the session |
| I36 | `queue.test.js` | Join outside the service window | 409 `service_closed`; no ticket |
| I37 | `admin.test.js`, `admin-staff.test.js`; join, call, serve rows planned | Join, call, and serve | At least three audit rows with actor, action, before and after; no password or token |
| I38 | `tests/integration/admin.test.js` | Staff opens `/admin/services` | 403; no form rendered |
| I39 | `admin.test.js` | Office head updates a window | 303 to `/admin/services`; new name on the page; one `service.update` audit row |
| I40 | `admin.test.js` | Invalid average wait | 400 re-render with the field error; no service row changed |
| I41 | `admin.test.js` | Admin POST without CSRF token | 403; service unchanged |
| I42 | `tests/integration/queue.test.js` | Anonymous `GET /queue` | 302 to `/login?next=/queue` |
| I43 | `queue.test.js` | Student opens another student ticket | 404; no ticket data leaked |
| I44 | `tests/integration/staff.test.js` | Staff opens unknown ticket id and POSTs without CSRF | 404 for `GET /staff/tickets/99999`; 403 for the tokenless POST |
| I45 | `tests/integration/queue-policy.test.js` | Join inside the 30-minute cutoff, and a third active ticket across services | 409 `outside_window` with no ticket; 409 `active_cap` with no third ticket |
| I46 | `queue-policy.test.js` | Second join inside the 60-second cooldown, and a join after two no-shows | 429 `cooldown` with no second ticket; 409 `no_show_block` with no ticket |
| I47 | `display.test.js` | Anonymous `GET /display` and `GET /api/display` | 200; no session cookie; `sessions` row count unchanged |
| I48 | `tests/integration/policy.test.js` | Anonymous and signed-in `GET /rules`; old `GET /policy` | 200 with the window, cap, cooldown, and no-show rules; no student PII; no session minted for anonymous readers; signed-in layout keeps the sign-out control; old path returns 301 to `/rules` |
| I49 | `auth.test.js` | Each portal with a matching role, and a portal that does not match | Matching portal lands on the role home; mismatch returns the same 401 as a bad password |
| I50 | `tests/integration/admin-staff.test.js` | Office head lists, creates, edits, resets a password, deactivates, and reactivates staff; staff and students try every route; a deactivated account signs in | 303 and an audit row per mutation, 403 for non-admins, 400 on duplicate email, 404 on admin ids, generic 401 and dead session after deactivation, password never rendered |
| I51 | `queue.test.js` | Global call watcher markup and the alert asset | `GET /queue/tickets/1` contains one `data-call-watch` with `data-status-url`, `data-call-code`, service, counter, open, and dismiss controls, loads `/js/call-watch.js`, keeps the ticket live region with `data-ticket-status`, and has exactly one dialog outside the live region; the old `data-called-sound`, `data-sound-toggle`, `data-call-sound-prompt`, and `Turn off call sound` label are absent; a staff page has no watcher or script; `GET /audio/called.mp3` returns 200 with `audio/mpeg` |
| I52 | `queue.test.js`, `tickets.test.js` | Schedule-derived window state at 17:38, 16:45, 10:00, before 08:00, and a non-open day | At 17:38 PHT the home page, dashboard, and service page show zero open windows and a red Closed pill; at 16:45 the window is still open for display but joins are denied by the 30-minute cutoff; at 10:00 it is open; before 08:00 and on a non-open day it is closed; a manual close stays closed inside the schedule; demo mode keeps the schedule from closing the display |
| I53 | `seo.test.js` | Public origin for sitemap, robots, canonical, and social tags | A forwarded host and protocol produce the matching absolute origin; an explicit `PUBLIC_BASE_URL` wins; a local test host stays on http; a hostile forwarded host is rejected and falls back without a redirect; rendered pages are `no-store` |
| I54 | `seo.test.js` | Versioned asset cache policy | A versioned stylesheet and script return a long-lived immutable cache; the same paths without a version require revalidation; the home and display pages reference the versioned URLs and the right-sized seal |
| I55 | `security.test.js` | Permissions-Policy and HSTS | `autoplay=(self)` is present for the same-origin call chime; camera, microphone, geolocation, payment, and USB stay denied; the policy has no wildcard; HSTS is `max-age=63072000; includeSubDomains; preload`; the only inline script is the hashed theme bootstrap |
| I56 | `expiry.test.js` | Stale tickets across the Manila day boundary | Prior-day waiting, called, and serving tickets become `expired` with one system audit row each and a request id; today and served tickets stay unchanged, and today starts at sequence 1; a second run and dry-run are safe; a direct read shows Expired and transitions are rejected; the first request of a new day sweeps; migration 004 rebuilds the status CHECK and preserves rows; `node scripts/db.js expire` is the manual fallback |
| I57 | `tests/integration/queue.test.js` | Student recent tickets | `GET /queue` lists a served ticket with Completed, 12 min wait, and 20 min service time; a second student sees the empty state and no `REG-001` |
| I58 | `tests/integration/staff.test.js` | Staff daily log | `GET /staff/queue` lists served and no-show tickets newest first with masked names like `A... R...`, student numbers, statuses, and durations, reads "2 finished today: 1 served, 1 no-show, 0 left.", and never renders the full name; a fresh day shows "No tickets finished yet" |
| I59 | `staff.test.js` | CSV download for staff and office head | 200 with `text/csv` and an `attachment` filename `qampus-log-YYYY-MM-DD.csv`; the header row names every column including `Student no.`; the first row carries `A... R...` and `D00000001` and never the full name; REG-001 precedes CSH-001; an admin gets the same file |
| I60 | `staff.test.js` | Export failures and empty day | A student gets 403 on both the CSV and JSON routes; a day with no finished tickets returns the CSV header row only and a JSON report with an empty `tickets` array |
| I61 | `staff.test.js` | JSON download for staff | 200 with `application/json` and an `attachment` filename `qampus-log-YYYY-MM-DD.json`; `format` is `qampus-log/v1`; the summary counts served and no-show; REG-001 comes first with `A... R...`, `D00000001`, raw status `served`, 12 wait minutes, 20 service minutes, and ISO 8601 times; the full name never appears |
| I62 | `verification.test.js` | Verify email with valid, wrong, expired, and fifth-attempt code, and no pending session | Valid code sets `email_verified_at`, increments `session_version`, clears pending, and 303s to `/login?verified=1`; wrong code stays unverified; fifth failure supersedes; expired code fails; missing pending redirects to `/register`; CSRF is required |
| I63 | `verification.test.js` | Resend inside and after the cooldown, and from a signed-in guest | Cooldown shows an error and posts one mail; a later resend posts one new mail; a signed-in POST 303s home and creates no user |
| I64 | `reset.test.js` | Forgot password for known, unknown, and throttled email | Same 303 to `/forgot-password/sent`; known email queues one `reset-code`; unknown and throttled do dummy bcrypt work; no email is echoed; audit, log, and outbox ciphertext contain no raw code |
| I65 | `reset.test.js` | Reset code, new password, expired grant, revocation, and no auto-login | Valid code opens the new form with a 10-minute grant; wrong or missing challenge gets the generic 400; the new password updates the hash, increments `session_version`, kills an earlier session, writes one audit row, queues `password-changed`, and 303s to `/login?reset=1`; an expired grant redirects to forgot; CSRF is required |
| I66 | `verification.test.js` | Session guard for unverified or stale sessions | An unverified or stale-version session is cleared on the next request and treated as a guest; a verified login keeps working and stores the version |
| I67 | `turnstile.test.js` | Login and register Turnstile gate | When enabled, `/login` renders the widget with success and error callbacks and the script; a valid token signs the student in after one siteverify call with the secret and token; a missing token returns 400 without a call; a failed or timed-out check returns 400 with a generic message and keeps the form values; register with no token creates no account and a valid token creates it |
| I68 | `email-policy.test.js`, `admin-staff.test.js` | Campus domain rule and canonical key | A non-campus or lookalike domain returns 400 with the domain copy and no row; `+` and `_` return 400 at register and login with the special-symbol copy; a dotted uppercase address registers and stores the lowercase form; the plain address creates a second row; a case variant signs in; a dotted alias returns 401; admin staff create with an outside domain returns 400 |
| I69 | `notifications.test.js` | Push subscription lifecycle | A signed-in student stores one endpoint, and a repeat keeps one row; an invalid body returns 400, a missing CSRF token 403, and an anonymous request 401; signing in as another student on the same browser moves the endpoint to that user; unsubscribe only deletes the caller's row; with push disabled the route returns 503 and stores nothing; the queue page carries the public key in `data-push-key` |
| I70 | `notifications.test.js`, `sw.test.js` | Push on call and recall, prune, and worker payload | Calling the oldest waiting ticket sends one push with `Ticket REG-001 is called. Go to Registrar Window 1.`, tag `qampus-call-1`, the ticket path, and call count 1; a recall sends a second push with count 2; a 404 or 410 reply deletes the row; the worker shows a JSON payload, falls back to text on a malformed payload, stays quiet while a page is visible, and opens `/queue` instead of an external URL |
| I71 | `seo.test.js` | Keywords metadata and JSON-LD escaping | Public pages carry a `keywords` meta and the schema `WebApplication` lists the same terms plus a screenshot and feature list; private pages omit the meta; a raw `</script>` path is escaped to `\u003c/script\u003e` inside the JSON-LD block |
| I72 | `admin-password.test.js` | Temporary admin bootstrap | With the toggle on, the temp password signs the admin in, writes one `admin_temp_login` audit row, and a 303 goes to `/admin/password`; every other route redirects there while the change is pending; saving a new password clears the flag, keeps the session, bumps `session_version`, and never stores the password in the audit; the demo password and the temp password both fail afterwards, the new password works; mismatched confirmation and a weak password return 400; the temp password does nothing for a student, with the toggle off, or without a CSRF token |
| I73 | `honeypot.test.js` | Hidden bot field on login and register | The field renders only when enabled and stays out of the tab order; a filled field on login returns the same 401 as a bad password, sets no session, and writes no `login` audit row; a filled field on register returns the generic form error and creates no user; blank or whitespace values pass; with the check disabled a filled field is ignored |

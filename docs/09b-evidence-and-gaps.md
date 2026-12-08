# 09b Evidence, Checks, and Sign-off

Parent: `docs/09-traceability.md`. Scope: sections 8 to 12, the security checklist, responsive matrix, evidence index, open cuts, and sign-off.

## 8. Security and privacy checklist

- [ ] Passwords hashed with bcrypt cost 12; plaintext absent from the database and logs.
- [ ] Session id regenerated on login; cookie HttpOnly, SameSite=Lax, Secure in production.
- [ ] CSRF token on every POST; missing or mismatched token returns 403.
- [ ] Helmet CSP with one hashed inline theme bootstrap and no `unsafe-inline`; frame-ancestors none; nosniff; Permissions-Policy denies camera, microphone, geolocation, payment, and USB while keeping same-origin autoplay for the call chime; HSTS is two years with preload.
- [ ] Every query parameterised; no string-built SQL.
- [ ] zod validation on body, params, and query; unknown keys stripped; length limits set.
- [ ] Login rate limit 10 per 15 minutes; join limit 20 per hour per user.
- [ ] Role guard on every staff and admin route, tested from a student session.
- [ ] Ownership check on every student ticket route; a miss returns 404.
- [ ] Error pages show a request id, not a stack trace or SQL.
- [ ] No `.env`, database file, or secret in Git; `.gitignore` verified with `git status`.
- [ ] Audit rows contain no password, token, or full student number.
- [ ] Retention script dry-run shows the 30-day and 90-day cutoffs.
- [ ] `npm audit` reviewed; no critical vulnerability without a written exception.

## 9. Responsive and accessibility matrix

Test at 320, 360, 390, 414, 480, 768, 820, 1024, 1280, 1440, 1920, 2560, and 3840 CSS pixels. For each width, check `/`, `/queue`, `/queue/:serviceId`, `/queue/tickets/:id`, `/staff/queue`, `/staff/tickets/:id`, `/admin/services`, `/display`, `/login`, and the 404 page.

Pass condition per page: no horizontal scroll, no clipped control, no text under 14px, tap targets at least 44px on touch widths, one clear primary action, and the table converts to a definition list below 768px. Record the worst width and attach a screenshot. The full contract is in `03b-responsive.md`; the design tokens and page intent are in `03-ui-design.md`.

## 10. Evidence index to fill during P8 and P9

| Evidence | Path | Owner | Status |
| --- | --- | --- | --- |
| Test summary, zero failed, zero skipped | `docs/evidence/test-summary.txt` | verification lane | Planned |
| Coverage report | `docs/evidence/coverage.txt` | verification lane | Planned |
| Security headers | `docs/evidence/headers.txt` | backend lane | Planned |
| Load test p95 | `docs/evidence/load.txt` | verification lane | Planned |
| Viewport screenshots | `docs/evidence/viewport/radius-*.png` | design lane | Built |
| Auth manual pass | `docs/evidence/auth/manual-pass.md` | verification lane | Built |
| axe results | `docs/evidence/axe/` | verification lane | Planned |
| Deployment health | `docs/evidence/health.json` | backend lane | Planned |
| Public URL smoke test | `docs/evidence/smoke.md` | presenter 3 | Planned |
| GitHub issue and PR links | `README.md` section 6 | evidence lane | Planned |
| Critique notes | `docs/evidence/critique.md` | all members | Planned |

## 11. Gaps, cuts, and decisions
| Item | Decision | Reason | Follow-up |
| --- | --- | --- | --- |
| MySQL vs SQLite | SQLite, documented | No MySQL on the demo machine; one process is enough | Keep SQL portable; explain the trade-off in Q&A |
| FR-10 admin console | Keep as Must, minimal scope | The office head is a named stakeholder; open/close is enough for Round 1 | No analytics or per-day schedule editor |
| FR-12 filters | Keep as Should | Useful for staff, not on the critical demo path | Build after P11 if time remains |
| Playwright suite | P12 Should | Supertest plus manual covers the demo; axe is the higher value browser check | Run if time; do not block the demo |
| Load test NFR-01 | Must run before claiming | A p95 claim without a run is not evidence | Record the real number even if it misses; tune indexes and pragmas |
| Retention script | Must exist, may run manually | Privacy requirement is real, a cron job is out of scope | Add a documented daily command |
| Polling interval | 5 seconds display, 10 seconds ticket | Requirements and UI now agree | Update `03-ui-design.md` if it drifts |
| Queue and action flows | Built, tested | Join, leave, call, start, serve, no-show, recall, display, and admin windows are implemented; 214 tests pass including staff, display, tunnel, policy, admin, and expiry suites; the call chime unlocks on the first interaction and has no enable prompt; My Queue actions use short labels with icons; the estimated wait includes the ticket at the desk; filters (FR-12) remain open | Extend I35 filter coverage if Round 1 time remains |
| Join policy, rules, and privacy pages | Built, tested | Window cutoff, two-ticket cap, 60-second cooldown, no-show block, role-aware sign-in, and the rules and privacy pages are implemented and covered by I45 to I49; both policy pages share a 34rem reading column, a sticky On this page rail at 1024 px, and heading ids for deep links; anonymous reads of `/`, `/rules`, `/policy`, `/display`, and `/api/display` mint no session | Rehearse the demo with `QUEUE_ENFORCE_HOURS` if the slot is outside office hours |
| Staff account management | Built, tested | Office head creates, edits, resets, deactivates, and reactivates staff accounts at `/admin/staff`; deactivation blocks sign-in and kills the live session; I50 covers the failure cases | No hard delete by design; add invite email only if Round 2 needs it |
| Remember me and password help | Built, tested | Checked remember sets a 30-day cookie and a matching `sessions.expires_at`; unchecked stays a browser-session cookie while the store keeps the 8h fallback; passwords require 8 or more characters with a letter and a digit, enforced on register and staff reset and in the register browser check; when enabled, new passwords are checked against the Pwned Passwords range API and fail open on network errors; `GET /forgot-password` is now a working form that starts the reset flow; covered in `tests/integration/auth.test.js`, `tests/integration/admin-staff.test.js`, and `tests/unit/password-safety.test.js` | Keep `SESSION_REMEMBER_MAX_AGE_MS` and `PASSWORD_LEAK_CHECK` documented in `.env.example` |
| Email verification and password reset | Built, tested, manual pass | Registration writes the student unverified, issues an 8-digit bcrypt-hashed challenge, and queues a sealed `verify-code` mail; the code sets `email_verified_at` and lands on `/login?verified=1`; resend is throttled per IP and per account; forgot password answers the same for known and unknown email, and a valid code opens a 10-minute reset grant; the new password increments `session_version` so every old session dies, then lands on `/login?reset=1`; `U21` to `U24`, `I62` to `I66`, and `M19` cover it; the full suite is 284 tests | Production mail still needs a verified Brevo domain and one real send |
| Window status, public origin, asset cache, and headers | Built, tested | The visible window state is derived from the weekday and Asia/Manila schedule without the 30-minute join cutoff, so a manual `is_open` flag cannot keep a window green after `closes_at`; the sitemap, robots file, canonical, and social tags use the request origin or `PUBLIC_BASE_URL` instead of the localhost fallback; static assets are content-versioned with immutable caching and the desk seal has 64 and 128 px sources; Permissions-Policy and a two-year HSTS header are live; I52 to I55 cover the behavior and the full suite is 284 tests | Re-run the live after-hours smoke test after deploy, then record the header capture and sitemap output in `docs/evidence/` |
| Stale ticket expiry | Built, tested | Waiting, called, and serving tickets from an earlier Manila date expire at startup, on the first request of a new day, or by `node scripts/db.js expire`; each expiry writes a system audit row, direct reads show Expired, and transitions reject; migration 004 preserves ids, sequence, and indexes; I56 covers the sweep, dry-run, idempotency, request sweep, and migration | Keep history; no automatic deletion |
| Theme reveal and sticky header | Built, verified | The footer toggle's radial wipe now includes the sticky header, so the header no longer snaps ahead of the circle and the wordmark never goes blank; checked light to dark and dark to light at 1440 px and 320 px; the five-click midnight sequence still triggers while the reveal is running; reduced motion keeps the instant switch | Keep the header inside the root reveal; do not restore a separate view-transition-name |
| History, daily log, CSV and JSON export | Built, tested | Students see their last 10 finished tickets with wait and service minutes, staff see today's finished log with masked initials plus the student number and a served, no-show, and left summary, and staff or the office head download the same rows as a CSV or JSON attachment; `core/csv.js` escapes and defangs CSV cells, the JSON route serialises the same report as `qampus-log/v1` with raw status keys and ISO 8601 times, and `core/privacy.js` masks names so the full name never reaches the log or either file; no new table or index; I57 to I61, U19, and U20 cover ownership, role refusal, newest-first order, empty day, escaping, masking, and both formats; the full suite is 284 tests | JSON is now offered next to CSV. Decide in Round 2 whether the office head needs a multi-day range |
## 12. Sign-off
| Role | Name | Confirms | Date |
| --- | --- | --- | --- |
| Requirements owner | Member A | FR and NFR match the build | |
| Backend owner | Member B | Auth, queue, staff, audit tests pass | |
| UI and evidence owner | Member C | Responsive, accessibility, demo evidence | |
| Whole team | A, B, C | No open S1 or S2 defect; demo rehearsed twice | |

A row is signed only after the evidence path exists. The final gate is `05-test-plan.md` section 8 plus a successful public URL smoke test. If a row is not signed, say so in the showcase instead of claiming coverage.

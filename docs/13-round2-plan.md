# Round 2 Plan

Reference and tracker. Items marked planned are not built. Do not cite this file
as evidence of working code.

## 1. Where the demo stands

- Sign in proves the address: registration sends an 8-digit code, the account
  cannot sign in until it is entered, and password reset is self-serve.
- One active ticket per student per service per day, staff console, public
  display, admin windows, audit rows, student history, the staff daily log,
  masked names, and CSV and JSON export are all on `master`.
- Production mail is not proven yet: no real Brevo send, no SPF, DKIM, or DMARC
  records.
- QR check-in is still out of scope and is the next feature.
- The full suite is 284 tests; the auth manual pass is recorded in
  `docs/evidence/auth/manual-pass.md`.

## 2. What is on master

| Work | Commits | State |
| --- | --- | --- |
| UI consistency pass | `363c70c` | Squashed, tested |
| History, daily log, CSV and JSON | `e6435bf`, `81b6e0d`, `9a93046` | Merged, I57 to I61 |
| Auth schema and mail delivery | `b93e817` | Merged, U21 to U24 |
| Verification and reset flows | `eebea22` | Merged, I62 to I66 |
| Auth tests | `e2f594d` | Merged, 284 tests |
| Auth docs | `a956b13` | Merged, `02c` and `02d` splits |
| Branch spec and plan | On the same port | Kept in `docs/superpowers/` |

Nothing is pushed yet; `master` is 8 commits ahead of `origin/master`.

## 3. Mail provider decision

- One interface, three adapters: `ethereal` for development, `brevo` for
  production, `memory` for tests. `MAIL_DRIVER` selects one.
- On Pterodactyl, outbound SMTP ports are often blocked while HTTPS works, so
  production uses the Brevo HTTPS adapter through `fetch`, not SMTP.
- Nodemailer is only the development adapter; it creates an Ethereal test inbox
  and logs a preview URL.
- Keys already read: `MAIL_DRIVER`, `MAIL_FROM`, `MAIL_REPLY_TO`,
  `BREVO_API_KEY`, `MAIL_ENCRYPTION_KEY`, `AUTH_PEPPER`, `OTP_TTL_MINUTES`,
  `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS`.
- Brevo adds "Sent with Brevo" branding on the free plan. Resend or Mailtrap can
  replace it behind the same adapter.

## 4. Auth acceptance checks

| Check | How to prove it | State |
| --- | --- | --- |
| Unverified account cannot hold a session or join | `I62`, `I66`, then a login attempt | Pass |
| Code hashed with bcrypt cost 12, 10 minute life, 5 attempts, single use | `U21`, `U22` | Pass |
| Resend is throttled per email and per address | `I63`, then inspect `auth_throttle` | Pass |
| Duplicate registration does not reveal whether an account exists | `I02`, same response for new, pending, and verified | Pass |
| Reset ends every old session | `I65` | Pass |
| Seeded demo accounts are verified | `npm run demo:reset`, then login as each role | Pass |
| School domain rule is decided | Only `my.cspc.edu.ph`, or any email with proof | Open |
| Student number format is decided | Confirm with the registrar before validating | Open |
| Every verification, reset, and failure writes an audit row | Query `audit_log` after each path | Pass |
| A real message arrives in Gmail and Outlook | One production send on the live domain | Planned |

## 5. QR tickets

- Scope: a student shows a QR on the ticket page. Staff scan or type the token to
  open the ticket. No public kiosk and no camera library on the shared desk PC.
- Token: 128 random bits stored hashed on the ticket, never the ticket code. The
  QR encodes a URL with the token and carries no name, email, or student number.
- Desk: a keyboard-wedge USB scanner types the token into a staff lookup field. A
  phone camera is optional, not required.
- Fallback: manual ticket code entry always works, so the desk is never blocked.
- Data: one nullable token hash column plus an index on `tickets`, added by an
  idempotent migration.
- Acceptance: a scan opens the right ticket, a used or expired token fails
  closed, and a screenshot replayed after the ticket closes fails.

## 6. Backlog from earlier suggestions

| Item | Why | Size |
| --- | --- | --- |
| Multi-day log and date range export | The office head asked for today only | Medium |
| Admin audit viewer | Audit rows exist but have no screen | Medium |
| FR-12 staff filters | Filter by service and status | Small |
| Retention job for finished tickets and auth challenges | Privacy requirement is real, a cron job is not | Small |
| Mail on call, opt-in | Students miss the display | Medium |
| Playwright and axe | Supertest and manual cover behavior, not layout or a11y | Medium |
| Load test for NFR-01 | A p95 claim needs a run | Small |
| Backup and restore rehearsal | A demo database is not a backup | Small |
| Offline-friendly display | LAN fallback already exists, polling is not offline | Medium |
| CSV or JSON column choice | Only if the office head asks | Small |

## 7. Sequence and gates

1. Refresh the docs that still describe the pre-merge state.
2. Push `master` and open a PR for the peer review the repo rules require.
3. Verify production mail on a real domain, sending to Gmail and Outlook, and
   record SPF, DKIM, and DMARC.
4. Add the QR token and the staff lookup.
5. Add multi-day reporting and the audit viewer.
6. Close the quality gates.

Every step ends with `npm run lint`, `npm test`, `npm run demo:verify`, and one
manual check recorded in `09b-evidence-and-gaps.md`.

## 8. Open questions

The email and student number decisions are worked through in
`13b-identity-and-abuse-controls.md` and its two children.

- Which sending domain, and who owns its DNS?
- Is Brevo branding acceptable for a school deployment?
- Any email with proof, or only `my.cspc.edu.ph`?
- Who validates the student number format?
- QR at the desk, on the student phone, or both?
- What retention window applies to finished tickets and auth challenges?
- Does the office head need a multi-day report in Round 2?

## 9. Status

| Item | State | Evidence | Next |
| --- | --- | --- | --- |
| Queue history and exports | Merged | `master`, I57 to I61, M17 and M18 | None |
| Email verification | Merged | `master`, I62, I63, I66, M19 | None |
| Password reset | Merged | `master`, I64, I65, M19 | None |
| Production mail | Planned | Brevo adapter exists | Verified domain and one real send |
| QR tickets | Planned | This file, section 5 | Schema change and staff lookup |
| Multi-day report | Planned | This file, section 6 | Decide with the office head |
| Audit viewer | Planned | Audit rows exist | Read-only screen |

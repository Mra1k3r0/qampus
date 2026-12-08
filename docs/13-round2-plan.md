# Round 2 Plan

Reference and tracker. Items marked planned are not built on this branch. Do not cite this file as evidence of working code.

## 1. Where the demo stands

- Sign in is email and password against seeded accounts. Nothing proves the person owns the email, and `/forgot-password` is a preview.
- One active ticket per student per service per day, staff console, public display, admin windows, and audit rows are built.
- Student history, the staff daily log, masked names, and CSV and JSON export are on `feat/queue-history-log` (commits `e6435bf`, `81b6e0d`) and not merged.
- Round 1 excludes QR check-in in `01-requirements.md`.

## 2. Work that already exists

| Branch | Contents | State |
| --- | --- | --- |
| `feat/email-verification` | 22 commits: verification and reset schema, hashed 8-digit codes, encrypted mail outbox, Brevo production adapter, Ethereal dev adapter through nodemailer, reset pages, throttles, and 7 new test files | Built on an older base (`d5d72a9`); port and re-verify, do not rebuild |
| Spec and plan | `docs/superpowers/specs/2026-10-27-email-verification-design.md` and the matching plan | Written on that branch |
| `feat/queue-history-log` | Student history, staff log, masked student names, CSV and JSON | Ready to merge |

The base is the risk. `feat/email-verification` diverged from `d5d72a9`, which is not on `master`. Port it commit by commit or reapply the schema and services on the current mainline, then run its full suite before trusting it.

## 3. Mail provider decision

- The existing design puts one interface in front of three adapters: `ethereal` for development, `brevo` for production, `memory` for tests. nodemailer already covers SMTP in development.
- On Pterodactyl, outbound SMTP ports are often blocked while HTTPS works. Prefer the Brevo HTTPS adapter that is already written, and keep SMTP as a fallback adapter.
- If SMTP is required: nodemailer with STARTTLS on 587, provider SMTP credentials, and SPF, DKIM, and DMARC on the sending domain. Send one test message from inside the panel before the demo.
- Keys the branch already reads: `MAIL_DRIVER`, `MAIL_FROM`, `BREVO_API_KEY`, `MAIL_ENCRYPTION_KEY`, `AUTH_PEPPER`, `OTP_TTL_MINUTES`.
- Brevo adds "Sent with Brevo" branding on the free plan. Resend or Mailtrap can replace it behind the same adapter.

## 4. Auth acceptance checks

| Check | How to prove it |
| --- | --- |
| Unverified account cannot hold a session or join | Verification test, then a login attempt |
| Code hashed with bcrypt cost 12, 10 minute life, 5 attempts, single use | Unit tests on the challenge service |
| Resend is throttled per email and per address | Throttle test, then inspect `auth_throttle` |
| Duplicate registration does not reveal whether an account exists | Same response and redirect for new, pending, and verified emails |
| Reset ends every old session | Reset, then reuse the old cookie |
| Seeded demo accounts are verified | `npm run demo:reset`, then login as each role |
| School domain rule is decided | Only `my.cspc.edu.ph`, or any email with proof |
| Student number format is decided | Confirm with the registrar before validating |
| Every verification, reset, and failure writes an audit row | Query `audit_log` after each path |

## 5. QR tickets

- Scope: a student shows a QR on the ticket page. Staff scan or type the token to open the ticket. No public kiosk and no camera library on the shared desk PC.
- Token: 128 random bits stored hashed on the ticket, never the ticket code. The QR encodes a URL with the token and carries no name, email, or student number.
- Desk: a keyboard-wedge USB scanner types the token into a staff lookup field. A phone camera is optional, not required.
- Fallback: manual ticket code entry always works, so the desk is never blocked.
- Data: one nullable token hash column plus an index on `tickets`, added by an idempotent migration.
- Acceptance: a scan opens the right ticket, a used or expired token fails closed, and a screenshot replayed after the ticket closes fails.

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

1. Merge `feat/queue-history-log` after review.
2. Port `feat/email-verification`, run its suite, then confirm `npm run demo:reset`.
3. Verify production mail on a real domain, sending to Gmail and Outlook, and record SPF, DKIM, and DMARC.
4. Add the QR token and the staff lookup.
5. Add multi-day reporting and the audit viewer.
6. Close the quality gates.

Every step ends with `npm run lint`, `npm test`, `npm run demo:verify`, and one manual check recorded in `09b-evidence-and-gaps.md`.

## 8. Open questions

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
| Queue history and exports | Built on branch | `feat/queue-history-log`, I57 to I61 | Review and merge |
| Email verification | Built on older branch | `feat/email-verification`, spec and plan | Port to current mainline |
| Password reset | Built on older branch | Same branch, reset suite | Port and re-test |
| Production mail | Planned | Brevo adapter exists | Verified domain and one real send |
| QR tickets | Planned | This file, section 5 | Schema change and staff lookup |
| Multi-day report | Planned | This file, section 6 | Decide with the office head |
| Audit viewer | Planned | Audit rows exist | Read-only screen |

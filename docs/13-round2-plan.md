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
- QR check-in is not planned. The desk types the ticket code, and the office
  does not issue a paper ticket to scan.
- The full suite is 290 tests; the auth manual pass is recorded in
  `docs/evidence/auth/manual-pass.md`.
- A 2026-12-08 sweep fixed the admin open state, branded error pages, login
  landing, staff verification, footer weight, touch feedback, demo reset, seed
  times, and the call-next guard.

## 2. What is on master

| Work | Commits | State |
| --- | --- | --- |
| UI consistency pass | `79bd115`, `95cfe49` | Merged |
| History, daily log, CSV and JSON | `b86c1f6`, `c4a2764` | Merged, I57 to I61 |
| Auth schema and mail delivery | `059d79e` | Merged, U21 to U24 |
| Verification and reset flows | `9796c80` | Merged, I62 to I66 |
| Auth tests | `8f8cffa` | Merged, 284 tests at that commit |
| Auth docs | `1864cbc` | Merged, `02c` and `02d` splits |
| Round 2 tracker | `7eadca0` | Merged |
| Branch spec and plan | In the branch | Kept in `docs/superpowers/` |
| Round 2 polish | `13e1f99` | Merged, PR #11 |
| Admin open state and error pages | `206ce79` | Merged, PR #12 |
| Footer credit and touch feedback | `79c138a` | Merged, PR #13 |
| Demo reset and call-next safety | `2d4b2b5` | Merged, PR #14 |

`master` and `origin/master` are `2d4b2b5`. Every Round 2 PR used a merge commit,
none were squashed. The live process still runs `7eadca0` until the deploy in
`08-deployment.md`.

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

Dropped. The office does not hand out a paper ticket at a counter, so a scan
adds a step to a flow that already works: the student reads the code and the
desk types it. A second channel would need a scanner, a camera, a token, and
its own failure modes for no measured gain. Manual code entry stays.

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

1. Refresh the docs that still describe the pre-merge state. Done.
2. Push the branch and open a PR for the peer review the repo rules require.
   Done; PR #11 merged as `13e1f99` with a merge commit.
3. Verify production mail on a real domain, sending to Gmail and Outlook, and
   record SPF, DKIM, and DMARC.
4. Add multi-day reporting and the audit viewer.
5. Close the quality gates.

Every step ends with `npm run lint`, `npm test`, `npm run demo:verify`, and one
manual check recorded in `09b-evidence-and-gaps.md`.

## 8. Open questions

The email and student number decisions are worked through in
`13b-identity-and-abuse-controls.md` and its two children.

- Which sending domain, and who owns its DNS?
- Is Brevo branding acceptable for a school deployment?
- Any email with proof, or only `my.cspc.edu.ph`?
- Who validates the student number format?
- What retention window applies to finished tickets and auth challenges?
- Does the office head need a multi-day report in Round 2?

## 9. Status

| Item | State | Evidence | Next |
| --- | --- | --- | --- |
| Queue history and exports | Merged | `master`, I57 to I61, M17 and M18 | None |
| Email verification | Merged | `master`, I62, I63, I66, M19 | None |
| Password reset | Merged | `master`, I64, I65, M19 | None |
| Production mail | Planned | Brevo adapter exists | Verified domain and one real send |
| Admin open state, errors, auth landing | Merged | `206ce79`, PR #12 | None |
| Footer credit and touch feedback | Merged | `79c138a`, PR #13 | None |
| Demo reset and call-next guard | Merged | `2d4b2b5`, PR #14 | None |
| QR tickets | Dropped | This file, section 5 | None |
| Multi-day report | Planned | This file, section 6 | Decide with the office head |
| Audit viewer | Planned | Audit rows exist | Read-only screen |

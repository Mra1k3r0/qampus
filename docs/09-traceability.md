# 09 Traceability and Evidence Matrix

Purpose: prove that every rubric criterion and every requirement has a build artifact, a test, and a piece of evidence that can be shown or run. This document is a plan until the status column says Done. A file name alone is not evidence; the evidence is the passing command, the screenshot, or the reviewed PR.

## 1. Rules

- Source of truth for requirements: `01-requirements.md`, FR-01 to FR-16 and NFR-01 to NFR-08.
- Source of truth for test IDs: `05-test-plan.md`, U01 to U27, I01 to I68, M01 to M18, D01 to D05. FR to test mapping lives in section 5 of this file.
- Source of truth for phases: `04-sdlc-plan.md`, P0 to P13.
- A requirement is covered only when the test exists, passes, and the evidence path is recorded in `09b-evidence-and-gaps.md` section 10.
- Do not mark a row Done because the page renders. Mark it Done when the failure case also passes.
- If a requirement is cut, change its priority and say so in `09b-evidence-and-gaps.md` section 11. Do not leave a Must requirement unbuilt.

## 2. Status legend

| Status | Meaning |
| --- | --- |
| Done | Artifact exists and evidence is recorded |
| Built | Artifact exists, test not yet run |
| Planned | Phase is scheduled, no artifact yet |
| Cut | Deliberately removed from Round 1, with a reason |

## 3. Rubric I evidence matrix

| Rubric criterion | Weight | What the evaluator should see | Artifact | Status |
| --- | --- | --- | --- | --- |
| GitHub collaboration and workflow (CO2) | 25 | One protected main, short-lived branches, reviewed PRs, conventional commits linked to issues, balanced graph, LICENSE, AI disclosure | `06-git-and-ai.md`, issue board, PR template, `LICENSE`, `README.md` | Planned |
| Requirements and fitness (CO3) | 20 | Real stakeholders, testable FR and NFR, use cases with exceptions, build matches the document | `01-requirements.md`, this file, `07-demo-script.md` | Documents done, build planned |
| Application implementation (CO4) | 25 | Routes, EJS templates, forms, SQLite persistence, main queue flow end to end, clear structure | `02-architecture.md`, `08a-pterodactyl-tunnel.md`, `src/`, `views/`, `public/`, deployed URL | Built |
| Basic access control and data handling (CO4) | 15 | Student and staff accounts, login and sessions, role-restricted pages, server-side validation, no secrets | FR-13, FR-14, NFR-02, `I01` to `I12`, `I18`, `I30` to `I34`, `I38`, `I41` to `I44` | Built |
| Round 1 showcase, critique, defense (CO1, CO5) | 15 | Live demo, specific critique of the counterpart build, each member explains their files | `07-demo-script.md`, slides, critique notes, Q&A rehearsal | Planned |

## 4. Course outcome coverage

| Outcome | Indicator | Evidence | Status |
| --- | --- | --- | --- |
| CO1 | CI1 technology review and justified stack | `00-course-coverage.md`, `02-architecture.md` section 13, Q&A 1 to 3 | Done for docs |
| CO2 | CI2 repository workflow, licence, ethics, AI record | `06-git-and-ai.md`, `LICENSE`, AI log, PR reviews | Planned |
| CO3 | CI3 requirements specification with use cases | `01-requirements.md` sections 2 to 6, this file | Done |
| CO4 | CI4 working framework app with pages, forms, data, auth, safe errors | `02-architecture.md`, `src/`, `views/`, `I01` to `I44` | Built |
| CO5 | CI5 tests, inspection, deployment, documentation | `05-test-plan.md`, `08-deployment.md`, `07-demo-script.md`, `/health` | Planned |

## 5. Functional requirement traceability

| FR | Requirement in one line | Implementation | Automated tests | Manual | Status |
| --- | --- | --- | --- | --- | --- |
| FR-01 | Join an open service, one active ticket per service per day | `src/modules/tickets/tickets.service.js`, `src/core/schema.sql` | U01, I11 to I16, I32, I56 | M01, M16 | Built |
| FR-02 | Ticket code with prefix and daily sequence | `src/modules/tickets/tickets.service.js`, `tickets.rules.js` | U01, I13 | M11 | Built |
| FR-03 | Position and ETA, refreshed at most every 10 seconds | `src/modules/tickets/tickets.rules.js`, `src/modules/tickets/tickets.repository.js`, `src/modules/tickets/tickets.service.js`, `src/modules/queue/queue.repository.js`, `src/modules/queue/queue.service.js`, `public/js/queue.js` | U04 to U09, U18, I13, `queue-wait.test.js` | M04, M12 | Built |
| FR-04 | Leave an owned waiting ticket; called or serving cannot leave | `src/modules/tickets/tickets.service.js`, `src/modules/tickets/tickets.rules.js` | U02, U12, U13, I17 to I19 | M03 | Built |
| FR-05 | Staff calls the oldest waiting ticket atomically | `src/modules/tickets/tickets.service.js`, `src/modules/notifications/notifications.service.js`, `src/modules/notifications/notifications.repository.js`, `src/core/webpush.js`, `public/js/queue.js`, `public/js/call-watch.js`, `public/sw.js`, `src/core/security.js`, `views/layouts/app.ejs`, `views/partials/call-watch.ejs`, `views/pages/queue-dashboard.ejs`, `views/pages/ticket.ejs`, `public/css/components.css` | U10, I20, I21, I51, I69, I70 | M04, M10 | Built |
| FR-06 | Staff starts a called ticket | `src/modules/tickets/tickets.service.js` | U10, I23 | M03 | Built |
| FR-07 | Staff marks a serving ticket served | `src/modules/tickets/tickets.service.js` | U10, I23 | M03 | Built |
| FR-08 | Staff marks a called ticket no-show; student may rejoin | `src/modules/tickets/tickets.service.js` | U10, I24, I33 | M10 | Built |
| FR-09 | Staff recalls a called ticket | `src/modules/tickets/tickets.service.js`, `src/modules/notifications/notifications.service.js`, `src/core/webpush.js`, `public/js/call-watch.js`, `public/sw.js`, `views/partials/call-watch.ejs`, `public/css/components.css` | U10, I25, I51, I70 | M04 | Built |
| FR-10 | Office head sets weekly windows, opens or closes a service, labels counters | `src/modules/admin/admin.service.js`, `views/pages/admin-services.ejs` | I16, I36, I38 to I41 | M14 | Built |
| FR-11 | Public display with no PII, refreshed every 5 seconds | `src/modules/display/display.routes.js`, `display.service.js`, `public/js/display.js` | I26, I27 | M11, M12 | Built |
| FR-12 | Staff filters by service, status, date; filters persist | `src/modules/tickets/tickets.repository.js` | I35 | M14 | Planned |
| FR-13 | Register with full name, email, student number, hashed password; an 8-digit emailed code verifies the address before sign-in; login and logout manage a server-side session | `src/modules/auth/*`, `src/core/email.js`, `src/core/mailer/*`, `src/core/session-store.js`, `src/core/turnstile.js` | U14, U16, U21, U24, U26, U27, I01, I02, I04 to I08, I62, I63, I66, I67, I68, I72 | M05, M13, M20 | Built |
| FR-14 | Server-side role and ownership checks, audited | `src/core/security.js`, `src/modules/tickets/tickets.rules.js`, `src/core/audit.js` | U02, U12, U13, I09, I10, I42, I43, I44 | D05 | Built |
| FR-15 | Student sees the last 10 finished tickets, own rows only | `src/modules/queue/queue.repository.js`, `src/modules/queue/queue.service.js`, `views/pages/queue-dashboard.ejs`, `views/partials/queue-history.ejs` | I57 | M18 | Built |
| FR-16 | Staff and office head see the daily log and download it as CSV or JSON | `src/modules/staff/staff.routes.js`, `src/modules/queue/queue.service.js`, `src/core/csv.js`, `src/core/privacy.js`, `views/pages/staff-queue.ejs`, `views/partials/staff-log.ejs` | U19, U20, I59, I60, I61 | M17, M18 | Built |
| FR-17 | Any account resets its password by email with an 8-digit code; responses hide whether the email is registered; every old session ends after the change | `src/modules/auth/reset.routes.js`, `reset.service.js`, `challenges.service.js`, `src/core/mailer/*` | U21, U22, U23, I64, I65 | M13 | Built |

## 6. Non-functional requirement traceability

| NFR | Target | Verification | Evidence | Status |
| --- | --- | --- | --- | --- |
| NFR-01 | p95 under 2 seconds for join, status, staff action at 100 concurrent users; board under 50 KB | `scripts/load.js` with autocannon against a seeded database | `docs/evidence/load.txt` with p95 and error count | Planned |
| NFR-02 | bcrypt at least 10, HttpOnly and SameSite cookie, Secure in production, CSRF via csrf-sync, helmet, login limit 10 per 15 minutes per account and IP with successful logins excluded, Turnstile on login and register, hidden honeypot field on login and register | U16, U17, U26, I11, I12, I30, I30a to I30c, I31, I67, I73, header check | Test output plus `curl -i` header capture | Planned |
| NFR-03 | First join and position in under 60 seconds; SUS at least 70 | Moderated test with 5 people, task sheet, SUS form | `docs/evidence/usability.md` with scores and notes | Planned |
| NFR-04 | WCAG 2.2 AA, axe plus keyboard and one screen reader pass | axe on 6 pages, M01 to M09, NVDA pass | axe JSON, manual checklist, 3 screenshots | Planned |
| NFR-05 | Collect only name, email, student number, role, ticket events; tickets purged after 30 days, audit after 90 days | `scripts/db.js retention`, data inventory in `01-requirements.md` section 7 | Dry-run output and inventory table | Planned |
| NFR-06 | 99.0 percent during office hours, health check every 60 seconds, 503 when busy | D01, `/health`, uptime monitor | Health JSON and one 503 drill log | Planned |
| NFR-07 | Append-only audit with actor, time, entity, before and after; no passwords or tokens | I37 plus code review of `src/core/audit.js` | Test output and one printed audit row | Planned |
| NFR-08 | Latest two Chrome, Edge, Firefox, Safari; 360px mobile | Manual browser matrix plus 320px and 360px checks | Screenshot per browser and width | Planned |

## 7. Use case and failure drill coverage

| Item | Main path tests | Exception tests | Status |
| --- | --- | --- | --- |
| UC-01 Join a queue | I13, I14, I16 | I11, I12, I15, I32, D04 | Planned |
| UC-02 Call the next ticket | I20, I21 | I22, D03 | Planned |
| UC-03 Leave a queue | I17 | I18, I19, D05 | Planned |
| D01 Database locked | none | D01 | Planned |
| D02 Session store failure | none | D02 | Planned |
| D03 Invalid status | U10, U11 | I19, I33 | Planned |
| D04 Duplicate submit | I14, M16 | D04 | Planned |
| D05 Unauthorized ticket access | I18 | D05 | Planned |

## 8. Security, evidence, and sign-off

Sections 8 to 12 are in `09b-evidence-and-gaps.md`.

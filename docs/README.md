# Qampus: Project Pack

CSPC CCIT 106, Application Development and Emerging Technologies. Midterm project,
Round 1. Team of three. Live at `https://qampus.dpdns.org`.

State: the application is built and deployed. The documents describe what exists
and what is still open. Section 3 is the map, section 6 is the rule for adding a
document.

## 1. What the system does

A student signs in, joins the queue for an open campus office, and receives a
short ticket code with a position and an estimated wait. Staff call the next
ticket, start service, and mark the outcome. A public board shows the now-serving
code without any student name, email, or student number. An office head can open
or close a service, set its hours, and manage staff accounts.

Round 1 offices: Registrar, Cashier, Scholarship, Library.

## 2. Stack and constraints

- Node.js 22, Express 4, EJS 3, SQLite through better-sqlite3.
- Server-rendered pages, progressive enhancement, no SPA build step.
- Custom CSS with the token set in `public/css/tokens.css`. No Bootstrap. No emoji. No em dash.
- Lucide icons from `public/icons/lucide.json`, self-hosted fonts, MIT licence.
- Tests with Vitest and Supertest. Playwright is an optional viewport check.

SQLite is a documented fallback for the course's MySQL default. The reason and
the trade-off are in `02-architecture.md` section 13. This must be disclosed in
the showcase.

## 3. Document tree

```text
docs/
  README.md                        this index and the doc rule
  00-course-coverage.md            course outcomes and rubric rows per artifact
  01-requirements.md               users, FR and NFR, use cases, scope
  02-architecture.md               stack, lean modules, schema, state machine
  02a-code-tree-full.md            full target tree, reference only
  02b-schema-and-expiry.md         entity diagram, key constraints, expiry sweep
  02c-auth-schema.md               verification, reset, sessions, mail, auth tables
  02d-security-posture.md          headers, escaping, limits, cookies, static exposure
  03-ui-design.md                  tokens, page intent, icons, anti-slop rules
  03b-responsive.md                320px to 3840px contract, tables, touch
  03c-ui-followups.md              landed UI decisions and open issues
  04-sdlc-plan.md                  ranked phases, lanes, gates, risks
  05-test-plan.md                  test strategy, unit, manual, drill matrices
  05b-integration-tests.md         I01 to I66, the HTTP and database matrix
  06-git-and-ai.md                 branching, commits, PRs, review, licence, AI log
  07-demo-script.md                run of show, accounts, fallbacks, Q&A
  08-deployment.md                 hosting options, env vars, local LAN, rollback
  08a-pterodactyl-tunnel.md        the live host: Pterodactyl, cloudflared, DNS
  08b-local-lan-fallback.md        offline LAN runbook, development-mode exception
  09-traceability.md               requirement to code to test
  09b-evidence-and-gaps.md         security checklist, evidence index, gaps, sign-off
  10-brand-assets.md               CSPC seal and photo sources, usage rules
  11-security-perf-audit.md        audit index, finding table, verified controls
  11a-security-findings.md         SEC-01 to SEC-08
  11b-data-and-secrets.md          index for the DATA findings
  11b1-data-handling.md            DATA-02, 03, 04, 07, 09
  11b2-secrets-and-deps.md         DATA-01, 05, 06, 08
  11c-performance-findings.md      index, Lighthouse baseline, measurement contract
  11c1-delivery-and-assets.md      PERF-01, 02, 04, 07
  11c2-render-and-runtime.md       PERF-03, 05, 06, 08
  11d-remediation-plan.md          ordered fixes, acceptance tests, commands
  12-deployment-review.md          live checks, risks before submission, verdict
  13-round2-plan.md                auth, mail, QR, and backlog tracker, planned items
  13b-identity-and-abuse-controls.md  index; children 13b1 email, 13b2 student
  13b1-campus-email-and-alias.md   registration allowlist, canonical email, aliases
  13b2-student-number.md           student number pattern, normalization, tests
  14-qr-ticket-plan.md             QR goal, flow, phases, open decisions
  14a-qr-token-and-routes.md       signed token, payload, routes, layers
  14b-qr-ui-security-tests.md      student and staff UI, security, tests
  evidence/                        screenshots and command output, not prose
```

`08-deployment.md` still describes Railway. The host that actually serves the
site is the Pterodactyl and Cloudflare setup in `08a-pterodactyl-tunnel.md`.

## 4. Reading order

For a teammate starting code:

1. `04-sdlc-plan.md` sections 2 to 5. Know the phase order and your lane.
2. `02-architecture.md` sections 2 to 8. Know the module layout, schema, and request flow.
3. `01-requirements.md` sections 4 to 6. Know the requirement ids you are implementing.
4. `05-test-plan.md` sections 3 and 4, plus `05b-integration-tests.md`. Know the test ids that must pass.
5. `03-ui-design.md` and `03b-responsive.md` before writing a template.

For the evaluator:

1. `01-requirements.md` for the problem and scope.
2. `02-architecture.md` for the design decisions.
3. `09-traceability.md` for coverage.
4. `06-git-and-ai.md` for the workflow evidence.
5. `07-demo-script.md` for the live path.
6. `12-deployment-review.md` for what was verified on the live site.

## 5. Commands

```bash
npm ci
npm run build            # regenerates public/css/page-*.min.css and public/js/*.min.js (alias: build:assets)
npm start                # runs prestart, then node src/server.js
npm run dev
npm run db:migrate
npm run db:seed
npm run db:reset
npm run demo:reset
npm run demo:verify
npm run lint
npm test
npm run load
```

There is no `test:e2e` script. Playwright checks are run manually against the
deployed URL.

Environment variables are listed in `08a-pterodactyl-tunnel.md` section 3. The
minimum set is `PORT`, `NODE_ENV`, `SESSION_SECRET`, `DATABASE_PATH`, and
`TZ=Asia/Manila`.

## 6. Document rule

- One cap: 150 lines per document. `02a-code-tree-full.md` is the only
  exception, because it is a reference tree.
- When a document passes the cap, split it by concern. Do not trim a finding, a
  test row, or a requirement to make it fit.
- A split keeps the parent as an index: what the family covers, a child table
  with a one-line scope, and the phase or status map.
- Child names extend the parent number, for example `11b` becomes `11b1` and
  `11b2`. A child starts with `Parent: <file>` and a scope line.
- Every path and file name in a document must exist in the repository. Check
  with a directory listing before you commit; do not cite a planned file as if
  it were built.
- Behavior change updates the matching document and `09-traceability.md` in the
  same branch.

## 7. Non-negotiable decisions

- One active ticket per student per service per day, enforced by a partial unique index.
- Every POST is CSRF protected and every state change is audited.
- A student cannot read another student's ticket; a miss returns 404.
- Role checks run on the server, not in the template.
- The display board contains no personal data.
- 303 redirect after a successful POST.
- The demo database is seeded and resettable with `npm run demo:reset`.

## 8. Evidence and honesty

The documents describe built behavior and open findings. They are not proof that
the application works. Proof is a passing command, a screenshot, or a deployed
URL, recorded in `09b-evidence-and-gaps.md` section 10. If something is not built, say
so in the showcase and list it under future work.

# Security and performance audit

Status: read-only audit, 2026-10-27. Code: `master`. Round 1 scope.
This audit did not change application behavior. Every finding is open unless a
child document marks it verified.

## 1. Scope and method

Reviewed `src/`, `views/`, `public/js/`, `scripts/`, `src/core/schema.sql`,
the test suite, dependency tree, environment template, git index, and deployment
docs. The method follows the public Sentinel and Bolt skills: scan, prioritize,
filter, verify, and present. Sentinel supplies the security checklist (secrets,
injection, auth, headers, dependencies); Bolt supplies the performance loop
(baseline, one measurable change, verify). The audit is static and targeted. It
did not run a DAST campaign, load test, or Cloudflare dashboard review.

Commands that produced evidence:

```bash
npm audit --omit=dev
npm audit
npm test
npm run lint
curl --path-as-is 'http://localhost:3000/</script><script>alert(1)</script>'
node -e "require('./src/core/security').safeNextPath('/..//evil.com')"
curl -sI http://localhost:3000/css/page-home.min.css
node -e "EXPLAIN QUERY PLAN ..."
```

Baseline: `npm run lint` exits 0; `npm test` exits 0 with 162 passing tests.
Lighthouse data is the owner-supplied report for `qampus.dpdns.org`, not a
local measurement.

## 2. Finding index

Severity uses Sentinel's scale with reachability applied. `P0` is immediate,
`P1` is the next hardening pass, `P2` is the next iteration, and `P3` is scale
or operations work.

| ID | Finding | Severity | Phase | Detail |
| --- | --- | --- | --- | --- |
| SEC-01 | JSON-LD block reflects the request path without escaping | High | P0 | `11a` |
| SEC-02 | `safeNextPath` accepts dot-segment paths that normalize to `//host` | Medium | P0 | `11a` |
| SEC-03 | Staff actions are not scoped to an assigned service | Medium | P2 | `11a` |
| SEC-04 | Unauthorized ticket attempts are not audited | Medium | P1 | `11a` |
| SEC-05 | Invalid CSRF POSTs can flood the audit table | Medium | P1 | `11a` |
| SEC-06 | Multipart is parsed before auth and CSRF, at 2 MB per request | Medium | P1 | `11a` |
| SEC-07 | Headers are strong but lack Permissions-Policy and a report endpoint | Low | P2 | `11a` |
| SEC-08 | Registration reveals existing email and student number; no password change | Low | P3 | `11a` |
| DATA-01 | Production can start with the built-in session secret | High | P0 | `11b2` |
| DATA-02 | An empty production database is auto-seeded with demo accounts | Critical | P0 | `11b1` |
| DATA-03 | SQLite, WAL, and SHM files are world-readable under a normal umask | Medium | P1 | `11b1` |
| DATA-04 | Authenticated HTML and login pages have no cache policy | Medium | P1 | `11b1` |
| DATA-05 | The tunnel token is passed in the cloudflared argv | Medium | P1 | `11b2` |
| DATA-06 | `body-parser`, `zod`, and dev-only Vitest advisories | High / Critical dev | P0 / P3 | `11b2` |
| DATA-07 | No scheduled purge for tickets or audit rows | Medium | P2 | `11b1` |
| PERF-01 | Static assets use a 4 hour TTL and no content hashes | Medium | P2 | `11c1` |
| PERF-02 | The home seal downloads 8.7 KiB for a 64x67 slot | Medium | P1 | `11c1` |
| PERF-03 | `theme.min.js` and page CSS block first render | Medium | P2 | `11c2` |
| PERF-04 | No response compression in the Node process | Low | P2 | `11c1` |
| PERF-05 | Session rolling writes on every poll; polling has no ETag or jitter | Low | P3 | `11c2` |
| PERF-06 | Staff queue query scans the partial index and sorts in a temp tree | Low | P3 | `11c2` |
| HYG-01 | Several files exceed the project size limits; unused assets ship | Low | P3 | `11d` |

## 3. Child documents

| Document | Covers | Phase range |
| --- | --- | --- |
| `11a-security-findings.md` | Injection, redirects, authorization, CSRF, uploads, headers, test gaps | P0 to P3 |
| `11b-data-and-secrets.md` | Index for the data, secret, and dependency findings | P0 to P3 |
| `11b1-data-handling.md` | Demo seed, DB file modes, cache policy, retention, backups | P0 to P3 |
| `11b2-secrets-and-deps.md` | Session secret, tunnel token, dependency advisories, git and logs | P0 to P3 |
| `11c-performance-findings.md` | Index, Lighthouse baseline, measurement contract | P1 to P3 |
| `11c1-delivery-and-assets.md` | Static cache and hashing, images, compression, build hygiene | P1 to P3 |
| `11c2-render-and-runtime.md` | Blocking render path, session and polling writes, query plans, CPU | P2 to P3 |
| `11d-remediation-plan.md` | Ordered fixes, acceptance tests, verification commands, open decisions | P0 to P3 |

## 4. Phase summary

| Phase | Goal | Exit condition |
| --- | --- | --- |
| P0 | Close the directly exploitable or deployment-critical issues | JSON-LD test, redirect test, production secret test, seed guard test, dependency update, lint and full test pass |
| P1 | Harden detection, uploads, storage, and browser caching | Unauthorized attempts audited, upload guarded, DB mode set, no-store on sensitive HTML, token not in argv |
| P2 | Make caching and rendering fast without stale assets | Hashed assets with immutable cache, image variants, measured LCP improvement, retention job |
| P3 | Scale and maintain | Query plan and load evidence, dependency majors, staff scoping decision, size-limit refactors |

P0 should land before any public URL is treated as production. P1 should land
before real student data is used. P2 and P3 are improvements, not blockers for
the class demo.

## 5. Controls verified as present

- SQL injection: no user value reaches SQL text. Dynamic fragments are constants
  or placeholder lists in `tickets.repository.js` and `queue.repository.js`.
- XSS: EJS uses `<%= %>` for user data; client scripts use `textContent`; the
  live-region HTML is same-origin and parsed under Trusted Types. SEC-01 is the
  one raw sink found.
- CSRF: `csrf-sync` protects every state change; forms carry `_csrf`; the avatar
  upload is parsed before the check but the check still runs.
- Sessions: login regenerates the session, logout destroys it, the cookie is
  `httpOnly`, `sameSite=lax`, and `secure` in production.
- Ownership: another student's ticket returns 404 through
  `findOwnedTicketOrThrow`, not 403.
- Public board: `/display` and `/api/display` contain ticket code, service,
  counter, waiting count, and time only. Tests assert no name, email, or student
  number.
- Uploads: 2 MB cap, memory storage, magic-byte check, declared MIME match,
  `wx` write, regex-validated filename, `nosniff`, and a restrictive avatar CSP.
- Database: the partial unique index enforces one active ticket per student,
  service, and day; status, role, and foreign-key checks are present.
- Headers: CSP, HSTS with preload, frame denial, referrer policy, and
  `nosniff` are present in the response.

## 6. Limits and follow-up

- No browser exploit was executed beyond a CSP-constrained HTML injection. The
  CSP is the reason the JSON-LD bug is not a script execution finding today.
- No Cloudflare cache rule, WAF, or edge log review. TTL data comes from the
  supplied Lighthouse report.
- No production data, secrets, or database dump was read.
- The staff scoping finding depends on the intended operating model. FR-05 says
  staff are assigned to a service; the code has no assignment table. Confirm
  the model before implementing.
- The audit does not prove absence of bugs. It proves the listed checks and the
  absence of a SQL injection sink in the reviewed paths.

Every behavior change from this audit must add a regression test, update the
matching document, and update `docs/09-traceability.md` in the same branch.

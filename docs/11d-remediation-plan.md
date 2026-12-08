# Remediation plan

Parent: `11-security-perf-audit.md`. This plan orders the findings from the
security, data, and performance reports. It does not implement them. One
concern per branch and commit; do not mix a dependency upgrade with a behavior
change.

## P0: Before the next public run

These are small, testable fixes. Do them first.

| Item | Change | Files | Acceptance |
| --- | --- | --- | --- |
| SEC-01 | Escape `<`, `>`, and `&` in the JSON-LD string | `views/layouts/app.ejs` | Crafted path renders `\u003c/script`; raw `</script>` absent; CSP unchanged |
| SEC-02 | Reject a normalized path that starts with `//` | `src/core/security.js` | `/..//evil.com` and `/%2e%2e//evil.com` return `null`; existing redirect tests pass |
| DATA-01 | Require a real `SESSION_SECRET` in production | `src/config.js` | Production with no secret throws; 32 byte secret starts |
| DATA-02 | Disable demo seed in production; add a bootstrap path | `src/server.js`, `src/core/seed.js`, deployment doc | Empty production DB has no demo users; demo still seeds in development |
| DATA-06 | Update `body-parser` within Express 4 | `package.json`, lockfile | `npm audit --omit=dev` no longer reports body-parser; full suite passes |

P0 gate: `npm run lint`, `npm test`, `npm run demo:verify`, plus one manual check
that `/display` still has no names. Update `docs/09-traceability.md` and the
matching security or deployment doc in the same branch.

Do not merge P0 as one giant commit. Use one commit per finding or, at most, one
commit for the two input-path fixes with separate tests.

## P1: Hardening pass

| Item | Change | Acceptance |
| --- | --- | --- |
| SEC-04 | Audit 403 and ownership 404 attempts | One row per denied attempt with actor, route, target, outcome; no password or full student number |
| SEC-05 | Rate limit or sample unauthenticated CSRF failures | 100 invalid posts produce a bounded number of audit rows; valid login still works |
| SEC-06 | Guard the upload parse before auth | Unauthenticated upload is rejected before a 2 MB buffer; limiter test passes |
| DATA-03 | Set `700` on `data/` and `600` on DB, WAL, and SHM | POSIX mode check passes; app still starts and seeds |
| DATA-04 | Add `no-store` to authenticated and auth pages | `/queue`, `/staff`, `/admin`, `/profile`, `/login` return `no-store`; `/display` remains no-store |
| DATA-05 | Move the tunnel token out of argv | `buildArgs` test shows no raw token; tunnel still starts when configured |
| SEC-07 | Add `Permissions-Policy`; decide on the Cloudflare beacon | Header test passes; no CSP regression |
| PERF-02 | Add small seal variants and `srcset` | Home seal downloads the small variant at 1x; layout does not shift |

P1 gate: the new tests, `npm run lint`, `npm test`, and a manual check of the
upload flow at 320px and desktop. Record the DB mode and cache headers in the
test plan or traceability row.

## P2: Performance and retention

| Item | Change | Acceptance |
| --- | --- | --- |
| PERF-01 | Build a manifest with content hashes; set immutable static cache | Returning visit serves hashed assets with a one year immutable header; a deploy changes the URL |
| PERF-03 | Inline a small theme bootstrap or use a theme cookie | No render-blocking `theme.min.js`; no theme flash; CSP allows only the intended hash |
| PERF-04 | Add text compression | `Content-Encoding` present for HTML, CSS, and JS above the threshold; `Vary` set |
| PERF-05 | Add ETag or 304 to live polling; add jitter | Unchanged poll returns 304; two tabs do not fire in lockstep |
| DATA-07 | Add a retention command and schedule | Dry run reports counts; 30 day tickets and 90 day audit rows are removed; a retention audit row is written |
| SEC-03 | Decide and implement staff service assignment | Two staff, two services: staff A gets 404 for service B; admin still has global access |
| DATA-06 | Plan the zod 4 migration | A branch upgrades zod, runs the full suite, and documents the breaking changes before merge |

P2 gate: before and after Lighthouse numbers, `EXPLAIN QUERY PLAN` output, and a
load test result. Do not claim a speedup without a measurement. Do not set a
long cache on an unversioned asset.

## P3: Scale, operations, and maintenance

- Upgrade Vitest to 5 and resolve the `tinypool` and `@vitest/mocker` advisories.
  Keep the production audit gate separate from the dev-tool gate.
- Add `npm audit --omit=dev` to CI or a pre-release script. There is no
  `.github/workflows` directory today; a local release checklist is acceptable
  until CI exists.
- Put the session secret and tunnel token in a secret manager or host secrets,
  not a checked-in file. Rotate after any exposure.
- Encrypt backups and test a restore. Rotate the session secret after restoring
  a copy that was handled outside the host.
- Add an index only after a realistic row count shows a problem. Revisit the
  staff query and the display correlated subqueries with `EXPLAIN QUERY PLAN`.
- Consider native bcrypt or a worker only if the load test shows login latency
  blocking other requests. Keep the cost at 12.
- Add a self-service password change or a forced temporary-password change if
  the product moves beyond the class demo.
- Add a CSP report collector before adding `report-uri`. Do not leave a report
  endpoint that nobody reads.

## Size-limit cleanup

The audit found files above the project's soft limits:

| File | Lines | Limit |
| --- | --- | --- |
| `src/modules/tickets/tickets.service.js` | 351 | 250 |
| `src/modules/tickets/tickets.rules.js` | 340 | 200 |
| `views/layouts/app.ejs` | 316 | 200 |
| `public/css/components.css` | 1986 | 600 |
| `public/css/layout.css` | 1188 | 600 |

Do not split them as part of a security fix. Split by concern when a measured
change touches the file, and keep the existing test names stable. The layout is
the highest-risk split because it owns the JSON-LD sink and the script order;
change it only with a rendering test.

## Regression test matrix

| Area | Test | Expected |
| --- | --- | --- |
| JSON-LD | Request a path with `</script><script>` | Escaped output, no raw tag |
| Redirect | Dot-segment and encoded-dot paths | `null` from `safeNextPath` |
| Config | Production without `SESSION_SECRET` | Startup throws before listen |
| Seed | Empty production database | No users, no services seeded |
| Authz | Staff A calls service B after assignment | 404, no mutation |
| Audit | Student B leaves A's ticket | 404, one denial row |
| CSRF | Invalid POST flood | Bounded rows, 403 or 429 |
| Upload | Anonymous 2 MB multipart | Rejected before buffer parse |
| Cache | `/login` and `/queue` headers | `no-store` |
| Dependencies | Production audit | No high or critical production advisory |
| Performance | Poll unchanged | 304 or small payload, no full render |
| Retention | Fixed clock, old rows | Rows removed, audit row written |

## Verification commands

Run these on every phase branch:

```bash
npm ci
npm run lint
npm test
npm run demo:verify
npm audit --omit=dev
curl -sI http://localhost:3000/login
curl -sI http://localhost:3000/css/page-home.min.css
```

For performance changes, also run Lighthouse on the same page and viewport and
record the before and after numbers. For query changes, record
`EXPLAIN QUERY PLAN` and `npm run load`.

## Open decisions

1. Staff scoping: is a staff member assigned to one service, one counter, or
   several services? The schema and tests depend on the answer.
2. Seed policy: should production bootstrap an admin through a CLI, an
   environment hash, or a one-time setup page? Choose one before P0 ships.
3. Cache policy: content-hashed filenames or a query version manifest? Both
   work; pick one and keep templates consistent.
4. Theme: CSP hash for an inline bootstrap or a server-set cookie? The cookie
   path changes the session and cache behavior.
5. Analytics: keep the Cloudflare beacon and its CSP allowlist, or remove it?
   If kept, document the third-party script risk.
6. Account enumeration: accept the 409 message for a campus tool, or add a
   verification step? Do not add email sending without a token and expiry
   design.

Record the chosen answers in this document before starting P1. A stale decision
is worse than an explicit trade-off.

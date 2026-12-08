# Security findings

Parent: `11-security-perf-audit.md`. Read-only audit, 2026-10-27. Scope:
authentication, authorization, injection, CSRF, uploads, headers, and tests.
Severity: Critical, High, Medium, Low. "Latent" means current callers re-check.

## SEC-01: JSON-LD reflects the path without escaping (High, P0)
`views/layouts/app.ejs:12-13` builds `pageUrl` from `currentPath`, which comes
from `req.path`. Line 65 writes it with a raw EJS tag:

```ejs
<script type="application/ld+json"><%- JSON.stringify(structuredData) %></script>
```

`JSON.stringify` does not escape `<`. A path containing `</script>` closes the
data block and injects HTML into the head. The 404 handler uses the same layout,
so any unknown path reaches the sink.

```bash
curl --path-as-is 'http://localhost:3000/</script><script>alert(1)</script>'
```

The 404 response contained the raw payload inside the JSON-LD block. The encoded
form `%3C/script%3E` stayed inert. Node and Express accept the raw `<`.

Impact: reflected HTML injection on every shared-layout page, including 404 and
error pages. The CSP has `script-src 'self'` without `unsafe-inline`, so the
inline script did not execute. Markup injection still enables phishing content
and redirect or form tricks on a trusted origin. If the CSP is relaxed, this
becomes script XSS.

Fix: escape HTML-sensitive characters after serializing, then use the raw write:

```js
const jsonLd = JSON.stringify(structuredData)
  .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
```

Add a test that requests a path with `</script><script>`, asserts
`\u003c/script` is present, and asserts the raw closing tag is absent.

## SEC-02: Dot segments normalize to `//host` (Medium, P0, latent)
`src/core/security.js:30-51` rejects a literal `//` or backslash, then normalizes
with `new URL(value, 'http://localhost')` and returns the pathname and search.
URL normalization removes dot segments, so one leading slash can become two:
`/..//evil.com`, `/%2e%2e//evil.com`, and `/a/..//evil.com` all return
`//evil.com`. `tests/unit/security.test.js:25-30` covers `//host` but not these.

Current routes send the value to `/login?next=...` and validate it again on POST,
so no working redirect was found. A future direct `res.redirect` caller would be
an open redirect. Fix: reject a normalized `pathname` that starts with `//` and
add the three cases to the unit test.

## SEC-03: Staff actions are not scoped to a service (Medium, P2)
FR-05 requires staff to be "assigned to a service" (`docs/01-requirements.md:74`).
The schema has no staff-to-service or staff-to-counter table.
`src/modules/staff/staff.routes.js` accepts any `serviceId` for call-next and any
ticket id for start, serve, no-show, or recall. `tickets.service` checks the role
at the route, not membership.

Any staff account can operate every window. The demo has one staff, so it hides
the gap. A real multi-window office would allow a staff member to call or close
another window's queue. Admin is intended to be global; staff is not.

Fix: add an assignment table or counter ownership, check it in the ticket
service, and return 404 for an unassigned service. Test with two staff and two
services. This is a feature change, not a P0 patch.

## SEC-04: Unauthorized ticket attempts are not audited (Medium, P1)
FR-14 says unauthorized requests are rejected and audited
(`docs/01-requirements.md:42`). D05 expects a log line when student B tries to
leave student A's ticket (`docs/05-test-plan.md:150`).
`findOwnedTicketOrThrow` throws 404 before any audit call. `src/core/errors.js`
only writes `csrf_failure`; 403 and ownership 404 paths have no audit hook.

Attempted horizontal access leaves no actor, route, or target record. The request
is still denied, so this is a detection gap. Audit denials with actor id, route,
entity id, and outcome. Do not log a full student number or ticket code. Test
that B's leave attempt writes one row and does not mutate.

## SEC-05: Invalid CSRF POSTs can flood the audit table (Medium, P1)
Every bad token reaches `auditCsrfFailure` (`src/core/errors.js:12-28`) and
inserts a row. The login, register, and join limiters are route middleware, so
they run after the global CSRF check. An unauthenticated client can send many
invalid POSTs and grow `audit_log` without hitting a limiter. The check still
rejects each request, but disk and audit queries suffer.

Fix: add a low global IP limit before the failure audit, or sample
unauthenticated failures while keeping full audit for authenticated actors. Test
the limit and confirm a valid POST still works.

## SEC-06: Multipart is parsed before auth at 2 MB per request (Medium, P1)
`src/app.js:71-77` runs `avatarUploadPreCsrf` for any POST to
`/profile/avatar/upload` before the session, user load, and CSRF middleware.
`src/modules/profile/profile.upload.js:10-15` uses memory storage with a 2 MB
file limit. The route has no upload rate limit.

An unauthenticated client can force a 2 MB buffer per request before the app
knows who the user is. The 16 KB body limits do not apply. Add a per-IP limit,
check `Content-Length` first, and move the parse behind the session check if the
token can still be read. Keep the 2 MB cap and magic-byte check.

## SEC-07: Headers are strong, with two gaps (Low, P2)
CSP, HSTS with preload, `frame-ancestors 'none'`, `X-Frame-Options: DENY`,
`nosniff`, `Referrer-Policy: no-referrer`, and Trusted Types are present and
tested. Add `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
Add a CSP report endpoint only with a collector; report-only is not enforcement.

The CSP allows `https://static.cloudflareinsights.com` for the analytics beacon.
That is a third-party script with page access. Remove it if the beacon is not
required; otherwise keep the allowlist narrow and document the trade-off.

## SEC-08: Enumeration and password lifecycle (Low, P3)
Registration returns a distinct 409 for an existing email or student number.
That helps a legitimate user but lets an anonymous visitor test whether a campus
email or student number is registered. Login is generic, which is correct.

There is no self-service password change. `/forgot-password` is an information
page, and an office head resets staff passwords. A student with a temporary
password keeps it until another office visit. This is a Round 1 scope cut, but it
belongs in the risk register. Add a change-password form with the current
password, or a forced change on next login. Do not add an email reset flow
without a token store, expiry, single use, and rate limits.

## Verified controls
- SQL injection: no user value reaches SQL text. Dynamic fragments are constants
  or placeholder lists in `tickets.repository.js` and `queue.repository.js`.
- Stored XSS outside the JSON-LD sink: user data uses `<%= %>`. `staff.js` and
  `queue.js` read `innerHTML` only to compare, then use `replaceWith`; display
  and call-watch use `textContent`.
- CSRF: every state-changing form carries `_csrf`; the global middleware covers
  POST, PUT, PATCH, and DELETE. Tests cover login, register, profile, admin, and
  staff.
- Sessions: regenerate on login, destroy on logout, 8 hour default, 30 day
  remember ceiling, server-side store, `httpOnly`, `sameSite=lax`, production
  `secure`.
- Ownership: `findOwnedTicketOrThrow` returns 404 for another student's ticket.
- Public board: `/display` and `/api/display` expose no personal data.
- Uploads: magic bytes for PNG, JPEG, and WebP; declared MIME match; filename
  regex; `wx` write; SVG rejected; `nosniff` and a restrictive avatar CSP.
- Database: partial unique index, status CHECK, role CHECK, and foreign keys
  are active and tested.

## Regression tests to add
| Test file | Case | Expected |
| --- | --- | --- |
| `tests/integration/security.test.js` | Path with `</script><script>` | Escaped JSON-LD, no raw tag |
| `tests/unit/security.test.js` | `/..//evil.com`, `/%2e%2e//evil.com` | `null` |
| `tests/integration/security.test.js` | Student B leaves A's ticket | 404, one denial row, no mutation |
| `tests/integration/profile.test.js` | Unauthenticated 2 MB upload | 401 or 413 before buffer growth |
| `tests/integration/staff.test.js` | Staff A calls service B | 404 once assignment exists |
| `tests/integration/security.test.js` | 100 invalid CSRF POSTs | Bounded rows, 403 or 429 |

# Render and runtime findings

Parent: `11-security-perf-audit.md`. Grandparent: `11c-performance-findings.md`.
Scope: render-blocking resources, session and polling writes, query plans, and
CPU behavior.

## PERF-03: Theme script and page CSS block first render

Severity: Medium. Phase: P2.

`views/layouts/app.ejs:69` loads `/js/theme.min.js` in the head without `defer`.
Line 70 loads the page stylesheet. The app script and page script are deferred
at lines 71 and 310. The theme script must run before paint to avoid a theme
flash, which is why it is blocking.

Options, in order of preference:

1. Inline a tiny bootstrap that reads `localStorage` and sets `data-theme`, then
   load the full theme logic with `defer`. Add the bootstrap hash to the CSP.
   This removes a request from the critical path but adds a few hundred bytes of
   HTML.
2. Mirror the theme in a cookie and set `data-theme` on the server. This removes
   the flash and the blocking script but adds a cookie and a server branch.
3. Keep the blocking script and accept the cost. It is 2.6 KiB and cached after
   the first visit; the Lighthouse duration was 0 ms on the supplied run.

For CSS, the page bundle is only 9.4 KiB transfer. Inline the hero and header
critical rules for the home page and load the rest asynchronously only if a
measured LCP problem remains. Do not split CSS without a before and after
measurement.

## PERF-05: Session rolling and polling write on every request

Severity: Low. Phase: P3.

`src/app.js:87` sets `rolling: true`. `src/core/session-store.js:89-91` writes
`expires_at` on every `touch`. Queue polling runs every 10 seconds, staff and
display polling every 5 seconds. A signed-in tab therefore writes to the
`sessions` table every 5 to 10 seconds, which also grows the WAL.

The display and API board are anonymous and skip the session, so the board is
not affected. Student and staff tabs are.

Plan: keep the cookie sliding window but throttle the store write, for example
touch at most once every five minutes, or use a session store with a cheaper
touch. Add ETag and `If-None-Match` to the live endpoints so an unchanged
response is a 304. Add jitter to the poll interval so many tabs do not fire in
the same second. Keep the `document.hidden` pause.

## PERF-06: Staff query uses the partial index and a temp sort

Severity: Low. Phase: P3.

Current `EXPLAIN QUERY PLAN` on the seeded database:

```text
staff queue:
  SCAN t USING INDEX one_active_ticket
  CORRELATED SCALAR SUBQUERY 1
    SEARCH w USING COVERING INDEX idx_tickets_waiting
  USE TEMP B-TREE FOR ORDER BY

call next:
  SEARCH t USING INDEX idx_tickets_waiting
    (service_id=? AND service_date=? AND status=?)

display:
  SCAN s
  CORRELATED SCALAR SUBQUERY 1
    SEARCH w USING COVERING INDEX idx_tickets_waiting
  CORRELATED SCALAR SUBQUERY 2
    SEARCH t USING INDEX idx_tickets_waiting
```

`idx_tickets_waiting` starts with `service_id`, so a query filtered only by
`service_date` and status cannot use it as a leading range. The planner scans
the partial `one_active_ticket` index and sorts. With six seeded tickets this is
irrelevant. At a few thousand tickets per day it becomes visible.

Plan: add `idx_tickets_date_status (service_date, status, service_id, sequence)`
or rewrite the staff query to lead with `service_id` per window. Re-run
`EXPLAIN QUERY PLAN` and a load test before and after. Do not add the index
without evidence from a realistic row count.

## PERF-08: CPU and runtime

`bcryptjs` cost 12 runs on the main thread for login and registration. That is
the right cost for password safety, and the login limiter caps abuse. At higher
concurrency, the synchronous hash can delay other requests. Measure with
`npm run load` before changing to a native or worker-based hash.

`better-sqlite3` is synchronous. The queue queries are indexed and short, so it
is a reasonable Round 1 choice. Do not move to a network database just for
Lighthouse; the measured problem, if any, will be the query plan or polling
write rate.

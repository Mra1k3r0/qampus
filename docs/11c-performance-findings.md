# Performance findings

Parent: `11-security-perf-audit.md`. Scope: delivery, caching, images, render
path, polling, session writes, and database query plans. Baseline date:
2026-10-27. The Lighthouse numbers are from the owner-supplied report for
`qampus.dpdns.org`, not a local run.

No optimization below is applied yet. Measure again after each change. The
findings live in two children so each document stays under the 150-line cap.

## Baseline reported by Lighthouse

| Item | Reported value |
| --- | --- |
| Static asset TTL | 4 hours for `/css/page-home.min.css`, `/js/theme.min.js`, `/js/app.min.js`, `/images/cspc/seal-120.webp` |
| Static transfer in the cache finding | 25 KiB total |
| Estimated cache saving | 17 KiB |
| Home seal transfer | 8.7 KiB, estimated 8.0 KiB saving |
| Home seal display size | 64x67, file is 120x125 |
| Render-blocking script | `/js/theme.min.js`, 2.6 KiB |
| Render-blocking CSS | `/css/page-home.min.css`, 9.4 KiB transfer |

The live server currently sends `Cache-Control: public, max-age=0` for static
files and no `Cache-Control` for `/` or `/login`. Cloudflare adds the 4 hour
edge TTL. A 4 hour TTL is not a long cache; it is a compromise caused by
unversioned filenames.

## Child documents

| Document | Covers | Phase range |
| --- | --- | --- |
| `11c1-delivery-and-assets.md` | Static cache policy and hashing, seal and image variants, compression, build hygiene | P1 to P3 |
| `11c2-render-and-runtime.md` | Theme and CSS blocking, session and polling writes, query plans, CPU | P2 to P3 |

## Measurement contract

Use the same page, viewport, cache state, and network profile before and after.
Record:

- Lighthouse mobile LCP, INP, and CLS.
- `curl -I` cache and compression headers.
- `EXPLAIN QUERY PLAN` for the staff, call-next, and display queries.
- `npm run load` throughput and p95 latency on the seeded database.
- The exact asset sizes before and after.

Targets: LCP at or below 2.5 seconds, INP at or below 200 ms, CLS at or below
0.1, and no regression in the test suite. A green Lighthouse score is not a
substitute for a measured user-facing improvement.

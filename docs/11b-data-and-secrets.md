# Data, secrets, and dependency findings

Parent: `11-security-perf-audit.md`. Status: read-only findings, 2026-10-27.
Scope: session secret, demo seed, database files, browser cache of personal
data, tunnel credentials, dependency CVEs, logs, git history, and retention.

This file is the index. The findings live in two children so each document stays
under the 150-line cap.

## Child documents

| Document | Covers | Phase range |
| --- | --- | --- |
| `11b1-data-handling.md` | Demo seed, database file modes, cache policy, retention, backups, pre-deploy checks | P0 to P3 |
| `11b2-secrets-and-deps.md` | Session secret, tunnel token in argv, dependency advisories, git and log hygiene | P0 to P3 |

## Phase map

| Phase | Items |
| --- | --- |
| P0 | DATA-01 production secret, DATA-02 seed guard, DATA-06 body-parser update |
| P1 | DATA-03 file modes, DATA-04 cache headers, DATA-05 token argv |
| P2 | DATA-07 retention job, backup procedure, DATA-06 zod migration plan |
| P3 | Vitest 5 upgrade, secret manager, encrypted backups, dependency audit in CI |

## Rule for this family

A new finding gets an ID, a severity, a phase, and a home in the child whose
scope it matches. If a child passes 150 lines, split it by concern and add the
new file to the table above. Do not shorten a finding to fit the cap.

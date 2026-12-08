# 13b Identity and abuse controls

Parent: `13-round2-plan.md`. Scope index for the campus email rule, alias abuse,
the student number format, and the account-integrity gaps found while auditing
auth. `13b1` is built; `13b2` and the remaining findings are planned. Do not cite
an unbuilt child as evidence of working code.

## 1. Children

| File | Scope |
| --- | --- |
| `13b1-campus-email-and-alias.md` | Domain allowlist, canonicalization, migration, email tests |
| `13b2-student-number.md` | Normalization, pattern, ownership, student tests |

## 2. Current behavior

| Rule | Today | Evidence |
| --- | --- | --- |
| Email syntax | `@my.cspc.edu.ph` only, lowercased, letters, numbers, dots | `src/core/email.js` |
| Email uniqueness | Raw `UNIQUE` plus a case canonical unique index | `src/core/schema.sql`, `src/core/db.js` |
| Login lookup | Canonical match, so case variants share one account | `src/modules/auth/auth.repository.js` |
| Student number | 4 to 20 chars, `[A-Za-z0-9-]`, raw and case-sensitive | `src/modules/auth/auth.schemas.js:9` |
| Pending re-register | Replaces password and profile, then reissues a code | `src/modules/auth/auth.service.js:181` |
| Per-IP limits | In-memory store, one process | `src/core/security.js:117` |
| Proxy trust | `app.set('trust proxy', 1)` | `src/app.js:92` |

Two contracts are intentional and tested: an unverified duplicate replaces the
pending password (`tests/integration/verification.test.js:464`), and a student
number conflict returns 409 (`src/modules/auth/auth.service.js:31`). A change
below must name the test contract it replaces.

## 3. Findings found in this pass

New IDs only; existing SEC, DATA, and PERF items stay in `11a` to `11d`.

| ID | Finding | Evidence | Severity |
| --- | --- | --- | --- |
| AUTH-01 | Aliases create multiple accounts for one mailbox | `schema.sql:10`, `auth.schemas.js:19` | High |
| AUTH-02 | Any email domain can register | `auth.schemas.js:16` | High |
| AUTH-03 | A later unverified registration replaces the pending password; the email owner who enters the code finalizes a password they did not set | `auth.service.js:181`, `auth.repository.js:72` | Medium |
| AUTH-04 | Student number is case-sensitive and accepts `----` | `auth.schemas.js:9` | Medium |
| AUTH-05 | Student number syntax is a guess, not the SRRO format | `auth.schemas.js:9`, `13-round2-plan.md:58` | Medium |
| AUTH-06 | Student number ownership is unproven; any unused number can be claimed | `auth.service.js:79` | Medium |
| AUTH-07 | Student number conflict reveals that a number exists | `auth.service.js:31` | Low |
| AUTH-08 | Full name accepts newlines and control characters, which break audit and log lines | `auth.schemas.js:3` | Low |
| AUTH-09 | bcrypt truncates at 72 bytes while the policy allows 200 characters; two long passwords can match | `auth.schemas.js:26`, `auth.service.js:11` | Low |
| AUTH-10 | Login has a per-IP limit but no per-account throttle; credential stuffing across IPs is open | `security.js:118` | Medium |
| AUTH-11 | `trust proxy 1` is unproven behind Cloudflare plus cloudflared; a wrong hop either collapses every client to one limiter key or trusts a spoofed `X-Forwarded-For` | `app.js:92` | Medium |
| AUTH-12 | Rate limits live in process memory; a restart clears them and a second instance would not share them | `security.js:117` | Low |
| AUTH-13 | `mail_outbox.last_error` stores up to 500 characters of the provider response, which may echo the recipient | `outbox.js:106`, `brevo.js:21` | Low |

Verified, not findings: OTP attempts are serialized by `BEGIN IMMEDIATE`
(`challenges.service.js:211`); login hashes a dummy password for unknown emails
(`auth.service.js:213`); reset increments `session_version`
(`reset.service.js:66`); avatar uploads sniff magic bytes
(`profile.avatars.js:64`).

## 4. Sequence

1. Decide the open questions in section 5.
2. Land AUTH-02 alone: domain rule, schema, copy, tests. Built.
3. Land AUTH-01: canonical column, migration, unique index, lookup, tests. Built.
4. Land AUTH-04 and AUTH-05: normalization and the pattern constant.
5. Land AUTH-03: bind a challenge to the registration attempt, so only the code
   holder finalizes that attempt's password and profile. This replaces the
   contract at `verification.test.js:464`.
6. Land AUTH-10 and AUTH-11: per-account login throttle plus a recorded live
   `req.ip` check.
7. Add AUTH-08, AUTH-09, and AUTH-13 as small follow-ups.

Each step ends with `npm run lint`, `npm test`, `npm run demo:verify`, one manual
check in `09b-evidence-and-gaps.md`, and a row in `09-traceability.md`. Update
`02c-auth-schema.md` and `05b-integration-tests.md` in the same branch.

## 5. Open questions

1. Confirm the student number format with the SRRO, and whether letters and
   hyphens really occur. Until then the pattern stays permissive.
2. Answered: dots are significant for Google Workspace custom domains, so dots
   are kept. Every special symbol, including `+` and `_`, is rejected at input.
3. Answered: staff and admin accounts also use the campus domain. The admin
   staff form shares the same schema.
4. How are existing duplicate accounts resolved? Proposal: keep the oldest
   verified row and flag the rest for the office head; never auto-delete.
5. Is a 5 attempt, 15 minute per-account login throttle acceptable, or does the
   demo need a higher limit?

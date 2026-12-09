# 02c Auth, sessions, and mail

Parent: `02-architecture.md`. Scope: email verification, password reset, the
session rules that depend on them, account mail delivery, and the auth tables.
Page intent is in `03-ui-design.md`; test ids are in `05-test-plan.md`.

## Auth tables

```sql
users(id, full_name, student_no UNIQUE, email UNIQUE, email_canonical,
      password_hash, role, email_verified_at, session_version,
      password_changed_at, created_at)

auth_challenges(id, user_id, purpose, code_hash, attempts, max_attempts,
                expires_at, verified_at, consumed_at, superseded_at, created_at)

auth_throttle(key PRIMARY KEY, count, window_started_at, blocked_until)

mail_outbox(id, to_email, template, subject, payload_ciphertext, payload_iv,
            payload_tag, status, attempts, next_attempt_at, last_error,
            provider_message_id, sent_at, created_at)
```

`users.email` keeps the address as typed for delivery. `users.email_canonical`
lowercases the address and keeps dots, because Google Workspace custom domains
treat dots as significant. It also strips a legacy plus tag. A unique index on
the canonical column stops case variants from holding two accounts. Every form
rejects special symbols including `+` and `_`, so a new alias never reaches the
table. The rule lives in `src/core/email.js`; the migration is
`006_user_email_canonical`.

`users.student_no` is a student number only for the student role. Staff and
admin accounts keep a generated internal key (`STAFF-0001`, `ADMIN-0001`) so
the column stays unique and not null, but the app never returns it: profile and
session views set `studentNo` to null for those roles and show the user id
instead. `users.password_changed_at` is stamped on every password write, and a
non-null value turns off the temporary admin login.

`users.email_verified_at` is null until the address is proved. Seeded and
migrated demo accounts are set verified by the migration, so the demo still
signs in. `users.session_version` starts at 1 and is incremented on password
reset, which kills every old session on its next request.

`auth_challenges.purpose` is `verify_email` or `reset_password`. A partial unique
index allows one active challenge per user and purpose. The stored `code_hash`
is bcrypt cost 12; the code itself never touches a log, an audit row, or a copy
of the database.

`auth_throttle.key` is a SHA-256 HMAC of purpose, limit label, and email, keyed
with `AUTH_PEPPER`, so a database leak does not expose typed email addresses.
`mail_outbox` holds only sealed payloads until send; a successful send nulls the
ciphertext, iv, and tag.

## Registration and verification

1. `POST /register` writes the student and its audit row in one immediate
   transaction, then issues an 8-digit challenge and queues the `verify-code`
   mail in a second transaction. The password hash is stored, but the account
   cannot sign in.
2. `GET /register/check-email` shows the address and a resend button when a
   request is pending. Without a pending session it says no request is waiting
   and points at sign in or register instead of linking to a dead code form.
3. `POST /verify-email` hashes and checks the code, marks the email verified,
   and redirects to `/login?verified=1`. No path auto-signs-in. A request with no
   pending session redirects to `/register` with a warning, never a silent bounce.
4. A registration for an already verified email queues `account-exists` mail and
   returns the same redirect, so the form does not reveal whether an account
   exists. The password is not changed.
5. `POST /verify-email/resend` is throttled by IP and by account, with a 60 second
   cooldown. A superseded challenge cannot be used. The pages show the remaining
   seconds as a `1:00` clock, and the server rejects an early resend with the
   remaining wait.

Codes are 8 digits, live 10 minutes, and allow 5 attempts, all configurable
through `OTP_TTL_MINUTES`, `OTP_MAX_ATTEMPTS`, and `OTP_RESEND_COOLDOWN_SECONDS`.
Per-account throttle windows are 3 per 15 minutes, 5 per hour, and 10 per day.

## Login and session validity

- Login compares bcrypt hashes with one generic error for unknown email, wrong
  password, inactive account, and unverified account. The portal field only
  picks copy and landing, never authorization.
- `loadUser` treats a user as signed in only when the account is active, the
  email is verified, and `session.sessionVersion` matches the stored version.
  Otherwise it regenerates the session and continues as a guest.
- On success, `req.session.regenerate` prevents session fixation, then sets
  `userId`, `role`, and `sessionVersion`.
- Cookie: `cspc_queue.sid`, `httpOnly`, `sameSite=lax`, `secure` in production,
  8 hour max age, rolling. Sessions live in the `sessions` table and are deleted
  on logout and expiry. Cleanup runs at boot and every hour.
- CSRF uses a synchronizer token in the session. Every POST form includes
  `_csrf`; the server compares with `crypto.timingSafeEqual`. Failure returns
  403 and writes an audit row. Anonymous reads of `/`, `/policy`, `/display`,
  and `/api/display` skip flash and the lazy CSRF getter, so they set no cookie
  and create no session row.

## Bot protection

- Login and registration verify a Cloudflare Turnstile token before any account work. The widget uses managed mode with `appearance=interaction-only`, so most visitors see no widget and risky traffic gets a challenge.
- `src/core/turnstile.js` posts the token to siteverify with a 5 second timeout. It deliberately omits the optional `remoteip` field: behind a tunnel or proxy the origin can see a different address than Cloudflare used for the challenge, and a mismatch fails the check. It fails closed on a missing token, a failed check, a non-2xx reply, or a network error. The token and the secret are never logged.
- The widget carries `data-callback` and `data-error-callback`. A failed challenge shows a plain retry line under the widget and clears it when a token arrives, so the form is never silent. The server still fails closed.
- `TURNSTILE_ENABLED` gates the whole path. `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are required when it is on in production. The script and widget render only on `/login` and `/register`.
- CSP allows `https://challenges.cloudflare.com` in `script-src` and `frame-src`. The Turnstile Privacy Addendum is linked from `/privacy`.

## Password reset

1. `POST /forgot-password` answers with the same redirect and copy for known and
   unknown email. Both paths do dummy bcrypt work, so timing does not leak.
2. A valid 8-digit code regenerates the session and stores a 10-minute reset
   grant bound to the user id. A grant does not sign the user in.
3. `POST /reset-password/new` updates the password hash, increments
   `session_version`, and writes the audit row in one immediate transaction.
   Every old session dies on its next request.
4. `POST /reset-password` re-checks the code, then redirects to the new password
   form. An expired or missing grant returns to `/forgot-password`.

## Mail delivery

- Drivers: `brevo` (HTTPS API) in production, `ethereal` plus Nodemailer outside
  it, `memory` in tests. `MAIL_DRIVER` selects one; production refuses anything
  but `brevo` and requires `BREVO_API_KEY`, `MAIL_FROM`, `MAIL_ENCRYPTION_KEY`,
  and `AUTH_PEPPER`.
- `enqueueMail` only seals and inserts. The in-process worker drains one row at a
  time at boot and every 2 seconds; the boot drain is the only place that resets
  stale `sending` rows.
- Retries back off on 429, 5xx, and network errors. Sent payloads are nulled.
- Templates: `verify-code`, `reset-code`, `password-changed`, `account-exists`,
  rendered through `views/emails/shell.ejs`.

## Routes and rate limits

| Route | Access |
| --- | --- |
| `/register`, `/register/check-email`, `/verify-email`, `/verify-email/resend`, `/forgot-password`, `/forgot-password/sent`, `/reset-password`, `/reset-password/new` | guest |
| `/login`, `/logout` | guest, signed-in |

Per-IP limits: login 10 per 15 minutes, register 5 per hour, verify 10 per 15
minutes, resend 5 per 15 minutes, forgot 5 per 15 minutes, reset 10 per 15
minutes; join stays 20 per hour per user.

Audit actions add register, email verified, verification requested, reset
requested, and password reset. Auth audit rows never contain a code, hash, or
raw email.

`createApp({ db, config, enableSweep, mailer })` accepts an injected mailer so
tests use the `memory` driver and never touch a real inbox.

# Data handling findings

Parent: `11-security-perf-audit.md`. Grandparent: `11b-data-and-secrets.md`.
Scope: demo seed, database file modes, browser caching of personal pages,
retention, backups, and the pre-deploy data checks.

## DATA-02: An empty production database is auto-seeded with demo accounts

Severity: Critical. Phase: P0.

`src/server.js:88-90` seeds whenever the `services` table is empty, regardless
of `NODE_ENV`:

```js
if (countServices() === 0) {
  seedDatabase(db);
  logger.info('seeded the empty database');
}
```

`src/core/seed.js:5` defines `DEMO_PASSWORD = 'QueueDemo2026!'` and hashes it for
the seeded admin, staff, and student accounts. The README and demo script warn
that the password is public and must be changed, but the startup path does not
enforce it.

Impact: a fresh public deployment with a writable empty database exposes an
office head account with a known password. That is full control of services and
staff accounts. It also creates six student records and waiting tickets that
look real.

Fix: seed only in development and test, or require an explicit
`SEED_DEMO=true` plus a non-production environment. For production, bootstrap the
first admin through a one-time CLI with a random password or a hash supplied in
the environment, then force a password change on first login. Add a test that
starts an empty production app and asserts no demo users exist. Document the
bootstrap path in `docs/08-deployment.md`.

## DATA-03: SQLite, WAL, and SHM files are world-readable under a normal umask

Severity: Medium. Phase: P1.

`src/core/db.js:18-25` creates the data directory and opens the database but
does not set a file mode. On this workspace, `data/cspc_queue.sqlite` is `644`,
the directory is `755`, and the WAL file carries committed pages. The database
stores bcrypt hashes, session JSON, audit rows, and ticket history. Session JSON
includes the CSRF secret and the user id.

Impact: another local account on a shared host can read password hashes and
session identifiers. Session ids in the database are not cookie values by
themselves, but a copied session row plus the cookie value allows replay. The
hash cost slows offline cracking but does not prevent it.

Fix: create `data/` with mode `700` and the database, WAL, and SHM files with
mode `600`. Set a restrictive umask before opening, or `chmod` after open and
again after checkpoint. Document that the backup file inherits the same
protection. Add a startup check that warns when the mode is wider than `600` on
POSIX systems. Windows ACLs need a host-specific note, not a blanket chmod.

## DATA-04: Authenticated HTML and login pages have no cache policy

Severity: Medium. Phase: P1.

`curl -sI http://localhost:3000/` and `/login` returned `ETag` but no
`Cache-Control`. `/display` correctly returns `no-store`. `/queue`, `/staff`,
`/admin`, and `/profile` are rendered through the same layout and have the same
gap. The login form contains a CSRF token; queue and staff pages contain names
and ticket details.

Impact: a shared browser, kiosk, or intermediary cache can retain personal data
or a stale CSRF token. The browser back button can show a signed-in page after
logout. A stale token causes a 403 on the next POST and looks like a broken
form.

Fix: set `Cache-Control: no-store` on every authenticated page and on login,
register, and forgot-password. Use `no-cache` plus an ETag for public dynamic
pages that may change, or keep them short-lived. Do not apply a long cache to
HTML. Add a test that asserts the header on one authenticated page and on
`/login`. Keep the display and API `no-store` assertions.

## DATA-07: No scheduled purge for tickets or audit rows

Severity: Medium. Phase: P2.

NFR-05 says personal queue records are deleted after 30 days and audit records
after 90 days (`docs/01-requirements.md:52`). The server cleans expired sessions
hourly, but there is no delete or archive job for `tickets`, `audit_log`, or
stale avatar files.

Impact: the database grows without a retention boundary. Old ticket rows keep a
student id and service history. Audit rows keep names and emails in before and
after JSON. A public demo database can accumulate data beyond the stated policy.

Fix: add an idempotent retention command and a scheduled call. Delete or
anonymize ticket rows older than 30 days and audit rows older than 90 days, then
write a retention audit row. Run it in a transaction with a dry-run count first.
Protect it from running accidentally in development. Document the schedule and
the backup window. Add a test with a fixed clock.

## DATA-09: Backups and deployment checks

The deployment doc tells the operator to download a database backup. That file
contains hashes, sessions, and audit data. Treat it as sensitive: encrypt it,
store it outside the web root, limit access, and delete old copies. After a
restore, rotate `SESSION_SECRET` if the backup was exposed.

Before a public demo:

1. Set `NODE_ENV=production`, a random `SESSION_SECRET` of 32 or more bytes, and
   `COOKIE_SECURE=true`.
2. Start with an empty database only through the production bootstrap, never
   the demo seed.
3. Change every seeded password, or delete the seeded users.
4. Set database directory and file modes to `700` and `600`.
5. Confirm `/display` and `/api/display` have no personal data.
6. Run `npm audit --omit=dev`, `npm run lint`, `npm test`, and `npm run
   demo:verify`.
7. Keep a backup, but do not commit it.

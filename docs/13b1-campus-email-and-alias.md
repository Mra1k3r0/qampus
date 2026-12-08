# 13b1 Campus email and alias

Parent: `13b-identity-and-abuse-controls.md`. Scope: the campus domain rule, the
canonical key, the migration, and the email tests. Built in `src/core/email.js`.

## 1. Campus email policy

Rule: every auth form accepts only `@my.cspc.edu.ph`. This covers register,
login, forgot password, reset password, and admin staff creation. A provisioned
staff account on another domain is no longer supported.

Algorithm, in order:

1. Trim and lowercase the whole address.
2. Reject two `@`, whitespace, and a non-ASCII local part with zod `.email()`.
3. Split at the last `@` and compare the domain with `===` to
   `my.cspc.edu.ph`. Never use `endsWith`, or `my.cspc.edu.ph.evil.com` passes.
4. Allow only ASCII letters, numbers, and single dots in the local part. Reject
   a leading dot, a trailing dot, and a double dot.
5. Reject every special symbol, including `+`, `_`, and `-`.
6. Keep the existing 160 character cap.

Copy: "Use your CSPC email ending in @my.cspc.edu.ph." and "Special symbols are
not allowed. Use only letters, numbers, and dots." Field error on `email`, 400,
no account hint.

The shared `emailSchema` lives in `src/core/email.js` and is imported by
`src/modules/auth/auth.schemas.js` and `src/modules/admin/admin.schemas.js`.
`public/js/auth.js` mirrors the same rule because every auth form uses
`novalidate`; the server stays the authority.

## 2. Aliases and the canonical key

Two students may hold addresses that differ only by dots:
`juan.delacruz@my.cspc.edu.ph` and `juandelacruz@my.cspc.edu.ph`. Google's own
help says dots change the address for work and school domains:

> If you use Gmail through work, school, or other organization (like
> yourdomain.com or yourschool.edu), dots do change your address.

Source: https://support.google.com/mail/answer/7436150

So dots stay significant. Qampus blocks duplicates that differ only by case,
not by dots. A plus tag is rejected at input, so it cannot create an alias.

Canonicalization, in order:

1. Lowercase.
2. Split at the last `@`.
3. Cut the local part at the first `+`. Typed `+` is rejected, but the step
   keeps an old row or a manual insert from crossing the index.
4. Rejoin as `local@domain`. Dots are kept.

Store `users.email` as typed and `users.email_canonical`, with a unique index on
the canonical column. An app check alone is not enough: two parallel
registrations must lose to the index, not to a read-then-write race.

Migration `006_user_email_canonical` in `src/core/db.js`:

- Add the column and the index.
- Backfill in a Node step, because SQLite has no regex replace.
- Before creating the index, group by canonical and abort with a report if any
  group has more than one row. Do not silently merge accounts.
- New installs get the column in `src/core/schema.sql`.

Lookup: `findByEmail` and `findUserByEmail` query the canonical column, so login
and reset ignore case but respect dots. Keep `users.email` for the outbox
recipient.

## 3. Email test rows

| Check | Expected |
| --- | --- |
| Register `@gmail.com` and lookalike domains | 400, domain copy, no row |
| Register `+`, `_`, `-`, edge dots, or double dots | 400, special-symbol copy, no row |
| Register `Juan.DelaCruz@MY.CSPC.EDU.PH` | Stored and canonical `juan.delacruz@` |
| Register `juan.delacruz@` after `juandelacruz@` | Two rows, both unverified |
| Register `Juan@` after `juan@` | One row, generic check-email on the second |
| Login with a case variant | Same account |
| Login with a dotted alias | 401, dots are significant |
| Migration with two case variants on one canonical | Aborts and lists the pair |
| Admin staff create with an outside domain | 400, no row |

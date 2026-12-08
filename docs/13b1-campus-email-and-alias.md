# 13b1 Campus email and alias

Parent: `13b-identity-and-abuse-controls.md`. Scope: the registration domain
allowlist, alias canonicalization, the canonical column and migration, and the
email tests. Planned, not built.

## 1. Campus email policy

Rule: registration accepts only `@my.cspc.edu.ph`. Login, reset, and admin staff
creation keep the permissive lookup, so a provisioned staff account on another
domain still works. Staff creation already uses its own
`staffEmailSchema` in `src/modules/admin/admin.schemas.js:49`.

Algorithm, in order:

1. Trim and lowercase the whole address.
2. Reject two `@`, whitespace, and a non-ASCII local part.
3. Split at the last `@` and compare the domain with `===` to each allowlist
   entry. Never use `endsWith`, or `my.cspc.edu.ph.evil.com` passes.
4. Keep the existing 160 character cap.

Config: `ALLOWED_EMAIL_DOMAINS=my.cspc.edu.ph`, comma separated. Default is the
campus domain; an empty value fails closed in production. Add it to `.env.example`
and `docs/08a-pterodactyl-tunnel.md` section 3.

Copy: "Use your CSPC student email ending in @my.cspc.edu.ph." Field error on
`email`, 400, no account hint.

## 2. Alias abuse

The school runs Google Workspace (its MX is Google). Gmail ignores dots in the
local part and treats `+tag` as subaddressing, so these are one mailbox:

```text
juandelacruz@my.cspc.edu.ph
juan.delacruz@my.cspc.edu.ph
juandelacruz+kjf34@my.cspc.edu.ph
juan.dela.cruz+tag39@my.cspc.edu.ph
Juan.DelaCruz@MY.CSPC.EDU.PH
```

Rejecting a dot is the wrong fix, because some students may have a legitimately
dotted school address. Canonicalize instead, keep the typed address for delivery,
and enforce uniqueness on the canonical key.

Canonicalization, in order:

1. Lowercase.
2. Split at the last `@`.
3. Cut the local part at the first `+`.
4. Remove every `.` from the local part.
5. Rejoin as `local@domain`.

Store `users.email` as typed and `users.email_canonical`, with a unique index on
the canonical column. An app check alone is not enough: two parallel registrations
must lose to the index, not to a read-then-write race.

Migration `006_user_email_canonical` in `src/core/db.js`:

- Add the column and the index.
- Backfill in a Node step, because SQLite has no regex replace.
- Before creating the index, group by canonical and abort with a report if any
  group has more than one row. Do not silently merge accounts.
- New installs get the column in `src/core/schema.sql`.

Lookup: `findByEmail` queries the canonical column, so login and reset work for
any alias of the same mailbox. Keep `users.email` for the outbox recipient.

Edge case: strip `+` before dots, so `a+b.c@` and `a.b+c@` both become `ab@`.
Add one test for that order.

## 3. Email test rows

Assign the next free ids: `U25` onward and `I67` onward.

| Check | Expected |
| --- | --- |
| Register `@gmail.com` | 400, domain copy, no row |
| Register `@evil-my.cspc.edu.ph` and `@my.cspc.edu.ph.evil.com` | 400 |
| Register `juandelacruz+kjf1@` then `juandelacruz@` | One row, generic check-email on the second |
| Register `Juan.DelaCruz@MY.CSPC.EDU.PH` | Stored `juan.delacruz@`, canonical `juandelacruz@` |
| Register `a+b.c@` then `a.b+c@` | One row, same canonical |
| Parallel registrations of two aliases | One row, one unique violation handled |
| Migration with two rows on one canonical | Aborts and lists the pair |
| Login and reset with any alias | Same account |

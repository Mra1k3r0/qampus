# 13b2 Student number

Parent: `13b-identity-and-abuse-controls.md`. Scope: the student number format,
normalization, ownership, and the tests. Planned, not built.

## 1. What the public record says

Public sources describe the CSPC student number as 8 digits with a year prefix,
for example `25101245`, assigned by the Student Registration and Records Office.
That is not authoritative. The demo seed uses `D00000001`, and the owner reports
that some valid numbers carry a letter. Do not hardcode digits-only.

This needs one confirmation from the SRRO before the pattern can be tightened.
Until then the default stays permissive, so a valid letter or hyphen is not
rejected at the door.

## 2. Proposed rule

- Normalize to uppercase and trim.
- Syntax: `^[A-Z0-9][A-Z0-9-]{2,18}[A-Z0-9]$`, 4 to 20 characters. Letters
  allowed for transferee and special program IDs; hyphens allowed inside, not at
  the ends; no spaces.
- Keep the pattern as a constant in `src/config.js`, not an env string, so a typo
  cannot widen the rule.
- Uniqueness stays on the normalized value, so `abc-1` and `ABC-1` collide.
- Validation lives in `src/modules/auth/auth.schemas.js:9`; storage stays
  `student_no TEXT NOT NULL UNIQUE` in `src/core/schema.sql:9`.

Changing the normalizer is a behavior change for existing rows. If any production
row would normalize to another row's value, the migration must abort and list the
pair, the same rule as the email canonical column.

## 3. Ownership

Syntax is not ownership. Self-registration cannot prove the number belongs to the
student. The real control is the counter: staff confirm the number against the
school ID when the first ticket is served. A `student_verified_at` column and an
admin review screen are the later path; do not block the demo on them.

The 409 copy for a taken number can stay, because the student number is not
secret and the student needs to know. The email lookup stays generic.

## 4. Student test rows

Continue the `U` and `I` ids assigned in `13b1-campus-email-and-alias.md`.

| Check | Expected |
| --- | --- |
| `abc-1` then `ABC-1` | 409 on the second |
| `----` | 400 |
| `A` | 400, under 4 characters |
| 21 characters | 400 |
| ` -2026-0001- ` | Normalized to `-2026-0001-` and rejected for the edge hyphen |
| `2026-0001` | Accepted, stored uppercase |
| Two rows that normalize to one value on migrate | Migration aborts and lists the pair |

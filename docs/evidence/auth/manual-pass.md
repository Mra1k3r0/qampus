# Auth manual pass

Date: 2026-12-08. Environment: local dev on port 3100, throwaway SQLite file,
`MAIL_DRIVER=ethereal` with real Ethereal delivery. Browser: Playwright Chromium.
Maps to M19 and I62 to I66.

| Step | Action | Observed |
| --- | --- | --- |
| 1 | Open `/register`, fill name, student number, email, password, agree | Form accepted, one 303 |
| 2 | Land after submit | `/register/check-email`, "Check your email" |
| 3 | Open the Ethereal preview from the server log | "Verify your email", one 8-digit code, expiry copy in PHT |
| 4 | Enter the code on `/verify-email` | 303 to `/login?verified=1`, flash "Email confirmed. Sign in to continue." |
| 5 | Sign in with the new password | 303 to `/queue`, header shows the student name |
| 6 | Sign out through the header dialog | 303 to `/login`, session gone |
| 7 | Submit the email on `/forgot-password` | `/forgot-password/sent`, only "If that address is registered, a code is on its way" |
| 8 | Open the reset preview, enter email and code on `/reset-password` | 303 to `/reset-password/new` (10-minute grant) |
| 9 | Set a new password | 303 to `/login?reset=1`, flash "Password updated. Sign in with your new password." |
| 10 | Sign in with the old password | 401, "Email or password is incorrect." |
| 11 | Sign in with the new password | 303 to `/queue` |

Notes:

- The code values were read from the Ethereal message bodies and are not recorded here, in a log, or in an audit row.
- Ethereal message ids for this run: `axeTtKF0v4dcUpRTaxeTt6X872eNdjgvAAAAAYntNLPK2Lk6gRiS.WmUpQ8` (verify) and `axeTtKF0v4dcUpRTaxeUAkbJX06X5ywAAAAAAtR4LFBjVHC3KZQ9xFg9U.o` (reset).
- Session revocation after a reset is proven by I65 rather than by hand; this pass used a signed-out browser before the reset.
- Still open: one real Brevo send on the production domain, plus SPF, DKIM, and DMARC records.

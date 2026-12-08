# 14b QR UI, security, and tests

Parent: `14-qr-ticket-plan.md`. Scope: student and staff UI, security, tests.
New files named below are planned; the existing paths are real.

## 1. Student UI

- Add a `.ticket-sheet__qr` block in `ticket.ejs`. Show it only when
  `ticket.status` is `called` or `serving`; the existing poll brings it in
  when the status changes.
- QR at 180 to 240 px, centered, with the ticket code as text beside or
  below it. Alt text: `QR code for ticket REG-001`.
- Waiting state: one muted line, `Your QR appears when your ticket is
  called.` No image, so a waiting ticket cannot be scanned ahead.
- Ended states: no QR.
- Styles go in `public/css/components.css` with tokens only. At 320 px the
  card stacks and the QR stays at least 160 px. No horizontal scroll.

## 2. Staff UI

- Add a `Scan a ticket` link to `staff-queue.ejs` that goes to `/staff/scan`.
- `/staff/scan` has one large input, autofocus, and a submit. It accepts a
  code, a token, or a full QR URL. A keyboard-wedge scanner types and
  presses Enter, so the form posts without extra steps.
- Keep `Details` and manual code entry on the queue as the fallback.
- A phone camera already works because the QR is an HTTPS URL to a staff
  route. After login, the `next` path must land on `/staff/scan?t=...`.
- In-page camera is optional and comes after a browser check.
  `BarcodeDetector` is missing on common Windows browsers, so do not ship a
  button that cannot scan. If the office PC needs it, add `jsQR` or an
  equivalent behind a feature check.
- A camera needs `Permissions-Policy: camera=(self)` on `/staff/scan` only,
  stops the stream on close, and shows a plain message on denial. The global
  `camera=()` stays.

## 3. Security and privacy

- Staff only. A student who scans their own QR still needs a staff session.
- 404, not 403, for another student's ticket or a closed token.
- Rate limit scan lookups. The HMAC makes forgery infeasible.
- Redact `t` from request logs and set `Referrer-Policy: no-referrer` on the
  scan page so the token does not travel in a referrer.
- No student data in the QR, the SVG, or the lookup error.
- Replaying a screenshot after the ticket closes fails on status and expiry.

## 4. Tests

Unit, `tests/unit/tickets-qr.test.js`:

- token shape, signature, expiry, tampered id, tampered signature;
- payload is `${publicBaseUrl}/staff/scan?t=...`;
- parse accepts URL, token, and code; rejects junk and overlong input.

Integration, `tests/integration/qr.test.js`:

- I67: owner gets `image/svg+xml` with `<svg` and `no-store`; another
  student gets 404; a waiting or closed ticket gets 404.
- I68: staff token scan redirects to the ticket; unknown, expired, or
  tampered token 404; student gets the login redirect.
- I69: code scan and manual form work; bad input re-renders with a plain
  message; POST without CSRF is rejected.
- I70: the scan page is not cached and is staff only.

Manual, `docs/05-test-plan.md`:

- 320, 360, 768, 1024, 1440 px;
- USB scanner, phone camera, denied camera permission;
- screen reader reads the code and the QR alt text;
- contrast and focus rings at the desk.

# 14a QR token and routes

Parent: `14-qr-ticket-plan.md`. Scope: payload, secret, data, routes.
New files named below are planned; the existing paths are real.

## 1. Payload

- Signed token, no stored secret per ticket:
  `v1.<ticketId>.<expEpochSeconds>.<hmac>`.
- HMAC-SHA256 over `v1.<ticketId>.<exp>`, keyed by `config.qrSecret`.
- `qrSecret` comes from `QR_SECRET` when set; otherwise it is derived from
  `SESSION_SECRET` the same way the mail key is derived in `config.js`.
- Expiry is the end of the ticket's service day in Asia/Manila.
- Payload: `${publicBaseUrl}/staff/scan?t=${token}`.
- No name, email, student number, or service name in the QR.
- The lookup verifies the signature with `timingSafeEqual`, checks the
  expiry, loads the ticket, and requires an active status. A served, left,
  no-show, or expired ticket returns 404.
- A screenshot can be shared. The QR is a convenience, not identity proof;
  staff still confirm the name and the called status.

The signature makes the ticket id and expiry tamper proof. It also means a
leaked database row cannot mint a QR; only the server secret can.

## 2. Data

No schema change and no migration. The ticket id and service date already
identify the row. The token version and code pattern are constants in
`src/config.js`, not env strings. `QR_SECRET` is optional; document it in
`.env.example`.

If a future requirement needs instant revocation before the day ends, add a
`qr_version` integer to `tickets`, include it in the HMAC, and bump it. Do
not add that now.

## 3. Routes

| Route | Access | Behavior |
| --- | --- | --- |
| `GET /queue/tickets/:id/qr.svg` | owner student | SVG for a called or serving ticket; 404 for another user, a waiting ticket, or a closed ticket |
| `GET /staff/scan` | staff, admin | scan page, or resolve `?t=` and redirect 303 |
| `POST /staff/scan` | staff, admin, CSRF | resolve form input, redirect or re-render with a plain error |

## 4. Layers

- `queue.routes.js` calls `tickets.service.getStudentTicketQr`, which checks
  ownership and status.
- `staff.routes.js` calls `tickets.service.resolveScan`, which accepts a
  token URL, a bare token, or a ticket code.
- `tickets.repository.js` gets `findTicketByCodeForDate`. Token lookup uses
  the existing `findTicketById`.
- `tickets.qr.js` holds pure `createQrToken`, `verifyQrToken`,
  `buildQrUrl`, and `parseScanInput`, with no database or Express imports.
- Render with the `qrcode` package on the server. It is MIT, server only,
  and adds nothing to the client bundle. Error correction M, margin 2,
  black on white, 240 px.
- SVG response: `image/svg+xml; charset=utf-8`,
  `Cache-Control: private, no-store`, `Content-Disposition: inline`.

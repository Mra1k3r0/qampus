# 14 QR ticket plan

Status: planned, not built. Parent: `13-round2-plan.md`.

## 1. Goal

Give a student a second way to show a ticket at the counter: a QR on the
ticket page that staff can scan instead of reading the code. Manual code
entry stays, so a dead phone or a missing scanner never blocks the desk.

Non-goals: public kiosk, proof of identity, payments, printing, a new app.

## 2. What exists

- `views/pages/ticket.ejs` renders the student ticket. `public/js/queue.js`
  replaces its `[data-live-region]` every 10 seconds.
- `views/pages/staff-queue.ejs` and `views/pages/staff-ticket.ejs` are the
  staff surfaces. `src/modules/staff/staff.routes.js` guards them with
  `requireRole('staff', 'admin')`.
- `tickets` in `src/core/schema.sql` holds `code`, `service_date`, `status`,
  and `sequence`. Code plus date is unique.
- `src/core/security.js` sets `Permissions-Policy: camera=()` and a CSP with
  `img-src 'self' data:`.
- `config.publicBaseUrl` is already absolute and is the only base URL to use.

## 3. User flow

Student:

1. Opens a ticket. While it is waiting, the page says the QR appears when
   the ticket is called.
2. When the status is `called` or `serving`, the page shows a QR card with
   the ticket code below it.
3. Shows the phone at the window.

Staff:

1. Calls the next student from `/staff/queue`.
2. Opens `/staff/scan`, focuses the scan field, and uses a keyboard-wedge
   USB scanner, or types the code, or points a phone camera at the QR.
3. The lookup opens `/staff/tickets/:id`. Start, recall, no-show, and serve
   rules are unchanged.

## 4. Design map

| Child | Scope |
| --- | --- |
| `14a-qr-token-and-routes.md` | payload, secret, data, routes, layers |
| `14b-qr-ui-security-tests.md` | student and staff UI, security, tests |

The earlier idea in `13-round2-plan.md` stored a random token hash. It is
replaced by a signed token because the QR has to be rebuilt on every view
and every device. A hash alone cannot rebuild it without storing the raw
token or keeping it in one session. The signed token needs no scan column.

## 5. Phases

1. `tickets.qr.js`, QR route, student card. No staff change yet.
2. Staff scan page and lookup, USB and manual. The QR becomes useful.
3. Optional in-page camera after a browser and hardware check.
4. Update `01-requirements.md`, `03-ui-design.md`, `05b-integration-tests.md`,
   `07-demo-script.md`, and `09-traceability.md`.

Each phase ends with `npm run build`, `npm run lint`, `npm test`, and
`npm run demo:verify`.

## 6. Open decisions

1. Is a USB keyboard-wedge scanner available at the desk? If not, camera
   moves to phase 2 and needs a client decoder on Windows.
2. Show the QR only when called, or also while waiting? Recommendation:
   called and serving only.
3. Is the `qrcode` dependency approved? It is server only and MIT.
4. Does the office want the QR printed on a paper ticket later? Not now.

## 7. Done when

A called student can show a QR on the ticket page, staff can open the right
ticket from it, a screenshot after the ticket closes fails, manual code
entry still works, and the full suite and demo checks pass.

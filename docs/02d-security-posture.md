# 02d Security posture

Parent: `02-architecture.md`. Scope: response headers, output escaping, rate
limits, body limits, cookies, and static file exposure. Auth-specific limits and
session rules are in `02c-auth-schema.md`.

- `helmet` with CSP: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data:; worker-src 'self'; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src https://challenges.cloudflare.com; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; require-trusted-types-for 'script'; trusted-types qampus-html. HSTS is `max-age=63072000; includeSubDomains; preload`; the only remote origins are the Cloudflare Web Analytics beacon and Turnstile. Permissions-Policy allows same-origin autoplay and notifications and denies camera, microphone, geolocation, payment, USB, and the rest.
- No inline scripts or styles. All JS is external. Dynamic HTML strings pass through the `qampus-html` Trusted Types policy before `DOMParser`; the same policy creates the service worker script URL after an origin check. EJS uses `<%= %>` for data and `<%- include() %>` only for trusted partials and validated Lucide icons. Parameterised SQL only, with no interpolation of values, column names, or ORDER BY.
- Rate limits per IP: login 10 per 15 minutes, register 5 per hour, verify 10 per 15 minutes, resend 5 per 15 minutes, forgot 5 per 15 minutes, reset 10 per 15 minutes; join 20 per hour per user. Per-account auth limits are 3 per 15 minutes, 5 per hour, and 10 per day, keyed by an HMAC of the email.
- `express.urlencoded` limit 16 KB. JSON limit 16 KB. No file uploads in Round 1.
- Login and registration run a Turnstile check when `TURNSTILE_ENABLED` is true. The verifier fails closed on a timeout or network error, and the flag is the rollback.
- Cookies are HttpOnly, SameSite=Lax, Secure in production. `app.disable('x-powered-by')`. Static files come only from `public/`; the project root is never served.
- Session cookies are `cspc_queue.sid`; role and ownership checks run on the server, never in a template. A hidden control is not a security control.
- Auth audit rows never store a code, hash, or raw email. Auth challenge codes are stored only as bcrypt hashes.
- Web Push keeps `VAPID_PRIVATE_KEY` in the server environment and never renders it; only `VAPID_PUBLIC_KEY` reaches the page through `data-push-key`. `/notifications/subscribe` and `/notifications/unsubscribe` are POST routes behind the session and the global CSRF check, and unsubscribe only deletes the caller's own endpoint. The push payload carries the ticket code, counter, and ticket path, never a name or email. A 404 or 410 from the push service deletes the stale row. The `/sw.js` service worker has no `fetch` handler, so it cannot cache or rewrite a request.

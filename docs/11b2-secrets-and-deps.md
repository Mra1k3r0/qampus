# Secrets and dependency findings

Parent: `11-security-perf-audit.md`. Grandparent: `11b-data-and-secrets.md`.
Scope: session signing key, tunnel credentials, dependency advisories, git and
log hygiene.

## DATA-01: Production can start with the built-in session secret

Severity: High. Phase: P0.

`src/config.js:26` falls back to a public constant:

```js
const sessionSecret = process.env.SESSION_SECRET || 'development-only-secret-change-me-please';
```

The production guard at `src/config.js:36-38` checks only the length. The
fallback is 40 characters, so it passes. A production deploy without
`SESSION_SECRET` starts with a known signing key.

Impact: cookie signatures are not trustworthy. The session payload is
server-side, so an attacker cannot set `userId` by editing a cookie. They can
still reuse or tamper with a known session id, and any future stateless token
would be forgeable. Treat a missing secret as a failed deploy, not a warning.

Fix: in production, require `process.env.SESSION_SECRET` explicitly and reject
the fallback value. Keep the minimum length and add an entropy check. Rotate the
secret if a deployment has already started with the fallback; rotation logs
everyone out. Add a unit test that loads `config.js` with
`NODE_ENV=production` and no secret and expects a throw.

## DATA-05: The tunnel token is passed in the cloudflared argv

Severity: Medium. Phase: P1.

`src/tunnel.js:147-151` builds `['--no-autoupdate', 'tunnel', 'run', '--token',
opts.token, ...]`. `maskArgs` exists for logging, but `startTunnel` spawns the
raw args at `src/tunnel.js:304-307`. On Linux, another process with the same user
or host access can read `/proc/<pid>/cmdline`.

Impact: a tunnel token in argv can be copied and used to run the tunnel outside
the app. The container may limit who can read it, but the secret should not be in
the process list.

Fix: pass the token through the child environment as `TUNNEL_TOKEN` and omit
`--token` from argv, if the pinned cloudflared version supports it. Otherwise
write a mode `600` config file and pass its path, then delete it on exit. Keep
the redaction in logs. Add a unit test that `buildArgs` never includes the raw
token when the environment mode is used.

## DATA-06: Dependency advisories

Severity: High in production, Critical in development. Phase: P0 for
`body-parser`, P3 for the breaking upgrades.

`npm audit --omit=dev` on 2026-10-27 reported two high advisories:

| Package | Range | Issue | Fix |
| --- | --- | --- | --- |
| `body-parser` | `<1.20.9` | DoS via trailing bytes after a compressed body | Update within Express 4, non-breaking |
| `zod` | `<4.6.6` | Memory exhaustion with oversized constrained collections | `zod@4.6.7`, breaking major |

`npm audit` also reports dev-only issues:

| Package | Severity | Issue | Fix |
| --- | --- | --- | --- |
| `vitest` | Critical | Path traversal and arbitrary file read via `@vitest/mocker` | `vitest@5.0.5`, breaking |
| `tinypool` | Critical | Prototype pollution leading to RCE in worker options | Same Vitest upgrade |
| `@vitest/mocker` | Moderate | Redirect mock file read and manual mock registration | Same Vitest upgrade |

`body-parser` is reachable through Express request parsing. The 16 KB body limit
reduces, but does not remove, the DoS surface. Update it first. `zod` is used for
small object schemas with no constrained collection fields in this codebase, so
the practical path is narrow; still upgrade when the zod 4 migration is tested.
The Vitest issues are not in the production runtime, but they matter for a
developer machine or CI that processes untrusted test input. Upgrade Vitest in a
separate change with the full suite.

Add `npm audit --omit=dev` to CI or a pre-release check. Do not use
`npm audit fix --force` on the main branch without reviewing the breaking
changes.

## DATA-08: Secrets in git and logs

Verified: no `.env`, SQLite, DB, key, or certificate file is tracked
(`git ls-files`). `.gitignore` covers `.env`, `.env.*` except `.env.example`,
`data/*.sqlite`, WAL and SHM files, uploads, logs, and coverage. `git log --
.env` is empty. `.env.example` contains placeholders only.

`src/core/logger.js` redacts `req.headers.cookie`,
`req.headers.authorization`, `res.headers["set-cookie"]`, `req.body.password`,
`req.body.confirmPassword`, and `req.body._csrf`. The request serializer logs
method, URL, and remote address, not headers or bodies. This is correct.

Residual risks:

- `req.url` includes the query string. Do not put reset tokens or other secrets
  in a URL. The current `next` value is a path, not a token.
- Audit rows contain full names and emails in `before_json` and `after_json`.
  That is expected for an audit, but it raises the impact of DATA-03 and the
  retention gap.
- The demo password is deliberately published in `README.md`,
  `docs/07-demo-script.md`, and the seed. That is acceptable only for a class
  demo with no real data. Change it and delete any non-seed data before a public
  deployment.

# Delivery and asset findings

Parent: `11-security-perf-audit.md`. Grandparent: `11c-performance-findings.md`.
Scope: cache policy for static files, image weight, response compression, and
build hygiene.

## PERF-01: Static files need content hashes before a long cache

Severity: Medium. Phase: P2.

`src/app.js:68` serves `public` with the Express static defaults. The build at
`scripts/build-assets.js:132-149` writes fixed names such as
`page-home.min.css`, `theme.min.js`, and `app.min.js`. There is no manifest and
no hash in the URL.

A one year `immutable` policy would be correct only after every asset URL
changes when its content changes. Otherwise a deploy leaves returning users on
stale CSS or JavaScript for up to a year.

Plan:

1. Emit a content hash or a `?v=<hash>` map from `build-assets.js`.
2. Render helper URLs from the manifest in `views/layouts/app.ejs` and
   `views/pages/display.ejs`.
3. Set `Cache-Control: public, max-age=31536000, immutable` for hashed
   `/css/*`, `/js/*`, and immutable images.
4. Keep HTML on `no-store` or `no-cache` as appropriate.
5. Verify with `curl -I` and a second Lighthouse run.

Do not simply raise `maxAge` on the current names. The 17 KiB saving is small
compared with the cost of a stale deploy.

## PERF-02: The home seal is larger than its slot

Severity: Medium. Phase: P1.

`views/pages/home.ejs:71` loads `/images/cspc/seal-120.webp` into
`.desk-note__seal`, which renders at 64x67. The file is 8.7 KiB. The same
120x125 file is also used in the header, mobile menu, and footer; the footer
renders at 36x37. `views/pages/display.ejs` already uses a `srcset` with the
240 variant for 2x.

Plan:

- Generate 64x67 and 128x134 WebP variants for the small slots. Keep the
  120x125 or 240x250 source for larger slots.
- Use `srcset` and `sizes` for the home seal, or point the small slots at the
  64 variant and keep the 120 for the brand slot if it truly renders at 120.
- Recompress the 120 file at a lower quality if it stays. Check the result at
  100 percent zoom before shipping.
- Add `decoding="async"` to non-hero images. Do not lazy-load the hero image.
- `public/images/cspc/campus-globe.jpg` is now placed in the landing campus
  band, so it is no longer a removal candidate. Recompress it to WebP or AVIF
  and keep the delivered file under 200 KiB instead.

Done for the campus band: four WebP steps (960, 1440, 1920, 2560) at 26, 48,
74, and 115 KB, selected by `srcset` with `sizes="100vw"`. A 412 px viewport
fetches the 960 file. The 2560 step is 115 KB, under the 200 KiB ceiling. The
manifest PNG icons still stand; converting them to WebP is untested on install
prompts and not worth the risk before the demo.

The estimated 8 KiB saving is modest, but the change is isolated and easy to
measure.

## PERF-04: No response compression in the Node process

Severity: Low. Phase: P2.

`curl -sI` against the local server returned no `Content-Encoding` for HTML,
CSS, or JavaScript. Cloudflare may compress at the edge, which explains the
small transfer sizes in the report. A local LAN demo or a non-Cloudflare host
sends the full text payload.

Plan: add Brotli or gzip for text responses, with a small threshold and a
`Vary: Accept-Encoding` header. Prefer a maintained middleware or a short
`zlib` wrapper. Do not compress images or already compressed files. Measure the
local transfer size and CPU before and after. This is an implementation change,
so add it only with a measurement and a test for the header.

## PERF-07: Asset and build hygiene

Severity: Low. Phase: P3.

- `scripts/build-assets.js` builds `main.min.css` (73 KiB) but the layout uses
  `page-*.min.css`. Confirm it is unused and remove it from the default build if
  so.
- `public/images/cspc/campus-globe.jpg` is 308 KiB and no view references it.
  `seal.png` is also unreferenced. Remove or archive them.
- `public/css/components.css` is 1986 lines and `public/css/layout.css` is 1188
  lines. The generated bundles are purged, so network cost is controlled, but
  edit cost and accidental cascade are high. Split by concern when the next
  measured problem appears.
- `src/modules/tickets/tickets.service.js` is 351 lines, `tickets.rules.js` is
  340, and `views/layouts/app.ejs` is 316. These pass the project's soft limits.
  They are not performance bugs; they are change-risk findings. See `11d`.

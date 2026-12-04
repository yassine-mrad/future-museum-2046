# Eco-design and performance

All numbers below were **measured during development on 2026-12-04**. We report bytes, requests and CPU proxies; we do
**not** claim energy or CO₂ savings, which we did not measure.

## What we did
- **No application server, no database, no polling.** Peers push changes; the only periodic message is a few-byte state vector every 90 s, and only while another visitor is connected.
- **Code splitting**: home is eager; 10 other pages are lazy chunks of 0.3–11.4 kB. The P2P library (Trystero, 136 kB) is loaded **only when the visitor joins the live museum**.
- **Dependency diet**: Framer Motion removed (one entrance animation is now 3 CSS keyframes): main bundle 683.65 kB → 591.32 kB minified (−92 kB, −33 kB gzip). No 3D library, no UI kit, no router library, no date library.
- **Zero image downloads**: room visuals are generative SVG line art (bytes, not megabytes). Visitor images are re-encoded to ≤ 110 kB WebP on the device before being shared.
- **Fonts**: two self-hosted variable woff2 families; the browser downloads only the subsets it needs (`unicode-range`); the service worker precaches only Latin subsets.
- **Efficient sync**: state-vector diffs (only what is missing), 40 ms batching of keystrokes, idempotent merges, per-channel size caps.
- **Motion**: one orchestrated entrance on the home page and a 200 ms fade on the timeline; everything disabled by `prefers-reduced-motion`.
- **Service worker** registered at idle time so precaching never competes with the first render; repeat visits load from cache.

## Measurements
### Production bundle (`npm run build`, Vite 8.4.1)
| File | Minified | gzip |
|---|---|---|
| `index-*.js` (React, Yjs, Dexie, Zod, app core) | 592.71 kB | 185.71 kB |
| `index-*.css` | 40.16 kB | 8.21 kB |
| Trystero chunk (lazy, on joining) | 135.77 kB | 47.52 kB |
| 10 page chunks (lazy) | 0.33–11.43 kB each | 0.24–3.92 kB |
| `sw.js` | 1.85 kB | — |
Total `dist/` on disk: 1.09 MB (includes all font subsets, most never downloaded by a French visitor).

### Lighthouse 12.8.2 (headless Chromium 159, `vite preview` on localhost, home page, first visit)
| Run | Perf | A11y | Best practices | SEO | FCP | LCP | TBT | CLS | Transfer | Requests |
|---|---|---|---|---|---|---|---|---|---|---|
| Mobile 1 | 92 | 100 | 100 | 100 | 2.3 s | 2.6 s | 110 ms | 0.08 | 277 KiB | 8 |
| Mobile 2 | 95 | 100 | 100 | 100 | 2.0 s | 2.3 s | 110 ms | 0.08 | 191 KiB | 8 |
| Mobile 3 | 97 | 100 | 100 | 100 | 2.0 s | 2.2 s | 80 ms | 0 | 191 KiB | 8 |
| Mobile 4 | 80 | 100 | 100 | 100 | 2.0 s | 2.2 s | 670 ms | 0 | 191 KiB | 8 |
| Mobile 5 | 79 | 100 | 100 | 100 | 2.0 s | 2.2 s | 680 ms | 0.08 | 191 KiB | 8 |
| Desktop | 100 | 100 | 100 | 100 | 0.4 s | 0.5 s | 80 ms | 0 | 191 KiB | 8 |

Mobile median performance: **92**. The variance comes from TBT spikes that Lighthouse reports as "unattributable"; they
also occurred with the service worker disabled (67–95 in a control run), so we attribute them to load on the
development machine rather than to the page. They should be re-measured on a quiet machine or with PageSpeed Insights after deployment.

Issues found by measuring and fixed: a 3 s TBT caused by precaching during first load (fixed by idle registration and Latin-only precache),
a CSP violation from zod's JIT probe (fixed with `jitless`), an invalid `robots.txt` (added), and a 0.109 CLS caused by the consent banner reflowing
when web fonts swapped (banner moved to a fixed panel; max CLS now 0.08).

### After adding the curated collections (same day)
Main JS 615.23 kB (193.67 kB gzip), +22 kB from 17 new discoveries and the collection list on the home page. The collection pages are lazy chunks (1.81 kB and 5.49 kB). Lighthouse was not re-run after this change.

### Imagery
The 91 illustrations total 2.1 MB at both sizes. Each image is 600×400 or 800×450 (covers) at about 5 to 30 kB, and the large variant is only fetched on wide screens or in the fullscreen viewer. Images are lazy-loaded with explicit dimensions, so they cause no layout shift. Only the six small covers (60 kB) are precached; other images are cached the first time they are viewed. Main JS after this change: 618.92 kB (195.65 kB gzip). Lighthouse was not re-run.

## Not measured
Field data (real-user INP/LCP), Safari and Firefox, energy consumption, network bytes of a long collaborative session.

## Next steps if needed
Lazy-load the data layer after first paint for read-only visitors; evaluate `zod/mini`; subset fonts to the characters actually used.

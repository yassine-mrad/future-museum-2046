# Development log

## 2026-12-04
- **Audit.** The repository was empty. Toolchain: Node 24.14, npm 11.21, git 2.53.
- **Dependency choices** (versions checked on npm, peer ranges checked before install): React 19.3, Vite 8.4, Tailwind 4.3, Trystero 0.27, Yjs 13.6, Dexie 4.4, Zod 4.6, Vitest 5.1, Playwright 1.65.
- **TypeScript pinned to 6.0** because typescript-eslint 8.74 supports `<6.1` and TypeScript 7 is out of that range.
- **Trystero API read from the installed `.d.mts`.** `makeAction` returns an object, `getPeers()` is a record, and `PeerInfo` exposes `direct` and `connection`. Route detection uses `getStats()` on that connection.
- **Decision: two data models, not one big CRDT.** Exhibitions use Yjs, because multiple people edit the same text concurrently. Capsules, votes and reactions are immutable records merged as a grow-only set, because a union needs no CRDT library. This matches the brief: "do not force every type of data into a single CRDT document".
- **Decision: signaling.** Production uses the default Trystero Nostr strategy (public relays, no server to run). Tests and offline LAN demos use a self-hosted Trystero ws-relay (`npm run signal`), selected at build time with `VITE_SIGNAL_URL`. In both cases, signaling carries encrypted SDP/ICE only.
- **Decision: P2P is opt-in on first visit.** WebRTC exposes the visitor's IP address to the peers they connect to, so the visitor chooses.
- **Content sources.** All 32 sources for real discoveries were checked with HTTP requests. Seven URLs that were broken or blocked bots were replaced by working sources (Nature DOI, WMO, Wikipédia).
- **Unit tests.** Loopback-network sync tests: 6/6 pass (`npx vitest run`).
- **UI.** Design plan: midnight blue with ivory type. Amber marks documented content (solid lines) and cyan marks imagined content (dashed lines). Big Shoulders Display and Literata are self-hosted. The signature element is the timeline with 2026 as a lit threshold at the exact midpoint. Rooms are drawn as a floor plan rather than identical cards.
- **Real P2P worked on the first run**: two Playwright contexts connected through the local ws-relay. The route reported by `getStats()` was `host`. The first failures were all test locators (`getByLabel('Titre')` also matched "Titre de la découverte").
- **Convergence check bug (in the test, not the app).** `JSON.stringify` of `Y.Map.toJSON()` depends on the order updates were integrated. A canonical, key-sorted comparison showed the documents had converged. A `docCanonical` test hook was added.
- **Offline bug fixed.** `vite preview` responses carry `Vary: Origin`. Module scripts are requested with an `Origin` header and the precache requests were not, so `caches.match` missed. Fixed with `ignoreVary: true`.
- **Bundle.** The sourcemap breakdown showed framer-motion at about 380 kB of source for a single entrance animation. It was replaced with CSS keyframes: −92 kB minified, −33 kB gzip.
- **Lighthouse mobile TBT of 3 s** was caused by service-worker precaching during the first load. Fixed by registering the service worker at idle time and precaching only the Latin font subsets. Also fixed: a CSP `eval` report from zod's JIT probe (`z.config({ jitless: true })`), the missing `robots.txt`, and CLS from the in-flow consent banner (now a fixed panel).
- **Remaining mobile TBT variance** (79–97) also appeared with the service worker disabled. It is attributed to load on the development machine, documented in ECO-DESIGN.md, and not hidden.
- **Final results:** 36/36 unit tests, 11/11 e2e tests; typecheck and lint clean; build OK.
- **Deployment.** Deployed to Netlify with `netlify deploy --prod --dir dist` at https://future-museum-2046.netlify.app. A live check with two Chromium contexts over public Nostr signaling connected in 2.4 s and synced an exhibition. The route was `host`, and the title appeared in no HTTP or WebSocket traffic. Added `public/_headers` because the web manifest was served as octet-stream. Netlify injects a HUD script that our CSP blocks; this is documented.

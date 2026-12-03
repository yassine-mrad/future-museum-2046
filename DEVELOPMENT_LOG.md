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

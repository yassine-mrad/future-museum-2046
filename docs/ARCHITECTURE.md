# Architecture

## Principles
1. **The browser is the source of truth.** All user data is in IndexedDB; the network only *shares* it.
2. **One validated door for peer data.** Every incoming message goes through `createGuardedTransport` (allowlist, size, rate, zod, duplicates) before any service sees it.
3. **The right model for each kind of data.** Yjs only for concurrent editing; immutable records as a grow-only set; presence and tours ephemeral.
4. **Transport independence.** Services depend on `CollaborationTransport` (`src/p2p/types.ts`), not on Trystero. `TrysteroTransport` is one adapter; `LoopbackNetwork` is another (unit tests only).

## Modules
| Module | File | Responsibility |
|---|---|---|
| SignalingAdapter | `src/p2p/signaling.ts` | builds the Trystero room config: Nostr (default) or self-hosted ws-relay (`VITE_SIGNAL_URL`); room password; `maxReceiveBytes` |
| PeerConnectionManager | `src/p2p/connection.ts` | one active room; join/leave; backoff reconnection (1 s → 30 s with jitter); `online`/`offline`/`pagehide`; maps Trystero errors to plain-language status; attaches/detaches services |
| CollaborationTransport | `src/p2p/guarded-transport.ts` + `trystero-transport.ts` | channel allowlist, per-peer token bucket, size caps, zod parse, duplicate filter, muting, stats, route detection via `getStats()` |
| CollaborationSyncService | `src/sync/collaboration-sync.ts` | Yjs state-vector handshake, batched incremental updates, 90 s anti-entropy while peers are connected; record `have`/`push` set reconciliation; pending/last-sync status |
| LocalDatabase | `src/storage/db.ts` | Dexie schema v1 and migration policy |
| PersistenceAdapter | `src/storage/ydoc-persistence.ts` | append every Y.Doc update to IndexedDB, rebuild on load, compact atomically |
| ExhibitionRepository | `src/domain/exhibitions.ts` | the only API for exhibitions; minimal-diff text edits; change log; zod projection |
| CapsuleRepository / VotingRepository | `src/domain/records.ts` | immutable records with deterministic ids; tallies computed on read |
| PresenceService | `src/services/presence.ts` | ephemeral who/where; join/leave notices; route per peer |
| TourService | `src/services/tour.ts` | guide-authoritative tour state; steps accepted only from the announcing peer; quizzes |
| Runtime | `src/app/runtime.ts` | wires everything; UI accesses it through `useRuntime()` |
| Images | `scripts/generate-images.mjs`, `src/content/images.ts`, `ui/Picture.tsx`, `ui/Gallery.tsx` | Build-time original illustrations (SVG scenes drawn per subject and rendered to WebP at 600/1200 px, or 800/1600 px for covers). Paths and credits are derived from content ids. Images are lazy-loaded with a placeholder on error, and the gallery is a native `<dialog>` |
| Curated collections | `src/content/collections.ts` | 6 static, immutable thematic collections (zod-validated in tests) that reference discoveries by id. Community copies are ordinary Y.Doc exhibitions with an additive `basedOn` field, created with all their pieces in one transaction |

## Data flow for one edit
```
keystroke ─► CollabField (textDiff) ─► ExhibitionRepository.editText ─► doc.transact(LOCAL_ORIGIN)
   ├─► doc 'update' ─► YDocPersistence ─► IndexedDB            (always)
   └─► doc 'update' ─► CollaborationSyncService (batch 40 ms) ─► channel 'doc-up' ─► DataChannel ─► peers
peer: DataChannel ─► GuardedTransport (size, decode) ─► Y.applyUpdate(REMOTE_ORIGIN) ─► persisted, rendered, never re-sent
```

## UI
Hash router (`src/lib/router.ts`) so static hosting needs no rewrites. Home is eager; every other page is a
lazy chunk (0.3–11 kB). UI strings live in `src/i18n/fr.ts`; layout uses logical properties (`ps-`, `ms-`, `start-`) so
an RTL locale (Arabic) only needs a dictionary with `dir: 'rtl'`.

Design tokens (`src/styles.css`): midnight `#0b1230`, ivory `#f2ebdd`, **amber `#e9b44c` = documented**, **cyan `#6ed6e6` = imagined**
(solid vs dashed lines carry the same meaning for colour-blind visitors). Type: Big Shoulders Display (architectural signage) and
Literata (reading), self-hosted. Signature element: the 2006–2046 timeline where 2026 is a lit threshold exactly at the midpoint.

## Decisions (ADR summary)
| Decision | Alternatives | Reason |
|---|---|---|
| Trystero 0.27 | raw WebRTC + custom signaling server | no server to operate; encrypted signaling; API verified from installed typings |
| Yjs only for exhibitions | everything in one Y.Doc | records are immutable → set union is enough; smaller doc history |
| Dexie over y-indexeddb | y-indexeddb | one database for doc + records + settings |
| Hand-written service worker | vite-plugin-pwa | 40 lines, exact precache list generated at build |
| CSS animation instead of Framer Motion | Framer Motion | −92 kB JS for one entrance animation |
| P2P opt-in on first visit | auto-join | WebRTC exposes the IP address to peers |
| No TURN | public/paid TURN | would require credentials in the frontend or a token server; documented instead |

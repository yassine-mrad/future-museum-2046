# Future Museum 2046

**The museum that humanity built together.** It is a museum of human achievements from 2006 to 2046, and its visitors
build it with each other **from browser to browser**, without a server to store or relay what they create.

Built for **Nuit de l'Info 2026** and the **AXOPEN challenge "Débranchez le serveur"**.

**Live:** https://future-museum-2046.netlify.app (static hosting on Netlify; open it in two browsers or a normal + private window to see P2P).

![Accueil](docs/screenshots/screen-home.png)

---

## 1. The national theme: Nuit de l'Info 2026
In 2026, an obscure AI prompt sends us twenty years into the future. In 2046 we discover the museum that humanity
built between 2006 and 2046. Back in the present, we rebuild it here so that it can inspire today's generation.

The museum keeps one absolute rule:
- **Documented (2006–2026)**: 32 real achievements, **each with a public source**. All 32 links were checked by HTTP request during development.
- **Imagined scenario (2027–2046)**: 18 inventions that are **labelled as fiction** everywhere: an amber tag with a solid outline for documented items, a cyan tag with a dashed outline for scenarios, and an explicit notice on every page about an imagined discovery.

## 2. The AXOPEN challenge: unplug the server
Collaborative data (exhibitions, messages, votes, reactions, guided tours, presence) travels **directly between browsers
over WebRTC DataChannels**. There is no application server, no API and no central database. Data lives in the
**IndexedDB of each browser**. The only infrastructure is:

| Service | Role | What it sees |
|---|---|---|
| Static hosting (any CDN) | serves HTML/JS/CSS once | nothing about museum content |
| Signaling relays (public Nostr relays by default, through Trystero) | let two browsers **find each other** and exchange their WebRTC handshake | SDP offers and ICE candidates, **encrypted** (AES-GCM, key derived from the room code), and a hashed topic |
| STUN (Google and Cloudflare, Trystero defaults) | tells a browser its public address | IP addresses, no data |
| TURN | **not configured** | if it were, it would relay encrypted traffic when no direct path exists. The app shows that route as "relayed" |

## 3. The concept
- **Six rooms** (planet, medicine, AI, space, cities, culture) with 50 discoveries, and an **interactive timeline 2006 → 2046** whose midpoint, 2026, is the threshold of the present.
- **Collaborative exhibitions**: visitors create them, edit the title and description together (character-level merge), add museum discoveries or their own pieces (with a recompressed image and an https source), and see who did what.
- **Messages to humanity in 2046**: capsules with themes and reactions, shared from peer to peer.
- **Live visitors**: pseudonyms, where each person is in the museum, arrival and departure notifications.
- **Guided tours**: a guide leads participants' navigation and runs quizzes. Late arrivals and reconnecting visitors catch up.
- **Community votes**: rankings and statistics by room, one vote per local identity, and an honest message about what the vote is worth.
- **Offline**: once the museum has been opened, it keeps working without a network. Contributions are shared when another visitor becomes reachable.

The museum is useful alone and becomes richer with every visitor who connects.

## 4. Technology stack
| Area | Choice | Why |
|---|---|---|
| UI | React 19.3, TypeScript 6.0 (strict), Vite 8.4, Tailwind CSS 4.3, Lucide icons | static app, page-level code splitting |
| P2P | **Trystero 0.27** (WebRTC DataChannels), behind a `CollaborationTransport` interface | no server to run; the transport can be replaced |
| CRDT | **Yjs 13.6** for exhibitions; a **grow-only set** for capsules, votes and reactions | Yjs only where several people edit the same text at once |
| Local-first | **IndexedDB through Dexie 4.4**, hand-written service worker | data is owned by the visitor |
| Validation | **Zod 4.6** at every trust boundary | every peer message is hostile until proven otherwise |
| Tests | Vitest 5.1, React Testing Library 16, **Playwright 1.65** | including real two-browser WebRTC tests |

Framer Motion was evaluated and then **removed**: it was only used for one entrance animation, and pure CSS saved about 92 kB of JavaScript (see [docs/ECO-DESIGN.md](docs/ECO-DESIGN.md)). Three.js was not added: there is no 3D on the initial page.

## 5. Architecture
```
┌──────────────────────────── Navigateur A ────────────────────────────┐
│  React UI (pages, frise, salles)                                     │
│     │ useStore()                                                     │
│  Runtime ─ ExhibitionRepository (Y.Doc) ─ CapsuleRepository/Voting   │
│     │            │                         (RecordStore, Dexie)      │
│     │      YDocPersistence ──► IndexedDB (Dexie)                     │
│  CollaborationSyncService · PresenceService · TourService            │
│     │                                                                │
│  PeerConnectionManager ─► GuardedTransport (allowlist, taille,       │
│     │                      débit, zod, doublons) ─► TrysteroTransport│
└─────┼────────────────────────────────────────────────────────────────┘
      │  WebRTC DataChannel (DTLS)  ◄═══ données du musée ═══►  Navigateur B
      │
      └── signalisation chiffrée (SDP/ICE, une fois) ──► relais Nostr / ws-relay local
```
Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/P2P-DESIGN.md](docs/P2P-DESIGN.md).

## 6. P2P data flow
1. On page load, the visitor chooses to join the live museum (by default, WebRTC exposes their IP address to peers).
2. Trystero publishes an encrypted offer on the signaling relays under a hashed topic. A second visitor in the same room responds.
3. The two browsers open an `RTCPeerConnection` (STUN finds a route) and then **DataChannels**.
4. Handshake: each side sends its Yjs **state vector** and the ids of its records. Each side then receives **only what it is missing**.
5. After that, every local change is sent as an incremental update, batched every 40 ms, to every connected peer.

## 7. Signaling vs. actual data communication
| | Signaling | Data |
|---|---|---|
| Path | relay (Nostr or ws-relay) | **directly browser to browser** (DataChannel) |
| Content | encrypted SDP/ICE, once per connection | exhibitions, capsules, votes, tours, presence |
| Proof | — | the Playwright test **TEST 2** records every HTTP request and every WebSocket frame on both browsers and checks that a unique exhibition title **never appears in them** |

The **Réseau** page shows the actual route for each visitor: `host` or `srflx` mean a direct connection, `relay` means TURN, and `multi-hop` means the data passes through another visitor.

## 8. Local storage strategy
IndexedDB database `future-museum-2046` (Dexie, schema v1): the `ydocUpdates`, `capsules`, `votes`, `reactions`,
`localUser`, `settings` and `syncMeta` tables. The Yjs document is rebuilt from its updates and compacted after
300 entries. Export and import as a JSON file; importing **merges** and never deletes. Details: [docs/LOCAL-FIRST.md](docs/LOCAL-FIRST.md).

## 9. Run locally
```bash
npm install
npm run dev            # http://localhost:5173, signaling through public Nostr relays (requires Internet)
```
Without Internet (local network or demo): run a local signaling relay.
```bash
npm run signal                              # ws://127.0.0.1:8787, signaling ONLY
VITE_SIGNAL_URL=ws://127.0.0.1:8787 npm run dev
```
Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build`.

## 10. Test with two peers
- **Automated**: `npm run test:e2e` starts the local relay and the production build, then drives **two independent Chromium contexts** (separate storage and identities) that connect over real WebRTC.
- **Manual**: open the app in a normal window and in a private window (or on two devices). Click **Rejoindre les visiteurs** in both, with the same room (the `?salon=` link on the **Réseau** page). Full procedure: [docs/DEMO-GUIDE.md](docs/DEMO-GUIDE.md).

## 11. Deploy as a static site
`npm run build` produces `dist/` (relative paths with `base: './'`, hash routing, no rewrites needed). Upload it to any static host
(GitHub Pages, Netlify, Cloudflare Pages, an S3 bucket…). No environment variables are needed: production signaling uses
Trystero's public Nostr relays. HTTPS is required (WebRTC, service worker, IndexedDB persistence).

## 12. Known limitations (summary)
Identities are self-declared, votes are not fraud-proof, there is no TURN (some corporate networks block direct
connections), data disappears if every copy is lost, the full mesh is limited to a few dozen visitors per room,
and curated content is in French only. Everything is listed in [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md).

## Client-server vs. this museum
| | Classic client-server | Future Museum 2046 (P2P) |
|---|---|---|
| Where data lives | central database | in each visitor's browser |
| Who carries changes | the server receives and redistributes them | browsers, directly |
| If the server goes down | nobody can contribute | the museum stays usable, offline included |
| Infrastructure | API, database, backups, scaling | static hosting and a signaling service |
| Limits | cost, provider dependency | peer availability, unverified identities, mesh size |

## Documentation
[Architecture](docs/ARCHITECTURE.md) · [P2P design](docs/P2P-DESIGN.md) · [Local-first](docs/LOCAL-FIRST.md) · [Security](docs/SECURITY.md) ·
[Eco-design](docs/ECO-DESIGN.md) · [Demo guide](docs/DEMO-GUIDE.md) · [Submission](docs/COMPETITION-SUBMISSION.md) · [Limitations](docs/KNOWN-LIMITATIONS.md)

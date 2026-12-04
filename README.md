# Future Museum 2046

**A collaborative museum of human achievements from 2006 to 2046, built by its visitors directly from browser to browser.**

Live: **https://future-museum-2046.netlify.app**. Nuit de l'Info 2026, national theme and AXOPEN challenge "Débranchez le serveur !".

![Home page](docs/screenshots/screen-home.png)

## 1. Project presentation
**Problem.** Collaborative web apps usually route every edit through a server and store it in a central database.
That means hosting costs, an operator who owns the data, and an app that stops working when the server does.

**Objective.** Show that a real collaborative application (shared exhibitions edited at the same time, messages, votes,
guided tours) can work with **no application server**. Data lives in each visitor's browser and travels directly between browsers.

**Theme.** In 2026, an obscure AI prompt sends us to 2046. We visit the museum humanity built between 2006 and 2046,
then rebuild it here to inspire today's generation. **Documented** achievements (2006–2026, each with a public source)
are always clearly separated from **imagined scenarios** (2027–2046, labelled as fiction).

## 2. Features
**Museum (works alone, offline after the first visit)**
- 6 thematic rooms and 67 discoveries: 49 documented with sources, 18 imagined scenarios.
- **6 curated collections** (*La révolution de l’IA*, *L’humanité au-delà de la Terre*, *Sauver notre planète*, *L’avenir de la médecine*, *Vivre ensemble*, *La civilisation numérique*). Each has 10–12 discoveries read as a chronological route with the 2026 threshold, sources, impact, links to the other collections that share a discovery, related collections and discussion questions. They can be filtered by theme and used as a filter on the timeline.
- Interactive timeline 2006–2046: filter by room and by documented/imagined, jump by decade, navigate with the keyboard.
- Discovery pages showing impact on humanity and the source.

**Collaboration (peer-to-peer)**
- **Community copy of a collection.** Curated collections are immutable. One click creates a separate, editable copy in the shared document, which keeps a link to its source collection. Visitors invite peers with the room link, co-edit the title and description, add their own pieces, react to the exhibition and vote for its discoveries.
- **Shared exhibitions.** Visitors create an exhibition and edit its title and description at the same time; concurrent edits merge character by character. They add museum discoveries or their own pieces (an image recompressed on the device, an https source). Contributors and a change history are shown.
- **Messages to 2046.** Capsules with themes and reactions.
- **Community vote.** One vote per discovery per local identity; ranking and statistics per room.
- **Guided tours.** A guide drives participants' navigation and runs quizzes; late or reconnecting participants catch up.
- **Live presence.** Pseudonyms, the page each visitor is on, join/leave notices, and the network route used for each peer (direct or relayed).
- **Rooms.** Visitors join the same room through an invite link (`?salon=…`).

**Data ownership**
- Everything is stored in the browser (IndexedDB). Visitors can export and import a backup, which merges and never deletes, and can hide content on their own device.

## 3. Architecture
```
 Browser A                                                      Browser B
┌──────────────────────────────────┐                ┌──────────────────────────────────┐
│ React UI                         │                │ React UI                         │
│ Repositories ── IndexedDB (Dexie)│                │ Repositories ── IndexedDB (Dexie)│
│  • exhibitions: Yjs CRDT         │  WebRTC Data-  │  • exhibitions: Yjs CRDT         │
│  • capsules/votes/reactions:     │◄══ Channels ══►│  • capsules/votes/reactions:     │
│    grow-only record set          │  (DTLS, direct)│    grow-only record set          │
│ Sync · Presence · Tours          │                │ Sync · Presence · Tours          │
│ Validation (allowlist, size,     │                │ Validation                       │
│ rate limit, zod)                 │                │                                  │
└───────────────┬──────────────────┘                └───────────────┬──────────────────┘
                │   encrypted SDP/ICE only, at connection time      │
                └──────────────► signaling relays ◄─────────────────┘
                                 (public Nostr)
```
| Layer | Implementation |
|---|---|
| P2P | [Trystero](https://github.com/dmotz/trystero) 0.27 over WebRTC DataChannels, behind a transport interface (`src/p2p/types.ts`) |
| Discovery and signaling | Trystero's Nostr strategy (public relays); optional self-hosted relay for offline demos (`npm run signal`) |
| Synchronization | Yjs 13.6 for exhibitions (state-vector handshake, then incremental updates batched every 40 ms). For immutable records, peers exchange ids and send only what the other side is missing |
| Local storage | IndexedDB through Dexie 4.4: Yjs updates (compacted), records, identity, settings, sync metadata |
| Offline | a service worker generated at build time precaches the whole app |
| Validation | Zod 4.6 on every incoming message; strict Content-Security-Policy |
| UI | React 19, TypeScript (strict), Vite 8, Tailwind CSS 4 |

More detail: [architecture](docs/ARCHITECTURE.md), [P2P design](docs/P2P-DESIGN.md), [local-first](docs/LOCAL-FIRST.md).

## 4. P2P communication flow
1. **Discovery.** Both visitors open the same room. Trystero publishes a connection offer on public Nostr relays under a SHA-256 topic derived from the app id and room. The offer is encrypted (AES-GCM, key derived from the room code).
2. **Connection.** The browsers exchange SDP offers/answers and ICE candidates through those relays, use STUN (Google and Cloudflare servers, Trystero defaults) to learn their public addresses, then open an `RTCPeerConnection` and DataChannels.
3. **Exchange.** Each side sends its Yjs state vector and its list of record ids, and receives only what it is missing. After that, every change is sent directly to every connected peer. Received changes are validated, applied, saved in IndexedDB and never re-broadcast.

| Traffic | Path | Content |
|---|---|---|
| Static files | Netlify (once, then service-worker cache) | HTML, JS, CSS, fonts |
| **Signaling** | public Nostr relays (WebSocket) | encrypted SDP/ICE, only while connecting |
| **STUN** | Google / Cloudflare STUN | address discovery, no application data |
| **Direct WebRTC** | browser ↔ browser | **all collaborative data** (exhibitions, capsules, votes, reactions, tours, presence) |
| **TURN relay** | none: no TURN server is configured | if one were added, the data would be relayed (still encrypted) and shown as "relayé" |

The **Réseau** page reads `RTCPeerConnection.getStats()` and shows each peer's route: `host` or `srflx` means a direct connection, `relay` means TURN, and `multi-hop` means the data passes through another peer.

## 5. Backend justification
There is **no application backend**, API or database.

| Service | Why it exists | Handles collaborative data? |
|---|---|---|
| Static hosting (Netlify) | serves the built files | no: it only serves files |
| Public Nostr relays (third-party, free) | let two browsers find each other and exchange connection setup | no: only encrypted handshake messages pass through them, and only while connecting |
| STUN servers (Google, Cloudflare) | NAT address discovery | no |
| `scripts/signal-server.mjs` (optional, 13 lines, Trystero `ws-relay`) | signaling without Internet: LAN demos, automated tests | no: same role as the Nostr relays |

**Infrastructure that could relay data:** only a TURN server, and none is configured. Verified behaviour:
- An automated test records every HTTP request and WebSocket frame on both browsers and checks that a created exhibition's title never appears in them.
- With the signaling relay cut after connection, the two browsers kept synchronizing.

## 6. Eco-design
- **Less server infrastructure.** Static files only, with no API, database, background job or server process to run or scale. Collaboration adds no server load, because data goes browser to browser.
- **Local processing and storage.** Reads and writes are local. Sync sends only differences (state vectors) and batches keystrokes. Images are recompressed on the device to at most 110 kB. There is no polling: the only periodic message is a few-byte check every 90 s, sent only while a peer is connected.
- **Light front end.** Pages are code-split (0.3–11 kB each). The P2P library loads only when a visitor joins. There are no remote images or fonts; room visuals are generated SVG. One short CSS entrance animation, disabled when the visitor prefers reduced motion. No 3D.
- **Measured** (production build, Lighthouse 12.8, details in [docs/ECO-DESIGN.md](docs/ECO-DESIGN.md)):
  - first page load: 8 requests, 191 kB transferred;
  - main JavaScript: 186 kB gzip;
  - desktop: 100 in all four categories;
  - mobile: performance median 92 (79–97 over 5 runs); accessibility, best practices and SEO 100.
- **Costs.** Hosting needs only a free static plan. We have not measured energy use or money saved, so we make no figure-based claims.

## 7. Installation and execution
Prerequisites: Node.js 22+ (developed with Node 24) and npm.
```bash
npm install
npm run dev            # http://localhost:5173 (signaling through public Nostr relays: needs Internet)
```
Without Internet, on a local network:
```bash
npm run signal                                  # local signaling relay on ws://127.0.0.1:8787
VITE_SIGNAL_URL=ws://127.0.0.1:8787 npm run dev
```
Checks and production build:
```bash
npm run typecheck && npm run lint && npm test   # TypeScript, ESLint, Vitest
npx playwright install chromium                 # once
npm run test:e2e                                # browser tests, including real two-browser WebRTC
npm run build                                   # output in dist/
```
**Try P2P by hand:** open the site in a normal window and a private window (or on two devices) and click **Rejoindre les visiteurs** in both, using the same room. Two tabs of the same window share one identity. A 5-minute demo script is in [docs/DEMO-GUIDE.md](docs/DEMO-GUIDE.md).

## 8. Deployment
`npm run build` produces a static `dist/` folder: relative paths, hash routing, no server rewrites needed. Upload it to any static host over HTTPS.
The live version is deployed on Netlify with:
```bash
npx netlify-cli deploy --prod --dir dist
```
No environment variable is needed in production.

## 9. Limitations and trade-offs
- **Browser compatibility.** Automated tests run on Chromium only. Firefox and Safari support the APIs used (WebRTC, IndexedDB, service workers) but were not tested.
- **Connectivity.** Without TURN, networks that block direct WebRTC (symmetric NAT, UDP filtering on some corporate or school networks) prevent connection; the app says so. Automated P2P tests ran on one machine (route `host`), and NAT traversal between two different networks was not tested automatically.
- **Peer availability.** Changes reach others only when both are connected at the same time or later through a third peer. Peer discovery depends on public Nostr relays (or a self-hosted relay).
- **Scale.** Full mesh: suited to tens of visitors per room, not thousands.
- **Persistence.** This is browser storage: it can be evicted, it is lost when a private window closes, and it is lost with the device unless exported or already received by another visitor.
- **Security and trust.** Transport is encrypted (DTLS), but identities are self-declared: names can be impersonated, and votes can be repeated with new browser profiles. Votes are community opinion, not a fraud-proof election.
- **Moderation and ownership.** No one can delete content from other people's devices. Hiding is per device, and any connected peer can edit a shared exhibition (the history shows the declared author).
- **Privacy.** Joining the live museum exposes the visitor's IP address to the peers they connect to (inherent to WebRTC), so it is opt-in.
- **Language.** The interface and content are in French. The interface is ready for other dictionaries, including right-to-left.

Full list: [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md) · Security: [docs/SECURITY.md](docs/SECURITY.md).

## 10. Future improvements
- Optional TURN with short-lived credentials from a small token function, with the relayed route already displayed in the UI.
- English and Arabic dictionaries and translated content.
- Signed identities (Trystero `identity` keys) so pseudonyms cannot be impersonated within a room.
- Load the data layer after first paint for read-only visitors, to shrink the initial JavaScript.
- Automated runs on Firefox and WebKit, and a cross-network test with two devices.

# P2P design

## How peers find each other
1. The visitor accepts to join the live museum. The room code comes from `?salon=` or settings (default `agora`).
2. `joinSignalingRoom` calls Trystero `joinRoom({ appId, password: 'fm2046:' + room, maxReceiveBytes: 4 MiB }, room)`.
   - **Production**: Trystero's Nostr strategy publishes the handshake on public Nostr relays (see the Réseau page for the list).
   - **Local/demo/tests**: `npm run signal` starts Trystero's `createWsRelayServer` on `ws://127.0.0.1:8787`; build with `VITE_SIGNAL_URL`.
3. Relays see a SHA-256 topic and AES-GCM-encrypted SDP/ICE. The password is derived from the room code, which is in the invite link, so it keeps out strangers who don't know the room. It is **not** a secret.
4. Browsers gather ICE candidates (host, then srflx through Google/Cloudflare STUN), connect, and open DataChannels.

**The signaling service is not an application backend.** It never receives exhibitions, capsules, votes, tours or presence.

## Channels (Trystero actions), all allowlisted in `src/p2p/types.ts`
| Channel | Payload | Cap | Rate (per peer) | Purpose |
|---|---|---|---|---|
| `sync-sv` | Yjs state vector (binary) | 64 KiB | 30/s, burst 120 | "here is what I have" |
| `sync-up` | Yjs diff (binary) | 16 MiB (Trystero chunks it) | 2/s, burst 10 | answer to a state vector; may carry many visitor images |
| `doc-up` | Yjs incremental update (binary) | 256 KiB | 60/s, burst 240 | live edits, batched 40 ms |
| `rec` | `{v:1,t:'have',ids}` / `{v:1,t:'push',records}` | 1 MiB | 10/s, burst 60 | capsule/vote/reaction set sync |
| `presence` | `{v:1,userKey,name,hue,where,tourId?}` | 2 KiB | 5/s, burst 20 | ephemeral presence |
| `tour` | announce / step / join / leave / answer | 4 KiB | 5/s, burst 30 | guided tours |

## Lifecycle
- **Join** → handshake with every peer (state vector + record ids). Late joiners receive only what they lack.
- **Live** → local Yjs updates are batched (40 ms) and broadcast; remote ones are applied with `REMOTE_ORIGIN` and never re-broadcast.
- **Leave** → presence entry removed, notice shown; tour participants see "guide disconnected".
- **Reconnect** → `online` event or `relay-failed` → `leave()` then `joinRoom` again with exponential backoff (1 s → 30 s, jitter). The handshake repairs everything that was missed; no outbox is needed.
- **Anti-entropy** → every 90 s, only while peers are connected, a state vector (a few bytes) is re-sent to catch anything lost.
- **Duplicate connections** → join notifications for an already-known peer are ignored; Yjs updates and records are idempotent; exact duplicate JSON messages within 10 s are dropped.
- **Cleanup** → every subscription returns an unsubscribe; services detach on disconnect; `pagehide` leaves the room.

## Direct vs. relayed traffic
`TrysteroTransport.route()` reads `RTCPeerConnection.getStats()`, finds the selected candidate pair and reports its type:
`host` (LAN), `srflx`/`prflx` (direct over the Internet), `relay` (TURN), or `multi-hop` (Trystero `PeerInfo.direct === false`).
The Réseau page shows this per visitor. **No TURN server is configured**, so when NAT traversal fails the app shows
"Un réseau bloque la connexion directe… aucun relais TURN n'est configuré" instead of silently falling back to a server.

## Evidence (automated)
`tests/e2e/p2p.spec.ts` runs two independent Chromium contexts against the production build:
- the route reported in the last run was `host` (both contexts on the same machine);
- **no HTTP request body or WebSocket frame on either browser contained the unique exhibition title** created in the test;
- concurrent edits converge to identical canonical documents;
- after the signaling relay is cut (every signaling WebSocket closed and new ones refused), two connected browsers keep synchronizing;
- three browsers in one room (full mesh) converge after concurrent additions.

The browser `online` event only triggers a rejoin when no peer is connected: DataChannels that survived a network blip are kept (unit-tested in `connection.test.ts`).

## Mesh limits
Trystero forms a full mesh: N peers → N(N−1)/2 connections, each broadcast sent N−1 times. Plan for a few dozen
visitors per room at most; use separate rooms (`?salon=`) for classes or events. Trystero's `scale()` plugin (multi-hop) is not enabled.

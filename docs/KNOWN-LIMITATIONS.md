# Known limitations

## P2P and network
- **No TURN server.** Networks that block direct WebRTC (symmetric NAT, UDP filtering) prevent two visitors from connecting. The app shows this explicitly. Adding TURN would require credentials and a token service, and its traffic would be relayed (encrypted). Not done.
- **Public signaling dependency.** By default, peer discovery uses public Nostr relays chosen by Trystero. If they are unreachable, visitors can't find each other; `npm run signal` is the self-hosted alternative.
- **Full mesh.** Cost grows as N². A room is meant for tens of visitors, not thousands.
- **Real-P2P tests ran on one machine.** The automated WebRTC tests connect two Chromium contexts on localhost (route `host`). Cross-network NAT traversal, Firefox and Safari were **not** tested automatically; see the manual procedure in DEMO-GUIDE.md.
- **Liveness.** Presence relies on WebRTC connection state. A visitor who closes a laptop lid may stay listed until the browser notices.

## Trust
- Identities are self-declared (random key and pseudonym). Names in history and presence can be impersonated.
- Votes are not fraud-proof (one vote per local identity; new profile = new identity).
- No global moderation: hiding is per device; shared content cannot be recalled from devices that already received it.
- Collaborative exhibitions can be edited or vandalised by any connected peer in the room.
- Pieces that visitors add and mark as "documented" are their own claims and are labelled "non vérifié".

## Data
- Persistence is best-effort browser storage: eviction, private windows and clearing site data delete it. There is no backup unless the visitor exports one or a peer holds a copy.
- Messages "sealed until 2046" are readable by every peer holding them; sealing is a metaphor.
- Images are limited to small re-encoded thumbnails (≤ 110 kB) so that they can travel over DataChannels.
- The exhibition change log grows forever (append-only); the document is compacted locally but history is not pruned.

## Hosting
- The site is served by GitHub Pages, which adds no script to the page. The earlier Netlify deployment injects its toolbar script (`/.netlify/scripts/hud`) into the served page; it tries to run inline code, which the app's CSP blocks (a console error, no effect on the museum). It can be turned off in the Netlify site settings.

## Images
- Museum images are original, abstract illustrations, not photographs of the real events.
- Offline, only images already viewed (plus the six collection covers) are available; others show a placeholder.
- One run of the full browser suite saw a timing failure in the first two-browser test (an edit not received within 15 s). It passed in all other runs (3 isolated, 2 file runs, 1 full suite).

## Collections
- A community copy is a snapshot: later changes to a curated collection (in a new app version) are not merged into existing copies.
- Votes apply to curated discoveries only; visitor-made pieces can receive reactions through their exhibition, not votes.

## Product
- UI dictionary and curated content are in French only; English/Arabic need a dictionary file (structure ready, RTL-safe layout) and translated content.
- No 3D experience (deliberately, for performance); the museum is 2D.
- `confirm()` is used for the destructive "wipe local data" action instead of a custom dialog.
- Lighthouse mobile performance varied between 79 and 97 on the development machine (median 92); field data was not collected.

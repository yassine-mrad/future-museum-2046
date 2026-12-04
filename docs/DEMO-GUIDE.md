# Demo guide (about 5 minutes)

## Setup
**Option A: online (public signaling).** Deploy `dist/` or run `npm run dev`. Open the museum in **two independent sessions**:
two devices, or one normal window plus one private window. Tabs in the same browser profile share one identity and one database,
so don't use two plain tabs.

**Option B: no Internet (local network or offline venue).**
```bash
npm run signal                                   # signaling relay, ws://127.0.0.1:8787 (signaling only)
VITE_SIGNAL_URL=ws://127.0.0.1:8787 npm run dev  # or build with this variable and serve dist/
```
For other devices on the LAN, start the relay with a reachable host (edit `host` in `scripts/signal-server.mjs`) and
use that address in `VITE_SIGNAL_URL`.

In both windows, click **Rejoindre les visiteurs**. Give each visitor a pseudonym in **Mes données**.

## Script
1. **Theme (30 s).** On the home page, read the story. The 2026 threshold sits at the midpoint of the timeline: amber for documented, cyan dashed for imagined. Open *DART dévie un astéroïde* (with its source), then *Premiers pas sur Mars* (with its fiction notice).
2. **Live visitors (20 s).** The header badge shows "1 visiteur". On **Réseau**, the other visitor appears with their location and **route** (`Direct`).
3. **Collaborative exhibition (90 s).** Window A: **Expositions → Créer une exposition**. Window B: it appears without a reload. Both visitors type in the presentation at the same time; both edits survive. Add a museum discovery in A and your own piece in B. The **Historique** column names who did what.
4. **Proof that there's no server (30 s).** DevTools → Network → **WS** in both windows: the frames only contain encrypted handshakes and no exhibition text. Optional: open `chrome://webrtc-internals` to show the data channel and the selected candidate pair.
5. **Capsules and votes (40 s).** Leave a message in A; react to it in B; the count updates in A. Vote in both windows; the ranking shows 2 votes. Point out the honesty notice.
6. **Guided tour (40 s).** A: **Visites guidées → Lancer une visite**. B: **Suivre cette visite**. A shows the *Espace* room (B follows automatically), then starts a quiz on a discovery; B answers; A sees the result.
7. **Disconnect and offline (40 s).** B: **Réseau → Quitter le musée vivant**. A sees "a quitté le musée". A edits, B votes: B shows "1 modification … à partager". B rejoins: everything converges. Optionally cut Wi-Fi in A and reload: the museum still opens offline.
8. **Data ownership (20 s).** **Mes données → Exporter**, then explain what happens if every copy is lost.

## Automated evidence
`npm run test:e2e` drives the same flows with two isolated Chromium contexts over real WebRTC (13 tests) and saves
screenshots to `test-results/` (copies in `docs/screenshots/`).

## If peers don't connect
- Both windows must be in the same room (compare `?salon=` on **Réseau**).
- Corporate or school networks may block direct WebRTC (symmetric NAT or UDP filtering). The **Réseau** page then says so. Try a phone hotspot, or Option B on one LAN.
- Public Nostr relays can be slow or unreachable. Option B removes that dependency.

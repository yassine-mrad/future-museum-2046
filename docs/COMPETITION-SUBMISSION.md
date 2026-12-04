# Competition submission

## One-line pitch
**Future Museum 2046**: the museum of human achievements 2006–2046 that visitors build together, browser to browser, with no server holding the collection.

## Nuit de l'Info 2026: subject coverage
| Requirement | Where |
|---|---|
| Museum of human achievements 2006–2046 | 6 rooms, 67 discoveries, 6 curated collections, timeline |
| Real vs. imagined clearly distinguished | 49 documented (each sourced, links checked) / 18 "Scénario imaginé"; colour + line style + explicit notices; unit test enforces the rule on the content file |
| Accessible to everyone | Lighthouse accessibility 100 (mobile and desktop), keyboard navigation (skip link, arrow keys on the timeline), visible focus, reduced motion, semantic landmarks, responsive down to 375 px (tested) |
| Educational and entertaining | discovery pages with impact and sources, guided tours with quizzes |
| Open to contributions | exhibitions, capsules, reactions, votes |
| Inspire a better future | "Messages à l'humanité de 2046", future scenarios focused on shared progress |

## AXOPEN "Débranchez le serveur": criteria
| Criterion | Evidence |
|---|---|
| Collaborative data directly between browsers | WebRTC DataChannels via Trystero; TEST 2 shows no museum content in any HTTP/WebSocket traffic |
| Backend does not relay collaborative data | no backend at all; signaling relays carry only encrypted SDP/ICE |
| Minimal infrastructure | static hosting + public signaling relays (or the 13-line `scripts/signal-server.mjs`) |
| Local storage (IndexedDB) | Dexie database; offline mode tested with the network cut |
| No central database | none |
| Reduced backend development | 0 lines of server code for the app; one optional 13-line signaling script |
| Reduced infrastructure costs | static files only. We don't quote a monetary figure we did not measure |
| User data ownership | data in the visitor's browser; export/import; local hiding |
| Decentralised collaboration | Yjs CRDT + grow-only record sets; convergence tested in real browsers |
| Honest documentation of limits | SECURITY.md, KNOWN-LIMITATIONS.md, in-app notices on votes, capsules and IP exposure |

## Verification results (2026-12-04)
| Check | Command | Result |
|---|---|---|
| Type checking | `npm run typecheck` | 0 errors |
| Lint | `npm run lint` | 0 problems |
| Unit + component tests | `npm test` | 51 passed / 51 (10 files) |
| Browser tests incl. real P2P | `npm run test:e2e` | 18 passed / 18 on the final run (Chromium; 8 multi-browser WebRTC tests, including a signaling outage, 3 peers, a shared collection copy and a visitor cover image) |
| Production build | `npm run build` | success; main JS 185.78 kB gzip |
| Lighthouse | see ECO-DESIGN.md | desktop 100/100/100/100; mobile perf median 92, a11y/BP/SEO 100 |

## Checklist
- [x] Application starts locally (`npm run dev`)
- [x] Production build succeeds
- [x] Homepage, six rooms, timeline, discovery pages
- [x] Documented vs imagined clearly differentiated
- [x] Exhibitions created, edited and synchronised between real peers
- [x] Capsules, presence, guided tours, voting
- [x] IndexedDB persistence across reloads
- [x] Offline browsing and contributions
- [x] Disconnection display and reconnection sync tested
- [x] Malformed-message rejection tested
- [x] Responsive (375 px) and accessibility reviewed (Lighthouse + keyboard flows in tests)
- [x] README, architecture, P2P, local-first, security, eco-design, demo, limitations
- [x] Deployed: https://yassine-mrad.github.io/future-museum-2046/ (GitHub Pages, static files only, published by a GitHub Actions workflow on every push). The P2P verification below was first done on the earlier Netlify deployment. Verified on 2026-12-04 with two isolated browsers: connected through public Nostr signaling in 2.4 s, exhibition synced, route `host`, the exhibition title absent from all HTTP/WebSocket traffic, service worker active
- [ ] Cross-network manual test on two real devices (procedure in DEMO-GUIDE.md)
- [ ] Demo video, if the organisers require one

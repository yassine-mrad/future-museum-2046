# Security and trust

## Threat model
Anyone who knows (or guesses) a room code can join it and send arbitrary bytes. We treat **every peer as untrusted**.

## Controls implemented
| Control | Where |
|---|---|
| Message-type allowlist (6 channels) | `src/p2p/types.ts`, enforced in `createGuardedTransport` |
| Per-channel size caps; Trystero `maxReceiveBytes` 4 MiB | `guarded-transport.ts`, `signaling.ts` |
| Per-peer token-bucket rate limit; muting after 25 rejected messages | `guarded-transport.ts` |
| Type check (binary vs JSON) and **zod validation** with protocol version `v: 1` | every channel `parse` |
| Yjs updates: structural decode before apply, apply in try/catch, invalid entities dropped at projection | `collaboration-sync.ts`, `exhibitions.ts` |
| Records: deterministic ids verified (`voteId`, `reactionId`), referenced discoveries must exist, timestamps bounded | `schemas.ts` |
| Tour steps only accepted from the peer that announced the tour; one quiz answer per participant | `tour.ts` |
| Duplicate detection (idempotent CRDT/sets; 10 s fingerprint window for JSON) | `guarded-transport.ts` |
| Text sanitisation (control and bidi-override characters stripped, lengths capped); **text-only rendering** (React escaping, no `dangerouslySetInnerHTML`, enforced by lint) | `lib/text.ts`, `eslint.config.js` |
| Links: `https:` only, `rel="noopener noreferrer nofollow"` | `safeHttpsUrl` |
| Images (piece images and exhibition covers): PNG/JPEG/WebP only, at most 12 per exhibition, ≤ 8 MB input, decoded and **re-encoded through a canvas** (strips EXIF/GPS and non-image payloads), ≤ 110 kB data URL, regex-validated on receipt; no remote image URLs | `lib/image.ts`, `schemas.ts` |
| Strict Content-Security-Policy in production (`script-src 'self'`, no eval, `object-src 'none'`); zod JIT disabled to comply | `vite.config.ts`, `schemas.ts` |
| No secrets in the frontend; no TURN credentials; test hooks only in `VITE_E2E=1` builds | — |

Automated evidence: unit tests (`guarded-transport.test.ts`, `schemas.test.ts`, `collaboration-sync.test.ts`, `services.test.ts`)
and the real-browser TEST 10, which injects malformed binary, wrong-version, oversized and HTML-bearing messages and verifies that state is
unchanged, no `<img src=x>` is rendered and valid traffic continues.

## What encryption does and does not give
- WebRTC DataChannels are **always encrypted in transit (DTLS)**. Signaling is encrypted with AES-GCM.
- That proves nothing about **who** is on the other side. Pseudonyms and `userKey`s are **self-declared**. A peer can claim any name.

## Honest limitations
- **Impersonation**: anyone can use the same pseudonym as you. Change history shows declared names, not verified identities.
- **Voting manipulation**: one vote per discovery *per local identity*; a new browser profile is a new identity (Sybil). Results are community opinion, not fraud-proof.
- **Moderation**: there is no authority to delete content from other people's devices. A visitor can **hide** a capsule or exhibition on their own device; that's all.
- **Vandalism**: a connected peer can edit or remove pieces of a shared exhibition (by design: exhibitions are collaborative). History shows who did it (as declared).
- **Privacy**: joining the live museum reveals your IP address to the peers you connect to (inherent to WebRTC); that's why joining is opt-in. Signaling relays see your IP too.
- **Persistence**: nothing is guaranteed to survive if every copy is lost.
- Decentralisation does **not** make the app automatically secure or censorship-proof.

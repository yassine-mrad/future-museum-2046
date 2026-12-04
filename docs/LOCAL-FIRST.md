# Local-first data

## Who owns what
Everything a visitor creates is stored **first and only** in their browser (IndexedDB). Sharing copies it to the
browsers of connected visitors, and those copies then belong to them too. There is no master copy anywhere.

## Database `future-museum-2046` (Dexie, schema version 1)
| Table | Key / indexes | Content |
|---|---|---|
| `ydocUpdates` | `++seq`, `docId` | Yjs updates of the exhibitions document (exhibitions, their pieces, contributors, change log) |
| `capsules` | `id`, `theme`, `createdAt`, `author.key` | messages to 2046 (immutable) |
| `votes` | `id` = `discoveryId:voterKey`, `discoveryId`, `voterKey` | one vote per discovery per local identity |
| `reactions` | `id` = `capsuleId:type:userKey`, `capsuleId` | one reaction of each type per identity |
| `localUser` | `id` = `'me'` | random `userKey`, pseudonym, colour, anonymous flag |
| `settings` | `key` | P2P choice, room code, locally hidden items |
| `syncMeta` | `key` | `lastSyncAt`, `pendingLocal` |

Curated collections (`src/content/collections.ts`) are bundled and precached, so they work offline and are never written to IndexedDB. A community copy is a normal exhibition in the Y.Doc. Reactions on community exhibitions reuse the `reactions` table: the target id field is named `capsuleId` for protocol v1 compatibility.

Visitor images (a piece image or an exhibition cover) are data URLs of at most 110 kB inside the Y.Doc, at most 12 per exhibition, so they are stored and synchronized like any other edit. A late joiner receives everything in the handshake diff, whose cap is 16 MiB. A unit test syncs a museum of more than 2 MiB.

Mapping to the brief's entities: *exhibitions*, *discoveries* added to them and *contributions* (change log) are in the
Y.Doc. Curated discoveries are static content bundled with the app.

## Migrations
Never edit a published `db.version(n)`. Add `version(n+1)` with the **full** schema and an `.upgrade()` that
validates each row with zod and skips bad ones. Shared-document changes are additive only (`meta.schema` records the
version; readers tolerate missing fields), because old peers keep writing the old shape.

## Integrity
- UUIDs from `crypto.randomUUID()`; deterministic ids for votes/reactions → duplicates are impossible by construction.
- Writes validated before storage; reads validated again when projected for display (peers may have written anything).
- Conflicting records with the same id are resolved by `pickWinner` identically on every peer.
- A corrupt stored Yjs row is skipped and reported instead of preventing the museum from opening (unit-tested).
- Storage write failures (e.g. `QuotaExceededError`) are shown in the UI with advice to export.

## Backup and recovery
**Mes données → Exporter** downloads `future-museum-2046-YYYY-MM-DD.json` (exhibitions doc as a Yjs snapshot + all records).
**Importer** validates the file (format, size ≤ 20 MB, decodable update) and **merges** it: importing twice adds nothing, nothing is deleted.

## Offline
A build-time-generated service worker precaches the app shell, every page chunk, CSS and the Latin font subsets.
Navigation falls back to the cached shell; assets are cache-first (hashed filenames). The museum, rooms, timeline,
exhibitions, capsules, votes and data page all work offline; contributions made offline are counted as
"pending" and shared at the next handshake. **Live updates from peers cannot arrive while offline**, and the UI says so.

## Limits we do not hide
- Browsers may evict storage under pressure; we call `navigator.storage.persist()` on request and display the answer.
- Private windows lose everything when closed. Clearing site data deletes the museum on that device.
- Device loss = data loss unless exported or already received by another visitor.
- With no peer online, contributions stay on the device.

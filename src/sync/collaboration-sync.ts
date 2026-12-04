import * as Y from 'yjs';
import { REMOTE_ORIGIN } from '../domain/exhibitions';
import type { RecordStore } from '../domain/records';
import { RecordSyncMessageSchema, type RecordSyncMessage } from '../domain/schemas';
import { createStore } from '../lib/store';
import type { MuseumDB } from '../storage/db';
import { PERSISTENCE_ORIGIN } from '../storage/ydoc-persistence';
import type { Channel, CollaborationTransport, PeerId } from '../p2p/types';

export const CAPS = { sv: 64 * 1024, syncUp: 16 * 1024 * 1024, docUp: 256 * 1024, rec: 1024 * 1024 } as const;
const BATCH_MS = 40;
const ANTI_ENTROPY_MS = 90_000;
const PUSH_BATCH = 200;

/** Size + structural check for an incoming Yjs update. Semantic validation happens when data is projected for display. */
export function isValidUpdate(u: unknown, max: number): u is Uint8Array {
  if (!(u instanceof Uint8Array) || u.byteLength === 0 || u.byteLength > max) return false;
  try {
    Y.decodeUpdate(u);
    return true;
  } catch {
    return false;
  }
}

export function isValidStateVector(sv: unknown): sv is Uint8Array {
  if (!(sv instanceof Uint8Array) || sv.byteLength === 0 || sv.byteLength > CAPS.sv) return false;
  try {
    Y.decodeStateVector(sv);
    return true;
  } catch {
    return false;
  }
}

export interface SyncStatus {
  /** Last time a handshake with a peer completed (ms). */
  lastSyncAt?: number;
  /** Local changes made while no peer was connected since that handshake. */
  pendingLocal: number;
  /** Peers we have completed a handshake with in this session. */
  syncedPeers: string[];
}

/**
 * CollaborationSyncService
 *  - Y.Doc (exhibitions): state-vector handshake on peer join, batched incremental updates, periodic anti-entropy.
 *  - Immutable records (capsules, votes, reactions): exchange of known ids, then push of what the other side lacks.
 * Updates received from peers are tagged REMOTE_ORIGIN so they are never re-broadcast (no echo storms).
 */
export class CollaborationSyncService {
  readonly status = createStore<SyncStatus>({ pendingLocal: 0, syncedPeers: [] });
  private peerCount = 0;

  constructor(
    private readonly doc: Y.Doc,
    private readonly records: RecordStore,
    private readonly db: MuseumDB,
  ) {
    // Count local changes made while alone, so the UI can say what is waiting to be shared.
    doc.on('update', (_u: Uint8Array, origin: unknown) => {
      if (origin !== REMOTE_ORIGIN && origin !== PERSISTENCE_ORIGIN && this.peerCount === 0) this.bumpPending();
    });
    records.onLocalRecord(() => {
      if (this.peerCount === 0) this.bumpPending();
    });
  }

  async loadStatus() {
    const [last, pending] = await Promise.all([this.db.syncMeta.get('lastSyncAt'), this.db.syncMeta.get('pendingLocal')]);
    this.status.set((s) => ({ ...s, lastSyncAt: last?.value, pendingLocal: pending?.value ?? 0 }));
  }

  attach = (t: CollaborationTransport): (() => void) => {
    const bin = (name: 'sync-sv' | 'sync-up' | 'doc-up', max: number, rate?: { perSecond: number; burst: number }) =>
      t.channel<Uint8Array>({ name, kind: 'binary', maxBytes: max, rate, parse: (d) => ((name === 'sync-sv' ? isValidStateVector(d) : isValidUpdate(d, max)) ? (d as Uint8Array) : undefined) });
    const syncSv = bin('sync-sv', CAPS.sv);
    const syncUp = bin('sync-up', CAPS.syncUp, { perSecond: 2, burst: 10 });
    const docUp = bin('doc-up', CAPS.docUp, { perSecond: 60, burst: 240 });
    const rec: Channel<RecordSyncMessage> = t.channel({
      name: 'rec', kind: 'json', maxBytes: CAPS.rec, rate: { perSecond: 10, burst: 60 },
      parse: (d) => { const r = RecordSyncMessageSchema.safeParse(d); return r.success ? r.data : undefined; },
    });
    const offs: Array<() => void> = [];
    this.peerCount = t.peers().length;

    // ── Yjs: outgoing, batched ──
    let pending: Uint8Array[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      timer = undefined;
      if (!pending.length) return;
      const merged = pending.length === 1 ? pending[0]! : Y.mergeUpdates(pending);
      pending = [];
      if (merged.byteLength <= CAPS.docUp) docUp.broadcast(merged);
      else t.peers().forEach((p) => syncSv.sendTo(p, Y.encodeStateVector(this.doc))); // too big: let peers pull the diff
    };
    const onUpdate = (u: Uint8Array, origin: unknown) => {
      if (origin === REMOTE_ORIGIN || origin === PERSISTENCE_ORIGIN) return;
      pending.push(u);
      timer ??= setTimeout(flush, BATCH_MS);
    };
    this.doc.on('update', onUpdate);
    offs.push(() => { this.doc.off('update', onUpdate); clearTimeout(timer); flush(); });

    // ── Yjs: handshake and incoming ──
    const handshake = (p: PeerId) => {
      syncSv.sendTo(p, Y.encodeStateVector(this.doc));
      void this.records.allIds().then((ids) => rec.sendTo(p, { v: 1, t: 'have', ids }));
    };
    offs.push(
      t.onPeerJoin((p) => { this.peerCount = t.peers().length; handshake(p); }),
      t.onPeerLeave(() => { this.peerCount = t.peers().length; this.status.set((s) => ({ ...s, syncedPeers: s.syncedPeers.filter((x) => t.peers().includes(x)) })); }),
      syncSv.onMessage((sv, from) => {
        try {
          syncUp.sendTo(from, Y.encodeStateAsUpdate(this.doc, sv));
        } catch {
          /* malformed state vector: ignore */
        }
      }),
      syncUp.onMessage((u, from) => {
        if (this.applyRemote(u)) void this.markSynced(from);
      }),
      docUp.onMessage((u) => void this.applyRemote(u)),
    );

    // ── Records ──
    offs.push(
      this.records.onLocalRecord((r) => rec.broadcast({ v: 1, t: 'push', records: [r] })),
      rec.onMessage(async (msg, from) => {
        if (msg.t === 'have') {
          const missing = await this.records.missingFrom(new Set(msg.ids));
          for (let i = 0; i < missing.length; i += PUSH_BATCH) rec.sendTo(from, { v: 1, t: 'push', records: missing.slice(i, i + PUSH_BATCH) });
          void this.markSynced(from);
        } else {
          await this.records.merge(msg.records);
        }
      }),
    );

    // Anti-entropy: a cheap state-vector exchange recovers anything lost while a channel was flaky.
    const interval = setInterval(() => t.peers().forEach((p) => syncSv.sendTo(p, Y.encodeStateVector(this.doc))), ANTI_ENTROPY_MS);
    offs.push(() => clearInterval(interval));
    t.peers().forEach(handshake);

    return () => {
      offs.forEach((off) => off());
      this.peerCount = 0;
      this.status.set((s) => ({ ...s, syncedPeers: [] }));
    };
  };

  private applyRemote(u: Uint8Array): boolean {
    try {
      Y.applyUpdate(this.doc, u, REMOTE_ORIGIN);
      return true;
    } catch (e) {
      console.warn('[sync] mise à jour distante refusée', e);
      return false;
    }
  }

  private bumpPending() {
    const n = this.status.get().pendingLocal + 1;
    this.status.set((s) => ({ ...s, pendingLocal: n }));
    void this.db.syncMeta.put({ key: 'pendingLocal', value: n });
  }

  private async markSynced(peer: PeerId) {
    const now = Date.now();
    this.status.set((s) => ({ lastSyncAt: now, pendingLocal: 0, syncedPeers: s.syncedPeers.includes(peer) ? s.syncedPeers : [...s.syncedPeers, peer] }));
    await this.db.syncMeta.bulkPut([{ key: 'lastSyncAt', value: now }, { key: 'pendingLocal', value: 0 }]);
  }
}

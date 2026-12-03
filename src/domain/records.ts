import type { MuseumDB } from '../storage/db';
import { createStore } from '../lib/store';
import { cleanText } from '../lib/text';
import {
  CapsuleSchema,
  ReactionSchema,
  VoteSchema,
  reactionId,
  voteId,
  type Capsule,
  type CapsuleTheme,
  type Person,
  type Reaction,
  type ReactionType,
  type SharedRecord,
  type Vote,
} from './schemas';
import { DISCOVERIES } from '../content/discoveries';
import type { RoomId } from '../content/rooms';

export interface RecordSnapshot {
  capsules: Capsule[];
  votes: Vote[];
  reactions: Reaction[];
}

const tableOf = (db: MuseumDB, kind: SharedRecord['kind']) =>
  kind === 'capsule' ? db.capsules : kind === 'vote' ? db.votes : db.reactions;

function parseRecord(raw: unknown): SharedRecord | undefined {
  const kind = (raw as { kind?: unknown } | null)?.kind;
  const schema = kind === 'capsule' ? CapsuleSchema : kind === 'vote' ? VoteSchema : kind === 'reaction' ? ReactionSchema : undefined;
  const r = schema?.safeParse(raw);
  return r?.success ? (r.data as SharedRecord) : undefined;
}

/** Deterministic tie-break for two different records with the same id, so every peer keeps the same one. */
export function pickWinner<T extends SharedRecord>(a: T, b: T): T {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? a : b;
  return JSON.stringify(a) <= JSON.stringify(b) ? a : b;
}

/**
 * Capsules, votes and reactions are immutable records with globally unique ids.
 * Merging two copies is a set union (a grow-only set CRDT): idempotent, commutative, order-free.
 * That is all these records need, so they live in plain IndexedDB tables rather than in the Y.Doc.
 */
export class RecordStore {
  readonly snapshot = createStore<RecordSnapshot>({ capsules: [], votes: [], reactions: [] });
  readonly rejected = createStore(0);
  private readonly localListeners = new Set<(r: SharedRecord) => void>();

  constructor(private readonly db: MuseumDB) {}

  async load(): Promise<void> {
    const [capsules, votes, reactions] = await Promise.all([
      this.db.capsules.orderBy('createdAt').reverse().toArray(),
      this.db.votes.toArray(),
      this.db.reactions.toArray(),
    ]);
    this.snapshot.set({ capsules, votes, reactions });
  }

  onLocalRecord(cb: (r: SharedRecord) => void) {
    this.localListeners.add(cb);
    return () => this.localListeners.delete(cb);
  }

  /** Stores a record created on this device and announces it for broadcast. */
  async addLocal(raw: unknown): Promise<SharedRecord> {
    const rec = parseRecord(raw);
    if (!rec) throw new Error('Contenu invalide.');
    const existing = await tableOf(this.db, rec.kind).get(rec.id);
    if (existing) return existing as SharedRecord; // idempotent: voting twice is a no-op
    await (tableOf(this.db, rec.kind) as MuseumDB['capsules']).put(rec as Capsule);
    await this.load();
    this.localListeners.forEach((l) => l(rec));
    return rec;
  }

  /** Merges records received from a peer. Returns how many were new. Invalid ones are counted and dropped. */
  async merge(raws: unknown[]): Promise<number> {
    const valid: SharedRecord[] = [];
    let bad = 0;
    for (const raw of raws) {
      const r = parseRecord(raw);
      if (r) valid.push(r);
      else bad++;
    }
    if (bad) this.rejected.set((n) => n + bad);
    let added = 0;
    await this.db.transaction('rw', [this.db.capsules, this.db.votes, this.db.reactions], async () => {
      for (const rec of valid) {
        const table = tableOf(this.db, rec.kind) as MuseumDB['capsules'];
        const existing = (await table.get(rec.id)) as SharedRecord | undefined;
        if (!existing) {
          await table.add(rec as Capsule);
          added++;
        } else if (JSON.stringify(existing) !== JSON.stringify(rec) && pickWinner(existing, rec) === rec) {
          await table.put(rec as Capsule);
          added++;
        }
      }
    });
    if (added) await this.load();
    return added;
  }

  async allIds(): Promise<string[]> {
    const [c, v, r] = await Promise.all([
      this.db.capsules.toCollection().primaryKeys(),
      this.db.votes.toCollection().primaryKeys(),
      this.db.reactions.toCollection().primaryKeys(),
    ]);
    return [...c, ...v, ...r].map(String);
  }

  /** Every record whose id is not in `known`. */
  async missingFrom(known: Set<string>): Promise<SharedRecord[]> {
    const s = this.snapshot.get();
    return [...s.capsules, ...s.votes, ...s.reactions].filter((r) => !known.has(r.id));
  }
}

/** CapsuleRepository: messages to humanity and their reactions. */
export class CapsuleRepository {
  constructor(private readonly store: RecordStore) {}

  create(message: string, theme: CapsuleTheme, author: Person) {
    const capsule: Capsule = {
      kind: 'capsule', v: 1, id: crypto.randomUUID(),
      message: cleanText(message, 280), theme, author, createdAt: Date.now(),
    };
    return this.store.addLocal(capsule);
  }

  react(capsuleId: string, type: ReactionType, userKey: string) {
    const r: Reaction = {
      kind: 'reaction', v: 1, id: reactionId(capsuleId, type, userKey),
      capsuleId, type, userKey, createdAt: Date.now(),
    };
    return this.store.addLocal(r);
  }

  static reactionCounts(reactions: Reaction[], capsuleId: string) {
    const counts: Partial<Record<ReactionType, number>> = {};
    for (const r of reactions) if (r.capsuleId === capsuleId) counts[r.type] = (counts[r.type] ?? 0) + 1;
    return counts;
  }
}

/**
 * VotingRepository. One vote per (discovery, local identity) is structural: the id is deterministic.
 * Results are tallied on read, never stored as a replicated counter (concurrent increments would be lost).
 * This is community opinion from self-declared identities, not a fraud-proof election.
 */
export class VotingRepository {
  constructor(private readonly store: RecordStore) {}

  vote(discoveryId: string, voterKey: string) {
    const v: Vote = { kind: 'vote', v: 1, id: voteId(discoveryId, voterKey), discoveryId, voterKey, createdAt: Date.now() };
    return this.store.addLocal(v);
  }

  static tally(votes: Vote[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const v of votes) counts.set(v.discoveryId, (counts.get(v.discoveryId) ?? 0) + 1);
    return counts;
  }

  static byRoom(votes: Vote[]): Record<RoomId, number> {
    const roomOf = new Map(DISCOVERIES.map((d) => [d.id, d.room]));
    const out = { planete: 0, medecine: 0, ia: 0, espace: 0, cites: 0, culture: 0 } as Record<RoomId, number>;
    for (const v of votes) {
      const room = roomOf.get(v.discoveryId);
      if (room) out[room]++;
    }
    return out;
  }
}

import Dexie, { type EntityTable } from 'dexie';
import type { Capsule, Reaction, Vote } from '../domain/schemas';

/** One persisted Yjs update. The Y.Doc (exhibitions, their items, contributors and change log) is rebuilt from these. */
export interface YUpdateRow {
  seq?: number;
  docId: string;
  update: Uint8Array;
  at: number;
}
export interface LocalUser {
  id: 'me';
  userKey: string;
  name: string;
  hue: number;
  anonymous: boolean;
  createdAt: number;
}
export interface Setting {
  key: string;
  value: unknown;
}
/** Sync bookkeeping, e.g. when we last completed a handshake with a peer. */
export interface SyncMeta {
  key: string;
  value: number;
}

export type MuseumDB = Dexie & {
  ydocUpdates: EntityTable<YUpdateRow, 'seq'>;
  capsules: EntityTable<Capsule, 'id'>;
  votes: EntityTable<Vote, 'id'>;
  reactions: EntityTable<Reaction, 'id'>;
  localUser: EntityTable<LocalUser, 'id'>;
  settings: EntityTable<Setting, 'key'>;
  syncMeta: EntityTable<SyncMeta, 'key'>;
};

export const DB_NAME = 'future-museum-2046';

/**
 * Schema history. Never edit a published version: add version(n+1) with the full schema
 * and an .upgrade() for data changes (see docs/LOCAL-FIRST.md).
 */
export function openDatabase(name = DB_NAME): MuseumDB {
  const db = new Dexie(name) as MuseumDB;
  db.version(1).stores({
    ydocUpdates: '++seq, docId',
    capsules: 'id, theme, createdAt, author.key',
    votes: 'id, discoveryId, voterKey',
    reactions: 'id, capsuleId',
    localUser: 'id',
    settings: 'key',
    syncMeta: 'key',
  });
  return db;
}

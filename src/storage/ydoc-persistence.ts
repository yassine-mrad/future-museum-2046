import * as Y from 'yjs';
import type { MuseumDB } from './db';

export const PERSISTENCE_ORIGIN = 'persistence';
const COMPACT_AFTER = 300;

/** PersistenceAdapter: every Y.Doc update (local or from a peer) is appended to IndexedDB. */
export class YDocPersistence {
  private rowCount = 0;
  private writes: Promise<unknown> = Promise.resolve();
  private readonly onUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === PERSISTENCE_ORIGIN) return;
    this.rowCount++;
    this.writes = this.writes
      .then(() => this.db.ydocUpdates.add({ docId: this.docId, update, at: Date.now() }))
      .then(() => (this.rowCount > COMPACT_AFTER ? this.compact() : undefined))
      .catch((e) => this.onError(e));
  };

  constructor(
    private readonly db: MuseumDB,
    private readonly doc: Y.Doc,
    private readonly docId: string,
    private readonly onError: (e: unknown) => void = console.error,
  ) {}

  async load(): Promise<number> {
    const rows = await this.db.ydocUpdates.where('docId').equals(this.docId).toArray();
    let applied = 0;
    for (const r of rows) {
      try {
        Y.applyUpdate(this.doc, r.update, PERSISTENCE_ORIGIN);
        applied++;
      } catch (e) {
        this.onError(e); // a corrupt row must not prevent the rest of the museum from loading
      }
    }
    this.rowCount = rows.length;
    this.doc.on('update', this.onUpdate);
    return applied;
  }

  /** Replaces all rows with one merged snapshot, atomically. */
  async compact(): Promise<void> {
    const snapshot = Y.encodeStateAsUpdate(this.doc);
    await this.db.transaction('rw', this.db.ydocUpdates, async () => {
      await this.db.ydocUpdates.where('docId').equals(this.docId).delete();
      await this.db.ydocUpdates.add({ docId: this.docId, update: snapshot, at: Date.now() });
    });
    this.rowCount = 1;
  }

  flush(): Promise<unknown> {
    return this.writes;
  }

  destroy() {
    this.doc.off('update', this.onUpdate);
  }
}

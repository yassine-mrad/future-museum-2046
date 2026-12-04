import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { ExhibitionRepository } from '../domain/exhibitions';
import { CapsuleRepository, RecordStore } from '../domain/records';
import { exportBackup, importBackup } from './backup';
import { openDatabase, type MuseumDB } from './db';
import { YDocPersistence } from './ydoc-persistence';

const dbs: MuseumDB[] = [];
const fresh = () => { const db = openDatabase(`st-${Math.random()}`); dbs.push(db); return db; };
afterEach(async () => { for (const db of dbs.splice(0)) { db.close(); await db.delete(); } });
const ada = { key: crypto.randomUUID(), name: 'Ada' };

describe('Y.Doc persistence', () => {
  it('restores exhibitions after a "reload" and survives compaction', async () => {
    const db = fresh();
    const doc = new Y.Doc();
    const p = new YDocPersistence(db, doc, 'museum');
    await p.load();
    const repo = new ExhibitionRepository(doc);
    const id = repo.create({ title: 'Persistante', description: 'v1', theme: 'culture' }, ada);
    repo.editText(id, 'description', 'v2', ada);
    await p.flush();
    await p.compact();
    expect(await db.ydocUpdates.count()).toBe(1);

    const doc2 = new Y.Doc();
    await new YDocPersistence(db, doc2, 'museum').load();
    expect(new ExhibitionRepository(doc2).get(id)?.description).toBe('v2');
  });

  it('skips a corrupt stored row instead of failing to open the museum', async () => {
    const db = fresh();
    await db.ydocUpdates.add({ docId: 'museum', update: new Uint8Array([9, 9, 9]), at: Date.now() });
    const errors: unknown[] = [];
    await expect(new YDocPersistence(db, new Y.Doc(), 'museum', (e) => errors.push(e)).load()).resolves.toBe(0);
    expect(errors).toHaveLength(1);
  });
});

describe('backup', () => {
  it('export → import into another device merges, and importing twice adds nothing', async () => {
    const dbA = fresh();
    const docA = new Y.Doc();
    const recA = new RecordStore(dbA);
    await recA.load();
    new ExhibitionRepository(docA).create({ title: 'À sauver', description: '', theme: 'planete' }, ada);
    await new CapsuleRepository(recA).create('Pour 2046', 'savoir', ada);
    const blob = await exportBackup(docA, dbA);

    const dbB = fresh();
    const docB = new Y.Doc();
    const recB = new RecordStore(dbB);
    await recB.load();
    expect((await importBackup(blob, docB, recB)).records).toBe(1);
    expect((await importBackup(blob, docB, recB)).records).toBe(0);
    expect(new ExhibitionRepository(docB).list().map((e) => e.title)).toEqual(['À sauver']);
    expect(recB.snapshot.get().capsules).toHaveLength(1);
  });

  it('rejects files that are not museum backups', async () => {
    const rec = new RecordStore(fresh());
    await expect(importBackup(new Blob(['pas du json']), new Y.Doc(), rec)).rejects.toThrow(/sauvegarde valide/);
    await expect(importBackup(new Blob([JSON.stringify({ format: 'autre' })]), new Y.Doc(), rec)).rejects.toThrow(/Future Museum/);
  });
});
